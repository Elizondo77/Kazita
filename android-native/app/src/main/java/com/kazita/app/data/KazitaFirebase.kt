package com.kazita.app.data

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialCustomException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.PersistentCacheSettings
import kotlinx.coroutines.tasks.await
import java.security.MessageDigest

object KazitaFirebase {
    const val PROJECT_ID = "groovy-griffin-dw2pc"
    const val APP_ID = "1:654139468201:web:27ca992b83a3573650fcb8"
    const val API_KEY = "AIzaSyDWwrWGw61bTBzZEfc0bPS1kKEL9UBQlec"
    const val STORAGE_BUCKET = "groovy-griffin-dw2pc.firebasestorage.app"
    const val SENDER_ID = "654139468201"
    const val FIRESTORE_DATABASE_ID = "ai-studio-b51a5e9c-097f-45db-80cd-4f9058900593"
    const val GOOGLE_WEB_CLIENT_ID = "654139468201-e0nvpqcqi4q0lcp2ti2evhqcgc1dm52i.apps.googleusercontent.com"

    val SUPER_USUARIO_EMAILS = setOf(
        "leonelizondo16@gmail.com",
        "elizondoleon7@gmail.com"
    )

    fun isSuperUsuarioEmail(email: String?): Boolean {
        val clean = email?.trim()?.lowercase() ?: return false
        return clean in SUPER_USUARIO_EMAILS
    }

    @Volatile
    private var initialized = false

    fun ensureInitialized(context: Context) {
        if (initialized) return
        synchronized(this) {
            if (initialized) return
            val appCtx = context.applicationContext
            if (FirebaseApp.getApps(appCtx).isEmpty()) {
                val androidAppIdRes = appCtx.resources.getIdentifier(
                    "google_app_id",
                    "string",
                    appCtx.packageName
                )
                val androidAppId = if (androidAppIdRes != 0) {
                    appCtx.getString(androidAppIdRes).trim()
                } else {
                    ""
                }

                val defaultInitialized = if (androidAppId.isNotEmpty()) {
                    FirebaseApp.initializeApp(appCtx) != null
                } else {
                    false
                }

                if (!defaultInitialized) {
                    val options = FirebaseOptions.Builder()
                        .setProjectId(PROJECT_ID)
                        .setApplicationId(androidAppId.ifEmpty { APP_ID })
                        .setApiKey(API_KEY)
                        .setStorageBucket(STORAGE_BUCKET)
                        .setGcmSenderId(SENDER_ID)
                        .build()
                    FirebaseApp.initializeApp(appCtx, options)
                }
            }
            try {
                val fs = db()
                val settings = FirebaseFirestoreSettings.Builder()
                    .setLocalCacheSettings(PersistentCacheSettings.newBuilder().build())
                    .build()
                fs.firestoreSettings = settings
            } catch (e: Exception) {
                Log.w("KazitaFirebase", "Firestore cache config skipped: ${e.message}")
            }
            initialized = true
        }
    }

    fun auth(): FirebaseAuth = FirebaseAuth.getInstance()

    fun db(): FirebaseFirestore =
        FirebaseFirestore.getInstance(FirebaseApp.getInstance(), FIRESTORE_DATABASE_ID)

