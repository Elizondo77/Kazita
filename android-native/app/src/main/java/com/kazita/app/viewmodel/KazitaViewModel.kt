package com.kazita.app.viewmodel

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.google.firebase.auth.FirebaseUser
import com.kazita.app.data.*
import com.kazita.app.model.*
import com.kazita.app.theme.normalizeCatalogoSlug
import com.kazita.app.theme.normalizeWhatsappDigits
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

data class KazitaUiState(
    val darkTheme: Boolean = false,
    val authReady: Boolean = true,
    val authBusy: Boolean = false,
    val authStatusNote: String? = null,
    val authError: String? = null,
    val detectedSha1: String? = null,
    val firebaseUser: FirebaseUser? = null,
    val liveUsuario: Usuario? = null,
    val liveNegocio: Negocio? = null,
    val pendingActivation: Boolean = false,
    val deviceLimitReached: Boolean = false,
    val currentDeviceId: String = "",
    val demoMode: Boolean = false,
    val demoRole: KazitaDemoRole = KazitaDemoRole.ADMIN,
    val superSection: SuperUsuarioSection = SuperUsuarioSection.LICENCIAS,
    val activeOwnStore: Negocio? = null,
    val negocios: List<Negocio> = KazitaSampleData.initialDemoNegocios(),
    val miembros: List<MiembroEquipo> = KazitaSampleData.initialDemoMiembros(),
    val plataformaConfig: PlataformaConfig = PlataformaConfig(),
    val snapshot: KazitaStateSnapshot = KazitaStateSnapshot(),
    val activeTab: KazitaTab = KazitaTab.RESUMEN,
    val sellerPrivacyUnlocked: Boolean = false,
    val gearEarningsUnlocked: Boolean = false,
    val updateBannerDismissed: Boolean = false,
    val expiryNoticeDismissed: Boolean = false,
    val isOnline: Boolean = true,
    val simulatedOfflineHours: Double? = null,
    val feedbackMessage: String? = null,
    val alertaEncargo: AlertaEncargoPantalla? = null
)

class KazitaViewModel(application: Application) : AndroidViewModel(application) {

    private val govRepo = KazitaGovernanceRepository(application.applicationContext)
    private val storeRepo = KazitaStoreRepository(application.applicationContext)

    private val _uiState = MutableStateFlow(KazitaUiState())
    val uiState: StateFlow<KazitaUiState> = _uiState.asStateFlow()

    private var platformJob: Job? = null
    private var negociosJob: Job? = null
    private var ownNegJob: Job? = null
    private var membersJob: Job? = null

    init {
        KazitaFirebase.ensureInitialized(application.applicationContext)
        val online = govRepo.isNetworkOnline()
        val (deviceId, _) = govRepo.getCurrentDeviceIdentity()
        val initialSnap = storeRepo.loadSnapshot("neg_almacen_el_paso", "Almacén El Paso")
        _uiState.update { it.copy(isOnline = online, currentDeviceId = deviceId, snapshot = initialSnap) }

        val currentUser = KazitaFirebase.auth().currentUser
        if (currentUser != null) {
            onFirebaseAuthenticated(currentUser, forceServer = online)
        }
    }

    fun toggleTheme() {
        _uiState.update { it.copy(darkTheme = !it.darkTheme) }
    }

    fun clearFeedback() {
        _uiState.update { it.copy(feedbackMessage = null, authError = null, detectedSha1 = null) }
    }

    fun setAuthBusy(busy: Boolean, statusNote: String? = null) {
        _uiState.update {
            it.copy(
                authBusy = busy,
                authStatusNote = if (busy) statusNote else null,
                authError = if (busy) null else it.authError,
                detectedSha1 = if (busy) null else it.detectedSha1
            )
        }
    }

    fun setAuthError(message: String?, sha1: String? = null) {
        _uiState.update {
            it.copy(
                authBusy = false,
                authStatusNote = null,
                authError = message,
                detectedSha1 = if (message.isNullOrBlank()) null else sha1
            )
        }
    }

    fun onFirebaseUserSignedIn(user: FirebaseUser) {
        onFirebaseAuthenticated(user, forceServer = true)
    }

