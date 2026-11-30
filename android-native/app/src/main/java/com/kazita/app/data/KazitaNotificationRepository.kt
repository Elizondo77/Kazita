package com.kazita.app.data

import android.content.Context
import android.util.Log
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import com.google.firebase.messaging.FirebaseMessaging
import com.kazita.app.messaging.KazitaMessagingService
import com.kazita.app.model.Encargo
import com.kazita.app.model.NotificacionEncargo
import com.kazita.app.model.UserRole
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class EnvioNotificacionResult(
    val notifId: String,
    val canalEnvio: String,
    val tokensDestinoCount: Int,
    val cloudFunctionInvoked: Boolean
)

class KazitaNotificationRepository(private val context: Context) {

    private val prefs = context.getSharedPreferences(KazitaMessagingService.PREFS_NAME, Context.MODE_PRIVATE)

    private fun sanitizeId(raw: String, maxLen: Int = 128): String {
        val clean = raw.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(maxLen)
        return clean.ifBlank { "id_${System.currentTimeMillis().toString(36)}" }
    }

    fun getCachedToken(): String? = prefs.getString(KazitaMessagingService.KEY_FCM_TOKEN, null)

    suspend fun registrarTokenFcm(
        uid: String,
        email: String,
        rol: UserRole,
        negocioId: String?,
        vendedorId: String?
    ): String? {
        KazitaFirebase.ensureInitialized(context)
        val token = runCatching { FirebaseMessaging.getInstance().token.await() }
            .getOrNull()
            ?.takeIf { it.length >= 10 }
            ?: getCachedToken()?.takeIf { it.length >= 10 }
            ?: "android_local_${sanitizeId(uid, 64)}_${System.currentTimeMillis().toString(36)}"

        prefs.edit().putString(KazitaMessagingService.KEY_FCM_TOKEN, token).apply()

        val currentUid = KazitaFirebase.auth().currentUser?.uid
        if (currentUid == uid) {
            val tokenDocId = sanitizeId("${uid}_android", 160)
            val payload = hashMapOf<String, Any>(
                "id" to tokenDocId,
                "uid" to sanitizeId(uid, 128),
                "email" to email.trim().lowercase().take(200),
                "rol" to rol.raw,
                "token" to token.take(512),
                "plataforma" to "android",
                "updatedAtMs" to System.currentTimeMillis()
            )
            if (!negocioId.isNullOrBlank()) {
                payload["negocioId"] = sanitizeId(negocioId, 128)
            }
            if (!vendedorId.isNullOrBlank()) {
                payload["vendedorId"] = sanitizeId(vendedorId, 128)
            }
            runCatching {
                KazitaFirebase.db()
                    .collection("fcm_tokens")
                    .document(tokenDocId)
                    .set(payload, SetOptions.merge())
                    .await()
            }.onFailure { err ->
                Log.w("KazitaNotificationRepo", "No se pudo guardar token FCM: ${err.message}")
            }
        }
        return token
    }

