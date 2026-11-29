package com.kazita.app.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kazita.app.model.KazitaRole
import com.kazita.app.model.Producto
import com.kazita.app.theme.*

private enum class StockFilterMode {
    TODOS,
    HABILITADOS,
    DESHABILITADOS,
    AGOTADOS
}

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
        activo: Boolean,
        permitirEncargoSinStock: Boolean
    ) -> Unit,
    onDeleteProducto: (String) -> Unit
) {
    val isAdmin = role == KazitaRole.ADMIN
    var queryText by remember { mutableStateOf("") }
    var filterMode by remember { mutableStateOf(StockFilterMode.TODOS) }
    var editingProd by remember { mutableStateOf<Producto?>(null) }
    var modalOpen by remember { mutableStateOf(false) }

    val filtered = remember(productos, queryText, filterMode) {
        val q = queryText.trim().lowercase()
        productos.filter { prod ->
            val matchesFilter = when (filterMode) {
                StockFilterMode.TODOS -> true
                StockFilterMode.HABILITADOS -> prod.activo
                StockFilterMode.DESHABILITADOS -> !prod.activo
                StockFilterMode.AGOTADOS -> prod.stock <= 0
            }
            if (!matchesFilter) return@filter false
            if (q.isEmpty()) true
            else prod.nombre.lowercase().contains(q) || prod.categoria.lowercase().contains(q)
        }
    }

    val disabledCount = remember(productos) { productos.count { !it.activo } }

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

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            FilterChip(
                selected = filterMode == StockFilterMode.TODOS,
                onClick = { filterMode = StockFilterMode.TODOS },
                label = { Text("Todos (${productos.size})", fontSize = 12.sp) }
            )
            FilterChip(
                selected = filterMode == StockFilterMode.HABILITADOS,
                onClick = { filterMode = StockFilterMode.HABILITADOS },
                label = { Text("Habilitados", fontSize = 12.sp) }
            )
            FilterChip(
                selected = filterMode == StockFilterMode.DESHABILITADOS,
                onClick = { filterMode = StockFilterMode.DESHABILITADOS },
                label = { Text("Deshabilitados ($disabledCount)", fontSize = 12.sp) }
            )
            FilterChip(
                selected = filterMode == StockFilterMode.AGOTADOS,
                onClick = { filterMode = StockFilterMode.AGOTADOS },
                label = { Text("Agotados", fontSize = 12.sp) }
            )
        }

        LazyColumn(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxSize()
        ) {
            items(filtered, key = { it.id }) { prod ->
                val isLow = prod.stock <= prod.stockMinimo
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    modifier = Modifier.alpha(if (prod.activo) 1f else 0.72f)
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
                                Text(
                                    text = if (prod.activo) prod.categoria else "${prod.categoria} · Deshabilitado",
                                    fontSize = 11.sp,
                                    color = if (prod.activo) EmeraldDeep else DangerRed,
                                    fontWeight = FontWeight.SemiBold
                                )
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

                            Text(
                                text = if (prod.permitirEncargoSinStock) "Encargo sin stock: Sí" else "Encargo sin stock: No",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (prod.permitirEncargoSinStock) EmeraldDeep else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }

                        if (isAdmin) {
                            Text(
                                text = if (hideMonetaryValues) "Costo: $ ••••" else "Costo: ${formatMoney(prod.costoCompra)} · Com: ${formatMoney(prod.gananciaVendedorFija)}",
                                fontSize = 11.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                OutlinedButton(
                                    onClick = {
                                        onSaveProducto(
                                            prod.id,
                                            prod.nombre,
                                            prod.categoria,
                                            prod.stock,
                                            prod.stockMinimo,
                                            prod.precioVenta,
                                            prod.costoCompra,
                                            prod.gananciaVendedorFija,
                                            prod.descripcion,
                                            prod.colores,
                                            !prod.activo,
                                            prod.permitirEncargoSinStock
                                        )
                                    },
                                    shape = RoundedCornerShape(12.dp),
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(
                                        imageVector = if (prod.activo) Icons.Rounded.Visibility else Icons.Rounded.VisibilityOff,
                                        contentDescription = null,
                                        modifier = Modifier.size(15.dp),
                                        tint = if (prod.activo) EmeraldDeep else DangerRed
                                    )
                                    Spacer(Modifier.width(4.dp))
                                    Text(
                                        text = if (prod.activo) "Habilitado" else "Deshabilitado",
                                        fontSize = 11.sp,
                                        color = if (prod.activo) EmeraldDeep else DangerRed
                                    )
                                }

                                OutlinedButton(
                                    onClick = {
                                        onSaveProducto(
                                            prod.id,
                                            prod.nombre,
                                            prod.categoria,
                                            prod.stock,
                                            prod.stockMinimo,
                                            prod.precioVenta,
                                            prod.costoCompra,
                                            prod.gananciaVendedorFija,
                                            prod.descripcion,
                                            prod.colores,
                                            prod.activo,
                                            !prod.permitirEncargoSinStock
                                        )
                                    },
                                    shape = RoundedCornerShape(12.dp),
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(
                                        imageVector = if (prod.permitirEncargoSinStock) Icons.Rounded.Assignment else Icons.Rounded.Block,
                                        contentDescription = null,
                                        modifier = Modifier.size(15.dp),
                                        tint = if (prod.permitirEncargoSinStock) EmeraldDeep else SlateSecondary
                                    )
                                    Spacer(Modifier.width(4.dp))
                                    Text(
                                        text = if (prod.permitirEncargoSinStock) "Encargo: Sí" else "Encargo: No",
                                        fontSize = 11.sp,
                                        color = if (prod.permitirEncargoSinStock) EmeraldDeep else SlateSecondary
                                    )
                                }
                            }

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
            onSave = { nombre, cat, stock, min, precio, costo, comision, desc, activo, permitirEncargo ->
                onSaveProducto(
                    editingProd?.id,
                    nombre,
                    cat,
                    stock,
                    min,
                    precio,
                    costo,
                    comision,
                    desc,
                    editingProd?.colores ?: emptyList(),
                    activo,
                    permitirEncargo
                )
                modalOpen = false
            }
        )
    }
}

