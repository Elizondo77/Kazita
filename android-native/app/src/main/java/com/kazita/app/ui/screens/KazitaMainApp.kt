package com.kazita.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kazita.app.model.*
import com.kazita.app.theme.CoralVibrant
import com.kazita.app.theme.EmeraldDeep
import com.kazita.app.ui.components.*
import com.kazita.app.viewmodel.KazitaUiState
import com.kazita.app.viewmodel.KazitaViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun KazitaMainApp(
    vm: KazitaViewModel,
    state: KazitaUiState,
    onGoogleSignInClick: (() -> Unit)? = null,
    onGoogleBrowserSignInClick: (() -> Unit)? = null,
    onSignOutClick: (() -> Unit)? = null
) {
    val context = LocalContext.current
    val triggerSignIn = onGoogleSignInClick ?: { vm.signInWithGoogle(context) }
    val triggerBrowserSignIn = onGoogleBrowserSignInClick ?: triggerSignIn
    val triggerSignOut = onSignOutClick ?: { vm.signOut() }

    if (!state.authReady || (state.firebaseUser != null && state.authBusy && state.liveUsuario == null)) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(EmeraldDeep)
                .padding(24.dp),
            contentAlignment = Alignment.Center
        ) {
            Card(
                shape = RoundedCornerShape(28.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                modifier = Modifier.fillMaxWidth(0.88f)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(28.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    KazitaBrandLogoImage(width = 160.dp, height = 114.dp)
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        CircularProgressIndicator(
                            color = EmeraldDeep,
                            strokeWidth = 2.5.dp,
                            modifier = Modifier.size(18.dp)
                        )
                        Text(
                            text = "Iniciando kazita",
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp,
                            color = Color(0xFF0F172A)
                        )
                    }
                    Text(
                        text = state.authStatusNote ?: "Validando acceso y sincronizando tu comercio...",
                        fontSize = 12.sp,
                        color = Color(0xFF475569)
                    )
                }
            }
        }
        return
    }

    if (state.firebaseUser == null && !state.demoMode) {
        AuthGateScreen(
            authBusy = state.authBusy,
            authStatusNote = state.authStatusNote,
            authError = state.authError,
            detectedSha1 = state.detectedSha1,
            onGoogleSignIn = triggerSignIn,
            onGoogleBrowserSignIn = triggerBrowserSignIn,
            onEnterDemoRole = { vm.enterDemoRole(it) }
        )
        return
    }

    val isSuper = vm.isSuperUsuario()
    val ownStoreMode = isSuper && state.activeOwnStore != null
    val activeNegocio = vm.activeNegocio()
    val lockReason = vm.evaluateLockReason()

    if (lockReason != null) {
        KazitaBlockedScreen(
            reason = lockReason,
            userEmail = state.firebaseUser?.email,
            authError = state.authError,
            securityReason = vm.offlineStatus().securityReason,
            negocio = activeNegocio,
            plataformaConfig = state.plataformaConfig,
            offlineHours = vm.offlineStatus().elapsedHours,
            demoMode = state.demoMode,
            onRetryConnection = { vm.retryConnection() },
            onSignOut = triggerSignOut
        )
        return
    }

    // 1. Super Usuario Console
    if (isSuper && !ownStoreMode) {
        Scaffold(
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = EmeraldDeep,
                        titleContentColor = Color.White,
                        actionIconContentColor = Color.White
                    ),
                    title = { KazitaLogo(inverted = true, iconSize = 28.dp) },
                    actions = {
                        IconButton(onClick = { vm.toggleTheme() }) {
                            Icon(
                                imageVector = if (state.darkTheme) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                                contentDescription = "Tema"
                            )
                        }
                        IconButton(onClick = triggerSignOut) {
                            Icon(Icons.Rounded.Logout, contentDescription = "Salir")
                        }
                    }
                )
            }
        ) { padding ->
            Box(modifier = Modifier.padding(padding)) {
                KazitaSuperAdminScreen(
                    section = state.superSection,
                    superEmail = state.firebaseUser?.email ?: "elizondoleon7@gmail.com",
                    negocios = state.negocios,
                    expiringSoon = vm.expiringSoonNegocios(),
                    plataformaConfig = state.plataformaConfig,
                    daysRemainingOf = { vm.daysRemaining(it) },
                    onChangeSection = { vm.setSuperSection(it) },
                    onSaveNegocio = { vm.saveNegocio(it) },
                    onExtendDays = { neg, extra -> vm.extendNegocioDays(neg, extra) },
                    onUnlinkDevice = { neg, devId -> vm.unlinkDeviceFromNegocio(neg, devId) },
                    onDeleteNegocio = { vm.deleteNegocio(it) },
                    onSavePlataformaConfig = { vm.savePlataformaConfig(it) },
                    onEnterOwnStore = { vm.enterOwnStore(it) }
                )
            }
        }
        return
    }

    // 2. Business Workspace (Admin / Owner or Vendedor - Strict Role Isolation)
    val role = vm.effectiveBusinessRole()
    val isAdmin = role == KazitaRole.ADMIN
    val storeName = activeNegocio?.nombreComercio ?: state.snapshot.config.nombreComercio
    val activeVendedor = state.snapshot.vendedores.firstOrNull { it.id == state.snapshot.activeVendedorId }
        ?: state.snapshot.vendedores.firstOrNull()

    val visibleTabs = buildList {
        add(KazitaTab.RESUMEN)
        add(KazitaTab.PRODUCTOS)
        add(KazitaTab.NUEVA_VENTA)
        add(KazitaTab.ENCARGOS)
        add(KazitaTab.CATALOGO)
        if (isAdmin) add(KazitaTab.VENDEDORES)
        add(KazitaTab.AJUSTES)
    }

    Scaffold(
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = EmeraldDeep,
                    titleContentColor = Color.White,
                    actionIconContentColor = Color.White
                ),
                title = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        KazitaLogo(inverted = true, iconSize = 26.dp, showText = false)
                        Column {
                            Text(storeName, fontWeight = FontWeight.Bold, fontSize = 15.sp, color = Color.White)
                            Text(
                                text = if (isAdmin) "Dueño / Admin" else "Vendedor",
                                fontSize = 10.sp,
                                color = Color.White.copy(alpha = 0.8f)
                            )
                        }
                    }
                },
                actions = {
                    if (ownStoreMode) {
                        TextButton(onClick = { vm.exitOwnStore() }) {
                            Text("Mis Tiendas", color = CoralVibrant, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }
                    IconButton(onClick = { vm.toggleTheme() }) {
                        Icon(
                            imageVector = if (state.darkTheme) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                            contentDescription = "Tema"
                        )
                    }
                    IconButton(onClick = { vm.setTab(KazitaTab.AJUSTES) }) {
                        Icon(Icons.Rounded.Settings, contentDescription = "Tuerca / Ajustes")
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                visibleTabs.take(5).forEach { tab ->
                    val icon = when (tab) {
                        KazitaTab.RESUMEN -> Icons.Rounded.Dashboard
                        KazitaTab.PRODUCTOS -> Icons.Rounded.Inventory2
                        KazitaTab.NUEVA_VENTA -> Icons.Rounded.ShoppingBag
                        KazitaTab.ENCARGOS -> Icons.Rounded.Assignment
                        KazitaTab.CATALOGO -> Icons.Rounded.Storefront
                        KazitaTab.VENDEDORES -> Icons.Rounded.Group
                        KazitaTab.AJUSTES -> Icons.Rounded.Settings
                    }
                    NavigationBarItem(
                        selected = state.activeTab == tab,
                        onClick = { vm.setTab(tab) },
                        icon = { Icon(icon, contentDescription = tab.shortLabel) },
                        label = { Text(tab.shortLabel, fontSize = 10.sp) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = CoralVibrant,
                            selectedTextColor = EmeraldDeep,
                            indicatorColor = EmeraldDeep.copy(alpha = 0.12f)
                        )
                    )
                }
                if (isAdmin) {
                    NavigationBarItem(
                        selected = state.activeTab == KazitaTab.VENDEDORES,
                        onClick = { vm.setTab(KazitaTab.VENDEDORES) },
                        icon = { Icon(Icons.Rounded.Group, contentDescription = "Equipo") },
                        label = { Text("Equipo", fontSize = 10.sp) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = CoralVibrant,
                            selectedTextColor = EmeraldDeep,
                            indicatorColor = EmeraldDeep.copy(alpha = 0.12f)
                        )
                    )
                }
            }
        }
    ) { padding ->
        Column(modifier = Modifier.padding(padding)) {
            Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                KazitaInScreenEncargoAlert(
                    alerta = state.alertaEncargo,
                    onOpenEncargos = {
                        vm.dismissAlertaEncargo()
                        vm.setTab(KazitaTab.ENCARGOS)
                    },
                    onDismiss = { vm.dismissAlertaEncargo() }
                )
                if (!state.updateBannerDismissed) {
                    KazitaUpdateBanner(
                        config = state.plataformaConfig,
                        onDismiss = { vm.dismissUpdateBanner() }
                    )
                }
                if (isAdmin && !ownStoreMode && !state.expiryNoticeDismissed && activeNegocio != null) {
                    KazitaOwnerExpiryNotice(
                        negocio = activeNegocio,
                        daysRemaining = vm.daysRemaining(activeNegocio),
                        onDismiss = { vm.dismissExpiryNotice() }
                    )
                }
            }

            when (state.activeTab) {
                KazitaTab.RESUMEN -> KazitaResumenScreen(
                    role = role,
                    config = state.snapshot.config.copy(nombreComercio = storeName),
                    productos = state.snapshot.productos,
                    ventas = state.snapshot.ventas,
                    encargos = state.snapshot.encargos,
                    activeVendedor = activeVendedor,
                    onUpdateStoreName = { vm.updateStoreConfig(nombreComercio = it) },
                    onNavigate = { vm.setTab(it) }
                )

                KazitaTab.PRODUCTOS -> KazitaStockScreen(
                    role = role,
                    productos = state.snapshot.productos,
                    hideMonetaryValues = isAdmin && state.snapshot.config.ocultarStockValoradoYCostos,
                    onSaveProducto = { id, n, cat, st, min, pr, co, com, desc, cols, act, encargoSinStock ->
                        vm.saveProducto(id, n, cat, st, min, pr, co, com, desc, cols, act, encargoSinStock)
                    },
                    onDeleteProducto = { vm.deleteProducto(it) }
                )

                KazitaTab.NUEVA_VENTA -> KazitaNuevaVentaScreen(
                    role = role,
                    productos = state.snapshot.productos,
                    vendedores = state.snapshot.vendedores,
                    ventas = state.snapshot.ventas,
                    activeVendedor = activeVendedor,
                    onSelectVendedor = { vm.setActiveVendedor(it) },
                    onRegistrarVenta = { vid, cart -> vm.registrarVenta(vid, cart, "mostrador") },
                    onAnularVenta = { vm.anularVenta(it) },
                    onGoToEncargos = { vm.setTab(KazitaTab.ENCARGOS) }
                )

                KazitaTab.ENCARGOS -> KazitaEncargosScreen(
                    role = role,
                    storeName = storeName,
                    encargos = state.snapshot.encargos,
                    productos = state.snapshot.productos,
                    clientes = state.snapshot.clientes,
                    vendedores = state.snapshot.vendedores,
                    activeVendedor = activeVendedor,
                    onCrearEncargo = { pid, qty, cli, tel, sena, nota, clienteId ->
                        vm.crearEncargo(pid, qty, cli, tel, sena, nota, "manual", activeVendedor?.id, clienteId)
                    },
                    onActualizarEncargo = { id, sena, est, nota, aprob ->
                        vm.actualizarEncargo(id, sena, est, nota, aprob)
                    },
                    onSaveCliente = { id, nombre, tel, email, notas, vendId ->
                        vm.saveCliente(id, nombre, tel, email, notas, vendId)
                    },
                    onDeleteCliente = { vm.deleteCliente(it) }
                )

                KazitaTab.CATALOGO -> KazitaCatalogoVivoScreen(
                    config = state.snapshot.config.copy(nombreComercio = storeName),
                    productos = state.snapshot.productos,
                    vendedores = state.snapshot.vendedores,
                    onRegistrarVentaCatalogo = { vid, cart -> vm.registrarVenta(vid, cart, "catalogo") },
                    onCrearEncargoCatalogo = { pid, qty, cli, tel, vid ->
                        vm.crearEncargo(pid, qty, cli, tel, 0.0, "Pedido desde Catálogo en Vivo", "catalogo", vid, null)
                    }
                )

                KazitaTab.VENDEDORES -> if (isAdmin && activeNegocio != null) {
                    KazitaOwnerTeamScreen(
                        negocio = activeNegocio,
                        miembros = state.miembros,
                        ventas = state.snapshot.ventas,
                        hideMonetaryStats = state.snapshot.config.ocultarStockValoradoYCostos,
                        feedbackMessage = state.feedbackMessage,
                        onSaveMiembro = { id, em, nom, rol, act, wa ->
                            vm.saveMiembroEquipo(id, em, nom, rol, act, wa)
                        },
                        onRemoveMiembro = { vm.removeMiembroEquipo(it) }
                    )
                }

                KazitaTab.AJUSTES -> KazitaAjustesScreen(
                    role = role,
                    config = state.snapshot.config.copy(nombreComercio = storeName),
                    productos = state.snapshot.productos,
                    ventas = state.snapshot.ventas,
                    activeVendedor = activeVendedor,
                    gearEarningsUnlocked = state.gearEarningsUnlocked,
                    demoMode = state.demoMode,
                    userEmail = state.firebaseUser?.email,
                    onUnlockGear = { vm.unlockGearEarnings(it) },
                    onLockGear = { vm.lockGearEarnings() },
                    onUpdateConfig = { n, s, wa, msg, pin, hide, reqPin ->
                        vm.updateStoreConfig(n, s, wa, msg, pin, hide, reqPin)
                    },
                    onResetDemo = { vm.resetDemoData() },
                    onSignOut = triggerSignOut
                )
            }
        }
    }
}
