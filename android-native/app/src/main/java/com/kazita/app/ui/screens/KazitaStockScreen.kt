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
import com.kazita.app.model.KazitaRole
import com.kazita.app.model.Producto
import com.kazita.app.theme.*

@Composable
fun KazitaStockScreen(
    role: KazitaRole,
    productos: List<Producto>,
    hideMonetaryValues: Boolean,
    onSaveProducto: (
        id: String?,
        nombre: String,
        categoria: String,
        stock: Int,
        stockMinimo: Int,
        precioVenta: Double,
        costoCompra: Double,
        gananciaVendedorFija: Double,
        descripcion: String,
        colores: List<String>,
        activo: Boolean
    ) -> Unit,
    onDeleteProducto: (String) -> Unit
) {
    val isAdmin = role == KazitaRole.ADMIN
    var queryText by remember { mutableStateOf("") }
    var editingProd by remember { mutableStateOf<Producto?>(null) }
    var modalOpen by remember { mutableStateOf(false) }

    val filtered = remember(productos, queryText) {
        val q = queryText.trim().lowercase()
        if (q.isEmpty()) productos
        else productos.filter {
            it.nombre.lowercase().contains(q) || it.categoria.lowercase().contains(q)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text("Stock y Productos", fontWeight = FontWeight.Bold, fontSize = 19.sp)
                Text(
                    text = "${productos.size} artículos · ${productos.sumOf { it.stock }} unidades",
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            if (isAdmin) {
                Button(
                    onClick = {
                        editingProd = null
                        modalOpen = true
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Nuevo", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
            }
        }

        OutlinedTextField(
            value = queryText,
            onValueChange = { queryText = it },
            leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
            placeholder = { Text("Buscar por nombre o categoría...") },
            singleLine = true,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        )

        LazyColumn(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxSize()
        ) {
            items(filtered, key = { it.id }) { prod ->
                val isLow = prod.stock <= prod.stockMinimo
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(
                        modifier = Modifier.padding(15.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(prod.categoria, fontSize = 11.sp, color = EmeraldDeep, fontWeight = FontWeight.SemiBold)
                                Text(prod.nombre, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                            }
                            Text(
                                text = formatMoney(prod.precioVenta),
                                fontSize = 17.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = CoralVibrant
                            )
                        }

                        if (prod.descripcion.isNotBlank()) {
                            Text(prod.descripcion, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = if (prod.stock == 0) "Agotado (0 uds.)" else "Stock: ${prod.stock} uds.",
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp,
                                color = if (prod.stock == 0) DangerRed else if (isLow) AmberStock else EmeraldDeep
                            )

                            if (isAdmin) {
                                Text(
                                    text = if (hideMonetaryValues) "Costo: $ ••••" else "Costo: ${formatMoney(prod.costoCompra)} · Com: ${formatMoney(prod.gananciaVendedorFija)}",
                                    fontSize = 11.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }

                        if (isAdmin) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = {
                                        editingProd = prod
                                        modalOpen = true
                                    },
                                    shape = RoundedCornerShape(12.dp),
                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                ) {
                                    Text("Editar", fontSize = 12.sp)
                                }
                                TextButton(onClick = { onDeleteProducto(prod.id) }) {
                                    Text("Eliminar", fontSize = 12.sp, color = DangerRed)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (modalOpen) {
        ProductoEditorDialog(
            initial = editingProd,
            onDismiss = { modalOpen = false },
            onSave = { nombre, cat, stock, min, precio, costo, comision, desc ->
                onSaveProducto(editingProd?.id, nombre, cat, stock, min, precio, costo, comision, desc, editingProd?.colores ?: emptyList(), true)
                modalOpen = false
            }
        )
    }
}

@Composable
private fun ProductoEditorDialog(
    initial: Producto?,
    onDismiss: () -> Unit,
    onSave: (String, String, Int, Int, Double, Double, Double, String) -> Unit
) {
    var nombre by remember { mutableStateOf(initial?.nombre ?: "") }
    var categoria by remember { mutableStateOf(initial?.categoria ?: "General") }
    var stock by remember { mutableStateOf((initial?.stock ?: 10).toString()) }
    var stockMin by remember { mutableStateOf((initial?.stockMinimo ?: 5).toString()) }
    var precio by remember { mutableStateOf((initial?.precioVenta ?: 0.0).toString()) }
    var costo by remember { mutableStateOf((initial?.costoCompra ?: 0.0).toString()) }
    var comision by remember { mutableStateOf((initial?.gananciaVendedorFija ?: 0.0).toString()) }
    var descripcion by remember { mutableStateOf(initial?.descripcion ?: "") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Nuevo Producto" else "Editar Producto", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = nombre, onValueChange = { nombre = it }, label = { Text("Nombre *") }, singleLine = true)
                OutlinedTextField(value = categoria, onValueChange = { categoria = it }, label = { Text("Categoría") }, singleLine = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = precio,
                        onValueChange = { precio = it },
                        label = { Text("Precio ($)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = costo,
                        onValueChange = { costo = it },
                        label = { Text("Costo ($)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = comision,
                        onValueChange = { comision = it },
                        label = { Text("Ganancia Vend. ($)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = stock,
                        onValueChange = { stock = it.filter(Char::isDigit) },
                        label = { Text("Stock") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                }
                OutlinedTextField(
                    value = stockMin,
                    onValueChange = { stockMin = it.filter(Char::isDigit) },
                    label = { Text("Stock Mínimo Alerta") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true
                )
                OutlinedTextField(value = descripcion, onValueChange = { descripcion = it }, label = { Text("Descripción") })
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (nombre.isNotBlank()) {
                        onSave(
                            nombre,
                            categoria,
                            stock.toIntOrNull() ?: 0,
                            stockMin.toIntOrNull() ?: 5,
                            precio.toDoubleOrNull() ?: 0.0,
                            costo.toDoubleOrNull() ?: 0.0,
                            comision.toDoubleOrNull() ?: 0.0,
                            descripcion
                        )
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant)
            ) {
                Text("Guardar Cambios", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancelar") }
        }
    )
}
