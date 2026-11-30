package com.kazita.app.data

import com.kazita.app.model.*
import com.kazita.app.theme.normalizeCatalogoSlug

object KazitaSampleData {
    private const val DAY_MS = 86_400_000L

    fun defaultConfig(nombreComercio: String = "Almacén El Paso"): KazitaStoreConfig =
        KazitaStoreConfig(
            nombreComercio = nombreComercio,
            slug = normalizeCatalogoSlug(nombreComercio).ifEmpty { "almacen-el-paso" },
            whatsapp = "5491145678900",
            mensajeBienvenida = "Stock sincronizado en vivo. Comprá los productos disponibles o pedí por encargo si alguno está agotado.",
            pinVendedor = "1234",
            ocultarStockValoradoYCostos = false,
            pinRequeridoEnTuerca = false
        )

    fun initialProductos(): List<Producto> = listOf(
        Producto(
            id = "prod_tenis_urbanos",
            nombre = "Tenis Urbanos Piel Pizarra",
            colores = listOf("Blanco", "Pizarra", "Arena"),
            descripcion = "Calzado low-top en piel genuina con suela vulcanizada de alta resistencia.",
            precioVenta = 1450.0,
            costoCompra = 820.0,
            gananciaVendedorFija = 120.0,
            stock = 14,
            stockMinimo = 5,
            categoria = "Calzado",
            activo = true,
            permitirEncargoSinStock = true
        ),
        Producto(
            id = "prod_mochila_commuter",
            nombre = "Mochila Técnica Impermeable 22L",
            colores = listOf("Carbón", "Oliva"),
            descripcion = "Mochila impermeable con hebillas metálicas y compartimento para notebook.",
            precioVenta = 980.0,
            costoCompra = 540.0,
            gananciaVendedorFija = 85.0,
            stock = 4,
            stockMinimo = 5,
            categoria = "Accesorios",
            activo = true,
            permitirEncargoSinStock = true
        ),
        Producto(
            id = "prod_reloj_cronografo",
            nombre = "Cronógrafo Acero Cepillado",
            colores = listOf("Acero / Café", "Acero / Negro"),
            descripcion = "Reloj cronógrafo de acero inoxidable 316L con malla de cuero.",
            precioVenta = 2900.0,
            costoCompra = 1650.0,
            gananciaVendedorFija = 240.0,
            stock = 0,
            stockMinimo = 3,
            categoria = "Relojería",
            activo = true,
            permitirEncargoSinStock = true
        ),
        Producto(
            id = "prod_audifonos_estudio",
            nombre = "Audífonos Inalámbricos Studio",
            colores = listOf("Grafito", "Plata"),
            descripcion = "Auriculares inalámbricos con cancelación activa de ruido y 40h de batería.",
            precioVenta = 1850.0,
            costoCompra = 1020.0,
            gananciaVendedorFija = 150.0,
            stock = 9,
            stockMinimo = 4,
            categoria = "Audio",
            activo = true,
            permitirEncargoSinStock = true
        ),
        Producto(
            id = "prod_campera_urbana",
            nombre = "Campera Rompevientos Esmeralda",
            colores = listOf("Verde Esmeralda", "Negro"),
            descripcion = "Campera liviana resistente al viento y llovizna con cierres sellados.",
            precioVenta = 1620.0,
            costoCompra = 890.0,
            gananciaVendedorFija = 130.0,
            stock = 2,
            stockMinimo = 4,
            categoria = "Indumentaria",
            activo = true,
            permitirEncargoSinStock = true
        ),
        Producto(
            id = "prod_termo_acero",
            nombre = "Termo Térmico Acero 1L",
            colores = listOf("Acero Mate", "Verde Bosque"),
            descripcion = "Termo doble pared al vacío en acero inoxidable que conserva temperatura 24h.",
            precioVenta = 640.0,
            costoCompra = 340.0,
            gananciaVendedorFija = 60.0,
            stock = 20,
            stockMinimo = 6,
            categoria = "Hogar",
            activo = true,
            permitirEncargoSinStock = true
        )
    )

    fun initialVendedores(): List<Vendedor> = listOf(
        Vendedor(
            id = "vend_sofia",
            nombre = "Sofía Mendoza",
            email = "sofia@almacenelpaso.com",
            whatsapp = "5491145678900",
            comisionFija = 100.0,
            activo = true
        ),
        Vendedor(
            id = "vend_carlos",
            nombre = "Carlos Ramírez",
            email = "carlos@almacenelpaso.com",
            whatsapp = "5491145678901",
            comisionFija = 100.0,
            activo = true
        ),
        Vendedor(
            id = "vend_valeria",
            nombre = "Valeria Ortiz",
            email = "valeria@almacenelpaso.com",
            whatsapp = "5491145678902",
            comisionFija = 100.0,
            activo = true
        )
    )

