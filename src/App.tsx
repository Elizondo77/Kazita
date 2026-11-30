import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Bell,
  ClipboardList,
  Clock,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { auth, signInWithGoogle, signOutUser, testConnection } from './firebase';
import { useTheme } from './hooks/useTheme';
import { useNetworkStatus } from './hooks/useNetworkStatus';
import { useKazitaStore, type CreateEncargoPayload } from './services/kazitaStore';
import { normalizeCatalogoSlug } from './services/firestoreService';
import { getFriendlyErrorMessage } from './utils/errorMessages';
import {
  enviarNotificacionEncargo,
  marcarNotificacionEncargoLeida,
  registrarDispositivoFcm,
  subscribeNotificacionesEncargo,
} from './services/fcmNotificationService';
import {
  DEFAULT_PLATAFORMA_CONFIG,
  deleteNegocio,
  getDaysRemaining,
  getOfflineWatchdogStatus,
  isUpdateRequired,
  loadDemoGovernance,
  recordLastOnlineSync,
  removeMiembroEquipo,
  resolveGoogleUserWorkspace,
  saveDemoGovernance,
  saveMiembroEquipoWithQuota,
  saveNegocio,
  savePlataformaConfig,
  subscribeMiembrosEquipo,
  subscribeNegocioById,
  subscribeNegocios,
  subscribePlataformaConfig,
  type DemoGovernanceSnapshot,
  type SaveNegocioInput,
} from './services/kazitaGovernanceService';
import type {
  KazitaDemoRole,
  KazitaRole,
  KazitaTab,
  MiembroEquipo,
  Negocio,
  PlataformaConfig,
  SuperUsuarioSection,
  Usuario,
} from './types';
import { KAZITA_APP_VERSION } from './types';
import { AuthGate } from './components/AuthGate';
import { KazitaBrandLogo, KazitaLogo } from './components/KazitaLogo';
import { ThemeToggle } from './components/ThemeToggle';
import { KazitaResumenView } from './components/KazitaResumenView';
import { KazitaStockView } from './components/KazitaStockView';
import { KazitaNuevaVentaView } from './components/KazitaNuevaVentaView';
import { KazitaEncargosView } from './components/KazitaEncargosView';
import { KazitaCatalogoVivoView } from './components/KazitaCatalogoVivoView';
import { KazitaAjustesView } from './components/KazitaAjustesView';
import { KazitaSuperAdminView } from './components/KazitaSuperAdminView';
import { KazitaOwnerTeamView } from './components/KazitaOwnerTeamView';
import { KazitaDownloadPage } from './components/KazitaDownloadPage';
import {
  KazitaBlockedScreen,
  KazitaOwnerExpiryNotice,
  KazitaUpdateBanner,
  type AccessLockReason,
} from './components/KazitaAccessGuards';

function parsePublicCatalogSlugFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const { pathname, search } = window.location;
  const pathMatch = pathname.match(/^\/(?:c|catalogo)\/([a-zA-Z0-9_\-]+)\/?$/);
  if (pathMatch) {
    return normalizeCatalogoSlug(pathMatch[1]) || 'almacen-el-paso';
  }
  if (pathname === '/catalogo' || pathname === '/catalogo/') {
    return 'almacen-el-paso';
  }
  const params = new URLSearchParams(search);
  const qSlug = params.get('catalogo');
  if (qSlug) {
    return normalizeCatalogoSlug(qSlug) || 'almacen-el-paso';
  }
  return null;
}

function parseDownloadRouteFromLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const { pathname, search } = window.location;
  if (pathname === '/descargar' || pathname === '/descargar/') {
    return true;
  }
  const params = new URLSearchParams(search);
  return params.get('descargar') === '1';
}

interface KazitaNavItem {
  id: KazitaTab;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  roles: KazitaRole[];
}

