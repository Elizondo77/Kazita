package com.kazita.app

import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthWebException
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.OAuthProvider
import com.kazita.app.data.KazitaFirebase
import com.kazita.app.theme.KazitaTheme
import com.kazita.app.ui.screens.AuthGateScreen
import com.kazita.app.ui.screens.KazitaMainApp
import com.kazita.app.viewmodel.KazitaViewModel
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

class MainActivity : ComponentActivity() {

    private lateinit var auth: FirebaseAuth
    private lateinit var credentialManager: CredentialManager

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        KazitaFirebase.ensureInitialized(applicationContext)

        auth = FirebaseAuth.getInstance()
        credentialManager = CredentialManager.create(this)

        setContent {
            val vm: KazitaViewModel = viewModel()
            val state by vm.uiState.collectAsState()

            LaunchedEffect(Unit) {
                resumePendingBrowserAuth(vm)
            }

            KazitaTheme(darkTheme = state.darkTheme) {
                if (state.authReady && state.firebaseUser == null && !state.demoMode) {
                    AuthGateScreen(
                        authBusy = state.authBusy,
                        authStatusNote = state.authStatusNote,
                        authError = state.authError,
                        detectedSha1 = state.detectedSha1,
                        onGoogleSignIn = { signInWithGoogle(vm) },
                        onGoogleBrowserSignIn = { signInWithGoogleBrowserFallback(vm) },
                        onEnterDemoRole = { role -> vm.enterDemoRole(role) }
                    )
                } else {
                    KazitaMainApp(
                        vm = vm,
                        state = state,
                        onGoogleSignInClick = { signInWithGoogle(vm) },
                        onGoogleBrowserSignInClick = { signInWithGoogleBrowserFallback(vm) },
                        onSignOutClick = { signOutWithGoogle(vm) }
                    )
                }
            }
        }
    }

    private suspend fun resumePendingBrowserAuth(vm: KazitaViewModel) {
        val pendingTask = auth.pendingAuthResult ?: return
        vm.setAuthBusy(true, "Completando sesión con Google...")
        try {
            val authResult = pendingTask.await()
            val user = authResult?.user
            if (user != null) {
                vm.onFirebaseUserSignedIn(user)
            } else {
                vm.setAuthError(null)
            }
        } catch (e: Exception) {
            handleBrowserAuthException(e, vm)
        }
    }

    private fun signInWithGoogle(vm: KazitaViewModel) {
        vm.setAuthBusy(true, "Abriendo selector de Google...")
        val webClientId = getString(R.string.default_web_client_id)

        val googleIdOption = GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(false)
            .setServerClientId(webClientId)
            .setAutoSelectEnabled(false)
            .build()

        val request = GetCredentialRequest.Builder()
            .addCredentialOption(googleIdOption)
            .build()

        lifecycleScope.launch {
            val startMs = SystemClock.elapsedRealtime()
            try {
                val result = try {
                    credentialManager.getCredential(
                        request = request,
                        context = this@MainActivity
                    )
                } catch (_: NoCredentialException) {
                    val signInButtonOption = GetSignInWithGoogleOption.Builder(webClientId).build()
                    val fallbackRequest = GetCredentialRequest.Builder()
                        .addCredentialOption(signInButtonOption)
                        .build()
                    credentialManager.getCredential(
                        request = fallbackRequest,
                        context = this@MainActivity
                    )
                }
                handleSignInResult(result, vm)
            } catch (e: GetCredentialCancellationException) {
                val elapsed = SystemClock.elapsedRealtime() - startMs
                Log.w(TAG, "Credential selector canceled after ${elapsed}ms: ${e.message}")
                if (elapsed < 1500L) {
                    // Play Services suele abortar silenciosamente antes de mostrar UI cuando falta SHA-1 o cuenta lista.
                    signInWithGoogleBrowserFallback(vm)
                } else {
                    vm.setAuthError(null)
                }
            } catch (e: NoCredentialException) {
                Log.w(TAG, "No native credential available; falling back to browser", e)
                signInWithGoogleBrowserFallback(vm)
            } catch (e: GetCredentialException) {
                Log.w(TAG, "Credential Manager error; falling back to browser", e)
                signInWithGoogleBrowserFallback(vm)
            } catch (e: Exception) {
                Log.e(TAG, "Unexpected native Google Sign-In error; falling back to browser", e)
                signInWithGoogleBrowserFallback(vm)
            }
        }
    }

    private fun signInWithGoogleBrowserFallback(vm: KazitaViewModel) {
        vm.setAuthBusy(true, "Abriendo inicio con Google en navegador seguro...")
        lifecycleScope.launch {
            try {
                val provider = OAuthProvider.newBuilder("google.com")
                    .addCustomParameter("prompt", "select_account")
                    .build()

                val pending = auth.pendingAuthResult
                val authResult = if (pending != null) {
                    pending.await()
                } else {
                    auth.startActivityForSignInWithProvider(this@MainActivity, provider).await()
                }

                val user = authResult?.user
                if (user != null) {
                    vm.onFirebaseUserSignedIn(user)
                } else {
                    vm.setAuthError("Firebase no devolvió el usuario autenticado.", null)
                }
            } catch (e: Exception) {
                handleBrowserAuthException(e, vm)
            }
        }
    }

    private fun handleBrowserAuthException(e: Exception, vm: KazitaViewModel) {
        val webCanceled = (e as? FirebaseAuthWebException)?.errorCode == "ERROR_WEB_CONTEXT_CANCELED" ||
            e.message?.contains("canceled by the user", ignoreCase = true) == true
        if (webCanceled) {
            vm.setAuthError(null)
            return
        }
        Log.e(TAG, "Browser Google OAuth failed", e)
        val sha1 = KazitaFirebase.getAppSigningFingerprints(applicationContext)?.first
        vm.setAuthError(
            KazitaFirebase.friendlyGoogleAuthError(e, applicationContext),
            sha1
        )
    }

    private suspend fun handleSignInResult(
        result: GetCredentialResponse,
        vm: KazitaViewModel
    ) {
        val credential = result.credential
        if (credential is CustomCredential &&
            credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
        ) {
            try {
                val googleIdTokenCredential = GoogleIdTokenCredential.createFrom(credential.data)
                firebaseAuthWithGoogle(googleIdTokenCredential.idToken, vm)
            } catch (e: GoogleIdTokenParsingException) {
                Log.e(TAG, "Invalid Google ID Token", e)
                vm.setAuthError("Token de Google inválido. Intenta nuevamente.")
            }
        } else {
            signInWithGoogleBrowserFallback(vm)
        }
    }

    private suspend fun firebaseAuthWithGoogle(idToken: String, vm: KazitaViewModel) {
        try {
            val firebaseCredential = GoogleAuthProvider.getCredential(idToken, null)
            val authResult = auth.signInWithCredential(firebaseCredential).await()
            val user = authResult.user
            if (user != null) {
                vm.onFirebaseUserSignedIn(user)
            } else {
                vm.setAuthError("Firebase no devolvió el usuario autenticado.")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Firebase signInWithCredential failed", e)
            val sha1 = KazitaFirebase.getAppSigningFingerprints(applicationContext)?.first
            vm.setAuthError(KazitaFirebase.friendlyGoogleAuthError(e, applicationContext), sha1)
        }
    }

    private fun signOutWithGoogle(vm: KazitaViewModel) {
        auth.signOut()
        vm.clearSessionAfterSignOut()
        lifecycleScope.launch {
            try {
                credentialManager.clearCredentialState(ClearCredentialStateRequest())
            } catch (e: Exception) {
                Log.w(TAG, "Failed to clear credential state: ${e.message}")
            }
        }
    }

    companion object {
        private const val TAG = "KazitaMainActivity"
    }
}