@Composable
private fun ProductoEditorDialog(
    initial: Producto?,
    onDismiss: () -> Unit,
    onSave: (String, String, Int, Int, Double, Double, Double, String, Boolean, Boolean) -> Unit
) {
    var nombre by remember { mutableStateOf(initial?.nombre ?: "") }
    var categoria by remember { mutableStateOf(initial?.categoria ?: "General") }
    var stock by remember { mutableStateOf((initial?.stock ?: 10).toString()) }
    var stockMin by remember { mutableStateOf((initial?.stockMinimo ?: 5).toString()) }
    var precio by remember { mutableStateOf((initial?.precioVenta ?: 0.0).toString()) }
    var costo by remember { mutableStateOf((initial?.costoCompra ?: 0.0).toString()) }
    var comision by remember { mutableStateOf((initial?.gananciaVendedorFija ?: 0.0).toString()) }
    var descripcion by remember { mutableStateOf(initial?.descripcion ?: "") }
    var activo by remember { mutableStateOf(initial?.activo ?: true) }
    var permitirEncargoSinStock by remember { mutableStateOf(initial?.permitirEncargoSinStock ?: true) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Nuevo Producto" else "Editar Producto", fontWeight = FontWeight.Bold) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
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

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Producto habilitado", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                        Text("Visible en catálogo y ventas", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Switch(checked = activo, onCheckedChange = { activo = it })
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Permitir encargo sin stock", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                        Text("Admite pedidos al quedar en 0", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Switch(checked = permitirEncargoSinStock, onCheckedChange = { permitirEncargoSinStock = it })
                }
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
                            descripcion,
                            activo,
                            permitirEncargoSinStock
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
