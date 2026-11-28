import { FIREBASE_META } from '../firebase';

export const ANDROID_GRADLE_SNIPPET = `// app/build.gradle.kts
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.gms.google-services")
}

dependencies {
    // Firebase BoM
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-auth-ktx")
    implementation("com.google.firebase:firebase-firestore-ktx")

    // Google Sign-In con Credential Manager
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")

    // Coroutines + Flow / StateFlow + Lifecycle Compose
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
}`;

export const ANDROID_MODELS_KT = `package com.comerciopos.app.data.model

import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.ServerTimestamp

data class Usuario(
    @DocumentId val uid: String = "",
    val email: String = "",
    val nombre: String = "",
    val rol: String = "vendedor", // "super_usuario" | "admin" | "vendedor"
    val activo: Boolean = true,
    val photoURL: String? = null,
    @ServerTimestamp val fechaCreacion: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

data class Producto(
    @DocumentId val id: String = "",
    val nombre: String = "",
    val fotos: List<String> = emptyList(),
    val colores: List<String> = emptyList(),
    val descripcion: String = "",
    val precioVenta: Double = 0.0,
    val costoCompra: Double = 0.0,
    val stock: Int = 0,
    val categoria: String = "",
    val activo: Boolean = true,
    val ownerId: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

data class Vendedor(
    @DocumentId val id: String = "",
    val nombre: String = "",
    val email: String = "",
    val comisionFija: Double = 0.0,
    val activo: Boolean = true,
    val ownerId: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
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

data class Venta(
    @DocumentId val id: String = "",
    val vendedorId: String = "",
    val items: List<VentaItem> = emptyList(),
    val totalVenta: Double = 0.0,
    val totalComision: Double = 0.0,
    val totalGananciaNeta: Double = 0.0,
    @ServerTimestamp val fecha: Timestamp? = null,
    val estado: String = "completada", // "completada" | "anulada"
    val anulada: Boolean = false,
    @ServerTimestamp val fechaAnulacion: Timestamp? = null,
    val ownerId: String = ""
)`;

export const ANDROID_FIREBASE_AUTH_KT = `package com.comerciopos.app.data.auth

import android.content.Context
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import com.comerciopos.app.data.model.Usuario
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.tasks.await

class GoogleAuthRepository(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance(
        FirebaseApp.getInstance(),
        "${FIREBASE_META.firestoreDatabaseId}"
    )
) {
    private val webClientId = "${FIREBASE_META.oAuthClientId}"
    private val superUsuarios = setOf(
        "leonelizondo16@gmail.com",
        "elizondoleon7@gmail.com"
    )

    suspend fun signInWithGoogle(activityContext: Context): Usuario {
        val credentialManager = CredentialManager.create(activityContext)
        val googleIdOption = GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(false)
            .setServerClientId(webClientId)
            .build()

        val request = GetCredentialRequest.Builder()
            .addCredentialOption(googleIdOption)
            .build()

        val result = credentialManager.getCredential(activityContext, request)
        val googleCredential = GoogleIdTokenCredential.createFrom(result.credential.data)
        val firebaseCredential = GoogleAuthProvider.getCredential(googleCredential.idToken, null)
        val firebaseUser = auth.signInWithCredential(firebaseCredential).await().user
            ?: error("No se pudo autenticar con Google.")

        val email = (firebaseUser.email ?: "").lowercase()
        val isSuper = superUsuarios.contains(email)
        val userRef = db.collection("usuarios").document(firebaseUser.uid)
        val snap = userRef.get().await()

        if (!snap.exists()) {
            val rol = if (isSuper) "super_usuario" else "vendedor"
            val payload = hashMapOf(
                "uid" to firebaseUser.uid,
                "email" to email,
                "nombre" to (firebaseUser.displayName ?: email.substringBefore("@")),
                "rol" to rol,
                "activo" to true,
                "fechaCreacion" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            userRef.set(payload).await()
            return Usuario(uid = firebaseUser.uid, email = email, nombre = payload["nombre"] as String, rol = rol)
        }

        return snap.toObject(Usuario::class.java) ?: error("Perfil inválido")
    }

    fun signOut() {
        auth.signOut()
    }
}`;

