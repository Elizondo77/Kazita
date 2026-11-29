package com.kazita.app.ui.components

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kazita.app.model.AccessLockReason
import com.kazita.app.model.Negocio
import com.kazita.app.model.PlataformaConfig
import com.kazita.app.theme.CoralVibrant
import com.kazita.app.theme.EmeraldDeep
import com.kazita.app.theme.normalizeWhatsappDigits

fun openWhatsAppUrl(context: Context, rawPhone: String, message: String) {
    val digits = normalizeWhatsappDigits(rawPhone)
    if (digits.length < 7) return
    val encoded = Uri.encode(message)
    val url = "https://wa.me/$digits?text=$encoded"
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
    context.startActivity(intent)
}

@Composable
fun KazitaLogo(
    inverted: Boolean = false,
    iconSize: Dp = 32.dp,
    showText: Boolean = true
) {
    val strokeColor = if (inverted) Color.White else EmeraldDeep
    val textColor = if (inverted) Color.White else EmeraldDeep

    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Canvas(modifier = Modifier.size(iconSize)) {
            val w = size.width
            val h = size.height
            val sw = w * 0.085f

            val roof = Path().apply {
                moveTo(w * 0.14f, h * 0.48f)
                lineTo(w * 0.50f, h * 0.18f)
                lineTo(w * 0.86f, h * 0.48f)
            }
            drawPath(
                path = roof,
                color = strokeColor,
                style = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round)
            )

            val walls = Path().apply {
                moveTo(w * 0.22f, h * 0.44f)
                lineTo(w * 0.22f, h * 0.82f)
                lineTo(w * 0.56f, h * 0.82f)
            }
            drawPath(
                path = walls,
                color = strokeColor,
                style = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round)
            )

            val tag = Path().apply {
                moveTo(w * 0.54f, h * 0.52f)
                lineTo(w * 0.74f, h * 0.52f)
                lineTo(w * 0.88f, h * 0.66f)
                lineTo(w * 0.74f, h * 0.84f)
                lineTo(w * 0.54f, h * 0.84f)
                close()
            }
            drawPath(path = tag, color = CoralVibrant)
            drawCircle(
                color = if (inverted) EmeraldDeep else Color.White,
                radius = w * 0.045f,
                center = Offset(w * 0.63f, h * 0.61f)
            )
        }

        if (showText) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = "kazita",
                    color = textColor,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = (-0.5).sp
                )
                Text(
                    text = " $",
                    color = CoralVibrant,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Black
                )
            }
        }
    }
}

@Composable
fun KazitaUpdateBanner(
    config: PlataformaConfig,
    onDismiss: () -> Unit
) {
    if (!config.avisoActivo) return
    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = EmeraldDeep),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Icon(Icons.Rounded.SystemUpdate, contentDescription = null, tint = CoralVibrant)
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = config.avisoTitulo.ifBlank { "Actualización disponible" },
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 13.sp
                )
                Text(
                    text = config.avisoMensaje,
                    color = Color.White.copy(alpha = 0.85f),
                    fontSize = 12.sp
                )
            }
            IconButton(onClick = onDismiss) {
                Icon(Icons.Rounded.Close, contentDescription = "Ocultar", tint = Color.White)
            }
        }
    }
}

@Composable
fun KazitaOwnerExpiryNotice(
    negocio: Negocio?,
    daysRemaining: Int,
    onDismiss: () -> Unit
) {
    if (negocio == null || negocio.bloqueado || daysRemaining !in 1..3) return
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFFFFFBEB)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(Icons.Rounded.Schedule, contentDescription = null, tint = Color(0xFFD97706))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Tu licencia vence en $daysRemaining día(s)",
                    color = Color(0xFF92400E),
                    fontWeight = FontWeight.Bold,
                    fontSize = 12.sp
                )
                Text(
                    text = "Comunícate con soporte para renovar a tiempo.",
                    color = Color(0xFFB45309),
                    fontSize = 11.sp
                )
            }
            IconButton(onClick = onDismiss) {
                Icon(Icons.Rounded.Close, contentDescription = "Cerrar", tint = Color(0xFF92400E))
            }
        }
    }
}

@Composable
fun KazitaBlockedScreen(
    reason: AccessLockReason,
    userEmail: String?,
    negocio: Negocio?,
    plataformaConfig: PlataformaConfig,
    offlineHours: Double,
    onRetryConnection: () -> Unit,
    onSignOut: () -> Unit
) {
    val (title, subtitle) = when (reason) {
        AccessLockReason.PENDING_ACTIVATION ->
            "Cuenta pendiente de habilitación" to "El correo ${userEmail ?: ""} aún no fue habilitado por el Super Usuario o Dueño."
        AccessLockReason.UPDATE_REQUIRED ->
            "Actualización obligatoria requerida" to "Tu versión actual es inferior a la mínima (${plataformaConfig.versionMinima}). Actualiza Kazita para continuar."
        AccessLockReason.ACCOUNT_BLOCKED ->
            "Cuenta suspendida temporalmente" to (negocio?.motivoBloqueo?.ifBlank { "El administrador de plataforma pausó el acceso a esta tienda." } ?: "Acceso pausado.")
        AccessLockReason.LICENSE_EXPIRED ->
            "Licencia vencida" to "El período habilitado de ${negocio?.nombreComercio ?: "tu comercio"} finalizó."
        AccessLockReason.OFFLINE_EXPIRED ->
            "Límite sin conexión superado (${offlineHours}h)" to "Superaste el límite de ${negocio?.maxHorasOffline ?: 24}h sin conexión. Conéctate a internet para validar la licencia."
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(EmeraldDeep)
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Card(
            shape = RoundedCornerShape(28.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Icon(
                    imageVector = Icons.Rounded.Lock,
                    contentDescription = null,
                    tint = CoralVibrant,
                    modifier = Modifier.size(44.dp)
                )
                Text(title, fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color(0xFF0F172A))
                Text(subtitle, fontSize = 13.sp, color = Color(0xFF475569))
                Spacer(Modifier.height(4.dp))
                Button(
                    onClick = onRetryConnection,
                    colors = ButtonDefaults.buttonColors(containerColor = EmeraldDeep),
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text("Reintentar conexión / Validar")
                }
                OutlinedButton(
                    onClick = onSignOut,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text("Cerrar sesión")
                }
            }
        }
    }
}
