package com.kazita.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kazita.app.model.KAZITA_APP_VERSION
import com.kazita.app.model.KazitaDemoRole
import com.kazita.app.theme.CoralVibrant
import com.kazita.app.theme.EmeraldDeep
import com.kazita.app.theme.SlateSecondary
import com.kazita.app.ui.components.KazitaLogo

@Composable
fun AuthGateScreen(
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
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(Modifier.height(24.dp))
        KazitaLogo(inverted = true, iconSize = 44.dp)
        Spacer(Modifier.height(8.dp))
        Text(
            text = "Gestión de stock, ventas en equipo, catálogo y encargos",
            color = Color.White.copy(alpha = 0.85f),
            fontSize = 13.sp
        )
        Spacer(Modifier.height(24.dp))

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
                        Text("Continuar con Google", fontWeight = FontWeight.Bold)
                    }
                }

                HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))

                Text(
                    text = "Explorar modo demostración sin cuenta",
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 12.sp,
                    color = SlateSecondary
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = { onEnterDemoRole(KazitaDemoRole.ADMIN) },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Dueño", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                    OutlinedButton(
                        onClick = { onEnterDemoRole(KazitaDemoRole.VENDEDOR) },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Vendedor", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                    OutlinedButton(
                        onClick = { onEnterDemoRole(KazitaDemoRole.SUPER_USUARIO) },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Súper", fontSize = 12.sp, fontWeight = FontWeight.Bold)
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
        Spacer(Modifier.height(24.dp))
    }
}
