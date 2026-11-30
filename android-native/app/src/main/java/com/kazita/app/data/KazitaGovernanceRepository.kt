package com.kazita.app.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.QuerySnapshot
import com.google.firebase.firestore.Source
import com.kazita.app.model.*
import com.kazita.app.theme.normalizeWhatsappDigits
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import kotlin.math.ceil

data class OfflineWatchdogStatus(
    val elapsedHours: Double,
    val maxHours: Int,
    val expired: Boolean,
    val remainingHours: Double,
    val clockTampered: Boolean = false,
    val rebootRequiresOnline: Boolean = false,
    val securityReason: String? = null
)

data class WorkspaceResolution(
    val usuario: Usuario,
    val negocio: Negocio?,
    val pendingActivation: Boolean,
    val deviceLimitReached: Boolean = false,
    val validatedFromServer: Boolean = false
)

class KazitaGovernanceRepository(private val context: Context) {

    private val securityGuard = LicenseSecurityGuard(context)

    companion object {
        private const val DAY_MS = 86_400_000.0
        private const val DAY_LONG_MS = 86_400_000L
    }

    fun isNetworkOnline(): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
        val net = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(net) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    fun getCurrentDeviceIdentity(): Pair<String, String> = securityGuard.getDeviceIdentity()

    fun recordLastOnlineSync(nowMs: Long = System.currentTimeMillis()) {
        securityGuard.recordServerVerification(nowMs)
    }

    fun getOfflineWatchdogStatus(
        isOnline: Boolean,
        maxHorasOffline: Int,
        simulatedOfflineHours: Double? = null
    ): OfflineWatchdogStatus {
        val maxH = maxOf(1, maxHorasOffline)
        val status = securityGuard.evaluateSecurity(
            isOnline = isOnline,
            maxHorasOffline = maxH,
            simulatedOfflineHours = simulatedOfflineHours
        )
        val remaining = maxOf(0.0, ((maxH - status.elapsedOfflineHours) * 10).toInt() / 10.0)
        return OfflineWatchdogStatus(
            elapsedHours = status.elapsedOfflineHours,
            maxHours = maxH,
            expired = status.offlineExpired,
            remainingHours = remaining,
            clockTampered = status.clockTampered,
            rebootRequiresOnline = status.rebootRequiresOnline,
            securityReason = status.reason
        )
    }

    fun compareSemver(a: String, b: String): Int {
        val pa = a.trim().removePrefix("v").removePrefix("V").split(".").map { it.toIntOrNull() ?: 0 }
        val pb = b.trim().removePrefix("v").removePrefix("V").split(".").map { it.toIntOrNull() ?: 0 }
        for (i in 0 until 3) {
            val da = pa.getOrElse(i) { 0 }
            val dbv = pb.getOrElse(i) { 0 }
            if (da > dbv) return 1
            if (da < dbv) return -1
        }
        return 0
    }

    fun isUpdateRequired(config: PlataformaConfig?): Boolean {
        if (config == null || !config.bloqueoPorActualizacion) return false
        return compareSemver(KAZITA_APP_VERSION, config.versionMinima.ifBlank { KAZITA_APP_VERSION }) < 0
    }

    fun getDaysRemaining(fechaVencimientoMs: Long): Int {
        val diff = fechaVencimientoMs - System.currentTimeMillis()
        if (diff <= 0L) return 0
        return ceil(diff / DAY_MS).toInt()
    }

    fun isLicenseExpiringSoon(negocio: Negocio, thresholdDays: Int = 3): Boolean {
        if (negocio.bloqueado) return false
        val days = getDaysRemaining(negocio.fechaVencimientoMs)
        return days in 1..thresholdDays
    }

    fun getExpiringSoonNegocios(negocios: List<Negocio>, thresholdDays: Int = 3): List<Negocio> =
        negocios.filter { isLicenseExpiringSoon(it, thresholdDays) }.sortedBy { it.fechaVencimientoMs }

    fun observePlataformaConfig(): Flow<PlataformaConfig> = callbackFlow {
        val reg = KazitaFirebase.db()
            .collection("plataforma_config")
            .document("global")
            .addSnapshotListener { snap, err ->
                if (err != null) return@addSnapshotListener
                val data = snap?.toObject(PlataformaConfig::class.java) ?: PlataformaConfig()
                trySend(data)
            }
        awaitClose { reg.remove() }
    }