export const ANDROID_FIRESTORE_REPO_KT = `package com.comerciopos.app.data.repository

import com.comerciopos.app.data.model.*
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await

class ComercioRepository(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance(
        FirebaseApp.getInstance(),
        "${FIREBASE_META.firestoreDatabaseId}"
    )
) {
    private val usuariosCol = db.collection("usuarios")
    private val productosCol = db.collection("productos")
    private val vendedoresCol = db.collection("vendedores")
    private val ventasCol = db.collection("ventas")

    // Escucha en tiempo real con Firestore Snapshot + Kotlin Flow
    fun observarProductosActivos(): Flow<List<Producto>> = callbackFlow {
        val registration = productosCol
            .whereEqualTo("activo", true)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                val lista = snapshot?.documents
                    ?.mapNotNull { doc -> doc.toObject(Producto::class.java) }
                    ?.sortedBy { it.nombre }
                    ?: emptyList()
                trySend(lista)
            }

        awaitClose { registration.remove() }
    }

    // Solo Super Usuarios: cambiar rol entre "admin" y "vendedor"
    suspend fun actualizarRolUsuario(targetUid: String, nuevoRol: String) {
        require(nuevoRol == "admin" || nuevoRol == "vendedor")
        usuariosCol.document(targetUid).update(
            mapOf("rol" to nuevoRol, "updatedAt" to FieldValue.serverTimestamp())
        ).await()
    }

    // Transacción atómica de venta:
    // 1. Lee stock actual de todos los productos del carrito y comisión del vendedor
    // 2. Verifica stock suficiente de todos los productos antes de descontar
    // 3. Descuenta stock de cada producto
    // 4. Calcula comisión fija por unidad del vendedor
    // 5. Calcula ganancia neta
    // 6. Crea el documento de Venta con todos los items
    suspend fun registrarVenta(
        vendedorId: String,
        carrito: Map<String, Int>,
        comisionFallback: Double = 10.0
    ): String {
        val uid = auth.currentUser?.uid ?: error("Usuario no autenticado")
        val itemsSolicitados = carrito.filterValues { it > 0 }
        require(itemsSolicitados.isNotEmpty() && itemsSolicitados.size <= 50) {
            "El carrito debe tener entre 1 y 50 productos."
        }

        val ventaId = ventasCol.document().id

        db.runTransaction { tx ->
            val vendedorSnap = tx.get(vendedoresCol.document(vendedorId))
            val comisionUnitaria = vendedorSnap.getDouble("comisionFija") ?: comisionFallback

            val entries = itemsSolicitados.entries.toList()
            val productoSnaps = entries.map { (prodId, _) -> tx.get(productosCol.document(prodId)) }

            val faltantes = mutableListOf<String>()
            val verificados = mutableListOf<Pair<Producto, Int>>()

            entries.forEachIndexed { idx, (prodId, cantidad) ->
                val snap = productoSnaps[idx]
                val prod = snap.toObject(Producto::class.java)?.copy(id = snap.id)
                if (prod == null || !prod.activo) {
                    faltantes.add("Producto no disponible ($prodId)")
                } else if (prod.stock < cantidad) {
                    faltantes.add("\${prod.nombre} (disponible: \${prod.stock}, solicitado: $cantidad)")
                } else {
                    verificados.add(prod to cantidad)
                }
            }

            if (faltantes.isNotEmpty()) {
                throw IllegalStateException(
                    "Transacción cancelada por stock insuficiente: \${faltantes.joinToString("; ")}"
                )
            }

            val itemsVenta = mutableListOf<VentaItem>()
            var totalVenta = 0.0
            var totalComision = 0.0
            var totalGananciaNeta = 0.0

            verificados.forEach { (prod, cantidad) ->
                val comision = comisionUnitaria * cantidad
                val subtotal = prod.precioVenta * cantidad
                val gananciaNeta = (prod.precioVenta - prod.costoCompra) * cantidad - comision

                itemsVenta.add(
                    VentaItem(
                        productoId = prod.id,
                        nombre = prod.nombre,
                        cantidad = cantidad,
                        precioUnitario = prod.precioVenta,
                        costoUnitario = prod.costoCompra,
                        comision = comision,
                        gananciaNeta = gananciaNeta
                    )
                )

                totalVenta += subtotal
                totalComision += comision
                totalGananciaNeta += gananciaNeta

                tx.update(
                    productosCol.document(prod.id),
                    mapOf(
                        "stock" to (prod.stock - cantidad),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }

            val ventaData = hashMapOf(
                "id" to ventaId,
                "vendedorId" to vendedorId,
                "items" to itemsVenta,
                "totalVenta" to totalVenta,
                "totalComision" to totalComision,
                "totalGananciaNeta" to totalGananciaNeta,
                "fecha" to FieldValue.serverTimestamp(),
                "estado" to "completada",
                "anulada" to false,
                "ownerId" to uid
            )
            tx.set(ventasCol.document(ventaId), ventaData)
        }.await()

        return ventaId
    }

    // Solo Admin / Super Usuario: anulación atómica de venta
    suspend fun anularVenta(ventaId: String) {
        val ventaRef = ventasCol.document(ventaId)
        db.runTransaction { tx ->
            val freshVenta = tx.get(ventaRef)
            val ventaActual = freshVenta.toObject(Venta::class.java)
                ?: error("La venta no existe.")

            // 1. Verificar dentro de la transacción que no esté ya anulada
            require(!ventaActual.anulada && ventaActual.estado != "anulada") {
                "Esta venta ya fue anulada previamente."
            }

            // Consolidar cantidades por productoId
            val qtyPorProducto = ventaActual.items
                .groupBy { it.productoId }
                .mapValues { (_, list) -> list.sumOf { it.cantidad } }
            val entries = qtyPorProducto.entries.toList()
            val snaps = entries.map { (prodId, _) -> tx.get(productosCol.document(prodId)) }

            // 2. Devolver stock de todos los productos de la venta
            entries.forEachIndexed { idx, (prodId, cantidad) ->
                if (snaps[idx].exists()) {
                    val stockActual = snaps[idx].getLong("stock")?.toInt() ?: 0
                    tx.update(
                        productosCol.document(prodId),
                        mapOf(
                            "stock" to (stockActual + cantidad),
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    )
                }
            }

            // 3 y 4. Marcar anulada = true, estado = "anulada" y guardar fechaAnulacion
            tx.update(
                ventaRef,
                mapOf(
                    "estado" to "anulada",
                    "anulada" to true,
                    "fechaAnulacion" to FieldValue.serverTimestamp()
                )
            )
        }.await()
    }
}`;

