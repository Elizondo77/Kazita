package com.kazita.app.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kazita.app.model.*
import com.kazita.app.theme.*
import com.kazita.app.ui.components.openWhatsAppUrl

@Composable
fun KazitaEncargosScreen(
    role: KazitaRole,
    storeName: String,
    encargos: List<Encargo>,
    productos: List<Producto>,
    activeVendedor: Vendedor?,
    onCrearEncargo: (String, Int, String, String, Double, String) -> Unit,
    onActualizarEncargo: (String, Double?, EstadoEncargo?, String?, Boolean?) -> Unit
) {
    val context = LocalContext.current
    val isAdmin = role == KazitaRole.ADMIN
    var filter by remember { mutableStateOf<EstadoEncargo?>(null) }
    var newModalOpen by remember { mutableStateOf(false) }
    var editingEncargo by remember { mutableStateOf<Encargo?>(null) }

    val activos = encargos.filter { it.estado != EstadoEncargo.COMPLETADO && it.estado != EstadoEncargo.CANCELADO }
    val senasCaja = activos.sumOf { it.montoSena }
    val saldoPendiente = activos.sumOf { maxOf(0.0, it.totalEncargo - it.montoSena) }
    val prodMap = remember(productos) { productos.associateBy { it.id } }

    val filtered = if (filter == null) encargos else encargos.filter { it.estado == filter }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Encargos y Señas", fontWeight = FontWeight.Bold, fontSize = 19.sp)
                    Text(
                        text = "Control de caja de señas ($) separado y avisos de reposición.",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Button(
                    onClick = { newModalOpen = true },
                    colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Nuevo", fontWeight = FontWeight.Bold)
                }
            }
        }

        item {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = EmeraldDeep)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text("Señas en Caja ($)", color = Color.White.copy(alpha = 0.8f), fontSize = 11.sp)
                        Text(formatMoney(senasCaja), color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text("Saldo por Cobrar", color = Color.White.copy(alpha = 0.8f), fontSize = 11.sp)
                        Text(formatMoney(saldoPendiente), color = CoralVibrant, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
                    }
                }
            }
        }

        item {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                FilterChip(selected = filter == null, onClick = { filter = null }, label = { Text("Todos") })
                FilterChip(
                    selected = filter == EstadoEncargo.PENDIENTE_SENA,
                    onClick = { filter = EstadoEncargo.PENDIENTE_SENA },
                    label = { Text("Pend. Seña") }
                )
                FilterChip(
                    selected = filter == EstadoEncargo.SENADO_CONSULTA,
                    onClick = { filter = EstadoEncargo.SENADO_CONSULTA },
                    label = { Text("Señado") }
                )
                FilterChip(
                    selected = filter == EstadoEncargo.LISTO_ENTREGAR,
                    onClick = { filter = EstadoEncargo.LISTO_ENTREGAR },
                    label = { Text("Listo") }
                )
            }
        }

        items(filtered, key = { it.id }) { enc ->
            val saldo = maxOf(0.0, enc.totalEncargo - enc.montoSena)
            val prod = prodMap[enc.productoId]
            val isActive = enc.estado != EstadoEncargo.COMPLETADO && enc.estado != EstadoEncargo.CANCELADO
            val isRestocked = isActive && (prod?.stock ?: 0) > 0

            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(modifier = Modifier.padding(15.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(enc.estado.label, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = EmeraldDeep)
                            Text("${enc.cantidad}× ${enc.productoNombre}", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        }
                        Text(formatMoney(enc.totalEncargo), fontWeight = FontWeight.ExtraBold, color = CoralVibrant, fontSize = 16.sp)
                    }

                    Text(
                        text = "Cliente: ${enc.clienteNombre} (${enc.clienteTelefono})",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        text = "Seña: ${formatMoney(enc.montoSena)} · Saldo: ${formatMoney(saldo)} · ${if (enc.aprobadoAdmin) "Aprobado Admin" else "Pendiente Admin"}",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    if (enc.notaConsulta.isNotBlank()) {
                        Text(enc.notaConsulta, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }

                    if (isRestocked && prod != null) {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = Color(0xFFECFDF5)),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    text = "¡Stock disponible (${prod.stock} uds.)! Avisa al cliente.",
                                    color = EmeraldDeep,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 12.sp
                                )
                                Button(
                                    onClick = {
                                        val msg = "Hola ${enc.clienteNombre}, ¡buenas noticias de $storeName! Ya ingresó nuevamente stock de ${enc.productoNombre} (pediste ${enc.cantidad} u.). Escríbenos para coordinar el retiro."
                                        openWhatsAppUrl(context, enc.clienteTelefono, msg)
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = EmeraldDeep),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Icon(Icons.Rounded.Chat, contentDescription = null, modifier = Modifier.size(16.dp), tint = CoralVibrant)
                                    Spacer(Modifier.width(6.dp))
                                    Text("Avisar reposición por WhatsApp", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }

                    if (isActive) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = { editingEncargo = enc },
                                shape = RoundedCornerShape(10.dp),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Text("Seña / Nota", fontSize = 11.sp)
                            }
                            if (isAdmin && !enc.aprobadoAdmin) {
                                Button(
                                    onClick = {
                                        val nextState = if (enc.montoSena > 0) EstadoEncargo.LISTO_ENTREGAR else EstadoEncargo.SENADO_CONSULTA
                                        onActualizarEncargo(enc.id, null, nextState, null, true)
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = EmeraldDeep),
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                                ) {
                                    Text("Aprobar", fontSize = 11.sp)
                                }
                            }
                            if (enc.estado == EstadoEncargo.LISTO_ENTREGAR) {
                                Button(
                                    onClick = {
                                        onActualizarEncargo(enc.id, null, EstadoEncargo.COMPLETADO, null, null)
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                                ) {
                                    Text("Entregar", fontSize = 11.sp)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    val encargableProductos = remember(productos) {
        productos.filter { it.activo && (it.stock > 0 || it.permitirEncargoSinStock) }
    }

    if (newModalOpen) {
        NewEncargoDialog(
            productos = encargableProductos,
            onDismiss = { newModalOpen = false },
            onCreate = { prodId, qty, cli, tel, sena, nota ->
                onCrearEncargo(prodId, qty, cli, tel, sena, nota)
                newModalOpen = false
            }
        )
    }

    editingEncargo?.let { target ->
        EditEncargoDialog(
            encargo = target,
            onDismiss = { editingEncargo = null },
            onSave = { sena, nota ->
                val nextEst = if (target.estado == EstadoEncargo.PENDIENTE_SENA && sena > 0) EstadoEncargo.SENADO_CONSULTA else target.estado
                onActualizarEncargo(target.id, sena, nextEst, nota, null)
                editingEncargo = null
            }
        )
    }
}

@Composable
private fun NewEncargoDialog(
    productos: List<Producto>,
    onDismiss: () -> Unit,
    onCreate: (String, Int, String, String, Double, String) -> Unit
) {
    var selectedProdId by remember(productos) {
        mutableStateOf(productos.firstOrNull { it.stock == 0 }?.id ?: productos.firstOrNull()?.id.orEmpty())
    }
    var qty by remember { mutableStateOf("1") }
    var cliente by remember { mutableStateOf("") }
    var telefono by remember { mutableStateOf("") }
    var sena by remember { mutableStateOf("0") }
    var nota by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Nuevo Encargo", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (productos.isEmpty()) {
                    Text(
                        text = "No hay productos habilitados que admitan encargos en este momento.",
                        fontSize = 12.sp,
                        color = DangerRed
                    )
                } else {
                    Text(
                        text = "Producto: ${productos.firstOrNull { it.id == selectedProdId }?.nombre ?: "Seleccionar"}",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        productos.forEach { prod ->
                            FilterChip(
                                selected = prod.id == selectedProdId,
                                onClick = { selectedProdId = prod.id },
                                label = { Text(prod.nombre.take(20), fontSize = 11.sp) }
                            )
                        }
                    }
                }
                OutlinedTextField(value = cliente, onValueChange = { cliente = it }, label = { Text("Nombre del cliente *") }, singleLine = true)
                OutlinedTextField(
                    value = telefono,
                    onValueChange = { telefono = it },
                    label = { Text("WhatsApp / Teléfono *") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    singleLine = true
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = qty,
                        onValueChange = { qty = it.filter(Char::isDigit) },
                        label = { Text("Cantidad") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = sena,
                        onValueChange = { sena = it },
                        label = { Text("Seña ($)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                }
                OutlinedTextField(value = nota, onValueChange = { nota = it }, label = { Text("Nota de consulta") })
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (selectedProdId.isNotBlank() && cliente.isNotBlank() && telefono.isNotBlank()) {
                        onCreate(selectedProdId, qty.toIntOrNull() ?: 1, cliente, telefono, sena.toDoubleOrNull() ?: 0.0, nota)
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant)
            ) {
                Text("Guardar Encargo")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } }
    )
}

@Composable
private fun EditEncargoDialog(
    encargo: Encargo,
    onDismiss: () -> Unit,
    onSave: (Double, String) -> Unit
) {
    var sena by remember { mutableStateOf(encargo.montoSena.toString()) }
    var nota by remember { mutableStateOf(encargo.notaConsulta) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Editar Seña y Nota", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("${encargo.cantidad}× ${encargo.productoNombre}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                OutlinedTextField(
                    value = sena,
                    onValueChange = { sena = it },
                    label = { Text("Seña en caja ($)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true
                )
                OutlinedTextField(value = nota, onValueChange = { nota = it }, label = { Text("Nota Vendedor ↔ Admin") })
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(sena.toDoubleOrNull() ?: 0.0, nota) },
                colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant)
            ) {
                Text("Guardar")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } }
    )
}
