package com.kazita.app.model

const val KAZITA_APP_VERSION = "2.1.2"

enum class UserRole(val raw: String) {
    SUPER_USUARIO("super_usuario"),
    ADMIN("admin"),
    VENDEDOR("vendedor");

    companion object {
        fun fromRaw(raw: String?): UserRole =
            entries.firstOrNull { it.raw == raw } ?: VENDEDOR
    }
}

enum class KazitaRole(val raw: String) {
    ADMIN("admin"),
    VENDEDOR("vendedor");

    companion object {
        fun fromRaw(raw: String?): KazitaRole =
            entries.firstOrNull { it.raw == raw } ?: VENDEDOR
    }
}

enum class KazitaDemoRole {
    ADMIN,
    VENDEDOR
}

data class Usuario(
    val uid: String = "",
    val email: String = "",
    val nombre: String = "",
    val rol: UserRole = UserRole.VENDEDOR,
    val activo: Boolean = false,
    val negocioId: String? = null,
    val miembroId: String? = null,
    val photoURL: String? = null,
    val whatsapp: String? = null
)

data class Negocio(
    val id: String = "",
    val nombreComercio: String = "",
    val duenoPrincipalEmail: String = "",
    val esTiendaPropiaSuperUsuario: Boolean = false,
    val maxAdmins: Int = 1,
    val maxVendedores: Int = 3,
    val adminsUtilizados: Int = 1,
    val vendedoresUtilizados: Int = 0,
    val diasHabilitados: Int = 30,
    val fechaInicioMs: Long = System.currentTimeMillis(),
    val fechaVencimientoMs: Long = System.currentTimeMillis() + 30L * 86_400_000L,
    val bloqueado: Boolean = false,
    val motivoBloqueo: String = "",
    val maxHorasOffline: Int = 24,
    val createdAtMs: Long = System.currentTimeMillis(),
    val updatedAtMs: Long = System.currentTimeMillis()
)

data class MiembroEquipo(
    val id: String = "",
    val negocioId: String = "",
    val email: String = "",
    val nombre: String = "",
    val rol: String = "vendedor",
    val activo: Boolean = true,
    val whatsapp: String = "",
    val uid: String = "",
    val invitedByUid: String = "",
    val createdAtMs: Long = System.currentTimeMillis(),
    val updatedAtMs: Long = System.currentTimeMillis()
)

data class PlataformaConfig(
    val id: String = "global",
    val versionMinima: String = KAZITA_APP_VERSION,
    val avisoActivo: Boolean = false,
    val avisoTitulo: String = "Nueva actualización de Kazita disponible",
    val avisoMensaje: String = "Hay mejoras de rendimiento y sincronización en vivo. Actualiza tu aplicación cuando puedas.",
    val bloqueoPorActualizacion: Boolean = false,
    val updatedBy: String = "super_usuario",
    val updatedAtMs: Long = System.currentTimeMillis()
)

data class Producto(
    val id: String = "",
    val negocioId: String? = null,
    val nombre: String = "",
    val fotos: List<String> = emptyList(),
    val colores: List<String> = emptyList(),
    val descripcion: String = "",
    val precioVenta: Double = 0.0,
    val costoCompra: Double = 0.0,
    val gananciaVendedorFija: Double = 0.0,
    val stock: Int = 0,
    val stockMinimo: Int = 5,
    val categoria: String = "General",
    val activo: Boolean = true,
    val permitirEncargoSinStock: Boolean = true,
    val ownerId: String = "kazita_owner"
)

data class Vendedor(
    val id: String = "",
    val negocioId: String? = null,
    val nombre: String = "",
    val email: String = "",
    val whatsapp: String = "",
    val comisionFija: Double = 0.0,
    val activo: Boolean = true,
    val ownerId: String = "kazita_owner"
)

data class VentaItem(
    val productoId: String = "",
    val nombre: String = "",
    val cantidad: Int = 1,
    val precioUnitario: Double = 0.0,
    val costoUnitario: Double = 0.0,
    val comision: Double = 0.0,
    val gananciaNeta: Double = 0.0
)

enum class EstadoVenta(val raw: String) {
    COMPLETADA("completada"),
    ANULADA("anulada")
}

data class Venta(
    val id: String = "",
    val negocioId: String? = null,
    val vendedorId: String = "",
    val vendedorNombre: String = "",
    val items: List<VentaItem> = emptyList(),
    val totalVenta: Double = 0.0,
    val totalComision: Double = 0.0,
    val totalGananciaNeta: Double = 0.0,
    val fechaMs: Long = System.currentTimeMillis(),
    val estado: EstadoVenta = EstadoVenta.COMPLETADA,
    val anulada: Boolean = false,
    val origen: String = "mostrador",
    val ownerId: String = "kazita_owner"
)

