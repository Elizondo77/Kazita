package com.kazita.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kazita.app.model.*
import com.kazita.app.theme.*
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun KazitaSuperAdminScreen(
    section: SuperUsuarioSection,
    superEmail: String,
    negocios: List<Negocio>,
    expiringSoon: List<Negocio>,
    plataformaConfig: PlataformaConfig,
    daysRemainingOf: (Negocio) -> Int,
    onChangeSection: (SuperUsuarioSection) -> Unit,
    onSaveNegocio: (Negocio) -> Unit,
    onExtendDays: (Negocio, Int) -> Unit,
    onUnlinkDevice: (Negocio, String) -> Unit,
    onDeleteNegocio: (String) -> Unit,
    onSavePlataformaConfig: (PlataformaConfig) -> Unit,
    onEnterOwnStore: (Negocio) -> Unit
) {
    var modalOpen by remember { mutableStateOf(false) }
    var editingNeg by remember { mutableStateOf<Negocio?>(null) }
    var creatingOwnStore by remember { mutableStateOf(false) }
    var devicesDialogNeg by remember { mutableStateOf<Negocio?>(null) }

    var draftMinVer by remember(plataformaConfig.versionMinima) { mutableStateOf(plataformaConfig.versionMinima) }
    var draftTitle by remember(plataformaConfig.avisoTitulo) { mutableStateOf(plataformaConfig.avisoTitulo) }
    var draftMsg by remember(plataformaConfig.avisoMensaje) { mutableStateOf(plataformaConfig.avisoMensaje) }
    var draftAvisoActivo by remember(plataformaConfig.avisoActivo) { mutableStateOf(plataformaConfig.avisoActivo) }
    var draftBloqueo by remember(plataformaConfig.bloqueoPorActualizacion) { mutableStateOf(plataformaConfig.bloqueoPorActualizacion) }

    val ownStores = negocios.filter { it.esTiendaPropiaSuperUsuario || it.duenoPrincipalEmail.equals(superEmail, ignoreCase = true) }
    val clientStores = negocios.filterNot { it.esTiendaPropiaSuperUsuario || it.duenoPrincipalEmail.equals(superEmail, ignoreCase = true) }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                FilterChip(
                    selected = section == SuperUsuarioSection.LICENCIAS,
                    onClick = { onChangeSection(SuperUsuarioSection.LICENCIAS) },
                    label = { Text("Licencias (${clientStores.size})") }
                )
                FilterChip(
                    selected = section == SuperUsuarioSection.MIS_TIENDAS,
                    onClick = { onChangeSection(SuperUsuarioSection.MIS_TIENDAS) },
                    label = { Text("Mis Tiendas (${ownStores.size})") }
                )
            }
        }

        if (section == SuperUsuarioSection.LICENCIAS) {
            if (expiringSoon.isNotEmpty()) {
                item {
                    Card(
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(containerColor = Color(0xFFFFFBEB))
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(Icons.Rounded.NotificationsActive, contentDescription = null, tint = AmberStock)
                                Text(
                                    text = "${expiringSoon.size} licencia(s) vencen en los próximos 3 días",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.sp,
                                    color = Color(0xFF92400E)
                                )
                            }
                            expiringSoon.forEach { n ->
                                Text(
                                    text = "• ${n.nombreComercio} (${n.duenoPrincipalEmail}) · ${daysRemainingOf(n)}d restantes",
                                    fontSize = 12.sp,
                                    color = Color(0xFFB45309)
                                )
                            }
                        }
                    }
                }
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Consola Cero-Conocimiento", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Text("Habilita correos Gmail, días de uso, bloqueos y dispositivos.", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Button(
                        onClick = {
                            editingNeg = null
                            creatingOwnStore = false
                            modalOpen = true
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Text("+ Habilitar Gmail", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }

            items(clientStores, key = { it.id }) { neg ->
                val remDays = daysRemainingOf(neg)
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(modifier = Modifier.padding(15.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(neg.nombreComercio, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                Text(neg.duenoPrincipalEmail, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            Text(
                                text = if (neg.bloqueado) "BLOQUEADO" else "${remDays}d",
                                fontWeight = FontWeight.ExtraBold,
                                color = if (neg.bloqueado || remDays <= 3) DangerRed else EmeraldDeep
                            )
                        }

                        Text(
                            text = "Admins: ${neg.adminsUtilizados}/${neg.maxAdmins} · Vend: ${neg.vendedoresUtilizados}/${neg.maxVendedores} · Equipos: ${neg.dispositivosVinculados.size}/${neg.maxDispositivos} · Offline: ${neg.maxHorasOffline}h",
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        // Botones rápidos de suma de días
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                            listOf(7, 15, 30, 365).forEach { extra ->
                                FilledTonalButton(
                                    onClick = { onExtendDays(neg, extra) },
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                    modifier = Modifier.height(30.dp)
                                ) {
                                    Text("+${extra}d", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            OutlinedButton(
                                onClick = {
                                    editingNeg = neg
                                    creatingOwnStore = false
                                    modalOpen = true
                                },
                                shape = RoundedCornerShape(10.dp),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Text("Editar", fontSize = 11.sp)
                            }
                            OutlinedButton(
                                onClick = { devicesDialogNeg = neg },
                                shape = RoundedCornerShape(10.dp),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Text("Equipos (${neg.dispositivosVinculados.size})", fontSize = 11.sp)
                            }
                            Button(
                                onClick = { onSaveNegocio(neg.copy(bloqueado = !neg.bloqueado)) },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (neg.bloqueado) EmeraldDeep else DangerRed
                                ),
                                shape = RoundedCornerShape(10.dp),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Text(if (neg.bloqueado) "Desbloquear" else "Bloquear", fontSize = 11.sp)
                            }
                        }
                    }
                }
            }

            item {
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Control de Actualizaciones App", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        OutlinedTextField(value = draftMinVer, onValueChange = { draftMinVer = it }, label = { Text("Versión mínima requerida") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = draftTitle, onValueChange = { draftTitle = it }, label = { Text("Título aviso") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = draftMsg, onValueChange = { draftMsg = it }, label = { Text("Mensaje aviso") }, modifier = Modifier.fillMaxWidth())

                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Mostrar aviso en la app", fontSize = 13.sp)
                            Switch(checked = draftAvisoActivo, onCheckedChange = { draftAvisoActivo = it })
                        }
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Bloquear por falta de actualización", fontSize = 13.sp)
                            Switch(checked = draftBloqueo, onCheckedChange = { draftBloqueo = it })
                        }

                        Button(
                            onClick = {
                                onSavePlataformaConfig(
                                    plataformaConfig.copy(
                                        versionMinima = draftMinVer.trim().ifBlank { KAZITA_APP_VERSION },
                                        avisoTitulo = draftTitle,
                                        avisoMensaje = draftMsg,
                                        avisoActivo = draftAvisoActivo,
                                        bloqueoPorActualizacion = draftBloqueo
                                    )
                                )
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = EmeraldDeep),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Aplicar Política Global", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        } else {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Mis Tiendas Propias", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Text("Opera tus propios comercios separados del resto.", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Button(
                        onClick = {
                            editingNeg = null
                            creatingOwnStore = true
                            modalOpen = true
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Text("+ Mi Tienda", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }

            items(ownStores, key = { it.id }) { own ->
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(own.nombreComercio, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                            Text("Admins: ${own.adminsUtilizados}/${own.maxAdmins} · Vend: ${own.vendedoresUtilizados}/${own.maxVendedores}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Button(
                            onClick = { onEnterOwnStore(own) },
                            colors = ButtonDefaults.buttonColors(containerColor = EmeraldDeep),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Text("Operar Tienda", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }

    if (modalOpen) {
        NegocioDialog(
            initial = editingNeg,
            isOwnStore = creatingOwnStore || (editingNeg?.esTiendaPropiaSuperUsuario == true),
            defaultEmail = if (creatingOwnStore) superEmail else "",
            onDismiss = { modalOpen = false },
            onSave = { saved ->
                onSaveNegocio(saved)
                modalOpen = false
            }
        )
    }

    devicesDialogNeg?.let { target ->
        val freshTarget = negocios.firstOrNull { it.id == target.id } ?: target
        LinkedDevicesDialog(
            negocio = freshTarget,
            onUnlinkDevice = { devId -> onUnlinkDevice(freshTarget, devId) },
            onDismiss = { devicesDialogNeg = null }
        )
    }
}

@Composable
private fun LinkedDevicesDialog(
    negocio: Negocio,
    onUnlinkDevice: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val fmt = remember { SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.getDefault()) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                text = "Equipos (${negocio.dispositivosVinculados.size}/${negocio.maxDispositivos})",
                fontWeight = FontWeight.Bold
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = "Comercio: ${negocio.nombreComercio}",
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                if (negocio.dispositivosVinculados.isEmpty()) {
                    Text(
                        text = "Todavía no hay teléfonos vinculados a esta cuenta.",
                        fontSize = 13.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                } else {
                    negocio.dispositivosVinculados.forEach { dev ->
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(dev.modelo.ifBlank { "Android" }, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                    Text(
                                        text = "Vinculado: ${fmt.format(Date(dev.vinculadoAtMs))}",
                                        fontSize = 11.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                TextButton(onClick = { onUnlinkDevice(dev.deviceId) }) {
                                    Text("Desvincular", color = DangerRed, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Cerrar") }
        }
    )
}

@Composable
private fun NegocioDialog(
    initial: Negocio?,
    isOwnStore: Boolean,
    defaultEmail: String,
    onDismiss: () -> Unit,
    onSave: (Negocio) -> Unit
) {
    var nombre by remember { mutableStateOf(initial?.nombreComercio ?: "") }
    var email by remember { mutableStateOf(initial?.duenoPrincipalEmail ?: defaultEmail) }
    var maxAdmins by remember { mutableStateOf((initial?.maxAdmins ?: 1).toString()) }
    var maxVendedores by remember { mutableStateOf((initial?.maxVendedores ?: 3).toString()) }
    var maxDispositivos by remember { mutableStateOf((initial?.maxDispositivos ?: 2).toString()) }
    var dias by remember { mutableStateOf((initial?.diasHabilitados ?: 30).toString()) }
    var offlineHours by remember { mutableStateOf((initial?.maxHorasOffline ?: 24).toString()) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Habilitar Correo y Días" else "Editar Licencia", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = nombre, onValueChange = { nombre = it }, label = { Text("Nombre del comercio *") }, singleLine = true)
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email Gmail dueño *") }, singleLine = true)

                Text("Días rápidos:", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(7, 15, 30, 365).forEach { preset ->
                        FilterChip(
                            selected = dias == preset.toString(),
                            onClick = { dias = preset.toString() },
                            label = { Text("${preset}d", fontSize = 11.sp) }
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = maxAdmins,
                        onValueChange = { maxAdmins = it.filter(Char::isDigit) },
                        label = { Text("Máx Admins") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = maxVendedores,
                        onValueChange = { maxVendedores = it.filter(Char::isDigit) },
                        label = { Text("Máx Vend.") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = dias,
                        onValueChange = { dias = it.filter(Char::isDigit) },
                        label = { Text("Días licencia") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = maxDispositivos,
                        onValueChange = { maxDispositivos = it.filter(Char::isDigit) },
                        label = { Text("Máx Equipos") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                }
                OutlinedTextField(
                    value = offlineHours,
                    onValueChange = { offlineHours = it.filter(Char::isDigit) },
                    label = { Text("Horas máx. offline") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val d = (dias.toIntOrNull() ?: 30).coerceAtLeast(1)
                    val now = System.currentTimeMillis()
                    val base = initial ?: Negocio()
                    onSave(
                        base.copy(
                            nombreComercio = nombre.ifBlank { "Comercio Kazita" },
                            duenoPrincipalEmail = email.trim().lowercase(),
                            esTiendaPropiaSuperUsuario = isOwnStore,
                            maxAdmins = (maxAdmins.toIntOrNull() ?: 1).coerceIn(1, 100),
                            maxVendedores = (maxVendedores.toIntOrNull() ?: 0).coerceIn(0, 500),
                            maxDispositivos = (maxDispositivos.toIntOrNull() ?: 2).coerceIn(1, 20),
                            diasHabilitados = d,
                            fechaInicioMs = now,
                            fechaVencimientoMs = now + d * 86_400_000L,
                            maxHorasOffline = (offlineHours.toIntOrNull() ?: 24).coerceIn(1, 720)
                        )
                    )
                },
                colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant)
            ) {
                Text("Guardar")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } }
    )
}
