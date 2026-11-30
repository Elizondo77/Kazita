package com.kazita.app.ui.screens

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kazita.app.messaging.KazitaMessagingService
import com.kazita.app.model.*
import com.kazita.app.theme.*

@Composable
fun KazitaAjustesScreen(
    role: KazitaRole,
    config: KazitaStoreConfig,
    productos: List<Producto>,
    ventas: List<Venta>,
    activeVendedor: Vendedor?,
    gearEarningsUnlocked: Boolean,
    demoMode: Boolean,
    userEmail: String?,
    fcmToken: String? = null,
    feedbackMessage: String? = null,
    onActivatePush: () -> Unit = {},
    onUnlockGear: (String) -> Boolean,
    onLockGear: () -> Unit,
    onUpdateConfig: (String?, String?, String?, String?, String?, Boolean?, Boolean?) -> Unit,
    onResetDemo: () -> Unit,
    onSignOut: () -> Unit
) {
    val context = LocalContext.current
    var pushGranted by remember { mutableStateOf(KazitaMessagingService.hasNotificationPermission(context)) }
    val pushPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        pushGranted = granted
        if (granted) onActivatePush()
    }
    val isAdmin = role == KazitaRole.ADMIN
    var earningsExpanded by remember { mutableStateOf(false) }
    var pinInput by remember { mutableStateOf("") }
    var pinError by remember { mutableStateOf<String?>(null) }

    var draftNombre by remember(config.nombreComercio) { mutableStateOf(config.nombreComercio) }
    var draftSlug by remember(config.slug) { mutableStateOf(config.slug) }
    var draftWhatsapp by remember(config.whatsapp) { mutableStateOf(config.whatsapp) }
    var draftPin by remember(config.pinVendedor) { mutableStateOf(config.pinVendedor) }
    var savedMsg by remember { mutableStateOf(false) }

    val completadas = ventas.filter { !it.anulada && it.estado == EstadoVenta.COMPLETADA }
    val bruto = completadas.sumOf { it.totalVenta }
    val comisiones = completadas.sumOf { it.totalComision }
    val neto = completadas.sumOf { it.totalGananciaNeta }
    val stockVenta = productos.sumOf { it.precioVenta * it.stock }
    val stockCosto = productos.sumOf { it.costoCompra * it.stock }

    val sellerSales = activeVendedor?.let { v -> completadas.filter { it.vendedorId == v.id } } ?: completadas
    val sellerVendido = sellerSales.sumOf { it.totalVenta }
    val sellerComision = sellerSales.sumOf { it.totalComision }

    val unlocked = !config.pinRequeridoEnTuerca || gearEarningsUnlocked

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("Tuerca de Privacidad y Ajustes", fontWeight = FontWeight.Bold, fontSize = 19.sp)

        // Hidden Earnings Panel inside Gear
        Card(
            shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable {
                            if (earningsExpanded) {
                                earningsExpanded = false
                                onLockGear()
                                pinInput = ""
                                pinError = null
                            } else {
                                earningsExpanded = true
                                if (!config.pinRequeridoEnTuerca) onUnlockGear("")
                            }
                        },
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Icon(
                            imageVector = if (earningsExpanded && unlocked) Icons.Rounded.TrendingUp else Icons.Rounded.VisibilityOff,
                            contentDescription = null,
                            tint = CoralVibrant
                        )
                        Column {
                            Text("Panel Oculto de Ganancias ($)", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                            Text(
                                text = if (config.pinRequeridoEnTuerca) "Protegido con PIN en Tuerca" else "Acceso oculto dentro de Tuerca",
                                fontSize = 11.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                    Icon(
                        imageVector = if (earningsExpanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                        contentDescription = null
                    )
                }

                if (earningsExpanded) {
                    HorizontalDivider()
                    if (!unlocked) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Ingresa el PIN de 4 dígitos para ver ganancias", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                OutlinedTextField(
                                    value = pinInput,
                                    onValueChange = { pinInput = it.filter(Char::isDigit).take(4); pinError = null },
                                    visualTransformation = PasswordVisualTransformation(),
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                                    placeholder = { Text("••••") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                Button(
                                    onClick = {
                                        if (!onUnlockGear(pinInput)) {
                                            pinError = "PIN incorrecto."
                                        } else {
                                            pinInput = ""
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant)
                                ) {
                                    Text("Abrir")
                                }
                            }
                            if (!pinError.isNullOrBlank()) {
                                Text(pinError!!, color = DangerRed, fontSize = 12.sp)
                            }
                        }
                    } else if (isAdmin) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                Card(
                                    colors = CardDefaults.cardColors(containerColor = EmeraldDeep),
                                    shape = RoundedCornerShape(16.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(modifier = Modifier.padding(12.dp)) {
                                        Text("Ganancia Neta Hoy", color = Color.White.copy(alpha = 0.8f), fontSize = 11.sp)
                                        Text(formatMoney(neto), color = CoralVibrant, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                                    }
                                }
                                Card(
                                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                                    shape = RoundedCornerShape(16.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(modifier = Modifier.padding(12.dp)) {
                                        Text("Ventas Brutas", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        Text(formatMoney(bruto), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                                        Text("Comisiones: ${formatMoney(comisiones)}", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                            Text(
                                text = "Stock a venta: ${formatMoney(stockVenta)} · Costo invertido: ${formatMoney(stockCosto)}",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    } else {
                        // Vendedor Strict Isolation: ONLY personal commission and per-product fixed commission
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                Card(
                                    colors = CardDefaults.cardColors(containerColor = EmeraldDeep),
                                    shape = RoundedCornerShape(16.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(modifier = Modifier.padding(12.dp)) {
                                        Text("Mi Ganancia Hoy", color = Color.White.copy(alpha = 0.8f), fontSize = 11.sp)
                                        Text(formatMoney(sellerComision), color = CoralVibrant, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                                    }
                                }
                                Card(
                                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                                    shape = RoundedCornerShape(16.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(modifier = Modifier.padding(12.dp)) {
                                        Text("Total Vendido", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        Text(formatMoney(sellerVendido), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                                    }
                                }
                            }
                            Text("Tu comisión fija por producto:", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            productos.filter { it.activo }.take(8).forEach { p ->
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(p.nombre, fontSize = 12.sp, modifier = Modifier.weight(1f))
                                    Text("+${formatMoney(p.gananciaVendedorFija)}", fontWeight = FontWeight.Bold, color = CoralVibrant, fontSize = 12.sp)
                                }
                            }
                        }
                    }
                }
            }
        }

        // Owner Privacy Switches
        if (isAdmin) {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Privacidad en Mostrador", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Ocultar valor en $ de stock y costos", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            Text("Oculta montos de valoración en Inicio, Stock y Equipo.", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Switch(
                            checked = config.ocultarStockValoradoYCostos,
                            onCheckedChange = { onUpdateConfig(null, null, null, null, null, it, null) }
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Pedir PIN al abrir ganancias en Tuerca", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            Text("Solicita el PIN de 4 dígitos antes de mostrar ganancias.", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Switch(
                            checked = config.pinRequeridoEnTuerca,
                            onCheckedChange = {
                                onUpdateConfig(null, null, null, null, null, null, it)
                                if (it) onLockGear()
                            }
                        )
                    }
                }
            }

            // Store Identity
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Identidad de la Tienda", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    OutlinedTextField(value = draftNombre, onValueChange = { draftNombre = it }, label = { Text("Nombre del comercio") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = draftSlug, onValueChange = { draftSlug = it }, label = { Text("Slug catálogo") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = draftWhatsapp, onValueChange = { draftWhatsapp = it }, label = { Text("WhatsApp tienda") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(
                        value = draftPin,
                        onValueChange = { draftPin = it.filter(Char::isDigit).take(4) },
                        label = { Text("PIN de privacidad (4 dígitos)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (savedMsg) {
                        Text("Cambios guardados.", color = EmeraldDeep, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                    Button(
                        onClick = {
                            onUpdateConfig(draftNombre, draftSlug, draftWhatsapp, null, draftPin, null, null)
                            savedMsg = true
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Guardar Cambios", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        // Push Notifications (FCM) for Owner & Specific Seller
        Card(
            shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Rounded.NotificationsActive, contentDescription = null, tint = CoralVibrant)
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Notificaciones Push de Encargos (FCM)", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        Text(
                            text = if (pushGranted) {
                                "Alertas activas en primer y segundo plano para Dueño y Vendedor asignado."
                            } else {
                                "Habilita las notificaciones para enterarte al instante cuando un cliente encargue."
                            },
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                if (!fcmToken.isNullOrBlank()) {
                    Text(
                        text = "Dispositivo registrado para alertas (${fcmToken.take(18)}...)",
                        fontSize = 11.sp,
                        color = EmeraldDeep,
                        fontWeight = FontWeight.SemiBold
                    )
                }
                if (!feedbackMessage.isNullOrBlank()) {
                    Text(feedbackMessage, fontSize = 12.sp, color = EmeraldDeep, fontWeight = FontWeight.Bold)
                }
                Button(
                    onClick = {
                        if (!pushGranted && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            pushPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                        } else {
                            onActivatePush()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (pushGranted) "Sincronizar alertas push FCM" else "Activar notificaciones push",
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp
                    )
                }
            }
        }

        // Google Account & Version Footer
        Card(
            shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = if (!userEmail.isNullOrBlank()) "Cuenta Google: $userEmail" else "Modo demostración activo",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text("Kazita Android Nativo v$KAZITA_APP_VERSION", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (isAdmin && demoMode) {
                        OutlinedButton(onClick = onResetDemo, modifier = Modifier.weight(1f)) {
                            Text("Restablecer Demo", fontSize = 12.sp)
                        }
                    }
                    Button(
                        onClick = onSignOut,
                        colors = ButtonDefaults.buttonColors(containerColor = EmeraldDeep),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Cerrar sesión", fontSize = 12.sp)
                    }
                }
            }
        }
    }
}