enum class EstadoEncargo(val raw: String, val label: String) {
    PENDIENTE_SENA("pendiente_sena", "Pendiente de seña"),
    SENADO_CONSULTA("senado_consulta", "Señado / En consulta con admin"),
    LISTO_ENTREGAR("listo_entregar", "Listo para entregar"),
    COMPLETADO("completado", "Completado"),
    CANCELADO("cancelado", "Cancelado");

    companion object {
        fun fromRaw(raw: String?): EstadoEncargo =
            entries.firstOrNull { it.raw == raw } ?: PENDIENTE_SENA
    }
}

data class Encargo(
    val id: String = "",
    val negocioId: String? = null,
    val productoId: String = "",
    val productoNombre: String = "",
    val cantidad: Int = 1,
    val precioUnitario: Double = 0.0,
    val totalEncargo: Double = 0.0,
    val montoSena: Double = 0.0,
    val clienteId: String? = null,
    val clienteNombre: String = "",
    val clienteTelefono: String = "",
    val origen: String = "manual",
    val estado: EstadoEncargo = EstadoEncargo.PENDIENTE_SENA,
    val notaConsulta: String = "",
    val aprobadoAdmin: Boolean = false,
    val vendedorId: String = "",
    val vendedorNombre: String = "",
    val fechaCreacionMs: Long = System.currentTimeMillis(),
    val fechaActualizacionMs: Long = System.currentTimeMillis(),
    val ventaId: String? = null
)

data class Cliente(
    val id: String = "",
    val negocioId: String? = null,
    val nombre: String = "",
    val telefono: String = "",
    val email: String? = null,
    val notas: String? = null,
    val vendedorAsignadoId: String? = null,
    val vendedorAsignadoNombre: String? = null,
    val totalEncargos: Int = 0,
    val ultimoEncargoMs: Long? = null,
    val ownerId: String = "kazita_owner",
    val createdAtMs: Long = System.currentTimeMillis(),
    val updatedAtMs: Long = System.currentTimeMillis()
)

data class NotificacionEncargo(
    val id: String = "",
    val negocioId: String? = null,
    val encargoId: String = "",
    val productoId: String = "",
    val productoNombre: String = "",
    val cantidad: Int = 1,
    val totalEncargo: Double = 0.0,
    val clienteId: String? = null,
    val clienteNombre: String = "",
    val clienteTelefono: String = "",
    val vendedorId: String = "",
    val vendedorNombre: String = "",
    val vendedorEmail: String? = null,
    val duenoEmail: String? = null,
    val titulo: String = "",
    val cuerpo: String = "",
    val origen: String = "manual",
    val canalEnvio: String = "cliente_fcm_firestore",
    val tokensDestinoCount: Int = 0,
    val leida: Boolean = false,
    val createdAtMs: Long = System.currentTimeMillis()
)

data class KazitaStoreConfig(
    val nombreComercio: String = "Almacén El Paso",
    val slug: String = "almacen-el-paso",
    val whatsapp: String = "5491145678900",
    val mensajeBienvenida: String = "Stock sincronizado en vivo. Comprá los productos disponibles o pedí por encargo si alguno está agotado.",
    val pinVendedor: String = "1234",
    val ocultarStockValoradoYCostos: Boolean = false,
    val pinRequeridoEnTuerca: Boolean = false
)

enum class KazitaTab(val label: String, val shortLabel: String) {
    RESUMEN("Mi Resumen de Hoy", "Inicio"),
    PRODUCTOS("Stock y Productos", "Stock"),
    NUEVA_VENTA("Nueva Venta", "Vender"),
    ENCARGOS("Encargos y Señas", "Encargos"),
    CATALOGO("Catálogo en Vivo", "Catálogo"),
    VENDEDORES("Equipo y Cupos", "Equipo"),
    AJUSTES("Ajustes de Tienda", "Ajustes")
}

enum class SuperUsuarioSection {
    LICENCIAS,
    MIS_TIENDAS
}

enum class AccessLockReason {
    AUTH_ERROR,
    PENDING_ACTIVATION,
    UPDATE_REQUIRED,
    ACCOUNT_BLOCKED,
    LICENSE_EXPIRED,
    OFFLINE_EXPIRED
}