    fun observeNegocios(): Flow<List<Negocio>> = callbackFlow {
        val reg = KazitaFirebase.db()
            .collection("negocios")
            .addSnapshotListener { snap, err ->
                if (err != null) return@addSnapshotListener
                val list = snap?.documents
                    ?.mapNotNull { it.toObject(Negocio::class.java) }
                    ?.sortedBy { it.nombreComercio.lowercase() }
                    ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    fun observeNegocioById(negocioId: String): Flow<Negocio?> = callbackFlow {
        val reg = KazitaFirebase.db()
            .collection("negocios")
            .document(negocioId)
            .addSnapshotListener { snap, err ->
                if (err != null) return@addSnapshotListener
                trySend(snap?.toObject(Negocio::class.java))
            }
        awaitClose { reg.remove() }
    }

    fun observeMiembrosEquipo(negocioId: String): Flow<List<MiembroEquipo>> = callbackFlow {
        val reg = KazitaFirebase.db()
            .collection("miembros_equipo")
            .whereEqualTo("negocioId", negocioId)
            .addSnapshotListener { snap, err ->
                if (err != null) return@addSnapshotListener
                val list = snap?.documents
                    ?.mapNotNull { it.toObject(MiembroEquipo::class.java) }
                    ?.sortedWith(compareBy<MiembroEquipo> { if (it.rol == "admin") 0 else 1 }.thenBy { it.nombre.lowercase() })
                    ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    suspend fun savePlataformaConfig(uid: String, config: PlataformaConfig) {
        val payload = config.copy(
            id = "global",
            updatedBy = uid,
            updatedAtMs = System.currentTimeMillis()
        )
        KazitaFirebase.db().collection("plataforma_config").document("global").set(payload).await()
    }

    suspend fun saveNegocio(negocio: Negocio): Negocio {
        val id = negocio.id.ifBlank { "neg_${System.currentTimeMillis().toString(36)}" }
        val now = System.currentTimeMillis()
        val maxAdmins = negocio.maxAdmins.coerceIn(1, 100)
        val maxVendedores = negocio.maxVendedores.coerceIn(0, 500)
        val maxDispositivos = negocio.maxDispositivos.coerceIn(1, 20)
        val dias = negocio.diasHabilitados.coerceIn(0, 3650)
        val maxOffline = negocio.maxHorasOffline.coerceIn(1, 720)
        val inicio = if (negocio.fechaInicioMs > 0L) negocio.fechaInicioMs else now
        val vencimiento = if (negocio.fechaVencimientoMs > 0L) maxOf(inicio, negocio.fechaVencimientoMs) else inicio + dias * DAY_LONG_MS

        val cleanDevices = negocio.dispositivosVinculados
            .filter { it.deviceId.isNotBlank() }
            .distinctBy { it.deviceId }
            .take(20)

        val payload = negocio.copy(
            id = id,
            nombreComercio = negocio.nombreComercio.trim().ifBlank { "Comercio Kazita" }.take(120),
            duenoPrincipalEmail = negocio.duenoPrincipalEmail.trim().lowercase().take(200),
            maxAdmins = maxAdmins,
            maxVendedores = maxVendedores,
            adminsUtilizados = negocio.adminsUtilizados.coerceIn(0, maxAdmins),
            vendedoresUtilizados = negocio.vendedoresUtilizados.coerceIn(0, maxVendedores),
            maxDispositivos = maxDispositivos,
            dispositivosVinculados = cleanDevices,
            diasHabilitados = dias,
            fechaInicioMs = inicio,
            fechaVencimientoMs = vencimiento,
            maxHorasOffline = maxOffline,
            updatedAtMs = now
        )
        KazitaFirebase.db().collection("negocios").document(id).set(payload).await()
        return payload
    }

    suspend fun extendNegocioDays(negocio: Negocio, extraDays: Int): Negocio {
        val now = System.currentTimeMillis()
        val baseEnd = maxOf(now, negocio.fechaVencimientoMs)
        val nextEnd = baseEnd + extraDays.coerceAtLeast(1) * DAY_LONG_MS
        val nextDays = ceil((nextEnd - negocio.fechaInicioMs).coerceAtLeast(0L) / DAY_MS).toInt().coerceIn(1, 3650)
        return saveNegocio(
            negocio.copy(
                diasHabilitados = nextDays,
                fechaVencimientoMs = nextEnd,
                bloqueado = false,
                motivoBloqueo = ""
            )
        )
    }

    suspend fun unlinkDeviceFromNegocio(negocio: Negocio, deviceId: String): Negocio {
        val remaining = negocio.dispositivosVinculados.filterNot { it.deviceId == deviceId }
        val now = System.currentTimeMillis()
        KazitaFirebase.db().collection("negocios").document(negocio.id)
            .update(
                mapOf(
                    "dispositivosVinculados" to remaining,
                    "updatedAtMs" to now
                )
            ).await()
        return negocio.copy(dispositivosVinculados = remaining, updatedAtMs = now)
    }

    suspend fun deleteNegocio(negocioId: String) {
        KazitaFirebase.db().collection("negocios").document(negocioId).delete().await()
    }

    suspend fun saveMiembroEquipoWithQuota(
        negocio: Negocio,
        invitedByUid: String,
        id: String?,
        email: String,
        nombre: String,
        rol: String,
        activo: Boolean,
        whatsapp: String
    ): MiembroEquipo {
        val cleanEmail = email.trim().lowercase().take(200)
        require(cleanEmail.contains("@")) { "Ingresa un correo electrónico de Google válido." }
        val cleanNombre = nombre.trim().ifBlank { cleanEmail.substringBefore("@") }.take(120)
        val cleanWa = normalizeWhatsappDigits(whatsapp)
        val now = System.currentTimeMillis()
        val memberId = id?.takeIf { it.isNotBlank() } ?: "mem_${now.toString(36)}"

        val db = KazitaFirebase.db()
        val snap = db.collection("miembros_equipo")
            .whereEqualTo("negocioId", negocio.id)
            .get()
            .await()
        val currentList = snap.documents.mapNotNull { it.toObject(MiembroEquipo::class.java) }
        val otherActive = currentList.filter { it.id != memberId && it.activo }
        val primaryInList = currentList.any {
            it.email.equals(negocio.duenoPrincipalEmail, ignoreCase = true) && it.activo
        }

        var nextAdmins = otherActive.count { it.rol == "admin" } + if (primaryInList) 0 else 1
        var nextVendedores = otherActive.count { it.rol == "vendedor" }

        if (activo) {
            if (rol == "admin") {
                val isPrimary = cleanEmail.equals(negocio.duenoPrincipalEmail, ignoreCase = true) && !primaryInList
                if (!isPrimary) nextAdmins += 1
            } else {
                nextVendedores += 1
            }
        }

        if (nextAdmins > negocio.maxAdmins) {
            throw IllegalStateException("Límite alcanzado: tu negocio tiene habilitados hasta ${negocio.maxAdmins} administrador(es).")
        }
        if (nextVendedores > negocio.maxVendedores) {
            throw IllegalStateException("Límite alcanzado: tu negocio tiene habilitados hasta ${negocio.maxVendedores} vendedor(es).")
        }

        val negRef = db.collection("negocios").document(negocio.id)
        val memRef = db.collection("miembros_equipo").document(memberId)
        val saved = db.runTransaction { tx ->
            val prevMem = tx.get(memRef).toObject(MiembroEquipo::class.java)
            val payload = MiembroEquipo(
                id = memberId,
                negocioId = negocio.id,
                email = prevMem?.email ?: cleanEmail,
                nombre = cleanNombre,
                rol = rol,
                activo = activo,
                whatsapp = cleanWa,
                uid = prevMem?.uid ?: "",
                invitedByUid = prevMem?.invitedByUid?.ifBlank { invitedByUid } ?: invitedByUid,
                createdAtMs = prevMem?.createdAtMs ?: now,
                updatedAtMs = now
            )
            tx.set(memRef, payload)
            tx.update(negRef, mapOf(
                "adminsUtilizados" to nextAdmins,
                "vendedoresUtilizados" to nextVendedores,
                "updatedAtMs" to now
            ))
            payload
        }.await()

        return saved
    }

    suspend fun removeMiembroEquipo(negocio: Negocio, miembro: MiembroEquipo) {
        val db = KazitaFirebase.db()
        val snap = db.collection("miembros_equipo")
            .whereEqualTo("negocioId", negocio.id)
            .get()
            .await()
        val remaining = snap.documents
            .mapNotNull { it.toObject(MiembroEquipo::class.java) }
            .filter { it.id != miembro.id && it.activo }
        val primaryInList = remaining.any { it.email.equals(negocio.duenoPrincipalEmail, ignoreCase = true) }
        val nextAdmins = minOf(negocio.maxAdmins, remaining.count { it.rol == "admin" } + if (primaryInList) 0 else 1)
        val nextVendedores = minOf(negocio.maxVendedores, remaining.count { it.rol == "vendedor" })

        db.runTransaction { tx ->
            tx.delete(db.collection("miembros_equipo").document(miembro.id))
            tx.update(db.collection("negocios").document(negocio.id), mapOf(
                "adminsUtilizados" to nextAdmins,
                "vendedoresUtilizados" to nextVendedores,
                "updatedAtMs" to System.currentTimeMillis()
            ))
        }.await()
    }

    private suspend fun getDocPreferServer(
        ref: com.google.firebase.firestore.DocumentReference,
        forceServer: Boolean
    ): Pair<DocumentSnapshot, Boolean> {
        return try {
            ref.get(Source.SERVER).await() to true
        } catch (e: Exception) {
            if (forceServer) throw e
            ref.get(Source.DEFAULT).await() to false
        }
    }

    private suspend fun getQueryPreferServer(
        query: com.google.firebase.firestore.Query,
        forceServer: Boolean
    ): Pair<QuerySnapshot, Boolean> {
        return try {
            query.get(Source.SERVER).await() to true
        } catch (e: Exception) {
            if (forceServer) throw e
            query.get(Source.DEFAULT).await() to false
        }
    }

    suspend fun resolveGoogleUserWorkspace(
        user: FirebaseUser,
        forceServer: Boolean = false
    ): WorkspaceResolution {
        val db = KazitaFirebase.db()
        val email = (user.email ?: "sin-correo@local.app").trim().lowercase()
        val nombre = (user.displayName ?: email.substringBefore("@")).ifBlank { "Usuario" }.take(120)
        val userRef = db.collection("usuarios").document(user.uid)

        if (KazitaFirebase.isSuperUsuarioEmail(email)) {
            val (existing, fromServer) = getDocPreferServer(userRef, forceServer)
            val payload = hashMapOf<String, Any>(
                "uid" to user.uid,
                "email" to email,
                "nombre" to nombre,
                "rol" to UserRole.SUPER_USUARIO.raw,
                "activo" to true,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (!existing.exists()) {
                payload["fechaCreacion"] = FieldValue.serverTimestamp()
                userRef.set(payload).await()
            } else {
                userRef.update(payload).await()
            }
            if (fromServer) {
                securityGuard.recordServerVerification()
            }
            return WorkspaceResolution(
                usuario = Usuario(
                    uid = user.uid,
                    email = email,
                    nombre = nombre,
                    rol = UserRole.SUPER_USUARIO,
                    activo = true,
                    photoURL = user.photoUrl?.toString()
                ),
                negocio = null,
                pendingActivation = false,
                deviceLimitReached = false,
                validatedFromServer = fromServer
            )
        }

        var matchedNegocio: Negocio? = null
        var matchedRole: UserRole? = null
        var matchedActivo = false
        var matchedMiembroId: String? = null
        var matchedNegocioId: String? = null
        var validatedFromServer = false

        val (ownerSnap, ownerFromServer) = getQueryPreferServer(
            db.collection("negocios").whereEqualTo("duenoPrincipalEmail", email),
            forceServer
        )
        validatedFromServer = validatedFromServer || ownerFromServer

        if (!ownerSnap.isEmpty) {
            matchedNegocio = ownerSnap.documents.first().toObject(Negocio::class.java)
            matchedNegocioId = matchedNegocio?.id
            matchedRole = UserRole.ADMIN
            matchedActivo = true
        } else {
            val (memSnap, memFromServer) = getQueryPreferServer(
                db.collection("miembros_equipo").whereEqualTo("email", email),
                forceServer
            )
            validatedFromServer = validatedFromServer || memFromServer

            if (!memSnap.isEmpty) {
                val memDoc = memSnap.documents.first()
                val mem = memDoc.toObject(MiembroEquipo::class.java)
                if (mem != null) {
                    matchedRole = if (mem.rol == "admin") UserRole.ADMIN else UserRole.VENDEDOR
                    matchedActivo = mem.activo
                    matchedMiembroId = memDoc.id
                    matchedNegocioId = mem.negocioId
                    if (mem.uid != user.uid) {
                        db.collection("miembros_equipo").document(memDoc.id)
                            .update(mapOf("uid" to user.uid, "updatedAtMs" to System.currentTimeMillis()))
                            .await()
                    }
                }
            }
        }

        val (userSnap, _) = getDocPreferServer(userRef, forceServer)

        // Sincronizar /usuarios/{uid} ANTES de leer /negocios/{id} para que miembros nuevos pasen reglas Zero-Trust sin PERMISSION_DENIED
        if (matchedNegocioId != null && matchedRole != null) {
            val userPayload = hashMapOf<String, Any>(
                "uid" to user.uid,
                "email" to email,
                "nombre" to nombre,
                "rol" to matchedRole.raw,
                "activo" to matchedActivo,
                "negocioId" to matchedNegocioId,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (!matchedMiembroId.isNullOrBlank()) {
                userPayload["miembroId"] = matchedMiembroId
            }

            if (!userSnap.exists()) {
                userPayload["fechaCreacion"] = FieldValue.serverTimestamp()
                userRef.set(userPayload).await()
            } else {
                userRef.update(
                    buildMap<String, Any> {
                        put("nombre", nombre)
                        put("rol", matchedRole.raw)
                        put("activo", matchedActivo)
                        put("negocioId", matchedNegocioId)
                        if (!matchedMiembroId.isNullOrBlank()) {
                            put("miembroId", matchedMiembroId)
                        }
                        put("updatedAt", FieldValue.serverTimestamp())
                    }
                ).await()
            }

            if (matchedNegocio == null) {
                val (negSnap, negFromServer) = getDocPreferServer(
                    db.collection("negocios").document(matchedNegocioId),
                    forceServer
                )
                validatedFromServer = validatedFromServer || negFromServer
                matchedNegocio = negSnap.toObject(Negocio::class.java)
            }

            // Registrar hardware dentro de maxDispositivos (cuando el usuario está activo y la tienda cargó)
            var deviceLimitReached = false
            if (matchedNegocio != null && matchedActivo) {
                val (deviceId, model) = securityGuard.getDeviceIdentity()
                val alreadyLinked = matchedNegocio.dispositivosVinculados.any { it.deviceId == deviceId }
                val limit = matchedNegocio.maxDispositivos.coerceIn(1, 20)
                if (!alreadyLinked) {
                    if (matchedNegocio.dispositivosVinculados.size < limit) {
                        val updatedList = (matchedNegocio.dispositivosVinculados + DispositivoVinculado(
                            deviceId = deviceId,
                            modelo = model,
                            vinculadoAtMs = System.currentTimeMillis()
                        )).take(20)
                        val now = System.currentTimeMillis()
                        runCatching {
                            db.collection("negocios").document(matchedNegocio.id)
                                .update(
                                    mapOf(
                                        "dispositivosVinculados" to updatedList,
                                        "updatedAtMs" to now
                                    )
                                ).await()
                            matchedNegocio = matchedNegocio.copy(
                                dispositivosVinculados = updatedList,
                                updatedAtMs = now
                            )
                        }
                    } else {
                        deviceLimitReached = true
                    }
                }
            }

            if (validatedFromServer) {
                securityGuard.recordServerVerification()
            }

            return WorkspaceResolution(
                usuario = Usuario(
                    uid = user.uid,
                    email = email,
                    nombre = nombre,
                    rol = matchedRole,
                    activo = matchedActivo,
                    negocioId = matchedNegocioId,
                    miembroId = matchedMiembroId,
                    photoURL = user.photoUrl?.toString()
                ),
                negocio = matchedNegocio,
                pendingActivation = !matchedActivo || matchedNegocio == null,
                deviceLimitReached = deviceLimitReached,
                validatedFromServer = validatedFromServer
            )
        }

        if (!userSnap.exists()) {
            userRef.set(
                mapOf(
                    "uid" to user.uid,
                    "email" to email,
                    "nombre" to nombre,
                    "rol" to UserRole.VENDEDOR.raw,
                    "activo" to false,
                    "fechaCreacion" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
        }

        if (validatedFromServer) {
            securityGuard.recordServerVerification()
        }

        return WorkspaceResolution(
            usuario = Usuario(user.uid, email, nombre, UserRole.VENDEDOR, false, null, null, user.photoUrl?.toString()),
            negocio = null,
            pendingActivation = true,
            deviceLimitReached = false,
            validatedFromServer = validatedFromServer
        )
    }
}
