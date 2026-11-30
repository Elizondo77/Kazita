package com.kazita.app.ui.components

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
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
import com.kazita.app.model.AlertaEncargoPantalla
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

fun shareCatalogToWhatsApp(context: Context, message: String) {
    val encoded = Uri.encode(message)
    val url = "https://wa.me/?text=$encoded"
    runCatching {
        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    }.onFailure {
        shareTextEverywhere(context, "Catálogo Kazita", message)
    }
}

fun shareTextEverywhere(context: Context, title: String, message: String) {
    val sendIntent = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_SUBJECT, title)
        putExtra(Intent.EXTRA_TEXT, message)
    }
    val chooser = Intent.createChooser(sendIntent, "Compartir catálogo en redes")
    context.startActivity(chooser)
}

@Composable
private fun KazitaStorefrontMarkCanvas(
    modifier: Modifier = Modifier,
    strokeColor: Color,
    dollarColor: Color
) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val unit = minOf(w, h)
        fun x(nx: Float) = nx * unit + (w - unit) / 2f
        fun y(ny: Float) = ny * unit + (h - unit) / 2f
        val stroke = Stroke(
            width = unit * 0.068f,
            cap = StrokeCap.Round,
            join = StrokeJoin.Round
        )
        val thinStroke = Stroke(
            width = unit * 0.048f,
            cap = StrokeCap.Round,
            join = StrokeJoin.Round
        )

        // Techo de casita y lazo hacia la etiqueta
        val roofPath = Path().apply {
            moveTo(x(0.11f), y(0.39f))
            lineTo(x(0.46f), y(0.13f))
            quadraticTo(x(0.50f), y(0.10f), x(0.54f), y(0.13f))
            lineTo(x(0.84f), y(0.36f))
            quadraticTo(x(0.92f), y(0.42f), x(0.87f), y(0.50f))
            lineTo(x(0.79f), y(0.57f))
        }
        drawPath(roofPath, color = strokeColor, style = stroke)

        // Toldo de 3 ondas
        val awningRects = listOf(0.10f to 0.26f, 0.26f to 0.42f, 0.42f to 0.58f)
        awningRects.forEach { (sx, ex) ->
            drawArc(
                color = strokeColor,
                startAngle = 0f,
                sweepAngle = 180f,
                useCenter = false,
                topLeft = Offset(x(sx), y(0.32f)),
                size = Size((ex - sx) * unit, 0.16f * unit),
                style = stroke
            )
        }

        // Paredes, puerta en arco y base
        val wallPath = Path().apply {
            moveTo(x(0.16f), y(0.46f))
            lineTo(x(0.16f), y(0.84f))
            quadraticTo(x(0.16f), y(0.89f), x(0.21f), y(0.89f))
            lineTo(x(0.27f), y(0.89f))
            lineTo(x(0.27f), y(0.66f))
            cubicTo(x(0.27f), y(0.59f), x(0.40f), y(0.59f), x(0.40f), y(0.66f))
            lineTo(x(0.40f), y(0.89f))
            lineTo(x(0.56f), y(0.89f))
        }
        drawPath(wallPath, color = strokeColor, style = stroke)

        // Etiqueta inclinada
        val tagPath = Path().apply {
            moveTo(x(0.66f), y(0.49f))
            quadraticTo(x(0.685f), y(0.465f), x(0.725f), y(0.465f))
            lineTo(x(0.825f), y(0.465f))
            quadraticTo(x(0.875f), y(0.465f), x(0.875f), y(0.515f))
            lineTo(x(0.875f), y(0.615f))
            quadraticTo(x(0.875f), y(0.655f), x(0.85f), y(0.68f))
            lineTo(x(0.69f), y(0.84f))
            quadraticTo(x(0.645f), y(0.885f), x(0.60f), y(0.84f))
            lineTo(x(0.495f), y(0.735f))
            quadraticTo(x(0.45f), y(0.69f), x(0.495f), y(0.645f))
            close()
        }
        drawPath(tagPath, color = strokeColor, style = stroke)

        // Ojal de la etiqueta
        drawCircle(
            color = strokeColor,
            radius = unit * 0.036f,
            center = Offset(x(0.775f), y(0.565f)),
            style = thinStroke
        )

        // Signo $ en coral vibrante
        drawLine(
            color = dollarColor,
            start = Offset(x(0.66f), y(0.58f)),
            end = Offset(x(0.66f), y(0.78f)),
            strokeWidth = unit * 0.046f,
            cap = StrokeCap.Round
        )
        val sPath = Path().apply {
            moveTo(x(0.705f), y(0.616f))
            cubicTo(x(0.69f), y(0.596f), x(0.635f), y(0.594f), x(0.618f), y(0.622f))
            cubicTo(x(0.603f), y(0.647f), x(0.63f), y(0.667f), x(0.66f), y(0.676f))
            cubicTo(x(0.69f), y(0.685f), x(0.717f), y(0.705f), x(0.702f), y(0.732f))
            cubicTo(x(0.685f), y(0.76f), x(0.63f), y(0.758f), x(0.615f), y(0.738f))
        }
        drawPath(sPath, color = dollarColor, style = thinStroke)
    }
}