export const ANDROID_STOCK_VIEWMODEL_KT = `package com.comerciopos.app.ui.vendedor

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.comerciopos.app.data.model.Producto
import com.comerciopos.app.data.repository.ComercioRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class StockNivel {
    DISPONIBLE,
    STOCK_BAJO, // <= 5 unidades
    AGOTADO     // <= 0 unidades
}

data class ProductoCatalogoUi(
    val producto: Producto,
    val stockNivel: StockNivel
)

data class VendedorCatalogoUiState(
    val productos: List<ProductoCatalogoUi> = emptyList(),
    val carrito: Map<String, Int> = emptyMap(),
    val searchQuery: String = "",
    val avisoStock: String? = null,
    val cargando: Boolean = true,
    val procesandoVenta: Boolean = false,
    val ventaExitosaId: String? = null,
    val error: String? = null
)

class VendedorCatalogoViewModel(
    private val repository: ComercioRepository = ComercioRepository()
) : ViewModel() {

    private val searchQuery = MutableStateFlow("")
    private val carrito = MutableStateFlow<Map<String, Int>>(emptyMap())
    private val avisoStock = MutableStateFlow<String?>(null)
    private val procesandoVenta = MutableStateFlow(false)
    private val ventaExitosaId = MutableStateFlow<String?>(null)
    private val errorVenta = MutableStateFlow<String?>(null)

    val uiState: StateFlow<VendedorCatalogoUiState> = combine(
        repository.observarProductosActivos(),
        searchQuery,
        carrito,
        avisoStock,
        procesandoVenta,
        ventaExitosaId,
        errorVenta
    ) { values ->
        @Suppress("UNCHECKED_CAST")
        val productos = values[0] as List<Producto>
        val query = values[1] as String
        @Suppress("UNCHECKED_CAST")
        val cartMap = values[2] as Map<String, Int>
        val aviso = values[3] as String?
        val procesando = values[4] as Boolean
        val ventaId = values[5] as String?
        val errMsg = values[6] as String?

        // Sincronizar carrito si un snapshot redujo el stock en vivo
        val byId = productos.associateBy { it.id }
        val adjustedCart = mutableMapOf<String, Int>()
        var adjusted = false

        cartMap.forEach { (id, qty) ->
            val live = byId[id]
            if (live != null && live.stock > 0) {
                val clamped = minOf(qty, live.stock)
                if (clamped != qty) adjusted = true
                adjustedCart[id] = clamped
            } else if (qty > 0) {
                adjusted = true
            }
        }
        if (adjusted) {
            carrito.value = adjustedCart
            avisoStock.value = "Stock actualizado en vivo: se ajustó tu carrito."
        }

        val q = query.trim().lowercase()
        val filtrados = productos
            .filter { p -> q.isEmpty() || p.nombre.lowercase().contains(q) || p.categoria.lowercase().contains(q) }
            .map { p ->
                val nivel = when {
                    p.stock <= 0 -> StockNivel.AGOTADO
                    p.stock <= 5 -> StockNivel.STOCK_BAJO
                    else -> StockNivel.DISPONIBLE
                }
                ProductoCatalogoUi(producto = p, stockNivel = nivel)
            }

        VendedorCatalogoUiState(
            productos = filtrados,
            carrito = adjustedCart,
            searchQuery = query,
            avisoStock = aviso,
            cargando = false,
            procesandoVenta = procesando,
            ventaExitosaId = ventaId,
            error = errMsg
        )
    }
        .catch { err ->
            emit(VendedorCatalogoUiState(cargando = false, error = err.message))
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000),
            initialValue = VendedorCatalogoUiState(cargando = true)
        )

    fun onSearchChange(value: String) {
        searchQuery.value = value
    }

    fun agregarAlCarrito(producto: Producto) {
        if (producto.stock <= 0) return
        avisoStock.value = null
        errorVenta.value = null
        ventaExitosaId.value = null
        carrito.update { current ->
            val actual = current[producto.id] ?: 0
            if (actual >= producto.stock) current
            else current + (producto.id to (actual + 1))
        }
    }

    fun actualizarCantidad(productoId: String, nuevaCantidad: Int, stockDisponible: Int) {
        errorVenta.value = null
        carrito.update { current ->
            if (nuevaCantidad <= 0) current - productoId
            else current + (productoId to minOf(nuevaCantidad, stockDisponible))
        }
    }

    fun confirmarVenta(vendedorId: String, comisionFallback: Double = 10.0) {
        val snapshotCarrito = carrito.value
        if (snapshotCarrito.isEmpty() || procesandoVenta.value) return

        viewModelScope.launch {
            procesandoVenta.value = true
            errorVenta.value = null
            ventaExitosaId.value = null
            try {
                val ventaId = repository.registrarVenta(vendedorId, snapshotCarrito, comisionFallback)
                // Limpia el carrito SOLO si la transacción atómica fue exitosa
                carrito.value = emptyMap()
                ventaExitosaId.value = ventaId
            } catch (e: Exception) {
                errorVenta.value = e.message ?: "No se pudo completar la transacción."
            } finally {
                procesandoVenta.value = false
            }
        }
    }
}`;

