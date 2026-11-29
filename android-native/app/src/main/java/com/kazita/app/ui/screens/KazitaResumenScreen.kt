package com.kazita.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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
import com.kazita.app.ui.components.KazitaBrandLogoImage

@Composable
fun KazitaResumenScreen(
    role: KazitaRole,
    config: KazitaStoreConfig,
    productos: List<Producto>,
    ventas: List<Venta>,
    encargos: List<Encargo>,
    activeVendedor: Vendedor?,
    onUpdateStoreName: (String) -> Unit,
    onNavigate: (KazitaTab) -> Unit
) {
    val isAdmin = role == KazitaRole.ADMIN
    var editingName by remember { mutableStateOf(false) }
    var draftName by remember(config.nombreComercio) { mutableStateOf(config.nombreComercio) }

    val completadas = ventas.filter { !it.anulada && it.estado == EstadoVenta.COMPLETADA }
    val ventasDelDia = completadas.sumOf { it.totalVenta }
    val stockValorado = productos.filter { it.activo }.sumOf { it.precioVenta * it.stock }
    val totalUnidades = productos.filter { it.activo }.sumOf { it.stock }
    val senasRecibidas = encargos
        .filter { it.estado != EstadoEncargo.COMPLETADO && it.estado != EstadoEncargo.CANCELADO }
        .sumOf { it.montoSena }
    val lowStock = productos.filter { it.activo && it.stock <= it.stockMinimo }

    val mySales = activeVendedor?.let { v -> completadas.filter { it.vendedorId == v.id } } ?: completadas
    val myVendido = mySales.sumOf { it.totalVenta }

    val hideValues = isAdmin && config.ocultarStockValoradoYCostos

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Store header card with editable name & Kazita brand badge
        Card(
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = "MI RESUMEN DE HOY",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = CoralVibrant
                )
                if (editingName && isAdmin) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = draftName,
                            onValueChange = { draftName = it },
                            singleLine = true,
                            label = { Text("Nombre del comercio") },
                            modifier = Modifier.weight(1f)
                        )
                        Button(
                            onClick = {
                                if (draftName.isNotBlank()) onUpdateStoreName(draftName.trim())
                                editingName = false
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = EmeraldDeep)
                        ) {
                            Text("Guardar")
                        }
                    }
                } else {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        KazitaBrandLogoImage(width = 76.dp, height = 56.dp)
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = config.nombreComercio,
                                fontSize = 20.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = if (isAdmin) "Vista de Dueño / Administrador" else "Mostrador · ${activeVendedor?.nombre ?: "Vendedor"}",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        if (isAdmin) {
                            IconButton(onClick = { editingName = true }) {
                                Icon(Icons.Rounded.Edit, contentDescription = "Editar nombre", tint = EmeraldDeep)
                            }
                        }
                    }
                }
            }
        }

        // Main Metrics Grid
        if (isAdmin) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = EmeraldDeep),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Stock Valorado", fontSize = 12.sp, color = Color.White.copy(alpha = 0.8f))
                        Text(
                            text = if (hideValues) "$ ••••" else formatMoney(stockValorado),
                            fontSize = 20.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White
                        )
                        Text("$totalUnidades uds. activas", fontSize = 11.sp, color = Color.White.copy(alpha = 0.7f))
                    }
                }
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = CoralVibrant),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Ventas del Día", fontSize = 12.sp, color = Color.White.copy(alpha = 0.9f))
                        Text(
                            text = if (hideValues) "$ ••••" else formatMoney(ventasDelDia),
                            fontSize = 20.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White
                        )
                        Text("${completadas.size} operaciones", fontSize = 11.sp, color = Color.White.copy(alpha = 0.85f))
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Señas en Caja", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(
                            text = if (hideValues) "$ ••••" else formatMoney(senasRecibidas),
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = EmeraldDeep
                        )
                    }
                }
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Alertas de Stock", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(
                            text = "${lowStock.size} productos",
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (lowStock.isNotEmpty()) AmberStock else EmeraldDeep
                        )
                    }
                }
            }
        } else {
            // Vendedor counter-safe summary (earnings hidden inside Gear / Tuerca!)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = EmeraldDeep),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Mis Ventas Hoy", fontSize = 12.sp, color = Color.White.copy(alpha = 0.8f))
                        Text(
                            text = formatMoney(myVendido),
                            fontSize = 20.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White
                        )
                        Text("${mySales.size} operaciones", fontSize = 11.sp, color = Color.White.copy(alpha = 0.75f))
                    }
                }
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Señas Activas", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(
                            text = formatMoney(senasRecibidas),
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Bold,
                            color = CoralVibrant
                        )
                        Text("Control en Tuerca", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }

        // Quick Actions
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Button(
                onClick = { onNavigate(KazitaTab.NUEVA_VENTA) },
                colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp)
            ) {
                Icon(Icons.Rounded.ShoppingBag, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Nueva Venta", fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }
            OutlinedButton(
                onClick = { onNavigate(KazitaTab.ENCARGOS) },
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp)
            ) {
                Icon(Icons.Rounded.Assignment, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Encargos", fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }
        }

        // Low stock alerts list
        if (lowStock.isNotEmpty()) {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Rounded.Warning, contentDescription = null, tint = AmberStock)
                        Text("Productos para reponer", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    }
                    lowStock.forEach { p ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(p.nombre, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                Text(
                                    text = "${p.categoria} · Mínimo ${p.stockMinimo}",
                                    fontSize = 11.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Text(
                                text = if (p.stock == 0) "SIN STOCK" else "${p.stock} uds.",
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp,
                                color = if (p.stock == 0) DangerRed else AmberStock
                            )
                        }
                    }
                }
            }
        }
    }
}