    /**
     * Función utilitaria `enviarNotificacionEncargo`:
     * Invoca la Cloud Function HTTPS si está configurada o ejecuta la lógica equivalente
     * en el cliente resolviendo los tokens FCM del Dueño y del Vendedor específico y
     * publicando el aviso en `/notificaciones_encargo` + notificación local de sistema.
     */
    suspend fun enviarNotificacionEncargo(
        encargo: Encargo,
        negocioId: String?,
        duenoEmail: String?,
        vendedorEmail: String?,
        storeName: String?,
        cloudFunctionUrl: String? = null
    ): EnvioNotificacionResult {
        val targetNegocioId = negocioId?.takeIf { it.isNotBlank() } ?: encargo.negocioId
        val notifId = sanitizeId("notif_${encargo.id}", 128)
        val storeSuffix = if (!storeName.isNullOrBlank()) " ($storeName)" else ""
        val titulo = "Nuevo encargo$storeSuffix: ${encargo.cantidad}x ${encargo.productoNombre}".take(140)
        val cuerpo = "Cliente ${encargo.clienteNombre} (${encargo.clienteTelefono}) · Vendedor: ${encargo.vendedorNombre}".take(500)

        if (!cloudFunctionUrl.isNullOrBlank()) {
            val remoteResult = invokeCloudFunction(
                url = cloudFunctionUrl.trim(),
                encargo = encargo,
                negocioId = targetNegocioId,
                duenoEmail = duenoEmail,
                vendedorEmail = vendedorEmail,
                notifId = notifId
            )
            if (remoteResult != null) return remoteResult
        }

        val duenoNorm = duenoEmail?.trim()?.lowercase().orEmpty()
        val vendNorm = vendedorEmail?.trim()?.lowercase().orEmpty()
        var tokensDestinoCount = 0

        val currentUser = runCatching { KazitaFirebase.auth().currentUser }.getOrNull()
        if (currentUser != null && !targetNegocioId.isNullOrBlank()) {
            runCatching {
                val snap = KazitaFirebase.db()
                    .collection("fcm_tokens")
                    .whereEqualTo("negocioId", targetNegocioId)
                    .get()
                    .await()
                val matchedTokens = mutableSetOf<String>()
                for (doc in snap.documents) {
                    val rol = doc.getString("rol").orEmpty()
                    val docEmail = doc.getString("email").orEmpty().lowercase()
                    val docUid = doc.getString("uid").orEmpty()
                    val docVendId = doc.getString("vendedorId").orEmpty()
                    val token = doc.getString("token").orEmpty()

                    val isOwner = rol == "admin" || (duenoNorm.isNotBlank() && docEmail == duenoNorm)
                    val isSeller = docVendId == encargo.vendedorId ||
                        docUid == encargo.vendedorId ||
                        (vendNorm.isNotBlank() && docEmail == vendNorm)

                    if ((isOwner || isSeller) && token.isNotBlank()) {
                        matchedTokens.add(token)
                    }
                }
                tokensDestinoCount = matchedTokens.size
            }
        }

        val payload = hashMapOf<String, Any>(
            "id" to notifId,
            "encargoId" to sanitizeId(encargo.id, 128),
            "productoId" to sanitizeId(encargo.productoId, 128),
            "productoNombre" to encargo.productoNombre.take(120),
            "cantidad" to encargo.cantidad.coerceIn(1, 100),
            "totalEncargo" to encargo.totalEncargo,
            "clienteNombre" to encargo.clienteNombre.take(120),
            "clienteTelefono" to encargo.clienteTelefono.take(30),
            "vendedorId" to sanitizeId(encargo.vendedorId, 128),
            "vendedorNombre" to encargo.vendedorNombre.take(120),
            "titulo" to titulo,
            "cuerpo" to cuerpo,
            "origen" to if (encargo.origen == "catalogo") "catalogo" else "manual",
            "canalEnvio" to "cliente_fcm_firestore",
            "tokensDestinoCount" to tokensDestinoCount,
            "leida" to false,
            "createdAtMs" to System.currentTimeMillis()
        )
        if (!targetNegocioId.isNullOrBlank()) payload["negocioId"] = sanitizeId(targetNegocioId, 128)
        if (!encargo.clienteId.isNullOrBlank()) payload["clienteId"] = sanitizeId(encargo.clienteId, 128)
        if (vendNorm.isNotBlank()) payload["vendedorEmail"] = vendNorm.take(200)
        if (duenoNorm.isNotBlank()) payload["duenoEmail"] = duenoNorm.take(200)

        if (currentUser != null) {
            runCatching {
                KazitaFirebase.db()
                    .collection("notificaciones_encargo")
                    .document(notifId)
                    .set(payload)
                    .await()
            }
        }

        KazitaMessagingService.showLocalEncargoNotification(
            context = context,
            title = titulo,
            body = cuerpo,
            encargoId = encargo.id
        )

        return EnvioNotificacionResult(
            notifId = notifId,
            canalEnvio = "cliente_fcm_firestore",
            tokensDestinoCount = tokensDestinoCount,
            cloudFunctionInvoked = false
        )
    }