export const ANDROID_VENDEDOR_SCREEN_KT = `package com.comerciopos.app.ui.vendedor

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel

@Composable
fun VendedorCatalogoScreen(
    viewModel: VendedorCatalogoViewModel = viewModel()
) {
    // Recolecta StateFlow de manera reactiva respetando el lifecycle
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
        OutlinedTextField(
            value = state.searchQuery,
            onValueChange = viewModel::onSearchChange,
            label = { Text("Buscar producto en catálogo") },
            modifier = Modifier.fillMaxWidth()
        )

        state.avisoStock?.let { aviso ->
            Spacer(Modifier.height(8.dp))
            Surface(color = Color(0xFFFFFBEB), shape = MaterialTheme.shapes.small) {
                Text(
                    text = aviso,
                    color = Color(0xFF92400E),
                    style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(12.dp)
                )
            }
        }

        Spacer(Modifier.height(12.dp))

        LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            items(state.productos, key = { it.producto.id }) { item ->
                val prod = item.producto
                val (badgeBg, badgeFg, badgeText) = when (item.stockNivel) {
                    StockNivel.AGOTADO -> Triple(
                        Color(0xFFFEF2F2),
                        Color(0xFFB91C1C),
                        "Agotado (0 uds.)"
                    )
                    StockNivel.STOCK_BAJO -> Triple(
                        Color(0xFFFFFBEB),
                        Color(0xFF92400E),
                        "Stock bajo · Quedan \${prod.stock}"
                    )
                    StockNivel.DISPONIBLE -> Triple(
                        Color(0xFFECFDF5),
                        Color(0xFF047857),
                        "Disponible · \${prod.stock} uds."
                    )
                }

                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(prod.nombre, fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.height(6.dp))
                        Surface(color = badgeBg, shape = MaterialTheme.shapes.small) {
                            Text(
                                text = badgeText,
                                color = badgeFg,
                                style = MaterialTheme.typography.labelMedium,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("\$\${prod.precioVenta}", fontWeight = FontWeight.Bold)
                            Button(
                                enabled = item.stockNivel != StockNivel.AGOTADO,
                                onClick = { viewModel.agregarAlCarrito(prod) }
                            ) {
                                Text(if (item.stockNivel == StockNivel.AGOTADO) "Sin existencias" else "Agregar")
                            }
                        }
                    }
                }
            }
        }
    }
}`;
