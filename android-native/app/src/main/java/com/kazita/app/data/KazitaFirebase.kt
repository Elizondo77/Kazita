package com.kazita.app.data

import android.content.Context
import android.util.Log
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.PersistentCacheSettings
import kotlinx.coroutines.tasks.await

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
            if (FirebaseApp.getApps(context).isEmpty()) {
                val options = FirebaseOptions.Builder()
                    .setProjectId(PROJECT_ID)
                    .setApplicationId(APP_ID)
                    .setApiKey(API_KEY)
                    .setStorageBucket(STORAGE_BUCKET)
                    .setGcmSenderId(SENDER_ID)
                    .build()
                FirebaseApp.initializeApp(context.applicationContext, options)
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

    suspend fun signInWithGoogle(activityContext: Context): FirebaseUser {
        val credentialManager = CredentialManager.create(activityContext)
        val googleIdOption = GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(false)
            .setServerClientId(GOOGLE_WEB_CLIENT_ID)
            .setAutoSelectEnabled(false)
            .build()

        val request = GetCredentialRequest.Builder()
            .addCredentialOption(googleIdOption)
            .build()

        val response = credentialManager.getCredential(
            request = request,
            context = activityContext
        )

        val cred = response.credential
        if (cred is CustomCredential && cred.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            val googleCred = GoogleIdTokenCredential.createFrom(cred.data)
            val firebaseCred = GoogleAuthProvider.getCredential(googleCred.idToken, null)
            val authResult = auth().signInWithCredential(firebaseCred).await()
            return authResult.user ?: throw IllegalStateException("No se recibió usuario de Google.")
        }
        throw IllegalStateException("Tipo de credencial Google no soportado.")
    }

    fun signOut() {
        auth().signOut()
    }
}
