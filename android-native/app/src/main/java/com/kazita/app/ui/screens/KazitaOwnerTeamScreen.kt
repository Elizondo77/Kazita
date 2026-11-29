package com.kazita.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kazita.app.model.*
import com.kazita.app.theme.*

@Composable
fun KazitaOwnerTeamScreen(
    negocio: Negocio,
    miembros: List<MiembroEquipo>,
    ventas: List<Venta>,
    hideMonetaryStats: Boolean,
    feedbackMessage: String?,
    onSaveMiembro: (String?, String, String, String, Boolean, String) -> Unit,
    onRemoveMiembro: (MiembroEquipo) -> Unit
) {
    var modalOpen by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf<MiembroEquipo?>(null) }

    val negMembers = miembros.filter { it.negocioId == negocio.id }
    val completadas = ventas.filter { !it.anulada && it.estado == EstadoVenta.COMPLETADA }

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
                    Text("Equipo y Cupos Google", fontWeight = FontWeight.Bold, fontSize = 19.sp)
                    Text(
                        text = "Admins: ${negocio.adminsUtilizados}/${negocio.maxAdmins} · Vendedores: ${negocio.vendedoresUtilizados}/${negocio.maxVendedores}",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Button(
                    onClick = {
                        editing = null
                        modalOpen = true
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Icon(Icons.Rounded.PersonAdd, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Agregar", fontWeight = FontWeight.Bold)
                }
            }
        }

        if (!feedbackMessage.isNullOrBlank()) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFFEF2F2))) {
                    Text(feedbackMessage, color = DangerRed, fontSize = 12.sp, modifier = Modifier.padding(12.dp))
                }
            }
        }

        items(negMembers, key = { it.id }) { m ->
            val memberSales = completadas.filter { it.vendedorNombre.equals(m.nombre, ignoreCase = true) || it.vendedorId == m.id }
            val totalVendido = memberSales.sumOf { it.totalVenta }

            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(m.nombre, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                            Text(m.email, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Text(
                            text = if (m.rol == "admin") "ADMIN" else "VENDEDOR",
                            fontWeight = FontWeight.Bold,
                            fontSize = 11.sp,
                            color = if (m.rol == "admin") CoralVibrant else EmeraldDeep
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = if (m.activo) "Activo" else "Pausado",
                            fontSize = 12.sp,
                            color = if (m.activo) EmeraldDeep else DangerRed,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = if (hideMonetaryStats) "Vendido: $ ••••" else "Vendido: ${formatMoney(totalVendido)}",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                editing = m
                                modalOpen = true
                            },
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                        ) {
                            Text("Editar", fontSize = 11.sp)
                        }
                        if (!m.email.equals(negocio.duenoPrincipalEmail, ignoreCase = true)) {
                            TextButton(onClick = { onRemoveMiembro(m) }) {
                                Text("Quitar", fontSize = 11.sp, color = DangerRed)
                            }
                        }
                    }
                }
            }
        }
    }

    if (modalOpen) {
        MiembroDialog(
            initial = editing,
            onDismiss = { modalOpen = false },
            onSave = { email, nombre, rol, activo, wa ->
                onSaveMiembro(editing?.id, email, nombre, rol, activo, wa)
                modalOpen = false
            }
        )
    }
}

@Composable
private fun MiembroDialog(
    initial: MiembroEquipo?,
    onDismiss: () -> Unit,
    onSave: (String, String, String, Boolean, String) -> Unit
) {
    var email by remember { mutableStateOf(initial?.email ?: "") }
    var nombre by remember { mutableStateOf(initial?.nombre ?: "") }
    var rol by remember { mutableStateOf(initial?.rol ?: "vendedor") }
    var activo by remember { mutableStateOf(initial?.activo ?: true) }
    var whatsapp by remember { mutableStateOf(initial?.whatsapp ?: "") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Habilitar Miembro Google" else "Editar Miembro", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    enabled = initial == null,
                    label = { Text("Correo Google *") },
                    singleLine = true
                )
                OutlinedTextField(value = nombre, onValueChange = { nombre = it }, label = { Text("Nombre") }, singleLine = true)
                OutlinedTextField(value = whatsapp, onValueChange = { whatsapp = it }, label = { Text("WhatsApp (dígitos)") }, singleLine = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = rol == "vendedor", onClick = { rol = "vendedor" }, label = { Text("Vendedor") })
                    FilterChip(selected = rol == "admin", onClick = { rol = "admin" }, label = { Text("Admin") })
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Cuenta activa", fontSize = 13.sp)
                    Switch(checked = activo, onCheckedChange = { activo = it })
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (email.contains("@")) onSave(email, nombre, rol, activo, whatsapp)
                },
                colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant)
            ) {
                Text("Guardar")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } }
    )
}
