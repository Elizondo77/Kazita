package com.kazita.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountCircle
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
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
import com.google.firebase.auth.GoogleAuthProvider
import com.kazita.app.data.KazitaFirebase
import com.kazita.app.messaging.KazitaMessagingService
import com.kazita.app.model.KAZITA_APP_VERSION
import com.kazita.app.model.KazitaDemoRole
import com.kazita.app.model.KazitaTab
import com.kazita.app.theme.CoralVibrant
import com.kazita.app.theme.EmeraldDeep
import com.kazita.app.theme.KazitaTheme
import com.kazita.app.theme.SlateSecondary
import com.kazita.app.ui.components.KazitaBrandLogoImage
import com.kazita.app.ui.screens.KazitaMainApp
import com.kazita.app.viewmodel.KazitaViewModel
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

class MainActivity : ComponentActivity() {

    private lateinit var auth: FirebaseAuth
    private lateinit var credentialManager: CredentialManager
    private var pendingEncargoNotification by mutableStateOf(false)

    private val requestNotificationsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (!granted) {
            Log.i(TAG, "Permiso POST_NOTIFICATIONS no otorgado por el usuario.")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        KazitaFirebase.ensureInitialized(applicationContext)
        KazitaMessagingService.ensureChannel(applicationContext)
        requestPushPermissionIfNeeded()
        checkNotificationIntent(intent)

        auth = FirebaseAuth.getInstance()
        credentialManager = CredentialManager.create(this)

        setContent {
            val vm: KazitaViewModel = viewModel()
            val state by vm.uiState.collectAsState()

            LaunchedEffect(pendingEncargoNotification, state.firebaseUser, state.demoMode) {
                if (pendingEncargoNotification && (state.firebaseUser != null || state.demoMode)) {
                    vm.setTab(KazitaTab.ENCARGOS)
                    pendingEncargoNotification = false
                }
            }

            KazitaTheme(darkTheme = state.darkTheme) {
                if (state.authReady && state.firebaseUser == null && !state.demoMode) {
                    KazitaLoginScreen(
                        authBusy = state.authBusy,
                        authError = state.authError,
                        onGoogleSignIn = { signInWithGoogle(vm) },
                        onEnterDemoRole = { role -> vm.enterDemoRole(role) }
                    )
                } else {
                    KazitaMainApp(
                        vm = vm,
                        state = state,
                        onGoogleSignInClick = { signInWithGoogle(vm) },
                        onSignOutClick = { signOutWithGoogle(vm) }
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        checkNotificationIntent(intent)
    }

    private fun checkNotificationIntent(intent: Intent?) {
        val encargoId = intent?.getStringExtra("encargoId")
        val tipo = intent?.getStringExtra("tipo")
        if (!encargoId.isNullOrBlank() || tipo == "nuevo_encargo") {
            pendingEncargoNotification = true
        }
    }

    private fun requestPushPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                requestNotificationsLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    private fun signInWithGoogle(vm: KazitaViewModel) {
        vm.setAuthBusy(true)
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
            } catch (_: GetCredentialCancellationException) {
                vm.setAuthError(null)
            } catch (e: NoCredentialException) {
                vm.setAuthError(KazitaFirebase.friendlyGoogleAuthError(e))
            } catch (e: GetCredentialException) {
                Log.w(TAG, "Credential Manager error", e)
                vm.setAuthError(KazitaFirebase.friendlyGoogleAuthError(e))
            } catch (e: Exception) {
                Log.e(TAG, "Unexpected Google Sign-In error", e)
                vm.setAuthError(KazitaFirebase.friendlyGoogleAuthError(e))
            }
        }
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
            vm.setAuthError("Tipo de credencial de Google no compatible.")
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
            vm.setAuthError(KazitaFirebase.friendlyGoogleAuthError(e))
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

@Composable
fun KazitaLoginScreen(
    authBusy: Boolean,
    authError: String?,
    onGoogleSignIn: () -> Unit,
    onEnterDemoRole: (KazitaDemoRole) -> Unit
) {
    val context = LocalContext.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(EmeraldDeep)
            .systemBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(Modifier.height(16.dp))
        KazitaBrandLogoImage(width = 164.dp, height = 118.dp)
        Spacer(Modifier.height(12.dp))
        Text(
            text = "Gestión de stock, ventas en equipo, catálogo y encargos",
            color = Color.White.copy(alpha = 0.88f),
            fontSize = 13.sp,
            textAlign = TextAlign.Center
        )
        Spacer(Modifier.height(22.dp))

        Card(
            shape = RoundedCornerShape(28.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(22.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Text(
                    text = "Iniciar sesión en tu comercio",
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp,
                    color = Color(0xFF0F172A)
                )
                Text(
                    text = "Conecta tu cuenta Google habilitada para acceder al inventario, ventas y señas sincronizadas.",
                    fontSize = 13.sp,
                    color = SlateSecondary
                )

                if (!authError.isNullOrBlank()) {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = Color(0xFFFEF2F2)),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Text(
                            text = authError,
                            color = Color(0xFFB91C1C),
                            fontSize = 12.sp,
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                }

                Button(
                    onClick = onGoogleSignIn,
                    enabled = !authBusy,
                    colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp)
                ) {
                    if (authBusy) {
                        CircularProgressIndicator(
                            color = Color.White,
                            strokeWidth = 2.dp,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text("Conectando con Google...", fontWeight = FontWeight.Bold)
                    } else {
                        Icon(Icons.Rounded.AccountCircle, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text("Iniciar sesión con Google", fontWeight = FontWeight.Bold)
                    }
                }

                HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))

                Text(
                    text = "Explorar demostración sin cuenta",
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 12.sp,
                    color = SlateSecondary
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedButton(
                        onClick = { onEnterDemoRole(KazitaDemoRole.ADMIN) },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Dueño", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    }
                    OutlinedButton(
                        onClick = { onEnterDemoRole(KazitaDemoRole.VENDEDOR) },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Vendedor", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        Spacer(Modifier.height(16.dp))
        Text(
            text = "Kazita Android v$KAZITA_APP_VERSION · ${context.packageName}",
            color = Color.White.copy(alpha = 0.65f),
            fontSize = 11.sp
        )
        Spacer(Modifier.height(16.dp))
    }
}