const NAV_ITEMS: KazitaNavItem[] = [
  {
    id: 'resumen',
    label: 'Mi Resumen de Hoy',
    shortLabel: 'Inicio',
    icon: LayoutDashboard,
    roles: ['admin', 'vendedor'],
  },
  {
    id: 'productos',
    label: 'Stock y Productos',
    shortLabel: 'Stock',
    icon: Package,
    roles: ['admin', 'vendedor'],
  },
  {
    id: 'nueva_venta',
    label: 'Nueva Venta',
    shortLabel: 'Vender',
    icon: ShoppingBag,
    roles: ['admin', 'vendedor'],
  },
  {
    id: 'encargos',
    label: 'Encargos y Señas',
    shortLabel: 'Encargos',
    icon: ClipboardList,
    roles: ['admin', 'vendedor'],
  },
  {
    id: 'catalogo',
    label: 'Catálogo en Vivo',
    shortLabel: 'Catálogo',
    icon: Globe,
    roles: ['admin', 'vendedor'],
  },
  {
    id: 'vendedores',
    label: 'Equipo y Cupos',
    shortLabel: 'Equipo',
    icon: Users,
    roles: ['admin'],
  },
  {
    id: 'ajustes',
    label: 'Ajustes de Tienda',
    shortLabel: 'Ajustes',
    icon: Settings,
    roles: ['admin', 'vendedor'],
  },
];

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const { isOnline } = useNetworkStatus();

  // Firebase Auth & Real Governance State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [liveUsuario, setLiveUsuario] = useState<Usuario | null>(null);
  const [liveNegocio, setLiveNegocio] = useState<Negocio | null>(null);
  const [pendingActivation, setPendingActivation] = useState(false);
  const [liveNegociosList, setLiveNegociosList] = useState<Negocio[]>([]);
  const [liveMiembros, setLiveMiembros] = useState<MiembroEquipo[]>([]);
  const [livePlataformaConfig, setLivePlataformaConfig] = useState<PlataformaConfig>(
    DEFAULT_PLATAFORMA_CONFIG
  );
  const [workspaceRetryNonce, setWorkspaceRetryNonce] = useState(0);

  // Local Demo Sandbox State (only when user clicks a demo role on AuthGate)
  const [demoMode, setDemoMode] = useState(false);
  const [demoRole, setDemoRole] = useState<KazitaDemoRole>('admin');
  const [demoGov, setDemoGov] = useState<DemoGovernanceSnapshot>(() => loadDemoGovernance());

  // Super Usuario dual workspace state
  const [superSection, setSuperSection] = useState<SuperUsuarioSection>('licencias');
  const [activeOwnStore, setActiveOwnStore] = useState<Negocio | null>(null);

  const isAuthenticatedMode = Boolean(firebaseUser);
  const effectiveSuperUsuario =
    isAuthenticatedMode && liveUsuario?.rol === 'super_usuario';

  const resolvedOwnStore = useMemo(() => {
    if (!activeOwnStore) return null;
    const pool = isAuthenticatedMode ? liveNegociosList : demoGov.negocios;
    return pool.find((n) => n.id === activeOwnStore.id) || activeOwnStore;
  }, [activeOwnStore, isAuthenticatedMode, liveNegociosList, demoGov.negocios]);

  const activeStoreId =
    effectiveSuperUsuario && resolvedOwnStore
      ? resolvedOwnStore.id
      : isAuthenticatedMode && liveNegocio
        ? liveNegocio.id
        : demoGov.negocios[0]?.id || 'neg_almacen_el_paso';

  const activeStoreNameOverride =
    effectiveSuperUsuario && resolvedOwnStore
      ? resolvedOwnStore.nombreComercio
      : isAuthenticatedMode && liveNegocio
        ? liveNegocio.nombreComercio
        : demoGov.negocios[0]?.nombreComercio;

  const store = useKazitaStore(activeStoreId, activeStoreNameOverride);

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState<KazitaTab>('resumen');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [openNewProductOnStock, setOpenNewProductOnStock] = useState(false);
  const [preselectEncargoProdId, setPreselectEncargoProdId] = useState<string | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [expiryNoticeDismissed, setExpiryNoticeDismissed] = useState(false);
  const [simulatedOfflineHours, setSimulatedOfflineHours] = useState<number | null>(null);

  const [publicCatalogSlug, setPublicCatalogSlug] = useState<string | null>(() =>
    parsePublicCatalogSlugFromLocation()
  );
  const [downloadPageOpen, setDownloadPageOpen] = useState<boolean>(() =>
    parseDownloadRouteFromLocation()
  );
  const [pushStatus, setPushStatus] = useState<'granted' | 'denied' | 'default' | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [liveEncargoToast, setLiveEncargoToast] = useState<{
    id: string;
    titulo: string;
    cuerpo: string;
  } | null>(null);

  useEffect(() => {
    saveDemoGovernance(demoGov);
  }, [demoGov]);

  // Sync offline watchdog whenever online
  useEffect(() => {
    if (isOnline) {
      recordLastOnlineSync();
      void testConnection().then((ok) => {
        if (ok) recordLastOnlineSync();
      });
    }
  }, [isOnline]);

  useEffect(() => {
    const onPopState = () => {
      setPublicCatalogSlug(parsePublicCatalogSlugFromLocation());
      setDownloadPageOpen(parseDownloadRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Listen to Firebase Auth + resolve Google Workspace
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!active) return;
      setFirebaseUser(u);
      if (!u) {
        setLiveUsuario(null);
        setLiveNegocio(null);
        setPendingActivation(false);
        setLiveNegociosList([]);
        setLiveMiembros([]);
        setAuthReady(true);
        return;
      }

      setDemoMode(false);
      setAuthBusy(true);
      setAuthError(null);
      try {
        const res = await resolveGoogleUserWorkspace({
          uid: u.uid,
          email: u.email,
          displayName: u.displayName,
          photoURL: u.photoURL,
        });
        if (!active) return;
        setLiveUsuario(res.usuario);
        setLiveNegocio(res.negocio);
        setPendingActivation(res.pendingActivation);
        if (res.usuario.rol === 'vendedor') {
          store.setRole('vendedor');
        } else if (res.usuario.rol === 'admin') {
          store.setRole('admin');
        }
        recordLastOnlineSync();
      } catch (err) {
        if (!active) return;
        setAuthError(
          getFriendlyErrorMessage(
            err,
            'No se pudo validar tu cuenta de Google en Firestore. Revisa tu conexión o permisos.'
          )
        );
      } finally {
        if (active) {
          setAuthBusy(false);
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [workspaceRetryNonce, store.setRole]);

  // Subscribe to global platform update policy when signed in
  useEffect(() => {
    if (!firebaseUser) return;
    return subscribePlataformaConfig((cfg) => {
      setLivePlataformaConfig(cfg);
    });
  }, [firebaseUser]);

  // Subscribe to Negocios list ONLY for Super Usuario (Zero-Knowledge: NO products/sales/costs!)
  useEffect(() => {
    if (!firebaseUser || liveUsuario?.rol !== 'super_usuario') {
      setLiveNegociosList([]);
      return;
    }
    return subscribeNegocios(
      (list) => setLiveNegociosList(list),
      (err) => setAuthError(err.message)
    );
  }, [firebaseUser, liveUsuario?.rol]);

  // Subscribe to own Negocio license & team members for Business Owner / Seller OR Super Usuario Own Store
  useEffect(() => {
    if (!firebaseUser || !liveUsuario) return;
    const isSuperOwnStore = liveUsuario.rol === 'super_usuario' && Boolean(resolvedOwnStore);
    const targetNegocioId = isSuperOwnStore ? resolvedOwnStore?.id : liveUsuario.negocioId;
    if (!targetNegocioId) return;
    if (liveUsuario.rol === 'super_usuario' && !isSuperOwnStore) return;

    const unsubNeg = subscribeNegocioById(targetNegocioId, (neg) => {
      if (neg && !isSuperOwnStore) {
        setLiveNegocio(neg);
        if (neg.nombreComercio && neg.nombreComercio !== store.config.nombreComercio) {
          store.updateStoreConfig({ nombreComercio: neg.nombreComercio });
        }
      }
    });

    let unsubMem: (() => void) | undefined;
    if (liveUsuario.rol === 'admin' || isSuperOwnStore) {
      unsubMem = subscribeMiembrosEquipo(
        targetNegocioId,
        (list) => setLiveMiembros(list),
        (err) => setAuthError(err.message)
      );
    }
    return () => {
      unsubNeg();
      if (unsubMem) unsubMem();
    };
  }, [
    firebaseUser,
    liveUsuario,
    resolvedOwnStore,
    store.config.nombreComercio,
    store.updateStoreConfig,
  ]);

  const openFullScreenCatalog = () => {
    const cleanSlug = normalizeCatalogoSlug(store.config.slug) || 'almacen-el-paso';
    window.history.pushState(null, '', `/c/${cleanSlug}`);
    setPublicCatalogSlug(cleanSlug);
  };

  const exitFullScreenCatalog = () => {
    window.history.pushState(null, '', '/');
    setPublicCatalogSlug(null);
  };

  const openDownloadPage = () => {
    window.history.pushState(null, '', '/descargar');
    setDownloadPageOpen(true);
  };

  const exitDownloadPage = () => {
    window.history.pushState(null, '', '/');
    setDownloadPageOpen(false);
  };

  const handleSignInGoogle = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        getFriendlyErrorMessage(err, 'No se pudo iniciar sesión con Google.')
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOutGoogle = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      if (firebaseUser) {
        await signOutUser();
      }
      setDemoMode(false);
      setActiveOwnStore(null);
      setSuperSection('licencias');
      setExpiryNoticeDismissed(false);
      setSimulatedOfflineHours(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo cerrar sesión.');
    } finally {
      setAuthBusy(false);
    }
  };

  // Demo Governance Handlers
  const handleDemoSaveNegocio = (input: SaveNegocioInput) => {
    const now = Date.now();
    const id = input.id || `neg_${now.toString(36)}`;
    const maxAdmins = Math.max(1, Math.floor(input.maxAdmins));
    const maxVendedores = Math.max(0, Math.floor(input.maxVendedores));
    const dias = Math.max(0, Math.floor(input.diasHabilitados));
    const fechaInicioMs = input.fechaInicioMs || now;
    const fechaVencimientoMs = input.fechaVencimientoMs ?? fechaInicioMs + dias * 86_400_000;

    const nextNeg: Negocio = {
      id,
      nombreComercio: input.nombreComercio || 'Comercio Kazita',
      duenoPrincipalEmail: input.duenoPrincipalEmail.toLowerCase(),
      esTiendaPropiaSuperUsuario: Boolean(input.esTiendaPropiaSuperUsuario),
      maxAdmins,
      maxVendedores,
      adminsUtilizados: Math.min(maxAdmins, input.adminsUtilizados ?? 1),
      vendedoresUtilizados: Math.min(maxVendedores, input.vendedoresUtilizados ?? 0),
      diasHabilitados: dias,
      fechaInicioMs,
      fechaVencimientoMs,
      bloqueado: Boolean(input.bloqueado),
      motivoBloqueo: input.motivoBloqueo || '',
      maxHorasOffline: Math.max(1, input.maxHorasOffline || 24),
      createdAtMs: input.createdAtMs || now,
      updatedAtMs: now,
    };

    setDemoGov((prev) => {
      const exists = prev.negocios.some((n) => n.id === id);
      const nextNegocios = exists
        ? prev.negocios.map((n) => (n.id === id ? nextNeg : n))
        : [nextNeg, ...prev.negocios];
      return { ...prev, negocios: nextNegocios };
    });
  };

  const handleDemoDeleteNegocio = (negocioId: string) => {
    setDemoGov((prev) => ({
      ...prev,
      negocios: prev.negocios.filter((n) => n.id !== negocioId),
      miembros: prev.miembros.filter((m) => m.negocioId !== negocioId),
    }));
  };

  const handleDemoSavePlataformaConfig = (
    patch: Omit<PlataformaConfig, 'id' | 'updatedBy' | 'updatedAtMs'>
  ) => {
    setDemoGov((prev) => ({
      ...prev,
      plataformaConfig: {
        ...patch,
        id: 'global',
        updatedBy: 'super_usuario_demo',
        updatedAtMs: Date.now(),
      },
    }));
  };

  const handleDemoSaveMiembro = (input: {
    id?: string;
    email: string;
    nombre: string;
    rol: 'admin' | 'vendedor';
    activo: boolean;
    whatsapp?: string;
  }) => {
    const targetNeg =
      demoGov.negocios.find((n) => n.id === activeStoreId) || demoGov.negocios[0];
    if (!targetNeg) return;
    const now = Date.now();
    const id = input.id || `mem_${now.toString(36)}`;
    const negMembers = demoGov.miembros.filter((m) => m.negocioId === targetNeg.id && m.id !== id && m.activo);
    const nextAdmins =
      negMembers.filter((m) => m.rol === 'admin').length + (input.activo && input.rol === 'admin' ? 1 : 0);
    const nextVendedores =
      negMembers.filter((m) => m.rol === 'vendedor').length +
      (input.activo && input.rol === 'vendedor' ? 1 : 0);

    if (nextAdmins > targetNeg.maxAdmins) {
      throw new Error(
        `Límite alcanzado: tu negocio tiene habilitados hasta ${targetNeg.maxAdmins} administrador(es) en esta tienda.`
      );
    }
    if (nextVendedores > targetNeg.maxVendedores) {
      throw new Error(
        `Límite alcanzado: tu negocio tiene habilitados hasta ${targetNeg.maxVendedores} vendedor(es) en esta tienda.`
      );
    }

    const saved: MiembroEquipo = {
      id,
      negocioId: targetNeg.id,
      email: input.email.toLowerCase(),
      nombre: input.nombre,
      rol: input.rol,
      activo: input.activo,
      whatsapp: input.whatsapp,
      invitedByUid: 'demo_owner',
      createdAtMs: now,
      updatedAtMs: now,
    };

    setDemoGov((prev) => {
      const exists = prev.miembros.some((m) => m.id === id);
      return {
        ...prev,
        miembros: exists
          ? prev.miembros.map((m) => (m.id === id ? saved : m))
          : [...prev.miembros, saved],
        negocios: prev.negocios.map((n) =>
          n.id === targetNeg.id
            ? { ...n, adminsUtilizados: nextAdmins, vendedoresUtilizados: nextVendedores }
            : n
        ),
      };
    });
  };

  const handleDemoRemoveMiembro = (miembro: MiembroEquipo) => {
    setDemoGov((prev) => {
      const remaining = prev.miembros.filter((m) => m.id !== miembro.id);
      const negActive = remaining.filter((m) => m.negocioId === miembro.negocioId && m.activo);
      return {
        ...prev,
        miembros: remaining,
        negocios: prev.negocios.map((n) =>
          n.id === miembro.negocioId
            ? {
                ...n,
                adminsUtilizados: Math.max(1, negActive.filter((m) => m.rol === 'admin').length),
                vendedoresUtilizados: negActive.filter((m) => m.rol === 'vendedor').length,
              }
            : n
        ),
      };
    });
  };

  const activeVendedor = useMemo(
    () =>
      store.vendedores.find((v) => v.id === store.activeVendedorId) ||
      store.vendedores[0] ||
      null,
    [store.vendedores, store.activeVendedorId]
  );

  // Register Web FCM Push Device + Live Owner/Seller Encargo Notification Listener
  useEffect(() => {
    if (!firebaseUser || !liveUsuario || !liveUsuario.activo) return;
    const isOwner = liveUsuario.rol === 'admin';
    const targetNegocioId = resolvedOwnStore?.id || liveUsuario.negocioId || '';
    if (!targetNegocioId) return;

    let unsubForeground: (() => void) | undefined;
    void registrarDispositivoFcm({
      uid: liveUsuario.uid,
      email: liveUsuario.email,
      rol: liveUsuario.rol,
      negocioId: targetNegocioId,
      vendedorId: activeVendedor?.id || liveUsuario.uid,
      interactive: false,
      onForegroundMessage: (payload) => {
        setLiveEncargoToast({
          id: payload.data?.encargoId || `fcm_${Date.now()}`,
          titulo: payload.title,
          cuerpo: payload.body,
        });
      },
    }).then((res) => {
      setPushStatus(res.status);
      unsubForeground = res.unsubscribeForeground;
    });

    const unsubNotifs = subscribeNotificacionesEncargo({
      negocioId: targetNegocioId,
      isOwner,
      userUid: liveUsuario.uid,
      userEmail: liveUsuario.email,
      onNotificacion: (notif) => {
        setLiveEncargoToast({
          id: notif.id,
          titulo: notif.titulo,
          cuerpo: notif.cuerpo,
        });
      },
    });

    return () => {
      unsubForeground?.();
      unsubNotifs();
    };
  }, [firebaseUser, liveUsuario, resolvedOwnStore?.id, activeVendedor?.id]);

  const handleEnablePushNotifications = useCallback(async () => {
    if (!liveUsuario) {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        const perm = await Notification.requestPermission();
        setPushStatus(perm);
      }
      return;
    }
    const targetNegocioId = resolvedOwnStore?.id || liveUsuario.negocioId;
    const res = await registrarDispositivoFcm({
      uid: liveUsuario.uid,
      email: liveUsuario.email,
      rol: liveUsuario.rol,
      negocioId: targetNegocioId,
      vendedorId: activeVendedor?.id || liveUsuario.uid,
      interactive: true,
    });
    setPushStatus(res.status);
  }, [liveUsuario, resolvedOwnStore?.id, activeVendedor?.id]);

  const handleCrearEncargoWithPush = useCallback(
    (payload: CreateEncargoPayload) => {
      const created = store.crearEncargo(payload);
      const targetSeller = store.vendedores.find((v) => v.id === created.vendedorId);
      const targetNegocioId =
        resolvedOwnStore?.id || liveNegocio?.id || activeStoreId;
      const targetDuenoEmail =
        resolvedOwnStore?.duenoPrincipalEmail ||
        liveNegocio?.duenoPrincipalEmail ||
        demoGov.negocios[0]?.duenoPrincipalEmail;

      void enviarNotificacionEncargo({
        encargo: created,
        negocioId: targetNegocioId,
        duenoEmail: targetDuenoEmail,
        vendedorEmail: targetSeller?.email,
        storeName: activeStoreNameOverride || store.config.nombreComercio,
      });

      setLiveEncargoToast({
        id: created.id,
        titulo: `Nuevo encargo: ${created.cantidad}x ${created.productoNombre}`,
        cuerpo: `Cliente ${created.clienteNombre} · Avisando al Dueño y a ${created.vendedorNombre}`,
      });

      return created;
    },
    [
      store,
      resolvedOwnStore,
      liveNegocio,
      activeStoreId,
      demoGov.negocios,
      activeStoreNameOverride,
    ]
  );

  // Public Client Catalog Direct Route (/c/:slug)
  if (publicCatalogSlug) {
    return (
      <KazitaCatalogoVivoView
        config={store.config}
        productos={store.productos}
        vendedores={store.vendedores}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onRegistrarVenta={store.registrarVenta}
        onCrearEncargo={handleCrearEncargoWithPush}
        onExitCatalog={exitFullScreenCatalog}
        onNavigateToEncargos={() => {
          exitFullScreenCatalog();
          setActiveTab('encargos');
        }}
        embedded={false}
      />
    );
  }

  // User-facing APK Download Route (/descargar)
  if (downloadPageOpen) {
    return (
      <KazitaDownloadPage
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onBack={exitDownloadPage}
      />
    );
  }

  // Initial Auth Loading
  if (!authReady || (firebaseUser && authBusy && !liveUsuario)) {
    return (
      <div className="min-h-screen bg-[#E5E7EB] dark:bg-[#071310] flex items-center justify-center p-6">
        <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl px-8 py-7 flex flex-col items-center text-center gap-4 shadow-sm max-w-xs w-full">
          <KazitaBrandLogo size="lg" />
          <div className="flex items-center gap-3">
            <div className="w-4 h-4 border-2 border-[#064E3B] dark:border-emerald-400 border-t-transparent rounded-full animate-spin shrink-0" />
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Iniciando kazita
            </span>
          </div>
          <div className="text-xs text-[#475569] dark:text-slate-400">
            Validando acceso y sincronizando tu comercio...
          </div>
        </div>
      </div>
    );
  }

  // Require Google Sign-In unless user explicitly chose a Demo Role on AuthGate
  if (!firebaseUser && !demoMode) {
    return (
      <AuthGate
        externalError={authError}
        onOpenDownloadPage={openDownloadPage}
        onEnterDemoRole={(selectedRole) => {
          setDemoMode(true);
          setDemoRole(selectedRole);
          setActiveOwnStore(null);
          setSuperSection('licencias');
          setActiveTab('resumen');
          if (selectedRole === 'admin' || selectedRole === 'vendedor') {
            store.setRole(selectedRole);
          }
        }}
      />
    );
  }

  // Determine effective role, negocio, and platform config (strict isolation, no cross-role switching)
  const isSuperOwnStoreMode = effectiveSuperUsuario && Boolean(resolvedOwnStore);
  const effectiveBusinessRole: KazitaRole = isSuperOwnStoreMode
    ? 'admin'
    : isAuthenticatedMode
      ? liveUsuario?.rol === 'admin'
        ? 'admin'
        : 'vendedor'
      : demoRole === 'admin'
        ? 'admin'
        : 'vendedor';

  const activeNegocio: Negocio | null = isSuperOwnStoreMode
    ? resolvedOwnStore
    : isAuthenticatedMode
      ? liveNegocio
      : demoGov.negocios[0] || null;
  const activePlataformaConfig: PlataformaConfig = isAuthenticatedMode
    ? livePlataformaConfig
    : demoGov.plataformaConfig;
  const activeMiembros: MiembroEquipo[] = isAuthenticatedMode
    ? liveMiembros
    : demoGov.miembros.filter((m) => m.negocioId === (activeNegocio?.id || ''));

  const offlineStatus = getOfflineWatchdogStatus({
    isOnline,
    maxHorasOffline: activeNegocio?.maxHorasOffline ?? 24,
    simulatedOfflineHours,
  });

  // Evaluate Access Locks for Business Owners & Sellers (NEVER blocks Super Usuario)
  let lockReason: AccessLockReason | null = null;
  if (!effectiveSuperUsuario) {
    if (isAuthenticatedMode && !liveUsuario && authError) {
      lockReason = 'auth_error';
    } else if (isAuthenticatedMode && (pendingActivation || !activeNegocio || !liveUsuario?.activo)) {
      lockReason = 'pending_activation';
    } else if (isUpdateRequired(activePlataformaConfig)) {
      lockReason = 'update_required';
    } else if (activeNegocio?.bloqueado) {
      lockReason = 'account_blocked';
    } else if (activeNegocio && getDaysRemaining(activeNegocio.fechaVencimientoMs) <= 0) {
      lockReason = 'license_expired';
    } else if (offlineStatus.expired) {
      lockReason = 'offline_expired';
    }
  }

  if (lockReason) {
    return (
      <KazitaBlockedScreen
        reason={lockReason}
        userEmail={firebaseUser?.email}
        authError={authError}
        negocio={activeNegocio}
        plataformaConfig={activePlataformaConfig}
        offlineHours={offlineStatus.elapsedHours}
        demoMode={demoMode}
        onRetryConnection={() => {
          setSimulatedOfflineHours(null);
          if (isAuthenticatedMode) {
            setAuthError(null);
            setWorkspaceRetryNonce((n) => n + 1);
          } else {
            window.location.reload();
          }
        }}
        onSignOut={() => {
          if (demoMode) {
            setDemoMode(false);
            setSimulatedOfflineHours(null);
          } else {
            void handleSignOutGoogle();
          }
        }}
      />
    );
  }

  // =========================================================================
  // 1. SUPER USUARIO CONSOLE (STRICT ZERO-KNOWLEDGE + OWN STORES SEPARATED)
  // =========================================================================
  if (effectiveSuperUsuario && !isSuperOwnStoreMode) {
    return (
      <div className="min-h-screen bg-[#E5E7EB] dark:bg-[#071310] text-slate-900 dark:text-slate-100">
        <header className="sticky top-0 z-30 bg-[#064E3B] dark:bg-[#052920] text-white border-b border-white/12 px-4 sm:px-8 py-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <KazitaLogo size="md" variant="inverted" />
              <span className="text-emerald-200/70 hidden sm:inline">·</span>
              <span className="text-xs font-bold text-emerald-100 hidden sm:inline">
                Super Usuario (Privacidad Cero-Conocimiento)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ThemeToggle
                isDark={isDark}
                onToggle={toggleTheme}
                className="!bg-white/10 !border-white/15 !text-white hover:!bg-white/20"
              />

              <button
                type="button"
                onClick={() => void handleSignOutGoogle()}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/12 hover:bg-white/20 text-white rounded-xl cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{demoMode ? 'Salir Demo' : 'Cerrar sesión'}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-7xl mx-auto p-4 sm:p-8">
          <KazitaSuperAdminView
            section={superSection}
            onChangeSection={setSuperSection}
            superEmail={firebaseUser?.email || 'elizondoleon7@gmail.com'}
            negocios={isAuthenticatedMode ? liveNegociosList : demoGov.negocios}
            plataformaConfig={activePlataformaConfig}
            onSaveNegocio={async (input) => {
              if (isAuthenticatedMode) {
                await saveNegocio(input);
              } else {
                handleDemoSaveNegocio(input);
              }
            }}
            onDeleteNegocio={async (id) => {
              if (isAuthenticatedMode) {
                await deleteNegocio(id);
              } else {
                handleDemoDeleteNegocio(id);
              }
            }}
            onSavePlataformaConfig={async (patch) => {
              if (isAuthenticatedMode && firebaseUser) {
                await savePlataformaConfig(firebaseUser.uid, patch);
              } else {
                handleDemoSavePlataformaConfig(patch);
              }
            }}
            onEnterOwnStore={(ownStore) => {
              setActiveOwnStore(ownStore);
              store.setRole('admin');
              setActiveTab('resumen');
            }}
          />
        </main>
      </div>
    );
  }

  // =========================================================================
  // 2. BUSINESS WORKSPACE (DUEÑO / ADMIN & VENDEDOR)
  // =========================================================================
  const isAdmin = effectiveBusinessRole === 'admin';
  const visibleNavItems = NAV_ITEMS.filter((item) =>
    item.roles.includes(effectiveBusinessRole)
  );
  const mobileBottomNavItems = visibleNavItems.filter((item) =>
    ['resumen', 'productos', 'nueva_venta', 'encargos', 'catalogo'].includes(item.id)
  );

  const activeEncargosCount = store.encargos.filter(
    (e) => e.estado !== 'completado' && e.estado !== 'cancelado'
  ).length;
  const stockAlertsCount = store.productos.filter(
    (p) => p.activo && p.stock <= p.stockMinimo
  ).length;

  const storeDisplayName =
    activeNegocio?.nombreComercio || store.config.nombreComercio;

  const renderDrawerLinks = (closeMobile?: boolean) => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Navegación principal">
      {visibleNavItems.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        const badgeCount =
          item.id === 'encargos'
            ? activeEncargosCount
            : item.id === 'productos'
              ? stockAlertsCount
              : 0;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveTab(item.id);
              if (closeMobile) setMobileNavOpen(false);
            }}
            aria-current={active ? 'page' : undefined}
            className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium rounded-2xl transition-colors cursor-pointer ${
              active
                ? 'bg-white text-[#064E3B] font-bold shadow-xs'
                : 'text-emerald-100/90 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon
                className={`w-[18px] h-[18px] shrink-0 ${
                  active ? 'text-[#F97316]' : 'text-emerald-200'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </span>

            {badgeCount > 0 && (
              <span
                className={`px-2 py-0.5 text-[11px] font-mono font-bold rounded-lg shrink-0 ${
                  active
                    ? 'bg-[#064E3B]/10 text-[#064E3B]'
                    : 'bg-[#F97316] text-white'
                }`}
              >
                {badgeCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#E5E7EB] dark:bg-[#071310] flex text-slate-900 dark:text-slate-100">
      {/* Desktop Deep Emerald (#064E3B) Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 bg-[#064E3B] dark:bg-[#052920] text-white border-r border-emerald-950/30 z-30">
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/12">
          <KazitaLogo size="md" variant="inverted" />
          <ThemeToggle
            isDark={isDark}
            onToggle={toggleTheme}
            className="!bg-white/10 !border-white/15 !text-white hover:!bg-white/20"
          />
        </div>

        <div className="px-4 pt-4">
          <div className="bg-white/10 border border-white/12 rounded-2xl px-3.5 py-2.5 space-y-0.5">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-emerald-200/80">
              Comercio activo
            </div>
            <div className="text-sm font-bold text-white truncate">
              {storeDisplayName}
            </div>
            {activeNegocio && (
              <div className="text-[11px] text-emerald-200/90 font-mono">
                {getDaysRemaining(activeNegocio.fechaVencimientoMs)}d licencia ·{' '}
                {activeNegocio.maxHorasOffline}h offline
              </div>
            )}
          </div>
        </div>

        {renderDrawerLinks(false)}

        <div className="p-4 border-t border-white/12 space-y-2.5 bg-black/15">
          {firebaseUser && (
            <div className="text-xs text-emerald-100 truncate">
              {firebaseUser.email}
            </div>
          )}

          {isSuperOwnStoreMode && (
            <button
              type="button"
              onClick={() => {
                setActiveOwnStore(null);
                setSuperSection('mis_tiendas');
              }}
              className="w-full min-h-[40px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver a Mis Tiendas</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSignOutGoogle()}
            className="w-full min-h-[38px] flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-emerald-100 rounded-xl cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{demoMode ? 'Salir Modo Demo' : 'Cerrar sesión Google'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#064E3B] dark:bg-[#052920] text-white h-full flex flex-col z-10 rounded-r-3xl shadow-2xl">
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/12">
              <KazitaLogo size="md" variant="inverted" />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Cerrar menú"
                className="p-2 text-emerald-100 hover:bg-white/10 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {renderDrawerLinks(true)}

            <div className="p-4 border-t border-white/12 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-emerald-100">v{KAZITA_APP_VERSION}</span>
                <ThemeToggle
                  isDark={isDark}
                  onToggle={toggleTheme}
                  showLabel
                  className="!bg-white/10 !border-white/15 !text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleSignOutGoogle()}
                className="w-full min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-white/12 text-white rounded-xl cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{demoMode ? 'Salir Modo Demo' : 'Cerrar sesión'}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-72 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white/95 dark:bg-[#0E1E19]/95 backdrop-blur-md border-b border-slate-200/90 dark:border-emerald-900/60 px-4 sm:px-8 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Abrir menú"
                className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#064E3B] dark:text-emerald-300 hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="lg:hidden">
                <KazitaLogo size="sm" />
              </div>

              <div className="hidden sm:flex items-center gap-2 min-w-0">
                <span className="text-sm font-bold text-[#064E3B] dark:text-emerald-300 truncate max-w-[240px]">
                  {storeDisplayName}
                </span>
                {!isOnline && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    <WifiOff className="w-3.5 h-3.5" />
                    <span>Offline ({offlineStatus.remainingHours}h restantes)</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isSuperOwnStoreMode && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveOwnStore(null);
                    setSuperSection('mis_tiendas');
                  }}
                  className="lg:hidden min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Mis Tiendas</span>
                </button>
              )}

              <div className="lg:hidden">
                <ThemeToggle isDark={isDark} onToggle={toggleTheme} />
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 pb-24 lg:pb-10 max-w-7xl w-full mx-auto space-y-5">
          {liveEncargoToast && (
            <div
              role="status"
              className="bg-[#064E3B] dark:bg-[#053D2E] text-white border border-emerald-400/30 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-sm"
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <Bell className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5 sm:mt-0" />
                <div className="text-xs min-w-0">
                  <div className="font-bold text-white truncate">{liveEncargoToast.titulo}</div>
                  <div className="text-emerald-100/90 truncate">{liveEncargoToast.cuerpo}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void marcarNotificacionEncargoLeida(liveEncargoToast.id);
                    setLiveEncargoToast(null);
                    setActiveTab('encargos');
                  }}
                  className="min-h-[32px] px-3 py-1 text-xs font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl cursor-pointer"
                >
                  Ver Encargo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void marcarNotificacionEncargoLeida(liveEncargoToast.id);
                    setLiveEncargoToast(null);
                  }}
                  aria-label="Cerrar notificación"
                  className="p-1 text-emerald-200 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {!updateBannerDismissed && (
            <KazitaUpdateBanner
              config={activePlataformaConfig}
              onDismiss={() => setUpdateBannerDismissed(true)}
            />
          )}

          {isAdmin && !isSuperOwnStoreMode && !expiryNoticeDismissed && (
            <KazitaOwnerExpiryNotice
              negocio={activeNegocio}
              onDismiss={() => setExpiryNoticeDismissed(true)}
            />
          )}

          {activeTab === 'resumen' && (
            <KazitaResumenView
              role={effectiveBusinessRole}
              config={{ ...store.config, nombreComercio: storeDisplayName }}
              productos={store.productos}
              vendedores={store.vendedores}
              ventas={store.ventas}
              encargos={store.encargos}
              activeVendedor={activeVendedor}
              onUpdateStoreName={(newName) => {
                store.updateStoreConfig({ nombreComercio: newName });
                if (demoMode && activeNegocio) {
                  handleDemoSaveNegocio({ ...activeNegocio, nombreComercio: newName });
                } else if (isAuthenticatedMode && activeNegocio) {
                  void saveNegocio({ ...activeNegocio, nombreComercio: newName });
                }
              }}
              onNavigate={setActiveTab}
              onOpenNewProduct={() => {
                setOpenNewProductOnStock(true);
                setActiveTab('productos');
              }}
            />
          )}

          {activeTab === 'productos' && (
            <KazitaStockView
              role={effectiveBusinessRole}
              productos={store.productos}
              hideMonetaryValues={isAdmin && store.config.ocultarStockValoradoYCostos}
              onSaveProducto={store.saveProducto}
              onDeleteProducto={store.deleteProducto}
              openNewOnMount={openNewProductOnStock}
              onConsumedOpenNew={() => setOpenNewProductOnStock(false)}
            />
          )}

          {activeTab === 'nueva_venta' && (
            <KazitaNuevaVentaView
              role={effectiveBusinessRole}
              productos={store.productos}
              vendedores={store.vendedores}
              ventas={store.ventas}
              activeVendedor={activeVendedor}
              onRegistrarVenta={(params) =>
                store.registrarVenta({ ...params, origen: 'mostrador' })
              }
              onAnularVenta={store.anularVenta}
              onGoToEncargosWithProduct={(productoId) => {
                setPreselectEncargoProdId(productoId);
                setActiveTab('encargos');
              }}
            />
          )}

          {activeTab === 'encargos' && (
            <KazitaEncargosView
              role={effectiveBusinessRole}
              storeName={storeDisplayName}
              encargos={store.encargos}
              clientes={store.clientes}
              productos={store.productos}
              vendedores={store.vendedores}
              activeVendedor={activeVendedor}
              onCrearEncargo={handleCrearEncargoWithPush}
              onActualizarEncargo={store.actualizarEncargo}
              onSaveCliente={store.saveCliente}
              onDeleteCliente={store.deleteCliente}
              preselectProductId={preselectEncargoProdId}
              onClearPreselect={() => setPreselectEncargoProdId(null)}
            />
          )}

          {activeTab === 'catalogo' && (
            <KazitaCatalogoVivoView
              config={{ ...store.config, nombreComercio: storeDisplayName }}
              productos={store.productos}
              vendedores={store.vendedores}
              isDark={isDark}
              onToggleTheme={toggleTheme}
              onRegistrarVenta={store.registrarVenta}
              onCrearEncargo={handleCrearEncargoWithPush}
              onNavigateToEncargos={() => setActiveTab('encargos')}
              onOpenFullScreenRoute={openFullScreenCatalog}
              embedded
            />
          )}

          {activeTab === 'vendedores' && isAdmin && activeNegocio && (
            <KazitaOwnerTeamView
              negocio={activeNegocio}
              miembros={activeMiembros}
              ventas={store.ventas}
              hideMonetaryStats={isAdmin && store.config.ocultarStockValoradoYCostos}
              onSaveMiembro={async (input) => {
                if (isAuthenticatedMode && firebaseUser) {
                  await saveMiembroEquipoWithQuota({
                    negocio: activeNegocio,
                    invitedByUid: firebaseUser.uid,
                    ...input,
                  });
                } else {
                  handleDemoSaveMiembro(input);
                }
              }}
              onRemoveMiembro={async (m) => {
                if (isAuthenticatedMode) {
                  await removeMiembroEquipo(activeNegocio, m);
                } else {
                  handleDemoRemoveMiembro(m);
                }
              }}
            />
          )}

          {activeTab === 'ajustes' && (
            <div className="space-y-6">
              <KazitaAjustesView
                role={effectiveBusinessRole}
                config={{ ...store.config, nombreComercio: storeDisplayName }}
                productos={store.productos}
                ventas={store.ventas}
                vendedores={store.vendedores}
                activeVendedor={activeVendedor}
                gearEarningsUnlocked={store.gearEarningsUnlocked}
                onUnlockGearEarnings={store.unlockGearEarnings}
                onLockGearEarnings={store.lockGearEarnings}
                onUpdateConfig={(patch) => {
                  store.updateStoreConfig(patch);
                  if (patch.nombreComercio && activeNegocio) {
                    if (demoMode) {
                      handleDemoSaveNegocio({
                        ...activeNegocio,
                        nombreComercio: patch.nombreComercio,
                      });
                    } else if (isAuthenticatedMode) {
                      void saveNegocio({
                        ...activeNegocio,
                        nombreComercio: patch.nombreComercio,
                      });
                    }
                  }
                }}
                onResetDemoData={store.resetDemoData}
                onOpenPublicCatalog={openFullScreenCatalog}
                onOpenDownloadPage={openDownloadPage}
                firebaseUser={firebaseUser}
                onSignInGoogle={handleSignInGoogle}
                onSignOutGoogle={handleSignOutGoogle}
                authBusy={authBusy}
                authError={authError}
                demoMode={demoMode}
                pushStatus={pushStatus}
                onEnablePushNotifications={handleEnablePushNotifications}
              />

              {demoMode && activeNegocio && (
                <div className="max-w-4xl bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#F97316]" />
                      <span>Prueba de Política Offline ({activeNegocio.maxHorasOffline} hs máx.)</span>
                    </div>
                    <p className="text-xs text-[#475569] dark:text-slate-400">
                      Simula 26 horas sin conexión para verificar el bloqueo automático por exceder el límite offline.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSimulatedOfflineHours(26)}
                    className="min-h-[40px] px-4 py-2 text-xs font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-xl cursor-pointer shrink-0"
                  >
                    Simular 26h Offline
                  </button>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegación inferior"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 dark:bg-[#0E1E19]/95 backdrop-blur-md border-t border-slate-200 dark:border-emerald-900/60 px-1 flex items-center justify-around"
      >
        {mobileBottomNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className="flex-1 flex flex-col items-center justify-center gap-1 py-1 min-h-[48px] cursor-pointer"
            >
              <div
                className={`h-7 w-12 rounded-full flex items-center justify-center transition-colors ${
                  active
                    ? 'bg-[#064E3B] text-white'
                    : 'text-[#475569] dark:text-slate-400'
                }`}
              >
                <Icon className={`w-[18px] h-[18px] ${active ? 'text-[#F97316]' : ''}`} />
              </div>
              <span
                className={`text-[11px] leading-none truncate max-w-[68px] ${
                  active
                    ? 'font-bold text-[#064E3B] dark:text-emerald-300'
                    : 'font-medium text-[#475569] dark:text-slate-400'
                }`}
              >
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