    fun signInWithGoogle(activityContext: Context) {
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    authBusy = true,
                    authStatusNote = "Conectando con Google...",
                    authError = null,
                    detectedSha1 = null
                )
            }
            try {
                val user = KazitaFirebase.signInWithGoogle(activityContext)
                onFirebaseAuthenticated(user, forceServer = true)
            } catch (e: Exception) {
                val appCtx = getApplication<Application>().applicationContext
                val friendly = KazitaFirebase.friendlyGoogleAuthError(e, appCtx)
                val sha1 = if (friendly.isNotBlank()) KazitaFirebase.getAppSigningFingerprints(appCtx)?.first else null
                _uiState.update {
                    it.copy(
                        authBusy = false,
                        authStatusNote = null,
                        authError = friendly.ifBlank { null },
                        detectedSha1 = sha1
                    )
                }
            }
        }
    }

    private fun onFirebaseAuthenticated(user: FirebaseUser, forceServer: Boolean = false) {
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    firebaseUser = user,
                    demoMode = false,
                    authBusy = true,
                    authStatusNote = "Validando acceso en el servidor...",
                    authError = null,
                    detectedSha1 = null
                )
            }
            try {
                val res = govRepo.resolveGoogleUserWorkspace(user, forceServer = forceServer)
                val storeId = res.negocio?.id ?: "neg_almacen_el_paso"
                val snap = storeRepo.loadSnapshot(storeId, res.negocio?.nombreComercio)
                _uiState.update {
                    it.copy(
                        liveUsuario = res.usuario,
                        liveNegocio = res.negocio,
                        pendingActivation = res.pendingActivation,
                        deviceLimitReached = res.deviceLimitReached,
                        snapshot = snap,
                        authBusy = false,
                        authStatusNote = null,
                        authReady = true,
                        sellerPrivacyUnlocked = false,
                        gearEarningsUnlocked = false
                    )
                }
                startFirestoreObservers(res.usuario)
            } catch (e: Exception) {
                val appCtx = getApplication<Application>().applicationContext
                _uiState.update {
                    it.copy(
                        authBusy = false,
                        authStatusNote = null,
                        authReady = true,
                        authError = KazitaFirebase.friendlyGoogleAuthError(e, appCtx)
                            .ifBlank { "Error validando cuenta Google." }
                    )
                }
            }
        }
    }

    private fun startFirestoreObservers(usuario: Usuario) {
        platformJob?.cancel()
        negociosJob?.cancel()
        ownNegJob?.cancel()
        membersJob?.cancel()

        platformJob = viewModelScope.launch {
            govRepo.observePlataformaConfig().collect { cfg ->
                _uiState.update { it.copy(plataformaConfig = cfg) }
            }
        }

        if (usuario.rol == UserRole.SUPER_USUARIO) {
            negociosJob = viewModelScope.launch {
                govRepo.observeNegocios().collect { list ->
                    _uiState.update { it.copy(negocios = list) }
                }
            }
        } else if (!usuario.negocioId.isNullOrBlank()) {
            val negId = usuario.negocioId
            ownNegJob = viewModelScope.launch {
                govRepo.observeNegocioById(negId).collect { neg ->
                    if (neg != null) {
                        _uiState.update { st ->
                            val nextCfg = st.snapshot.config.copy(nombreComercio = neg.nombreComercio)
                            val nextSnap = st.snapshot.copy(config = nextCfg)
                            storeRepo.saveSnapshot(neg.id, nextSnap)
                            val devIncluded = neg.dispositivosVinculados.any { it.deviceId == st.currentDeviceId }
                            val devBlocked = !devIncluded && neg.dispositivosVinculados.size >= neg.maxDispositivos.coerceIn(1, 20)
                            st.copy(
                                liveNegocio = neg,
                                snapshot = nextSnap,
                                deviceLimitReached = devBlocked
                            )
                        }
                    }
                }
            }
            if (usuario.rol == UserRole.ADMIN) {
                membersJob = viewModelScope.launch {
                    govRepo.observeMiembrosEquipo(negId).collect { mems ->
                        _uiState.update { it.copy(miembros = mems) }
                    }
                }
            }
        }
    }

    fun clearSessionAfterSignOut() {
        platformJob?.cancel()
        negociosJob?.cancel()
        ownNegJob?.cancel()
        membersJob?.cancel()
        _uiState.update {
            it.copy(
                firebaseUser = null,
                liveUsuario = null,
                liveNegocio = null,
                authBusy = false,
                authStatusNote = null,
                authError = null,
                detectedSha1 = null,
                pendingActivation = false,
                deviceLimitReached = false,
                demoMode = false,
                activeOwnStore = null,
                superSection = SuperUsuarioSection.LICENCIAS,
                activeTab = KazitaTab.RESUMEN,
                sellerPrivacyUnlocked = false,
                gearEarningsUnlocked = false,
                expiryNoticeDismissed = false,
                simulatedOfflineHours = null,
                alertaEncargo = null
            )
        }
    }

    fun signOut() {
        KazitaFirebase.signOut()
        clearSessionAfterSignOut()
    }

    fun enterDemoRole(role: KazitaDemoRole) {
        val negocios = _uiState.value.negocios.ifEmpty { KazitaSampleData.initialDemoNegocios() }
        val firstNeg = negocios.first()
        val snap = storeRepo.loadSnapshot(firstNeg.id, firstNeg.nombreComercio)
        _uiState.update {
            it.copy(
                firebaseUser = null,
                demoMode = true,
                demoRole = role,
                negocios = negocios,
                miembros = if (it.miembros.isEmpty()) KazitaSampleData.initialDemoMiembros() else it.miembros,
                activeOwnStore = null,
                superSection = SuperUsuarioSection.LICENCIAS,
                activeTab = KazitaTab.RESUMEN,
                snapshot = snap,
                sellerPrivacyUnlocked = false,
                gearEarningsUnlocked = false
            )
        }
    }

    fun activeStoreId(): String {
        val st = _uiState.value
        val own = st.activeOwnStore
        if (isSuperUsuario() && own != null) return own.id
        if (st.firebaseUser != null && st.liveNegocio != null) return st.liveNegocio.id
        return st.negocios.firstOrNull()?.id ?: "neg_almacen_el_paso"
    }

    fun isSuperUsuario(): Boolean {
        val st = _uiState.value
        return st.firebaseUser != null && st.liveUsuario?.rol == UserRole.SUPER_USUARIO
    }

    fun effectiveBusinessRole(): KazitaRole {
        val st = _uiState.value
        if (isSuperUsuario() && st.activeOwnStore != null) return KazitaRole.ADMIN
        return if (st.firebaseUser != null) {
            if (st.liveUsuario?.rol == UserRole.ADMIN) KazitaRole.ADMIN else KazitaRole.VENDEDOR
        } else {
            if (st.demoRole == KazitaDemoRole.ADMIN) KazitaRole.ADMIN else KazitaRole.VENDEDOR
        }
    }

    fun activeNegocio(): Negocio? {
        val st = _uiState.value
        if (isSuperUsuario() && st.activeOwnStore != null) {
            return st.negocios.firstOrNull { it.id == st.activeOwnStore.id } ?: st.activeOwnStore
        }
        return if (st.firebaseUser != null) st.liveNegocio else st.negocios.firstOrNull()
    }

    fun offlineStatus(): OfflineWatchdogStatus {
        val st = _uiState.value
        return govRepo.getOfflineWatchdogStatus(
            isOnline = st.isOnline,
            maxHorasOffline = activeNegocio()?.maxHorasOffline ?: 24,
            simulatedOfflineHours = st.simulatedOfflineHours
        )
    }

    fun daysRemaining(negocio: Negocio): Int = govRepo.getDaysRemaining(negocio.fechaVencimientoMs)

    fun expiringSoonNegocios(): List<Negocio> = govRepo.getExpiringSoonNegocios(_uiState.value.negocios, 3)

    fun evaluateLockReason(): AccessLockReason? {
        val st = _uiState.value
        if (isSuperUsuario()) return null
        if (st.firebaseUser != null && st.liveUsuario == null && !st.authError.isNullOrBlank()) {
            return AccessLockReason.AUTH_ERROR
        }
        val neg = activeNegocio()
        if (st.firebaseUser != null && (st.pendingActivation || neg == null || st.liveUsuario?.activo != true)) {
            return AccessLockReason.PENDING_ACTIVATION
        }
        if (govRepo.isUpdateRequired(st.plataformaConfig)) {
            return AccessLockReason.UPDATE_REQUIRED
        }
        if (neg?.bloqueado == true) {
            return AccessLockReason.ACCOUNT_BLOCKED
        }
        if (neg != null && govRepo.getDaysRemaining(neg.fechaVencimientoMs) <= 0) {
            return AccessLockReason.LICENSE_EXPIRED
        }
        if (st.firebaseUser != null && st.deviceLimitReached) {
            return AccessLockReason.DEVICE_LIMIT_REACHED
        }
        val off = offlineStatus()
        if (off.clockTampered) {
            return AccessLockReason.CLOCK_TAMPERED
        }
        if (off.expired) {
            return AccessLockReason.OFFLINE_EXPIRED
        }
        return null
    }

    fun retryConnection() {
        val online = govRepo.isNetworkOnline()
        _uiState.update { it.copy(isOnline = online, simulatedOfflineHours = null, authError = null) }
        val user = _uiState.value.firebaseUser
        if (user != null) {
            onFirebaseAuthenticated(user, forceServer = true)
        } else if (online) {
            govRepo.recordLastOnlineSync()
        }
    }

    fun setTab(tab: KazitaTab) {
        _uiState.update { it.copy(activeTab = tab) }
    }

    fun dismissUpdateBanner() {
        _uiState.update { it.copy(updateBannerDismissed = true) }
    }

    fun dismissExpiryNotice() {
        _uiState.update { it.copy(expiryNoticeDismissed = true) }
    }

    fun setSuperSection(section: SuperUsuarioSection) {
        _uiState.update { it.copy(superSection = section) }
    }

    fun enterOwnStore(store: Negocio) {
        val snap = storeRepo.loadSnapshot(store.id, store.nombreComercio)
        _uiState.update {
            it.copy(
                activeOwnStore = store,
                activeTab = KazitaTab.RESUMEN,
                snapshot = snap,
                sellerPrivacyUnlocked = false,
                gearEarningsUnlocked = false
            )
        }
        if (_uiState.value.firebaseUser != null) {
            membersJob?.cancel()
            membersJob = viewModelScope.launch {
                govRepo.observeMiembrosEquipo(store.id).collect { mems ->
                    _uiState.update { it.copy(miembros = mems) }
                }
            }
        }
    }

    fun exitOwnStore() {
        _uiState.update {
            it.copy(
                activeOwnStore = null,
                superSection = SuperUsuarioSection.MIS_TIENDAS
            )
        }
    }

    // Privacy Controls
    fun unlockSellerPrivacy(pinAttempt: String): Boolean {
        val expected = _uiState.value.snapshot.config.pinVendedor.ifBlank { "1234" }
        return if (pinAttempt.trim() == expected) {
            _uiState.update { it.copy(sellerPrivacyUnlocked = true) }
            true
        } else false
    }

    fun lockSellerPrivacy() {
        _uiState.update { it.copy(sellerPrivacyUnlocked = false) }
    }

    fun unlockGearEarnings(pinAttempt: String = ""): Boolean {
        val cfg = _uiState.value.snapshot.config
        if (!cfg.pinRequeridoEnTuerca) {
            _uiState.update { it.copy(gearEarningsUnlocked = true) }
            return true
        }
        val expected = cfg.pinVendedor.ifBlank { "1234" }
        return if (pinAttempt.trim() == expected) {
            _uiState.update { it.copy(gearEarningsUnlocked = true) }
            true
        } else false
    }

    fun lockGearEarnings() {
        _uiState.update { it.copy(gearEarningsUnlocked = false) }
    }

    fun setActiveVendedor(vendedorId: String) {
        updateSnapshot { it.copy(activeVendedorId = vendedorId) }
        _uiState.update { it.copy(sellerPrivacyUnlocked = false) }
    }

    fun updateStoreConfig(
        nombreComercio: String? = null,
        slug: String? = null,
        whatsapp: String? = null,
        mensajeBienvenida: String? = null,
        pinVendedor: String? = null,
        ocultarStockValoradoYCostos: Boolean? = null,
        pinRequeridoEnTuerca: Boolean? = null
    ) {
        updateSnapshot { prev ->
            val nextNombre = nombreComercio?.trim()?.takeIf { it.isNotEmpty() } ?: prev.config.nombreComercio
            val nextSlug = when {
                !slug.isNullOrBlank() -> normalizeCatalogoSlug(slug)
                nombreComercio != null -> normalizeCatalogoSlug(nextNombre).ifBlank { prev.config.slug }
                else -> prev.config.slug
            }
            val nextWa = whatsapp?.let { normalizeWhatsappDigits(it) } ?: prev.config.whatsapp
            val nextPin = if (pinVendedor != null && Regex("^\\d{4}$").matches(pinVendedor.trim())) {
                pinVendedor.trim()
            } else prev.config.pinVendedor

            prev.copy(
                config = prev.config.copy(
                    nombreComercio = nextNombre,
                    slug = nextSlug,
                    whatsapp = nextWa,
                    mensajeBienvenida = mensajeBienvenida ?: prev.config.mensajeBienvenida,
                    pinVendedor = nextPin,
                    ocultarStockValoradoYCostos = ocultarStockValoradoYCostos ?: prev.config.ocultarStockValoradoYCostos,
                    pinRequeridoEnTuerca = pinRequeridoEnTuerca ?: prev.config.pinRequeridoEnTuerca
                )
            )
        }
        if (nombreComercio != null && nombreComercio.isNotBlank()) {
            activeNegocio()?.let { neg ->
                saveNegocio(neg.copy(nombreComercio = nombreComercio.trim()))
            }
        }
    }

    fun saveProducto(
        id: String? = null,
        nombre: String,
        categoria: String,
        stock: Int,
        stockMinimo: Int,
        precioVenta: Double,
        costoCompra: Double,
        gananciaVendedorFija: Double,
        descripcion: String,
        colores: List<String> = emptyList(),
        activo: Boolean = true,
        permitirEncargoSinStock: Boolean = true
    ) {
        val prodId = id?.takeIf { it.isNotBlank() } ?: storeRepo.newId("prod")
        val saved = Producto(
            id = prodId,
            negocioId = activeStoreId(),
            nombre = nombre.trim(),
            colores = colores.filter { it.isNotBlank() },
            descripcion = descripcion.trim(),
            precioVenta = max(0.0, precioVenta),
            costoCompra = max(0.0, costoCompra),
            gananciaVendedorFija = max(0.0, gananciaVendedorFija),
            stock = max(0, stock),
            stockMinimo = max(0, stockMinimo),
            categoria = categoria.trim().ifBlank { "General" },
            activo = activo,
            permitirEncargoSinStock = permitirEncargoSinStock
        )
        updateSnapshot { prev ->
            val exists = prev.productos.any { it.id == prodId }
            val nextList = if (exists) prev.productos.map { if (it.id == prodId) saved else it } else listOf(saved) + prev.productos
            prev.copy(productos = nextList)
        }
    }

    fun deleteProducto(id: String) {
        updateSnapshot { prev -> prev.copy(productos = prev.productos.filterNot { it.id == id }) }
    }

    fun registrarVenta(
        vendedorId: String,
        cart: Map<String, Int>,
        origen: String = "mostrador"
    ): Result<Venta> {
        val validCart = cart.filterValues { it > 0 }
        if (validCart.isEmpty()) return Result.failure(IllegalArgumentException("Agrega al menos un producto."))

        val prev = _uiState.value.snapshot
        val prodMap = prev.productos.associateBy { it.id }
        val seller = prev.vendedores.firstOrNull { it.id == vendedorId } ?: prev.vendedores.firstOrNull()

        for ((prodId, qty) in validCart) {
            val prod = prodMap[prodId] ?: return Result.failure(IllegalStateException("Producto no encontrado."))
            if (prod.stock < qty) {
                return Result.failure(IllegalStateException("Stock insuficiente para ${prod.nombre} (disponible: ${prod.stock})."))
            }
        }

        val saleItems = mutableListOf<VentaItem>()
        var totalVenta = 0.0
        var totalComision = 0.0
        var totalNeto = 0.0

        val nextProductos = prev.productos.map { p ->
            val qty = validCart[p.id] ?: return@map p
            val comision = round2(p.gananciaVendedorFija * qty)
            val subtotal = round2(p.precioVenta * qty)
            val neto = round2((p.precioVenta - p.costoCompra) * qty - comision)
            saleItems.add(VentaItem(p.id, p.nombre, qty, p.precioVenta, p.costoCompra, comision, neto))
            totalVenta += subtotal
            totalComision += comision
            totalNeto += neto
            p.copy(stock = max(0, p.stock - qty))
        }

        val created = Venta(
            id = storeRepo.newId("venta"),
            negocioId = activeStoreId(),
            vendedorId = if (origen == "catalogo") "catalogo_online" else seller?.id ?: vendedorId,
            vendedorNombre = if (origen == "catalogo") "Catálogo en Vivo" else seller?.nombre ?: "Vendedor",
            items = saleItems,
            totalVenta = round2(totalVenta),
            totalComision = round2(totalComision),
            totalGananciaNeta = round2(totalNeto),
            fechaMs = System.currentTimeMillis(),
            estado = EstadoVenta.COMPLETADA,
            anulada = false,
            origen = origen
        )

        updateSnapshot { it.copy(productos = nextProductos, ventas = listOf(created) + it.ventas) }
        return Result.success(created)
    }

    fun anularVenta(ventaId: String) {
        updateSnapshot { prev ->
            val target = prev.ventas.firstOrNull { it.id == ventaId } ?: return@updateSnapshot prev
            if (target.anulada) return@updateSnapshot prev
            val restoreMap = target.items.groupBy { it.productoId }.mapValues { entry -> entry.value.sumOf { it.cantidad } }
            val nextProductos = prev.productos.map { p ->
                val add = restoreMap[p.id] ?: 0
                if (add > 0) p.copy(stock = p.stock + add) else p
            }
            val nextVentas = prev.ventas.map { v ->
                if (v.id == ventaId) v.copy(estado = EstadoVenta.ANULADA, anulada = true) else v
            }
            prev.copy(productos = nextProductos, ventas = nextVentas)
        }
    }

    fun dismissAlertaEncargo() {
        _uiState.update { it.copy(alertaEncargo = null) }
    }

    fun saveCliente(
        id: String? = null,
        nombre: String,
        telefono: String,
        email: String? = null,
        notas: String? = null,
        vendedorAsignadoId: String? = null
    ): Cliente {
        val now = System.currentTimeMillis()
        val prev = _uiState.value.snapshot
        val cleanPhone = normalizeWhatsappDigits(telefono).ifBlank { telefono.trim() }
        val seller = prev.vendedores.firstOrNull { it.id == vendedorAsignadoId }
        val existing = when {
            !id.isNullOrBlank() -> prev.clientes.firstOrNull { it.id == id }
            cleanPhone.isNotBlank() -> prev.clientes.firstOrNull {
                normalizeWhatsappDigits(it.telefono).let { d -> d.isNotBlank() && d == cleanPhone }
            }
            else -> null
        }

        val saved = Cliente(
            id = existing?.id ?: id?.takeIf { it.isNotBlank() } ?: storeRepo.newId("cli"),
            negocioId = activeStoreId(),
            nombre = nombre.trim().ifBlank { existing?.nombre ?: "Cliente" }.take(120),
            telefono = cleanPhone.ifBlank { existing?.telefono ?: "" }.take(30),
            email = email?.trim()?.lowercase()?.takeIf { it.isNotBlank() } ?: existing?.email,
            notas = notas?.trim()?.takeIf { it.isNotBlank() } ?: existing?.notas,
            vendedorAsignadoId = seller?.id ?: existing?.vendedorAsignadoId,
            vendedorAsignadoNombre = seller?.nombre ?: existing?.vendedorAsignadoNombre,
            totalEncargos = existing?.totalEncargos ?: 0,
            ultimoEncargoMs = existing?.ultimoEncargoMs,
            ownerId = existing?.ownerId ?: "kazita_owner",
            createdAtMs = existing?.createdAtMs ?: now,
            updatedAtMs = now
        )

        updateSnapshot { cur ->
            val exists = cur.clientes.any { it.id == saved.id }
            val nextList = if (exists) cur.clientes.map { if (it.id == saved.id) saved else it } else listOf(saved) + cur.clientes
            cur.copy(clientes = nextList)
        }
        return saved
    }

    fun deleteCliente(clienteId: String) {
        updateSnapshot { cur ->
            cur.copy(
                clientes = cur.clientes.filterNot { it.id == clienteId },
                encargos = cur.encargos.map { enc ->
                    if (enc.clienteId == clienteId) enc.copy(clienteId = null) else enc
                }
            )
        }
    }

    fun crearEncargo(
        productoId: String,
        cantidad: Int,
        clienteNombre: String,
        clienteTelefono: String,
        montoSena: Double = 0.0,
        notaConsulta: String = "",
        origen: String = "manual",
        vendedorId: String? = null,
        clienteId: String? = null
    ): Encargo {
        val prev = _uiState.value.snapshot
        val prod = prev.productos.firstOrNull { it.id == productoId }
        val seller = prev.vendedores.firstOrNull { it.id == (vendedorId ?: prev.activeVendedorId) }
            ?: prev.vendedores.firstOrNull()
        val qty = max(1, cantidad)
        val unitPrice = prod?.precioVenta ?: 0.0
        val total = round2(unitPrice * qty)
        val sena = min(total, max(0.0, montoSena))
        val now = System.currentTimeMillis()
        val estado = if (sena > 0) EstadoEncargo.SENADO_CONSULTA else EstadoEncargo.PENDIENTE_SENA

        val cleanPhone = normalizeWhatsappDigits(clienteTelefono).ifBlank { clienteTelefono.trim() }
        val matchedClient = when {
            !clienteId.isNullOrBlank() -> prev.clientes.firstOrNull { it.id == clienteId }
            cleanPhone.isNotBlank() -> prev.clientes.firstOrNull {
                normalizeWhatsappDigits(it.telefono).let { d -> d.isNotBlank() && d == cleanPhone }
            }
            else -> null
        }

        val resolvedClient = Cliente(
            id = matchedClient?.id ?: clienteId?.takeIf { it.isNotBlank() } ?: storeRepo.newId("cli"),
            negocioId = activeStoreId(),
            nombre = clienteNombre.trim().ifBlank { matchedClient?.nombre ?: "Cliente" }.take(120),
            telefono = cleanPhone.ifBlank { matchedClient?.telefono ?: "" }.take(30),
            email = matchedClient?.email,
            notas = matchedClient?.notas,
            vendedorAsignadoId = matchedClient?.vendedorAsignadoId ?: seller?.id,
            vendedorAsignadoNombre = matchedClient?.vendedorAsignadoNombre ?: seller?.nombre,
            totalEncargos = (matchedClient?.totalEncargos ?: 0) + 1,
            ultimoEncargoMs = now,
            ownerId = matchedClient?.ownerId ?: "kazita_owner",
            createdAtMs = matchedClient?.createdAtMs ?: now,
            updatedAtMs = now
        )

        val created = Encargo(
            id = storeRepo.newId("enc"),
            negocioId = activeStoreId(),
            productoId = productoId,
            productoNombre = prod?.nombre ?: "Producto por encargo",
            cantidad = qty,
            precioUnitario = unitPrice,
            totalEncargo = total,
            montoSena = sena,
            clienteId = resolvedClient.id,
            clienteNombre = resolvedClient.nombre,
            clienteTelefono = resolvedClient.telefono,
            origen = origen,
            estado = estado,
            notaConsulta = notaConsulta.trim().ifBlank {
                if (origen == "catalogo") "Ingresado desde el Catálogo en Vivo (sin stock)."
                else "Encargo registrado en mostrador."
            },
            aprobadoAdmin = false,
            vendedorId = seller?.id ?: "vend_sofia",
            vendedorNombre = seller?.nombre ?: "Vendedor",
            fechaCreacionMs = now,
            fechaActualizacionMs = now
        )
        updateSnapshot { cur ->
            val exists = cur.clientes.any { it.id == resolvedClient.id }
            val nextClientes = if (exists) {
                cur.clientes.map { if (it.id == resolvedClient.id) resolvedClient else it }
            } else {
                listOf(resolvedClient) + cur.clientes
            }
            cur.copy(encargos = listOf(created) + cur.encargos, clientes = nextClientes)
        }

        val originLabel = if (origen == "catalogo") "Catálogo en Vivo" else "Mostrador"
        val senaTexto = if (sena > 0) " · Seña $${sena.roundToInt()}" else ""
        val alerta = AlertaEncargoPantalla(
            id = created.id,
            titulo = "Nuevo encargo: ${created.cantidad}x ${created.productoNombre}",
            cuerpo = "Cliente: ${created.clienteNombre} · Vendedor: ${created.vendedorNombre} ($originLabel$senaTexto)",
            createdAtMs = now
        )
        _uiState.update { it.copy(alertaEncargo = alerta) }
        return created
    }

    fun actualizarEncargo(
        encargoId: String,
        montoSena: Double? = null,
        estado: EstadoEncargo? = null,
        notaConsulta: String? = null,
        aprobadoAdmin: Boolean? = null
    ) {
        updateSnapshot { prev ->
            val current = prev.encargos.firstOrNull { it.id == encargoId } ?: return@updateSnapshot prev
            val nextSena = montoSena?.let { min(current.totalEncargo, max(0.0, it)) } ?: current.montoSena
            val nextEstado = estado ?: current.estado
            val nextAprobado = aprobadoAdmin ?: current.aprobadoAdmin
            val nextNota = notaConsulta ?: current.notaConsulta

            var nextVentas = prev.ventas
            var nextVentaId = current.ventaId

            if (nextEstado == EstadoEncargo.COMPLETADO && current.ventaId.isNullOrBlank()) {
                val prod = prev.productos.firstOrNull { it.id == current.productoId }
                val costo = prod?.costoCompra ?: 0.0
                val comUnit = prod?.gananciaVendedorFija ?: 0.0
                val comision = round2(comUnit * current.cantidad)
                val neto = round2((current.precioUnitario - costo) * current.cantidad - comision)
                nextVentaId = storeRepo.newId("venta")
                val deliverySale = Venta(
                    id = nextVentaId,
                    negocioId = activeStoreId(),
                    vendedorId = current.vendedorId,
                    vendedorNombre = current.vendedorNombre,
                    items = listOf(
                        VentaItem(
                            productoId = current.productoId,
                            nombre = "${current.productoNombre} (Encargo entregado)",
                            cantidad = current.cantidad,
                            precioUnitario = current.precioUnitario,
                            costoUnitario = costo,
                            comision = comision,
                            gananciaNeta = neto
                        )
                    ),
                    totalVenta = current.totalEncargo,
                    totalComision = comision,
                    totalGananciaNeta = neto,
                    fechaMs = System.currentTimeMillis(),
                    estado = EstadoVenta.COMPLETADA,
                    anulada = false,
                    origen = "encargo"
                )
                nextVentas = listOf(deliverySale) + prev.ventas
            }

            val nextEncargos = prev.encargos.map { enc ->
                if (enc.id == encargoId) {
                    enc.copy(
                        montoSena = nextSena,
                        estado = nextEstado,
                        aprobadoAdmin = nextAprobado,
                        notaConsulta = nextNota,
                        ventaId = nextVentaId,
                        fechaActualizacionMs = System.currentTimeMillis()
                    )
                } else enc
            }
            prev.copy(encargos = nextEncargos, ventas = nextVentas)
        }
    }

    fun resetDemoData() {
        val storeId = activeStoreId()
        val fresh = storeRepo.createDefaultSnapshot(storeId, activeNegocio()?.nombreComercio)
        storeRepo.saveSnapshot(storeId, fresh)
        _uiState.update { it.copy(snapshot = fresh, sellerPrivacyUnlocked = false, gearEarningsUnlocked = false) }
    }

    // Governance Actions (Super Usuario & Owner)
    fun saveNegocio(negocio: Negocio) {
        val st = _uiState.value
        if (st.firebaseUser != null) {
            viewModelScope.launch {
                try {
                    govRepo.saveNegocio(negocio)
                } catch (e: Exception) {
                    _uiState.update { it.copy(authError = e.message) }
                }
            }
        } else {
            val id = negocio.id.ifBlank { "neg_${System.currentTimeMillis().toString(36)}" }
            val now = System.currentTimeMillis()
            val inicio = if (negocio.fechaInicioMs > 0L) negocio.fechaInicioMs else now
            val vencimiento = if (negocio.fechaVencimientoMs > 0L) negocio.fechaVencimientoMs else inicio + negocio.diasHabilitados * 86_400_000L
            val saved = negocio.copy(
                id = id,
                duenoPrincipalEmail = negocio.duenoPrincipalEmail.trim().lowercase(),
                fechaInicioMs = inicio,
                fechaVencimientoMs = vencimiento,
                updatedAtMs = now
            )
            _uiState.update { cur ->
                val exists = cur.negocios.any { it.id == id }
                val nextList = if (exists) cur.negocios.map { if (it.id == id) saved else it } else listOf(saved) + cur.negocios
                cur.copy(negocios = nextList)
            }
        }
    }

    fun extendNegocioDays(negocio: Negocio, extraDays: Int) {
        val st = _uiState.value
        val daysToAdd = extraDays.coerceAtLeast(1)
        if (st.firebaseUser != null) {
            viewModelScope.launch {
                try {
                    govRepo.extendNegocioDays(negocio, daysToAdd)
                } catch (e: Exception) {
                    _uiState.update { it.copy(feedbackMessage = e.message) }
                }
            }
        } else {
            val now = System.currentTimeMillis()
            val baseEnd = maxOf(now, negocio.fechaVencimientoMs)
            val nextEnd = baseEnd + daysToAdd * 86_400_000L
            val nextDays = kotlin.math.ceil((nextEnd - negocio.fechaInicioMs).coerceAtLeast(0L) / 86_400_000.0).toInt().coerceAtLeast(1)
            val updated = negocio.copy(
                diasHabilitados = nextDays,
                fechaVencimientoMs = nextEnd,
                bloqueado = false,
                motivoBloqueo = "",
                updatedAtMs = now
            )
            _uiState.update { cur ->
                cur.copy(negocios = cur.negocios.map { if (it.id == negocio.id) updated else it })
            }
        }
    }

    fun unlinkDeviceFromNegocio(negocio: Negocio, deviceId: String) {
        val st = _uiState.value
        if (st.firebaseUser != null) {
            viewModelScope.launch {
                try {
                    govRepo.unlinkDeviceFromNegocio(negocio, deviceId)
                } catch (e: Exception) {
                    _uiState.update { it.copy(feedbackMessage = e.message) }
                }
            }
        } else {
            val remaining = negocio.dispositivosVinculados.filterNot { it.deviceId == deviceId }
            val updated = negocio.copy(dispositivosVinculados = remaining, updatedAtMs = System.currentTimeMillis())
            _uiState.update { cur ->
                cur.copy(negocios = cur.negocios.map { if (it.id == negocio.id) updated else it })
            }
        }
    }

    fun deleteNegocio(negocioId: String) {
        val st = _uiState.value
        if (st.firebaseUser != null) {
            viewModelScope.launch {
                try {
                    govRepo.deleteNegocio(negocioId)
                } catch (e: Exception) {
                    _uiState.update { it.copy(authError = e.message) }
                }
            }
        } else {
            _uiState.update { cur ->
                cur.copy(
                    negocios = cur.negocios.filterNot { it.id == negocioId },
                    miembros = cur.miembros.filterNot { it.negocioId == negocioId }
                )
            }
        }
    }

    fun savePlataformaConfig(config: PlataformaConfig) {
        val st = _uiState.value
        if (st.firebaseUser != null) {
            viewModelScope.launch {
                try {
                    govRepo.savePlataformaConfig(st.firebaseUser.uid, config)
                } catch (e: Exception) {
                    _uiState.update { it.copy(authError = e.message) }
                }
            }
        } else {
            _uiState.update { cur ->
                cur.copy(plataformaConfig = config.copy(id = "global", updatedAtMs = System.currentTimeMillis()))
            }
        }
    }

    fun saveMiembroEquipo(
        id: String?,
        email: String,
        nombre: String,
        rol: String,
        activo: Boolean,
        whatsapp: String
    ) {
        val neg = activeNegocio() ?: return
        val st = _uiState.value
        if (st.firebaseUser != null) {
            viewModelScope.launch {
                try {
                    govRepo.saveMiembroEquipoWithQuota(neg, st.firebaseUser.uid, id, email, nombre, rol, activo, whatsapp)
                } catch (e: Exception) {
                    _uiState.update { it.copy(feedbackMessage = e.message) }
                }
            }
        } else {
            val now = System.currentTimeMillis()
            val memId = id?.takeIf { it.isNotBlank() } ?: "mem_${now.toString(36)}"
            val cleanEmail = email.trim().lowercase()
            val otherActive = st.miembros.filter { it.negocioId == neg.id && it.id != memId && it.activo }
            val nextAdmins = otherActive.count { it.rol == "admin" } + if (activo && rol == "admin") 1 else 0
            val nextVendedores = otherActive.count { it.rol == "vendedor" } + if (activo && rol == "vendedor") 1 else 0
            if (nextAdmins > neg.maxAdmins) {
                _uiState.update { it.copy(feedbackMessage = "Límite alcanzado: máximo ${neg.maxAdmins} admin(s).") }
                return
            }
            if (nextVendedores > neg.maxVendedores) {
                _uiState.update { it.copy(feedbackMessage = "Límite alcanzado: máximo ${neg.maxVendedores} vendedor(es).") }
                return
            }
            val saved = MiembroEquipo(memId, neg.id, cleanEmail, nombre.trim(), rol, activo, normalizeWhatsappDigits(whatsapp), "", "demo_owner", now, now)
            _uiState.update { cur ->
                val exists = cur.miembros.any { it.id == memId }
                val nextMem = if (exists) cur.miembros.map { if (it.id == memId) saved else it } else cur.miembros + saved
                val nextNeg = cur.negocios.map {
                    if (it.id == neg.id) it.copy(adminsUtilizados = max(1, nextAdmins), vendedoresUtilizados = nextVendedores) else it
                }
                cur.copy(miembros = nextMem, negocios = nextNeg, feedbackMessage = null)
            }
        }
    }

    fun removeMiembroEquipo(miembro: MiembroEquipo) {
        val neg = activeNegocio() ?: return
        val st = _uiState.value
        if (st.firebaseUser != null) {
            viewModelScope.launch {
                try {
                    govRepo.removeMiembroEquipo(neg, miembro)
                } catch (e: Exception) {
                    _uiState.update { it.copy(feedbackMessage = e.message) }
                }
            }
        } else {
            _uiState.update { cur ->
                val remaining = cur.miembros.filterNot { it.id == miembro.id }
                val activeNegMem = remaining.filter { it.negocioId == neg.id && it.activo }
                cur.copy(
                    miembros = remaining,
                    negocios = cur.negocios.map {
                        if (it.id == neg.id) {
                            it.copy(
                                adminsUtilizados = max(1, activeNegMem.count { m -> m.rol == "admin" }),
                                vendedoresUtilizados = activeNegMem.count { m -> m.rol == "vendedor" }
                            )
                        } else it
                    }
                )
            }
        }
    }

    private fun updateSnapshot(transform: (KazitaStateSnapshot) -> KazitaStateSnapshot) {
        val storeId = activeStoreId()
        _uiState.update { cur ->
            val next = transform(cur.snapshot)
            storeRepo.saveSnapshot(storeId, next)
            cur.copy(snapshot = next)
        }
    }

    private fun round2(v: Double): Double = (v * 100.0).roundToInt() / 100.0
}
