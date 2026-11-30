package com.kazita.app.data

import android.content.Context
import com.google.gson.Gson
import com.google.gson.JsonParser
import com.kazita.app.model.*
import com.kazita.app.theme.normalizeCatalogoSlug
import com.kazita.app.theme.normalizeWhatsappDigits
import java.util.UUID

data class KazitaStateSnapshot(
    val config: KazitaStoreConfig = KazitaSampleData.defaultConfig(),
    val productos: List<Producto> = emptyList(),
    val vendedores: List<Vendedor> = emptyList(),
    val ventas: List<Venta> = emptyList(),
    val encargos: List<Encargo> = emptyList(),
    val clientes: List<Cliente> = emptyList(),
    val activeVendedorId: String = "vend_sofia"
)

class KazitaStoreRepository(context: Context) {

    private val prefs = context.getSharedPreferences("kazita_store_snapshots", Context.MODE_PRIVATE)
    private val gson = Gson()

    fun loadSnapshot(storeId: String, overrideName: String? = null): KazitaStateSnapshot {
        val key = "store_${storeId.ifBlank { "neg_almacen_el_paso" }}"
        val raw = prefs.getString(key, null)
        if (!raw.isNullOrBlank()) {
            try {
                val parsed = gson.fromJson(raw, KazitaStateSnapshot::class.java)
                if (parsed != null) {
                    val rawProds = runCatching {
                        JsonParser.parseString(raw).asJsonObject.getAsJsonArray("productos")
                    }.getOrNull()
                    val normalizedProds = parsed.productos.mapIndexed { idx, p ->
                        val obj = rawProds?.takeIf { idx < it.size() }?.get(idx)?.asJsonObject
                        val hasActivo = obj?.has("activo") == true
                        val hasEncargoFlag = obj?.has("permitirEncargoSinStock") == true
                        p.copy(
                            activo = if (hasActivo) p.activo else true,
                            permitirEncargoSinStock = if (hasEncargoFlag) p.permitirEncargoSinStock else true
                        )
                    }
                    val hasClientesField = runCatching {
                        JsonParser.parseString(raw).asJsonObject.has("clientes")
                    }.getOrDefault(false)
                    val normalizedClientes = when {
                        hasClientesField -> parsed.clientes
                        storeId == "neg_almacen_el_paso" -> KazitaSampleData.initialClientes()
                        else -> emptyList()
                    }
                    val cfg = if (!overrideName.isNullOrBlank()) {
                        parsed.config.copy(nombreComercio = overrideName)
                    } else {
                        parsed.config
                    }
                    return parsed.copy(config = cfg, productos = normalizedProds, clientes = normalizedClientes)
                }
            } catch (_: Exception) {
            }
        }
        return createDefaultSnapshot(storeId, overrideName)
    }

    fun saveSnapshot(storeId: String, snapshot: KazitaStateSnapshot) {
        val key = "store_${storeId.ifBlank { "neg_almacen_el_paso" }}"
        prefs.edit().putString(key, gson.toJson(snapshot)).apply()
    }

    fun createDefaultSnapshot(storeId: String, overrideName: String? = null): KazitaStateSnapshot {
        if (storeId == "neg_almacen_el_paso") {
            val baseCfg = KazitaSampleData.defaultConfig(overrideName ?: "Almacén El Paso")
            return KazitaStateSnapshot(
                config = baseCfg,
                productos = KazitaSampleData.initialProductos(),
                vendedores = KazitaSampleData.initialVendedores(),
                ventas = KazitaSampleData.initialVentas(),
                encargos = KazitaSampleData.initialEncargos(),
                clientes = KazitaSampleData.initialClientes(),
                activeVendedorId = "vend_sofia"
            )
        }
        if (storeId == "neg_kazita_central") {
            val name = overrideName?.takeIf { it.isNotBlank() } ?: "Kazita Tienda Central"
            val prod1 = Producto(
                id = "prod_central_kit",
                negocioId = "neg_kazita_central",
                nombre = "Kit Punto de Venta Esmeralda",
                colores = listOf("Esmeralda", "Grafito"),
                descripcion = "Combo inicial exclusivo de Kazita Tienda Central listo para despacho.",
                precioVenta = 2200.0,
                costoCompra = 1300.0,
                gananciaVendedorFija = 180.0,
                stock = 8,
                stockMinimo = 3,
                categoria = "Equipamiento"
            )
            val prod2 = Producto(
                id = "prod_central_bolso",
                negocioId = "neg_kazita_central",
                nombre = "Bolso Ejecutivo Urbano",
                colores = listOf("Negro", "Oliva"),
                descripcion = "Bolso reforzado impermeable con bolsillo oculto.",
                precioVenta = 1150.0,
                costoCompra = 650.0,
                gananciaVendedorFija = 100.0,
                stock = 2,
                stockMinimo = 4,
                categoria = "Accesorios"
            )
            return KazitaStateSnapshot(
                config = KazitaSampleData.defaultConfig(name).copy(whatsapp = "5491145678999"),
                productos = listOf(prod1, prod2),
                vendedores = listOf(
                    Vendedor(
                        id = "vend_central_dueno",
                        negocioId = "neg_kazita_central",
                        nombre = "Administración Central",
                        email = "elizondoleon7@gmail.com",
                        whatsapp = "5491145678999",
                        comisionFija = 120.0
                    )
                ),
                ventas = listOf(
                    Venta(
                        id = "venta_central_001",
                        negocioId = "neg_kazita_central",
                        vendedorId = "vend_central_dueno",
                        vendedorNombre = "Administración Central",
                        items = listOf(VentaItem(prod1.id, prod1.nombre, 1, 2200.0, 1300.0, 180.0, 720.0)),
                        totalVenta = 2200.0,
                        totalComision = 180.0,
                        totalGananciaNeta = 720.0,
                        fechaMs = System.currentTimeMillis() - 45 * 60_000L
                    )
                ),
                encargos = emptyList(),
                clientes = emptyList(),
                activeVendedorId = "vend_central_dueno"
            )
        }

        val cleanName = overrideName?.takeIf { it.isNotBlank() } ?: "Mi Tienda Kazita"
        val ownerSellerId = "vend_owner_$storeId"
        return KazitaStateSnapshot(
            config = KazitaSampleData.defaultConfig(cleanName).copy(
                slug = normalizeCatalogoSlug(cleanName).ifEmpty { storeId },
                whatsapp = ""
            ),
            productos = emptyList(),
            vendedores = listOf(
                Vendedor(
                    id = ownerSellerId,
                    negocioId = storeId,
                    nombre = "Caja Principal",
                    email = "dueno@kazita.app",
                    comisionFija = 0.0
                )
            ),
            ventas = emptyList(),
            encargos = emptyList(),
            clientes = emptyList(),
            activeVendedorId = ownerSellerId
        )
    }

    fun newId(prefix: String): String =
        "${prefix}_${UUID.randomUUID().toString().take(8)}"

    fun sanitizeWhatsapp(raw: String): String = normalizeWhatsappDigits(raw)
}