    fun initialVentas(): List<Venta> {
        val now = System.currentTimeMillis()
        return listOf(
            Venta(
                id = "venta_hoy_001",
                vendedorId = "vend_sofia",
                vendedorNombre = "Sofía Mendoza",
                items = listOf(
                    VentaItem("prod_tenis_urbanos", "Tenis Urbanos Piel Pizarra", 1, 1450.0, 820.0, 120.0, 510.0),
                    VentaItem("prod_termo_acero", "Termo Térmico Acero 1L", 1, 640.0, 340.0, 60.0, 240.0)
                ),
                totalVenta = 2090.0,
                totalComision = 180.0,
                totalGananciaNeta = 750.0,
                fechaMs = now - 95 * 60_000L
            ),
            Venta(
                id = "venta_hoy_002",
                vendedorId = "vend_carlos",
                vendedorNombre = "Carlos Ramírez",
                items = listOf(
                    VentaItem("prod_audifonos_estudio", "Audífonos Inalámbricos Studio", 1, 1850.0, 1020.0, 150.0, 680.0)
                ),
                totalVenta = 1850.0,
                totalComision = 150.0,
                totalGananciaNeta = 680.0,
                fechaMs = now - 35 * 60_000L
            )
        )
    }

    fun initialClientes(): List<Cliente> {
        val now = System.currentTimeMillis()
        return listOf(
            Cliente(
                id = "cli_lucia_fernandez",
                negocioId = "neg_almacen_el_paso",
                nombre = "Lucía Fernández",
                telefono = "5491155501122",
                email = "lucia.fernandez@ejemplo.com",
                notas = "Prefiere retiro después de las 18h.",
                vendedorAsignadoId = "vend_sofia",
                vendedorAsignadoNombre = "Sofía Mendoza",
                totalEncargos = 1,
                ultimoEncargoMs = now - 50 * 60_000L,
                createdAtMs = now - 5 * DAY_MS,
                updatedAtMs = now - 50 * 60_000L
            ),
            Cliente(
                id = "cli_martin_gomez",
                negocioId = "neg_almacen_el_paso",
                nombre = "Martín Gómez",
                telefono = "5491155503344",
                notas = "Cliente frecuente de accesorios técnicos.",
                vendedorAsignadoId = "vend_sofia",
                vendedorAsignadoNombre = "Sofía Mendoza",
                totalEncargos = 1,
                ultimoEncargoMs = now - 140 * 60_000L,
                createdAtMs = now - 3 * DAY_MS,
                updatedAtMs = now - 140 * 60_000L
            ),
            Cliente(
                id = "cli_camila_duarte",
                negocioId = "neg_almacen_el_paso",
                nombre = "Camila Duarte",
                telefono = "5491155507788",
                vendedorAsignadoId = "vend_carlos",
                vendedorAsignadoNombre = "Carlos Ramírez",
                totalEncargos = 1,
                ultimoEncargoMs = now - 260 * 60_000L,
                createdAtMs = now - 2 * DAY_MS,
                updatedAtMs = now - 260 * 60_000L
            )
        )
    }