    @Suppress("DEPRECATION")
    fun getAppSigningFingerprints(context: Context): Pair<String, String>? {
        return try {
            val pm = context.packageManager
            val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val pkgInfo = pm.getPackageInfo(
                    context.packageName,
                    PackageManager.GET_SIGNING_CERTIFICATES
                )
                val signingInfo = pkgInfo.signingInfo ?: return null
                if (signingInfo.hasMultipleSigners()) {
                    signingInfo.apkContentsSigners
                } else {
                    signingInfo.signingCertificateHistory
                }
            } else {
                val pkgInfo = pm.getPackageInfo(
                    context.packageName,
                    PackageManager.GET_SIGNATURES
                )
                pkgInfo.signatures
            }
            val certBytes = signatures?.firstOrNull()?.toByteArray() ?: return null
            val sha1 = digestHex(certBytes, "SHA-1")
            val sha256 = digestHex(certBytes, "SHA-256")
            sha1 to sha256
        } catch (e: Exception) {
            Log.w("KazitaFirebase", "Could not read APK signing fingerprint: ${e.message}")
            null
        }
    }

    private fun digestHex(bytes: ByteArray, algorithm: String): String {
        val digest = MessageDigest.getInstance(algorithm).digest(bytes)
        return digest.joinToString(":") { "%02X".format(it) }
    }

    fun isSignatureOrConfigError(error: Throwable): Boolean {
        val raw = error.message.orEmpty()
        val lower = raw.lowercase()
        return lower.contains("developer_error") ||
            lower.contains("10:") ||
            lower.contains("28444") ||
            lower.contains("16:") ||
            lower.contains("certificate hash") ||
            lower.contains("not authorized to use firebase authentication") ||
            lower.contains("app-not-authorized") ||
            error is GetCredentialProviderConfigurationException ||
            error is GetCredentialCustomException
    }

    suspend fun signInWithGoogle(activityContext: Context): FirebaseUser {
        val credentialManager = CredentialManager.create(activityContext)
        val googleIdOption = GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(false)
            .setServerClientId(GOOGLE_WEB_CLIENT_ID)
            .setAutoSelectEnabled(false)
            .build()

        val primaryRequest = GetCredentialRequest.Builder()
            .addCredentialOption(googleIdOption)
            .build()

        val response = try {
            credentialManager.getCredential(
                request = primaryRequest,
                context = activityContext
            )
        } catch (_: NoCredentialException) {
            val fallbackOption = GetSignInWithGoogleOption.Builder(GOOGLE_WEB_CLIENT_ID).build()
            val fallbackRequest = GetCredentialRequest.Builder()
                .addCredentialOption(fallbackOption)
                .build()
            credentialManager.getCredential(
                request = fallbackRequest,
                context = activityContext
            )
        }

        val cred = response.credential
        if (cred is CustomCredential && cred.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            val googleCred = GoogleIdTokenCredential.createFrom(cred.data)
            val firebaseCred = GoogleAuthProvider.getCredential(googleCred.idToken, null)
            val authResult = auth().signInWithCredential(firebaseCred).await()
            return authResult.user ?: throw IllegalStateException("No se recibió usuario de Google.")
        }
        throw IllegalStateException("Tipo de credencial Google no soportado.")
    }

    fun friendlyGoogleAuthError(error: Throwable, context: Context? = null): String {
        val raw = error.message.orEmpty()
        val lower = raw.lowercase()
        val fingerprints = context?.let { getAppSigningFingerprints(it) }
        val shaHint = fingerprints?.let { (sha1, _) ->
            " Registra el paquete ${context.packageName} y este SHA-1 en Firebase Console -> Configuración del proyecto -> Tus apps Android: $sha1"
        } ?: " Registra el paquete com.kazita.app y la huella SHA-1 de esta compilación en Firebase Console -> Configuración del proyecto."

        return when {
            error is GetCredentialCancellationException ->
                "El selector de cuentas de Google en el dispositivo no pudo abrirse o fue cerrado.$shaHint"
            error is NoCredentialException ->
                "No se encontró una cuenta Google lista en el selector del sistema. Prueba abrir en navegador seguro o verifica que tengas una cuenta Google activa en Ajustes del teléfono."
            isSignatureOrConfigError(error) ->
                "Falta autorizar la firma de este APK en Firebase / Google Cloud.$shaHint"
            lower.contains("web_context_canceled") || lower.contains("canceled by the user") ->
                ""
            lower.contains("network") || lower.contains("unavailable") || lower.contains("timeout") ->
                "No se pudo conectar con Google/Firebase por falta de conexión o red inestable."
            error is FirebaseFirestoreException && error.code == FirebaseFirestoreException.Code.PERMISSION_DENIED ->
                "No se pudo validar tu perfil en la base de datos por permisos de seguridad. Verifica que tu correo esté habilitado como Dueño o Miembro del Equipo."
            lower.contains("permission_denied") || lower.contains("missing or insufficient permissions") ->
                "No se pudo validar tu perfil en Firestore. Verifica que tu correo esté habilitado o que las reglas estén actualizadas."
            error is FirebaseAuthException && error.errorCode == "ERROR_OPERATION_NOT_ALLOWED" ->
                "El inicio de sesión con Google está deshabilitado en Firebase Authentication."
            error is GetCredentialException ->
                error.errorMessage?.toString()?.takeIf { it.isNotBlank() }
                    ?: "No se pudo completar el selector de cuentas Google.$shaHint"
            else -> raw.ifBlank { "No se pudo iniciar sesión con Google." }
        }
    }

    fun signOut() {
        auth().signOut()
    }
}
