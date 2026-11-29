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
fun KazitaNuevaVentaScreen(
    role: KazitaRole,
    productos: List<Producto>,
    vendedores: List<Vendedor>,
    ventas: List<Venta>,
    activeVendedor: Vendedor?,
    onSelectVendedor: (String) -> Unit,
    onRegistrarVenta: (String, Map<String, Int>) -> Result<Venta>,
    onAnularVenta: (String) -> Unit,
    onGoToEncargos: () -> Unit
) {
    val cart = remember { mutableStateMapOf<String, Int>() }
    var feedback by remember { mutableStateOf<String?>(null) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    val selectedSellerId = activeVendedor?.id ?: vendedores.firstOrNull()?.id.orEmpty()
    val prodMap = remember(productos) { productos.associateBy { it.id } }
    val cartTotal = cart.entries.sumOf { (id, qty) -> (prodMap[id]?.precioVenta ?: 0.0) * qty }
    val cartCount = cart.values.sum()

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Nueva Venta en Mostrador", fontWeight = FontWeight.Bold, fontSize = 19.sp)
            Text(
                text = "Descuenta stock automáticamente y asigna la venta al vendedor activo.",
                fontSize = 12.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }

        if (vendedores.isNotEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Vendedor en caja", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            vendedores.filter { it.activo }.take(3).forEach { vend ->
                                val selected = vend.id == selectedSellerId
                                FilterChip(
                                    selected = selected,
                                    onClick = { onSelectVendedor(vend.id) },
                                    label = { Text(vend.nombre.substringBefore(" "), fontSize = 12.sp) }
                                )
                            }
                        }
                    }
                }
            }
        }

        if (!errorMsg.isNullOrBlank()) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFFEF2F2))) {
                    Text(errorMsg!!, color = DangerRed, fontSize = 12.sp, modifier = Modifier.padding(12.dp))
                }
            }
        }
        if (!feedback.isNullOrBlank()) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFECFDF5))) {
                    Text(feedback!!, color = EmeraldDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(12.dp))
                }
            }
        }

        items(productos.filter { it.activo }, key = { it.id }) { prod ->
            val inCart = cart[prod.id] ?: 0
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(prod.nombre, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(formatMoney(prod.precioVenta), fontWeight = FontWeight.ExtraBold, color = CoralVibrant, fontSize = 14.sp)
                            Text(
                                text = if (prod.stock == 0) "Sin stock" else "Disp: ${prod.stock}",
                                fontSize = 12.sp,
                                color = if (prod.stock == 0) DangerRed else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    if (prod.stock == 0) {
                        if (prod.permitirEncargoSinStock) {
                            OutlinedButton(
                                onClick = onGoToEncargos,
                                shape = RoundedCornerShape(12.dp),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                            ) {
                                Text("Encargar", fontSize = 12.sp)
                            }
                        } else {
                            OutlinedButton(
                                onClick = {},
                                enabled = false,
                                shape = RoundedCornerShape(12.dp),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                            ) {
                                Text("Sin encargo", fontSize = 11.sp)
                            }
                        }
                    } else {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            IconButton(
                                onClick = {
                                    if (inCart > 1) cart[prod.id] = inCart - 1 else cart.remove(prod.id)
                                },
                                enabled = inCart > 0
                            ) {
                                Icon(Icons.Rounded.RemoveCircleOutline, contentDescription = "Quitar")
                            }
                            Text("$inCart", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                            IconButton(
                                onClick = {
                                    if (inCart < prod.stock) cart[prod.id] = inCart + 1
                                },
                                enabled = inCart < prod.stock
                            ) {
                                Icon(Icons.Rounded.AddCircle, contentDescription = "Agregar", tint = EmeraldDeep)
                            }
                        }
                    }
                }
            }
        }

        if (cartCount > 0) {
            item {
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = EmeraldDeep)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text("$cartCount producto(s)", color = Color.White.copy(alpha = 0.8f), fontSize = 12.sp)
                            Text(formatMoney(cartTotal), color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
                        }
                        Button(
                            onClick = {
                                errorMsg = null
                                feedback = null
                                val res = onRegistrarVenta(selectedSellerId, cart.toMap())
                                res.onSuccess { v ->
                                    cart.clear()
                                    feedback = "Venta registrada por ${formatMoney(v.totalVenta)}"
                                }.onFailure { err ->
                                    errorMsg = err.message
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Text("Cobrar Venta", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        item {
            Spacer(Modifier.height(6.dp))
            Text("Historial de Ventas Recientes", fontWeight = FontWeight.Bold, fontSize = 16.sp)
        }

        items(ventas.take(15), key = { it.id }) { venta ->
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = venta.items.joinToString(", ") { "${it.cantidad}x ${it.nombre}" },
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 13.sp
                        )
                        Text(
                            text = "${venta.vendedorNombre} · ${if (venta.anulada) "ANULADA" else "Completada"}",
                            fontSize = 11.sp,
                            color = if (venta.anulada) DangerRed else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text(
                            text = formatMoney(venta.totalVenta),
                            fontWeight = FontWeight.Bold,
                            color = if (venta.anulada) SlateSecondary else CoralVibrant
                        )
                        if (role == KazitaRole.ADMIN && !venta.anulada) {
                            TextButton(onClick = { onAnularVenta(venta.id) }) {
                                Text("Anular", fontSize = 11.sp, color = DangerRed)
                            }
                        }
                    }
                }
            }
        }
    }
}