    fun initialEncargos(): List<Encargo> {
        val now = System.currentTimeMillis()
        return listOf(
            Encargo(
                id = "enc_001",
                productoId = "prod_reloj_cronografo",
                productoNombre = "Cronógrafo Acero Cepillado",
                cantidad = 1,
                precioUnitario = 2900.0,
                totalEncargo = 2900.0,
                montoSena = 0.0,
                clienteId = "cli_lucia_fernandez",
                clienteNombre = "Lucía Fernández",
                clienteTelefono = "5491155501122",
                origen = "catalogo",
                estado = EstadoEncargo.PENDIENTE_SENA,
                notaConsulta = "Solicitado desde el catálogo en vivo. Falta coordinar seña.",
                aprobadoAdmin = false,
                vendedorId = "vend_sofia",
                vendedorNombre = "Sofía Mendoza",
                fechaCreacionMs = now - 50 * 60_000L,
                fechaActualizacionMs = now - 50 * 60_000L
            ),
            Encargo(
                id = "enc_002",
                productoId = "prod_mochila_commuter",
                productoNombre = "Mochila Técnica Impermeable 22L",
                cantidad = 2,
                precioUnitario = 980.0,
                totalEncargo = 1960.0,
                montoSena = 600.0,
                clienteId = "cli_martin_gomez",
                clienteNombre = "Martín Gómez",
                clienteTelefono = "5491155503344",
                origen = "manual",
                estado = EstadoEncargo.SENADO_CONSULTA,
                notaConsulta = "Dejó $600 de seña en mostrador. Consultado con admin.",
                aprobadoAdmin = false,
                vendedorId = "vend_sofia",
                vendedorNombre = "Sofía Mendoza",
                fechaCreacionMs = now - 140 * 60_000L,
                fechaActualizacionMs = now - 25 * 60_000L
            ),
            Encargo(
                id = "enc_003",
                productoId = "prod_reloj_cronografo",
                productoNombre = "Cronógrafo Acero Cepillado",
                cantidad = 1,
                precioUnitario = 2900.0,
                totalEncargo = 2900.0,
                montoSena = 1000.0,
                clienteId = "cli_camila_duarte",
                clienteNombre = "Camila Duarte",
                clienteTelefono = "5491155507788",
                origen = "catalogo",
                estado = EstadoEncargo.LISTO_ENTREGAR,
                notaConsulta = "Aprobado por administrador. Ya llegó al local.",
                aprobadoAdmin = true,
                vendedorId = "vend_carlos",
                vendedorNombre = "Carlos Ramírez",
                fechaCreacionMs = now - 260 * 60_000L,
                fechaActualizacionMs = now - 15 * 60_000L
            )
        )
    }

    fun initialDemoNegocios(): List<Negocio> {
        val now = System.currentTimeMillis()
        return listOf(
            Negocio(
                id = "neg_almacen_el_paso",
                nombreComercio = "Almacén El Paso",
                duenoPrincipalEmail = "dueno.elpaso@gmail.com",
                esTiendaPropiaSuperUsuario = false,
                maxAdmins = 2,
                maxVendedores = 5,
                adminsUtilizados = 1,
                vendedoresUtilizados = 3,
                diasHabilitados = 30,
                fechaInicioMs = now,
                fechaVencimientoMs = now + 30L * DAY_MS,
                bloqueado = false,
                maxHorasOffline = 24
            ),
            Negocio(
                id = "neg_tienda_norte",
                nombreComercio = "Tienda Norte",
                duenoPrincipalEmail = "contacto.tiendanorte@gmail.com",
                esTiendaPropiaSuperUsuario = false,
                maxAdmins = 1,
                maxVendedores = 3,
                adminsUtilizados = 1,
                vendedoresUtilizados = 2,
                diasHabilitados = 2,
                fechaInicioMs = now - 13L * DAY_MS,
                fechaVencimientoMs = now + 2L * DAY_MS,
                bloqueado = false,
                maxHorasOffline = 48
            ),
            Negocio(
                id = "neg_kazita_central",
                nombreComercio = "Kazita Tienda Central",
                duenoPrincipalEmail = "elizondoleon7@gmail.com",
                esTiendaPropiaSuperUsuario = true,
                maxAdmins = 2,
                maxVendedores = 5,
                adminsUtilizados = 1,
                vendedoresUtilizados = 1,
                diasHabilitados = 365,
                fechaInicioMs = now,
                fechaVencimientoMs = now + 365L * DAY_MS,
                bloqueado = false,
                maxHorasOffline = 72
            )
        )
    }

    fun initialDemoMiembros(): List<MiembroEquipo> {
        val now = System.currentTimeMillis()
        return listOf(
            MiembroEquipo("mem_dueno_el_paso", "neg_almacen_el_paso", "dueno.elpaso@gmail.com", "Dueño Principal", "admin", true, "", "", "super_usuario", now, now),
            MiembroEquipo("mem_sofia_mendoza", "neg_almacen_el_paso", "sofia.mendoza@gmail.com", "Sofía Mendoza", "vendedor", true, "5491155551101", "", "mem_dueno_el_paso", now, now),
            MiembroEquipo("mem_carlos_ramirez", "neg_almacen_el_paso", "carlos.ramirez@gmail.com", "Carlos Ramírez", "vendedor", true, "5491155552202", "", "mem_dueno_el_paso", now, now),
            MiembroEquipo("mem_valeria_ortiz", "neg_almacen_el_paso", "valeria.ortiz@gmail.com", "Valeria Ortiz", "vendedor", true, "5491155553303", "", "mem_dueno_el_paso", now, now)
        )
    }
}