@Composable
fun KazitaAppIconImage(
    size: Dp = 36.dp,
    inverted: Boolean = false
) {
    val shape = RoundedCornerShape((size.value * 0.28f).dp)
    Box(
        modifier = Modifier
            .size(size)
            .clip(shape)
            .background(EmeraldDeep)
            .then(
                if (inverted) Modifier.border(1.dp, Color.White.copy(alpha = 0.28f), shape)
                else Modifier
            )
            .padding(size * 0.16f),
        contentAlignment = Alignment.Center
    ) {
        KazitaStorefrontMarkCanvas(
            modifier = Modifier.fillMaxSize(),
            strokeColor = Color(0xFFF8FAFC),
            dollarColor = CoralVibrant
        )
    }
}

@Composable
fun KazitaBrandLogoImage(
    width: Dp = 148.dp,
    height: Dp = 108.dp
) {
    val shape = RoundedCornerShape((height.value * 0.18f).dp)
    BoxWithConstraints(
        modifier = Modifier
            .width(width)
            .height(height)
            .clip(shape)
            .background(Color(0xFFF8FAFC))
            .border(1.dp, EmeraldDeep.copy(alpha = 0.14f), shape)
            .padding(vertical = height * 0.09f, horizontal = width * 0.08f),
        contentAlignment = Alignment.Center
    ) {
        val markSize = maxHeight * 0.58f
        val textSp = (maxHeight.value * 0.26f).coerceIn(11f, 30f).sp
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            KazitaStorefrontMarkCanvas(
                modifier = Modifier.size(markSize),
                strokeColor = EmeraldDeep,
                dollarColor = CoralVibrant
            )
            Text(
                text = "kazita",
                color = EmeraldDeep,
                fontSize = textSp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = (-0.6).sp,
                maxLines = 1
            )
        }
    }
}

@Composable
fun KazitaLogo(
    inverted: Boolean = false,
    iconSize: Dp = 32.dp,
    showText: Boolean = true
) {
    val textColor = if (inverted) Color.White else EmeraldDeep

    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        KazitaAppIconImage(size = iconSize, inverted = inverted)

        if (showText) {
            Text(
                text = "kazita",
                color = textColor,
                fontSize = 20.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = (-0.5).sp
            )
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
fun KazitaInScreenEncargoAlert(
    alerta: AlertaEncargoPantalla?,
    onOpenEncargos: () -> Unit,
    onDismiss: () -> Unit
) {
    if (alerta == null) return
    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFFFFF7ED)),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, CoralVibrant.copy(alpha = 0.45f), RoundedCornerShape(20.dp))
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(Icons.Rounded.NotificationsActive, contentDescription = null, tint = CoralVibrant)
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = alerta.titulo.ifBlank { "Nuevo encargo recibido" },
                    color = Color(0xFF0F172A),
                    fontWeight = FontWeight.Bold,
                    fontSize = 13.sp
                )
                Text(
                    text = alerta.cuerpo,
                    color = Color(0xFF475569),
                    fontSize = 12.sp
                )
            }
            TextButton(onClick = onOpenEncargos) {
                Text("Ver", color = EmeraldDeep, fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }
            IconButton(onClick = onDismiss) {
                Icon(Icons.Rounded.Close, contentDescription = "Cerrar", tint = Color(0xFF64748B))
            }
        }
    }
}

