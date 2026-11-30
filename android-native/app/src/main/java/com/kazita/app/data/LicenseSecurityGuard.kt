package com.kazita.app.data

import android.content.Context
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import com.kazita.app.model.LicenseSecurityStatus
import java.util.UUID

class LicenseSecurityGuard(private val context: Context) {

    private val prefs = context.getSharedPreferences("kazita_license_guard", Context.MODE_PRIVATE)

    companion object {
        private const val KEY_LAST_SERVER_WALL_MS = "last_server_wall_ms"
        private const val KEY_LAST_ELAPSED_MS = "last_elapsed_ms"
        private const val KEY_LAST_BOOT_COUNT = "last_boot_count"
        private const val KEY_MAX_SEEN_WALL_MS = "max_seen_wall_ms"
        private const val KEY_FALLBACK_DEVICE_ID = "fallback_device_id"
        private const val CLOCK_BACKWARD_TOLERANCE_MS = 120_000L // 2 min
        private const val HOUR_MS = 3_600_000.0
    }

    fun getDeviceIdentity(): Pair<String, String> {
        val rawAndroidId = runCatching {
            Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID)
        }.getOrNull().orEmpty()

        val cleaned = rawAndroidId.replace(Regex("[^a-zA-Z0-9_-]"), "").take(64)
        val deviceId = if (cleaned.length >= 6) {
            "dev_$cleaned"
        } else {
            val saved = prefs.getString(KEY_FALLBACK_DEVICE_ID, null)
            if (!saved.isNullOrBlank()) {
                saved
            } else {
                val created = "dev_${UUID.randomUUID().toString().replace("-", "").take(24)}"
                prefs.edit().putString(KEY_FALLBACK_DEVICE_ID, created).apply()
                created
            }
        }

        val manufacturer = Build.MANUFACTURER.orEmpty().trim()
        val model = Build.MODEL.orEmpty().trim()
        val label = listOf(manufacturer, model)
            .filter { it.isNotBlank() }
            .distinct()
            .joinToString(" ")
            .ifBlank { "Android" }
            .take(100)

        return deviceId to label
    }

    fun recordServerVerification(nowWallMs: Long = System.currentTimeMillis()) {
        val elapsed = SystemClock.elapsedRealtime()
        val bootCount = currentBootCount()
        val prevMaxWall = prefs.getLong(KEY_MAX_SEEN_WALL_MS, 0L)
        prefs.edit()
            .putLong(KEY_LAST_SERVER_WALL_MS, nowWallMs)
            .putLong(KEY_LAST_ELAPSED_MS, elapsed)
            .putInt(KEY_LAST_BOOT_COUNT, bootCount)
            .putLong(KEY_MAX_SEEN_WALL_MS, maxOf(prevMaxWall, nowWallMs))
            .apply()
    }

    fun getLastServerWallMs(): Long {
        val saved = prefs.getLong(KEY_LAST_SERVER_WALL_MS, 0L)
        if (saved <= 0L) {
            val now = System.currentTimeMillis()
            recordServerVerification(now)
            return now
        }
        return saved
    }

    fun evaluateSecurity(
        isOnline: Boolean,
        maxHorasOffline: Int,
        simulatedOfflineHours: Double? = null
    ): LicenseSecurityStatus {
        val maxH = maxOf(1, maxHorasOffline)

        if (simulatedOfflineHours != null && simulatedOfflineHours >= 0.0) {
            val roundedSim = (simulatedOfflineHours * 10).toInt() / 10.0
            return LicenseSecurityStatus(
                clockTampered = false,
                rebootRequiresOnline = false,
                offlineExpired = simulatedOfflineHours > maxH,
                elapsedOfflineHours = roundedSim,
                reason = if (simulatedOfflineHours > maxH) {
                    "Simulaste un período superior al límite de ${maxH}h sin conexión."
                } else null
            )
        }

        val nowWall = System.currentTimeMillis()
        val nowElapsed = SystemClock.elapsedRealtime()
        val bootCount = currentBootCount()

        val lastServerWall = getLastServerWallMs()
        val maxSeenWall = prefs.getLong(KEY_MAX_SEEN_WALL_MS, lastServerWall)
        val lastElapsed = prefs.getLong(KEY_LAST_ELAPSED_MS, nowElapsed)
        val lastBoot = prefs.getInt(KEY_LAST_BOOT_COUNT, bootCount)

        if (nowWall > maxSeenWall) {
            prefs.edit().putLong(KEY_MAX_SEEN_WALL_MS, nowWall).apply()
        }

        // 1. Detectar retroceso manual del reloj
        if (nowWall + CLOCK_BACKWARD_TOLERANCE_MS < lastServerWall ||
            nowWall + CLOCK_BACKWARD_TOLERANCE_MS < maxSeenWall
        ) {
            return LicenseSecurityStatus(
                clockTampered = true,
                rebootRequiresOnline = false,
                offlineExpired = false,
                elapsedOfflineHours = 0.0,
                reason = "Se detectó un cambio manual o retroceso en la fecha/hora del teléfono. Conéctate a internet y presiona Validar Ahora."
            )
        }

        if (isOnline) {
            return LicenseSecurityStatus(
                clockTampered = false,
                rebootRequiresOnline = false,
                offlineExpired = false,
                elapsedOfflineHours = 0.0,
                reason = null
            )
        }

        // 2. Detectar reinicio del equipo mientras está offline
        val bootChanged = bootCount > 0 && lastBoot > 0 && bootCount != lastBoot
        val elapsedReset = nowElapsed + 60_000L < lastElapsed
        if (bootChanged || elapsedReset) {
            return LicenseSecurityStatus(
                clockTampered = false,
                rebootRequiresOnline = true,
                offlineExpired = true,
                elapsedOfflineHours = 0.0,
                reason = "El teléfono se reinició sin conexión a internet. Conéctate y presiona Validar Ahora para revalidar tu licencia."
            )
        }

        // 3. Medición dual (reloj de pared vs elapsedRealtime monotónico)
        val wallDiffMs = maxOf(0L, nowWall - lastServerWall)
        val elapsedDiffMs = maxOf(0L, nowElapsed - lastElapsed)
        val trustedElapsedHours = maxOf(wallDiffMs, elapsedDiffMs) / HOUR_MS
        val roundedHours = (trustedElapsedHours * 10).toInt() / 10.0

        val expired = trustedElapsedHours > maxH
        return LicenseSecurityStatus(
            clockTampered = false,
            rebootRequiresOnline = false,
            offlineExpired = expired,
            elapsedOfflineHours = roundedHours,
            reason = if (expired) {
                "Superaste el límite de ${maxH}h sin conexión. Conéctate a internet y presiona Validar Ahora."
            } else null
        )
    }

    private fun currentBootCount(): Int {
        return runCatching {
            Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, -1)
        }.getOrDefault(-1)
    }
}