    private suspend fun invokeCloudFunction(
        url: String,
        encargo: Encargo,
        negocioId: String?,
        duenoEmail: String?,
        vendedorEmail: String?,
        notifId: String
    ): EnvioNotificacionResult? = withContext(Dispatchers.IO) {
        runCatching {
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 8_000
                readTimeout = 8_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }
            val body = JSONObject().apply {
                put("encargoId", encargo.id)
                if (!negocioId.isNullOrBlank()) put("negocioId", negocioId)
                put("productoId", encargo.productoId)
                put("productoNombre", encargo.productoNombre)
                put("cantidad", encargo.cantidad)
                put("totalEncargo", encargo.totalEncargo)
                if (!encargo.clienteId.isNullOrBlank()) put("clienteId", encargo.clienteId)
                put("clienteNombre", encargo.clienteNombre)
                put("clienteTelefono", encargo.clienteTelefono)
                put("vendedorId", encargo.vendedorId)
                put("vendedorNombre", encargo.vendedorNombre)
                if (!vendedorEmail.isNullOrBlank()) put("vendedorEmail", vendedorEmail)
                if (!duenoEmail.isNullOrBlank()) put("duenoEmail", duenoEmail)
                put("origen", encargo.origen)
                put("notifId", notifId)
            }
            OutputStreamWriter(conn.outputStream).use { it.write(body.toString()) }
            val status = conn.responseCode
            if (status in 200..299) {
                val raw = conn.inputStream.bufferedReader().readText()
                val json = runCatching { JSONObject(raw) }.getOrNull()
                EnvioNotificacionResult(
                    notifId = json?.optString("notifId").takeUnless { it.isNullOrBlank() } ?: notifId,
                    canalEnvio = "cloud_function_fcm",
                    tokensDestinoCount = json?.optInt("tokensTargeted", 0) ?: 0,
                    cloudFunctionInvoked = true
                )
            } else null
        }.getOrNull()
    }

    fun observeNotificacionesEncargo(
        negocioId: String,
        isOwner: Boolean,
        userUid: String,
        userEmail: String
    ): Flow<NotificacionEncargo> = callbackFlow {
        val emailNorm = userEmail.trim().lowercase()
        val seenIds = mutableSetOf<String>()
        var initialized = false

        val reg = KazitaFirebase.db()
            .collection("notificaciones_encargo")
            .whereEqualTo("negocioId", negocioId)
            .orderBy("createdAtMs", Query.Direction.DESCENDING)
            .limit(15)
            .addSnapshotListener { snap, err ->
                if (err != null || snap == null) return@addSnapshotListener
                if (!initialized) {
                    snap.documents.forEach { seenIds.add(it.id) }
                    initialized = true
                    return@addSnapshotListener
                }
                for (docChange in snap.documentChanges) {
                    if (docChange.type != com.google.firebase.firestore.DocumentChange.Type.ADDED) continue
                    val notif = docChange.document.toObject(NotificacionEncargo::class.java)
                    if (seenIds.contains(notif.id) || notif.leida) continue
                    seenIds.add(notif.id)

                    val isTargetSeller = notif.vendedorId == userUid ||
                        (!notif.vendedorEmail.isNullOrBlank() && notif.vendedorEmail.equals(emailNorm, ignoreCase = true))
                    if (isOwner || isTargetSeller) {
                        trySend(notif)
                    }
                }
            }
        awaitClose { reg.remove() }
    }

    suspend fun marcarNotificacionLeida(notifId: String) {
        if (KazitaFirebase.auth().currentUser == null) return
        runCatching {
            KazitaFirebase.db()
                .collection("notificaciones_encargo")
                .document(notifId)
                .update("leida", true)
                .await()
        }
    }
}