@Composable
fun KazitaBlockedScreen(
    reason: AccessLockReason,
    userEmail: String?,
    authError: String? = null,
    securityReason: String? = null,
    negocio: Negocio?,
    plataformaConfig: PlataformaConfig,
    offlineHours: Double,
    demoMode: Boolean = false,
    onRetryConnection: () -> Unit,
    onSignOut: () -> Unit
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val (title, subtitle) = when (reason) {
        AccessLockReason.AUTH_ERROR ->
            "No pudimos validar tu ingreso con Google" to (authError?.ifBlank { null }
                ?: "Ocurrió un error al consultar tu comercio o permisos en Firebase. Conéctate a internet y presiona Validar Ahora.")
        AccessLockReason.PENDING_ACTIVATION ->
            "Cuenta aún no autorizada" to "El correo ${userEmail ?: ""} aún no tiene días o negocio asignados por el Super Usuario o Dueño."
        AccessLockReason.UPDATE_REQUIRED ->
            "Actualización obligatoria requerida" to "Tu versión actual es inferior a la mínima (${plataformaConfig.versionMinima}). Actualiza Kazita para continuar."
        AccessLockReason.ACCOUNT_BLOCKED ->
            "Cuenta bloqueada temporalmente" to (negocio?.motivoBloqueo?.ifBlank { "El administrador de plataforma pausó el acceso a esta tienda." } ?: "Acceso pausado.")
        AccessLockReason.LICENSE_EXPIRED ->
            "Licencia vencida" to "Se terminaron los días habilitados de ${negocio?.nombreComercio ?: "tu comercio"}. Solicita una renovación al administrador."
        AccessLockReason.DEVICE_LIMIT_REACHED ->
            "Límite de dispositivos alcanzado" to "Tu comercio alcanzó el máximo de ${negocio?.maxDispositivos ?: 2} teléfono(s) vinculados. Pide al administrador desvincular un equipo anterior."
        AccessLockReason.CLOCK_TAMPERED ->
            "Cambio de hora detectado" to (securityReason?.ifBlank { null }
                ?: "Se detectó un retroceso manual en la fecha/hora del teléfono. Ajusta la hora automática y presiona Validar Ahora con internet.")
        AccessLockReason.OFFLINE_EXPIRED ->
            if (demoMode) {
                "Límite sin conexión superado (${offlineHours}h)" to "Simulaste un período superior al límite de ${negocio?.maxHorasOffline ?: 24}h sin conexión."
            } else {
                "Validación en línea requerida" to (securityReason?.ifBlank { null }
                    ?: "Superaste el límite de ${negocio?.maxHorasOffline ?: 24}h sin conexión. Conéctate a internet y presiona Validar Ahora.")
            }
    }

    val waRequestMsg = buildString {
        append("Hola! Necesito ayuda con mi acceso en Kazita.")
        if (!userEmail.isNullOrBlank()) append(" Cuenta Google: $userEmail.")
        append(" Motivo: $title.")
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

                if (!userEmail.isNullOrBlank()) {
                    Surface(
                        color = Color(0xFFF1F5F9),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = "Cuenta: $userEmail",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFF0F172A),
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                        )
                    }
                }

                if (reason == AccessLockReason.DEVICE_LIMIT_REACHED && negocio != null && negocio.dispositivosVinculados.isNotEmpty()) {
                    Surface(
                        color = Color(0xFFFFF7ED),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text(
                                text = "Teléfonos vinculados (${negocio.dispositivosVinculados.size}/${negocio.maxDispositivos}):",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF9A3412)
                            )
                            negocio.dispositivosVinculados.forEach { dev ->
                                Text(
                                    text = "• ${dev.modelo.ifBlank { dev.deviceId }}",
                                    fontSize = 11.sp,
                                    color = Color(0xFF7C2D12)
                                )
                            }
                        }
                    }
                }

                Spacer(Modifier.height(4.dp))
                Button(
                    onClick = onRetryConnection,
                    colors = ButtonDefaults.buttonColors(containerColor = EmeraldDeep),
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text("Validar Ahora", fontWeight = FontWeight.Bold)
                }

                if (!demoMode) {
                    OutlinedButton(
                        onClick = { shareCatalogToWhatsApp(context, waRequestMsg) },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Text("Solicitar acceso por WhatsApp", fontWeight = FontWeight.SemiBold, color = EmeraldDeep)
                    }
                }

                OutlinedButton(
                    onClick = onSignOut,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text(if (demoMode) "Salir de demostración" else "Cerrar sesión")
                }
            }
        }
    }
}
