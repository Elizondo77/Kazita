package com.kazita.app.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kazita.app.model.*
import com.kazita.app.theme.*
import com.kazita.app.ui.components.openWhatsAppUrl
import com.kazita.app.ui.components.shareCatalogToWhatsApp
import com.kazita.app.ui.components.shareTextEverywhere

@Composable
fun KazitaCatalogoVivoScreen(
    config: KazitaStoreConfig,
    productos: List<Producto>,
    vendedores: List<Vendedor>,
    onRegistrarVentaCatalogo: (String, Map<String, Int>) -> Result<Venta>,
    onCrearEncargoCatalogo: (String, Int, String, String, String) -> Unit
) {
    val context = LocalContext.current
    val activeProducts = remember(productos) { productos.filter { it.activo } }
    val activeSellers = remember(vendedores) { vendedores.filter { it.activo } }
    var selectedSellerId by remember(activeSellers) { mutableStateOf(activeSellers.firstOrNull()?.id.orEmpty()) }
    val selectedSeller = activeSellers.firstOrNull { it.id == selectedSellerId } ?: activeSellers.firstOrNull()
    val targetWhatsapp = normalizeWhatsappDigits(selectedSeller?.whatsapp.orEmpty())
        .ifBlank { normalizeWhatsappDigits(config.whatsapp) }

    var searchQuery by remember { mutableStateOf("") }
    var selectedCategory by remember { mutableStateOf("Todas") }
    val categories = remember(activeProducts) {
        listOf("Todas") + activeProducts.map { it.categoria.ifBlank { "General" } }.distinct()
    }

    val filteredProducts = remember(activeProducts, searchQuery, selectedCategory) {
        val q = searchQuery.trim().lowercase()
        activeProducts.filter { prod ->
            val catOk = selectedCategory == "Todas" || prod.categoria.ifBlank { "General" } == selectedCategory
            if (!catOk) return@filter false
            if (q.isEmpty()) true
            else prod.nombre.lowercase().contains(q) ||
                prod.categoria.lowercase().contains(q) ||
                prod.descripcion.lowercase().contains(q) ||
                prod.colores.any { it.lowercase().contains(q) }
        }
    }

    val catalogUrl = "https://kazita.app/c/${config.slug.ifBlank { "tienda" }}"
    val shareCatalogMessage = remember(activeProducts, config, catalogUrl) {
        val lines = activeProducts.take(8).map { p ->
            val status = when {
                p.stock > 0 -> "${formatMoney(p.precioVenta)} (${p.stock} disp.)"
                p.permitirEncargoSinStock -> "${formatMoney(p.precioVenta)} (Por encargo)"
                else -> "${formatMoney(p.precioVenta)} (Agotado)"
            }
            "• ${p.nombre}: $status"
        }
        buildString {
            appendLine("🛍️ *${config.nombreComercio}* — Catálogo Interactivo en Vivo")
            appendLine(config.mensajeBienvenida)
            appendLine()
            lines.forEach { appendLine(it) }
            if (activeProducts.size > 8) {
                appendLine("...y ${activeProducts.size - 8} productos más disponibles.")
            }
            appendLine()
            append("👉 Explorá el catálogo interactivo y armá tu pedido en vivo: $catalogUrl")
        }
    }

    val cart = remember { mutableStateMapOf<String, Int>() }
    var encargoProd by remember { mutableStateOf<Producto?>(null) }
    var infoMessage by remember { mutableStateOf<String?>(null) }

    val prodMap = remember(activeProducts) { activeProducts.associateBy { it.id } }
    val cartTotal = cart.entries.sumOf { (id, qty) -> (prodMap[id]?.precioVenta ?: 0.0) * qty }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = EmeraldDeep)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(config.nombreComercio, color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                    Text(config.mensajeBienvenida, color = Color.White.copy(alpha = 0.85f), fontSize = 12.sp)

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = { shareCatalogToWhatsApp(context, shareCatalogMessage) },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF25D366), contentColor = Color(0xFF0F172A)),
                            shape = RoundedCornerShape(12.dp),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.Chat, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("WhatsApp", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                        OutlinedButton(
                            onClick = {
                                shareTextEverywhere(
                                    context,
                                    "${config.nombreComercio} · Catálogo Interactivo",
                                    shareCatalogMessage
                                )
                            },
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(16.dp), tint = CoralVibrant)
                            Spacer(Modifier.width(6.dp))
                            Text("Otras redes", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }

                    if (activeSellers.isNotEmpty()) {
                        Spacer(Modifier.height(2.dp))
                        Text("Vendedor WhatsApp asignado:", color = Color.White.copy(alpha = 0.8f), fontSize = 11.sp)
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            activeSellers.take(4).forEach { s ->
                                FilterChip(
                                    selected = s.id == selectedSeller?.id,
                                    onClick = { selectedSellerId = s.id },
                                    label = { Text(s.nombre.substringBefore(" "), fontSize = 11.sp) }
                                )
                            }
                        }
                    }
                }
            }
        }

        item {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                placeholder = { Text("Buscar en el catálogo interactivo...") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )
        }

        if (categories.size > 1) {
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    categories.forEach { cat ->
                        FilterChip(
                            selected = selectedCategory == cat,
                            onClick = { selectedCategory = cat },
                            label = { Text(cat, fontSize = 12.sp) }
                        )
                    }
                }
            }
        }

        if (!infoMessage.isNullOrBlank()) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFECFDF5))) {
                    Text(infoMessage!!, color = EmeraldDeep, fontWeight = FontWeight.Bold, fontSize = 12.sp, modifier = Modifier.padding(12.dp))
                }
            }
        }

        items(filteredProducts, key = { it.id }) { prod ->
            val inCart = cart[prod.id] ?: 0
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(prod.categoria, fontSize = 11.sp, color = EmeraldDeep, fontWeight = FontWeight.SemiBold)
                            Text(prod.nombre, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        }
                        Text(formatMoney(prod.precioVenta), fontWeight = FontWeight.ExtraBold, color = CoralVibrant, fontSize = 16.sp)
                    }
                    if (prod.descripcion.isNotBlank()) {
                        Text(prod.descripcion, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    if (prod.colores.isNotEmpty()) {
                        Text("Colores: ${prod.colores.joinToString(" · ")}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = when {
                                prod.stock > 0 -> "En stock (${prod.stock})"
                                prod.permitirEncargoSinStock -> "Sin stock · Bajo encargo"
                                else -> "Agotado · Sin encargo"
                            },
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = when {
                                prod.stock > 0 -> EmeraldDeep
                                prod.permitirEncargoSinStock -> AmberStock
                                else -> DangerRed
                            }
                        )

                        if (prod.stock > 0) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                IconButton(
                                    onClick = { if (inCart > 1) cart[prod.id] = inCart - 1 else cart.remove(prod.id) },
                                    enabled = inCart > 0
                                ) {
                                    Icon(Icons.Rounded.RemoveCircleOutline, contentDescription = null)
                                }
                                Text("$inCart", fontWeight = FontWeight.Bold)
                                IconButton(
                                    onClick = { if (inCart < prod.stock) cart[prod.id] = inCart + 1 },
                                    enabled = inCart < prod.stock
                                ) {
                                    Icon(Icons.Rounded.AddCircle, contentDescription = null, tint = EmeraldDeep)
                                }
                            }
                        } else if (prod.permitirEncargoSinStock) {
                            Button(
                                onClick = { encargoProd = prod },
                                colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                                shape = RoundedCornerShape(12.dp),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                            ) {
                                Text("Pedir por encargo", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        } else {
                            OutlinedButton(
                                onClick = {},
                                enabled = false,
                                shape = RoundedCornerShape(12.dp),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                            ) {
                                Text("No admite encargo", fontSize = 11.sp)
                            }
                        }
                    }
                }
            }
        }

        if (cart.isNotEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = EmeraldDeep)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Pedido en vivo", color = Color.White, fontWeight = FontWeight.Bold)
                            Text(formatMoney(cartTotal), color = CoralVibrant, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                        }
                        Button(
                            onClick = {
                                val lines = cart.entries.joinToString("\n") { (id, q) ->
                                    val p = prodMap[id]
                                    "• ${q}x ${p?.nombre ?: id} (${formatMoney((p?.precioVenta ?: 0.0) * q)})"
                                }
                                val msg = "Hola${selectedSeller?.let { " ${it.nombre}" } ?: ""}, quiero pedir de ${config.nombreComercio}:\n$lines\nTotal: ${formatMoney(cartTotal)}"
                                onRegistrarVentaCatalogo(selectedSeller?.id ?: "catalogo_online", cart.toMap())
                                cart.clear()
                                infoMessage = "Pedido enviado y descontado del stock."
                                if (targetWhatsapp.length >= 7) {
                                    openWhatsAppUrl(context, targetWhatsapp, msg)
                                } else {
                                    shareCatalogToWhatsApp(context, msg)
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Rounded.Chat, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Enviar pedido por WhatsApp", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }

    encargoProd?.let { target ->
        var cliente by remember { mutableStateOf("") }
        var telefono by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { encargoProd = null },
            title = { Text("Encargar ${target.nombre}", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Precio de referencia: ${formatMoney(target.precioVenta)}", fontSize = 12.sp, color = CoralVibrant, fontWeight = FontWeight.Bold)
                    OutlinedTextField(value = cliente, onValueChange = { cliente = it }, label = { Text("Tu nombre *") }, singleLine = true)
                    OutlinedTextField(value = telefono, onValueChange = { telefono = it }, label = { Text("Tu WhatsApp *") }, singleLine = true)
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (target.permitirEncargoSinStock && cliente.isNotBlank() && telefono.isNotBlank()) {
                            onCrearEncargoCatalogo(target.id, 1, cliente, telefono, selectedSeller?.id.orEmpty())
                            val msg = "Hola${selectedSeller?.let { " ${it.nombre}" } ?: ""}, soy $cliente ($telefono). Quiero encargar 1x ${target.nombre} de ${config.nombreComercio}."
                            if (targetWhatsapp.length >= 7) {
                                openWhatsAppUrl(context, targetWhatsapp, msg)
                            }
                            infoMessage = "Encargo enviado a la bandeja."
                            encargoProd = null
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CoralVibrant)
                ) {
                    Text("Confirmar Encargo")
                }
            },
            dismissButton = { TextButton(onClick = { encargoProd = null }) { Text("Cancelar") } }
        )
    }
}
