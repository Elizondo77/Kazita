import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ClipboardList,
  Eye,
  EyeOff,
  Globe,
  LayoutDashboard,
  Menu,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import { useTheme } from './hooks/useTheme';
import { useKazitaStore } from './services/kazitaStore';
import { normalizeCatalogoSlug } from './services/firestoreService';
import type { KazitaRole, KazitaTab } from './types';
import { KazitaLogo } from './components/KazitaLogo';
import { ThemeToggle } from './components/ThemeToggle';
import { SellerPinModal } from './components/SellerPinModal';
import { KazitaResumenView } from './components/KazitaResumenView';
import { KazitaStockView } from './components/KazitaStockView';
import { KazitaNuevaVentaView } from './components/KazitaNuevaVentaView';
import { KazitaEncargosView } from './components/KazitaEncargosView';
import { KazitaCatalogoVivoView } from './components/KazitaCatalogoVivoView';
import { KazitaVendedoresView } from './components/KazitaVendedoresView';
import { KazitaAjustesView } from './components/KazitaAjustesView';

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
    label: 'Equipo Vendedores',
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
  const store = useKazitaStore();

  const [activeTab, setActiveTab] = useState<KazitaTab>('resumen');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [openNewProductOnStock, setOpenNewProductOnStock] = useState(false);
  const [preselectEncargoProdId, setPreselectEncargoProdId] = useState<string | null>(null);

  const [publicCatalogSlug, setPublicCatalogSlug] = useState<string | null>(() =>
    parsePublicCatalogSlugFromLocation()
  );

  // Optional Firebase Auth state (non-blocking)
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPublicCatalogSlug(parsePublicCatalogSlugFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openFullScreenCatalog = () => {
    const cleanSlug = normalizeCatalogoSlug(store.config.slug) || 'almacen-el-paso';
    window.history.pushState(null, '', `/c/${cleanSlug}`);
    setPublicCatalogSlug(cleanSlug);
  };

  const exitFullScreenCatalog = () => {
    window.history.pushState(null, '', '/');
    setPublicCatalogSlug(null);
  };

  const handleSignInGoogle = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOutGoogle = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutUser();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo cerrar sesión.');
    } finally {
      setAuthBusy(false);
    }
  };

  const activeVendedor = useMemo(
    () =>
      store.vendedores.find((v) => v.id === store.activeVendedorId) ||
      store.vendedores[0] ||
      null,
    [store.vendedores, store.activeVendedorId]
  );

  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => item.roles.includes(store.role)),
    [store.role]
  );

  const mobileBottomNavItems = useMemo(
    () =>
      visibleNavItems.filter((item) =>
        ['resumen', 'productos', 'nueva_venta', 'encargos', 'catalogo'].includes(item.id)
      ),
    [visibleNavItems]
  );

  const activeEncargosCount = useMemo(
    () =>
      store.encargos.filter((e) => e.estado !== 'completado' && e.estado !== 'cancelado')
        .length,
    [store.encargos]
  );

  const stockAlertsCount = useMemo(
    () => store.productos.filter((p) => p.activo && p.stock <= p.stockMinimo).length,
    [store.productos]
  );

  useEffect(() => {
    if (!visibleNavItems.some((item) => item.id === activeTab)) {
      setActiveTab('resumen');
    }
  }, [visibleNavItems, activeTab]);

  if (publicCatalogSlug) {
    return (
      <KazitaCatalogoVivoView
        config={store.config}
        productos={store.productos}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onRegistrarVenta={store.registrarVenta}
        onCrearEncargo={store.crearEncargo}
        onExitCatalog={exitFullScreenCatalog}
        onNavigateToEncargos={() => {
          exitFullScreenCatalog();
          setActiveTab('encargos');
        }}
        embedded={false}
      />
    );
  }

  const isAdmin = store.role === 'admin';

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
      {/* Desktop Deep Emerald (#064E3B) Navigation Drawer */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 bg-[#064E3B] dark:bg-[#052920] text-white border-r border-emerald-950/30 z-30">
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/12">
          <KazitaLogo size="md" variant="inverted" />
          <ThemeToggle
            isDark={isDark}
            onToggle={toggleTheme}
            className="!bg-white/10 !border-white/15 !text-white hover:!bg-white/20"
          />
        </div>

        {/* Editable Store Name Pill inside Sidebar */}
        <div className="px-4 pt-4">
          <div className="bg-white/10 border border-white/12 rounded-2xl px-3.5 py-2.5 space-y-0.5">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-emerald-200/80">
              Comercio activo
            </div>
            <div className="text-sm font-bold text-white truncate">
              {store.config.nombreComercio}
            </div>
          </div>
        </div>

        {renderDrawerLinks(false)}

        {/* Role & Counter Mode Status Footer */}
        <div className="p-4 border-t border-white/12 space-y-3 bg-black/15">
          <div className="flex items-center justify-between text-xs">
            <span className="text-emerald-200">Rol simulado</span>
            <span className="font-bold text-white">
              {isAdmin ? 'Dueño / Admin' : 'Vendedor'}
            </span>
          </div>

          {!isAdmin && (
            <button
              type="button"
              onClick={() =>
                store.sellerPrivacyUnlocked
                  ? store.lockSellerPrivacy()
                  : setPinModalOpen(true)
              }
              className="w-full min-h-[40px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-white/12 hover:bg-white/20 text-white rounded-xl cursor-pointer"
            >
              {store.sellerPrivacyUnlocked ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Ocultar ganancias</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>Desbloquear PIN ({store.config.pinVendedor})</span>
                </>
              )}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Modal Navigation Drawer */}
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

            <div className="px-4 pt-3">
              <div className="bg-white/10 border border-white/12 rounded-2xl px-3.5 py-2.5">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-emerald-200/80">
                  Comercio
                </div>
                <div className="text-sm font-bold text-white truncate">
                  {store.config.nombreComercio}
                </div>
              </div>
            </div>

            {renderDrawerLinks(true)}

            <div className="p-4 border-t border-white/12 flex items-center justify-between gap-2">
              <span className="text-xs text-emerald-100 font-medium">Tema visual</span>
              <ThemeToggle
                isDark={isDark}
                onToggle={toggleTheme}
                showLabel
                className="!bg-white/10 !border-white/15 !text-white"
              />
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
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
                <span className="text-xs font-semibold text-[#475569] dark:text-slate-400">
                  Tienda:
                </span>
                <span className="text-sm font-bold text-[#064E3B] dark:text-emerald-300 truncate max-w-[220px]">
                  {store.config.nombreComercio}
                </span>
              </div>
            </div>

            {/* Interactive Role Switcher + Seller Privacy Control */}
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Cambiar rol del prototipo"
                className="inline-flex items-center p-1 bg-[#E5E7EB] dark:bg-[#071310] border border-slate-300/70 dark:border-emerald-900 rounded-2xl"
              >
                <button
                  type="button"
                  onClick={() => store.setRole('admin')}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                    isAdmin
                      ? 'bg-[#064E3B] text-white shadow-xs'
                      : 'text-[#475569] dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Dueño / Admin</span>
                </button>

                <button
                  type="button"
                  onClick={() => store.setRole('vendedor')}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                    !isAdmin
                      ? 'bg-[#F97316] text-white shadow-xs'
                      : 'text-[#475569] dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Vendedor</span>
                </button>
              </div>

              {!isAdmin && (
                <>
                  <select
                    aria-label="Seleccionar vendedor activo"
                    value={store.activeVendedorId}
                    onChange={(e) => store.setActiveVendedorId(e.target.value)}
                    className="hidden md:block min-h-[38px] px-2.5 py-1 text-xs font-semibold bg-[#F3F4F6] dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  >
                    {store.vendedores
                      .filter((v) => v.activo)
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.nombre}
                        </option>
                      ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      store.sellerPrivacyUnlocked
                        ? store.lockSellerPrivacy()
                        : setPinModalOpen(true)
                    }
                    title={
                      store.sellerPrivacyUnlocked
                        ? 'Ocultar ganancias del vendedor'
                        : 'Desbloquear ganancias con PIN'
                    }
                    className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                      store.sellerPrivacyUnlocked
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-[#064E3B] dark:text-emerald-300'
                        : 'bg-white dark:bg-[#071310] border-slate-200 dark:border-emerald-900 text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {store.sellerPrivacyUnlocked ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Ocultar</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 text-[#F97316]" />
                        <span className="hidden sm:inline">PIN</span>
                      </>
                    )}
                  </button>
                </>
              )}

              <div className="lg:hidden">
                <ThemeToggle isDark={isDark} onToggle={toggleTheme} />
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {activeTab === 'resumen' && (
            <KazitaResumenView
              role={store.role}
              config={store.config}
              productos={store.productos}
              vendedores={store.vendedores}
              ventas={store.ventas}
              encargos={store.encargos}
              activeVendedor={activeVendedor}
              sellerPrivacyUnlocked={store.sellerPrivacyUnlocked}
              onRequestSellerPin={() => setPinModalOpen(true)}
              onLockSellerPrivacy={store.lockSellerPrivacy}
              onUpdateStoreName={(newName) =>
                store.updateStoreConfig({ nombreComercio: newName })
              }
              onNavigate={setActiveTab}
              onOpenNewProduct={() => {
                setOpenNewProductOnStock(true);
                setActiveTab('productos');
              }}
            />
          )}

          {activeTab === 'productos' && (
            <KazitaStockView
              role={store.role}
              productos={store.productos}
              sellerPrivacyUnlocked={store.sellerPrivacyUnlocked}
              onRequestSellerPin={() => setPinModalOpen(true)}
              onLockSellerPrivacy={store.lockSellerPrivacy}
              onSaveProducto={store.saveProducto}
              onDeleteProducto={store.deleteProducto}
              openNewOnMount={openNewProductOnStock}
              onConsumedOpenNew={() => setOpenNewProductOnStock(false)}
            />
          )}

          {activeTab === 'nueva_venta' && (
            <KazitaNuevaVentaView
              role={store.role}
              productos={store.productos}
              vendedores={store.vendedores}
              ventas={store.ventas}
              activeVendedor={activeVendedor}
              sellerPrivacyUnlocked={store.sellerPrivacyUnlocked}
              onRequestSellerPin={() => setPinModalOpen(true)}
              onLockSellerPrivacy={store.lockSellerPrivacy}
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
              role={store.role}
              storeName={store.config.nombreComercio}
              encargos={store.encargos}
              productos={store.productos}
              activeVendedor={activeVendedor}
              onCrearEncargo={store.crearEncargo}
              onActualizarEncargo={store.actualizarEncargo}
              preselectProductId={preselectEncargoProdId}
              onClearPreselect={() => setPreselectEncargoProdId(null)}
            />
          )}

          {activeTab === 'catalogo' && (
            <KazitaCatalogoVivoView
              config={store.config}
              productos={store.productos}
              isDark={isDark}
              onToggleTheme={toggleTheme}
              onRegistrarVenta={store.registrarVenta}
              onCrearEncargo={store.crearEncargo}
              onNavigateToEncargos={() => setActiveTab('encargos')}
              onOpenFullScreenRoute={openFullScreenCatalog}
              embedded
            />
          )}

          {activeTab === 'vendedores' && isAdmin && (
            <KazitaVendedoresView
              role={store.role}
              vendedores={store.vendedores}
              ventas={store.ventas}
              encargos={store.encargos}
              activeVendedorId={store.activeVendedorId}
              onSelectActiveVendedor={(id) => {
                store.setActiveVendedorId(id);
                store.setRole('vendedor');
                setActiveTab('resumen');
              }}
              onSaveVendedor={store.saveVendedor}
            />
          )}

          {activeTab === 'ajustes' && (
            <KazitaAjustesView
              role={store.role}
              config={store.config}
              onUpdateConfig={store.updateStoreConfig}
              onResetDemoData={store.resetDemoData}
              onOpenPublicCatalog={openFullScreenCatalog}
              firebaseUser={firebaseUser}
              onSignInGoogle={handleSignInGoogle}
              onSignOutGoogle={handleSignOutGoogle}
              authBusy={authBusy}
              authError={authError}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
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

      {/* Privacy-First 4-digit PIN Modal for Seller Mode */}
      <SellerPinModal
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        onVerify={store.unlockSellerPrivacy}
      />
    </div>
  );
}
