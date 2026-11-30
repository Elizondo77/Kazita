package com.kazita.app.messaging

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.kazita.app.MainActivity
import com.kazita.app.R
import com.kazita.app.data.KazitaFirebase
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

class KazitaMessagingService : FirebaseMessagingService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putString(KEY_FCM_TOKEN, token).apply()

        val currentUser = runCatching {
            KazitaFirebase.ensureInitialized(applicationContext)
            KazitaFirebase.auth().currentUser
        }.getOrNull()

        if (currentUser != null && token.length >= 10) {
            serviceScope.launch {
                runCatching {
                    val db = KazitaFirebase.db()
                    val tokenDocId = "${currentUser.uid}_android"
                        .replace(Regex("[^a-zA-Z0-9_-]"), "_")
                        .take(160)
                    val email = (currentUser.email ?: "sin-correo@local.app").trim().lowercase().take(200)
                    val tokenRef = db.collection("fcm_tokens").document(tokenDocId)
                    val existingToken = tokenRef.get().await()

                    if (existingToken.exists()) {
                        tokenRef.update(
                            mapOf(
                                "token" to token.take(512),
                                "email" to email,
                                "plataforma" to "android",
                                "updatedAtMs" to System.currentTimeMillis()
                            )
                        ).await()
                    } else {
                        val userSnap = db.collection("usuarios").document(currentUser.uid).get().await()
                        val rol = userSnap.getString("rol") ?: "vendedor"
                        val negocioId = userSnap.getString("negocioId")
                        val payload = hashMapOf<String, Any>(
                            "id" to tokenDocId,
                            "uid" to currentUser.uid.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(128),
                            "email" to email,
                            "rol" to rol,
                            "token" to token.take(512),
                            "plataforma" to "android",
                            "updatedAtMs" to System.currentTimeMillis()
                        )
                        if (!negocioId.isNullOrBlank()) {
                            payload["negocioId"] = negocioId
                        }
                        tokenRef.set(payload).await()
                    }
                }.onFailure { err ->
                    Log.w(TAG, "No se pudo actualizar el token FCM en Firestore: ${err.message}")
                }
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val data = message.data
        val title = message.notification?.title
            ?: data["titulo"]
            ?: "Nuevo encargo en Kazita"
        val body = message.notification?.body
            ?: data["cuerpo"]
            ?: buildString {
                val cliente = data["clienteNombre"] ?: "Cliente"
                val prod = data["productoNombre"] ?: "Producto"
                val vendedor = data["vendedorNombre"] ?: ""
                append("$cliente encargó $prod")
                if (vendedor.isNotBlank()) append(" · Vendedor: $vendedor")
            }
        val encargoId = data["encargoId"]
        showLocalEncargoNotification(applicationContext, title, body, encargoId)
    }

    companion object {
        private const val TAG = "KazitaMessagingService"
        const val CHANNEL_ID = "kazita_encargos_channel"
        const val PREFS_NAME = "kazita_fcm_prefs"
        const val KEY_FCM_TOKEN = "fcm_token"

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
                val existing = manager.getNotificationChannel(CHANNEL_ID)
                if (existing == null) {
                    val channel = NotificationChannel(
                        CHANNEL_ID,
                        "Avisos de Encargos Kazita",
                        NotificationManager.IMPORTANCE_HIGH
                    ).apply {
                        description = "Alertas en tiempo real al dueño y vendedor cuando entra un nuevo encargo."
                        enableVibration(true)
                    }
                    manager.createNotificationChannel(channel)
                }
            }
        }

        fun hasNotificationPermission(context: Context): Boolean {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
            } else {
                true
            }
        }

        fun showLocalEncargoNotification(
            context: Context,
            title: String,
            body: String,
            encargoId: String? = null
        ) {
            ensureChannel(context)
            if (!hasNotificationPermission(context)) return

            val launchIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                if (!encargoId.isNullOrBlank()) {
                    putExtra("encargoId", encargoId)
                }
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                (encargoId ?: title).hashCode(),
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val notification = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_kazita_notification)
                .setColor(0xFF064E3B.toInt())
                .setContentTitle(title.take(140))
                .setContentText(body.take(500))
                .setStyle(NotificationCompat.BigTextStyle().bigText(body.take(500)))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build()

            runCatching {
                NotificationManagerCompat.from(context)
                    .notify((encargoId ?: "${System.currentTimeMillis()}").hashCode(), notification)
            }.onFailure { err ->
                Log.w(TAG, "No se pudo mostrar notificación local: ${err.message}")
            }
        }
    }
}
