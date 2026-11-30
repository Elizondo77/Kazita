import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Smartphone,
  Store,
  TrendingUp,
} from 'lucide-react';
import type {
  KazitaRole,
  KazitaStoreConfig,
  Producto,
  Vendedor,
  Venta,
} from '../types';
import { formatMoney } from '../utils/currency';
import { ConfirmDialog } from './ConfirmDialog';

interface KazitaAjustesViewProps {
  role: KazitaRole;
  config: KazitaStoreConfig;
  productos: Producto[];
  ventas: Venta[];
  vendedores: Vendedor[];
  activeVendedor: Vendedor | null;
  gearEarningsUnlocked: boolean;
  onUnlockGearEarnings: (pinAttempt?: string) => boolean;
  onLockGearEarnings: () => void;
  onUpdateConfig: (patch: Partial<KazitaStoreConfig>) => void;
  onResetDemoData: () => void;
  onOpenPublicCatalog: () => void;
  onOpenDownloadPage?: () => void;
  firebaseUser: User | null;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  authBusy: boolean;
  authError: string | null;
  demoMode?: boolean;
  pushStatus?: 'granted' | 'denied' | 'default' | 'unsupported';
  onEnablePushNotifications?: () => Promise<void>;
}

export function KazitaAjustesView({
  role,
  config,
  productos,
  ventas,
  vendedores,
  activeVendedor,
  gearEarningsUnlocked,
  onUnlockGearEarnings,
  onLockGearEarnings,
  onUpdateConfig,
  onResetDemoData,
  onOpenPublicCatalog,
  onOpenDownloadPage,
  firebaseUser,
  onSignInGoogle,
  onSignOutGoogle,
  authBusy,
  authError,
  demoMode = false,
  pushStatus = 'default',
  onEnablePushNotifications,
}: KazitaAjustesViewProps) {
  const isAdmin = role === 'admin';
  const [nombreComercio, setNombreComercio] = useState(config.nombreComercio);
  const [slug, setSlug] = useState(config.slug);
  const [whatsapp, setWhatsapp] = useState(config.whatsapp);
  const [mensajeBienvenida, setMensajeBienvenida] = useState(config.mensajeBienvenida);
  const [pinVendedor, setPinVendedor] = useState(config.pinVendedor);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Hidden earnings panel inside Gear (collapsed by default)
  const [earningsExpanded, setEarningsExpanded] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [unlockPinError, setUnlockPinError] = useState<string | null>(null);

  const earningsData = useMemo(() => {
    const completadas = ventas.filter((v) => !v.anulada && v.estado === 'completada');
    const bruto = completadas.reduce((acc, v) => acc + v.totalVenta, 0);
    const comisiones = completadas.reduce((acc, v) => acc + v.totalComision, 0);
    const neto = completadas.reduce((acc, v) => acc + v.totalGananciaNeta, 0);

    const stockVenta = productos.reduce((acc, p) => acc + p.precioVenta * p.stock, 0);
    const stockCosto = productos.reduce((acc, p) => acc + p.costoCompra * p.stock, 0);

    const sellerSales = activeVendedor
      ? completadas.filter((v) => v.vendedorId === activeVendedor.id)
      : completadas;
    const sellerVendido = sellerSales.reduce((acc, v) => acc + v.totalVenta, 0);
    const sellerComision = sellerSales.reduce((acc, v) => acc + v.totalComision, 0);

    const bySeller = vendedores.map((v) => {
      const list = completadas.filter((s) => s.vendedorId === v.id);
      return {
        id: v.id,
        nombre: v.nombre,
        count: list.length,
        vendido: list.reduce((acc, s) => acc + s.totalVenta, 0),
        comision: list.reduce((acc, s) => acc + s.totalComision, 0),
        neto: list.reduce((acc, s) => acc + s.totalGananciaNeta, 0),
      };
    });

    return {
      bruto,
      comisiones,
      neto,
      stockVenta,
      stockCosto,
      stockMargen: stockVenta - stockCosto,
      sellerCount: sellerSales.length,
      sellerVendido,
      sellerComision,
      bySeller,
    };
  }, [ventas, productos, vendedores, activeVendedor]);

  const isPanelUnlocked = !config.pinRequeridoEnTuerca || gearEarningsUnlocked;

  const handleToggleEarningsPanel = () => {
    if (earningsExpanded) {
      setEarningsExpanded(false);
      onLockGearEarnings();
      setPinInput('');
      setUnlockPinError(null);
      return;
    }
    setEarningsExpanded(true);
    setUnlockPinError(null);
    if (!config.pinRequeridoEnTuerca) {
      onUnlockGearEarnings();
    }
  };

  const handlePinUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockPinError(null);
    const ok = onUnlockGearEarnings(pinInput);
    if (!ok) {
      setUnlockPinError('PIN incorrecto. Verifica el PIN de 4 dígitos.');
      return;
    }
    setPinInput('');
  };

  const handleSaveStore = (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const cleanPin = pinVendedor.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      setPinError('El PIN de mostrador debe tener exactamente 4 dígitos numéricos.');
      return;
    }

    onUpdateConfig({
      nombreComercio: nombreComercio.trim() || 'Almacén El Paso',
      slug: slug.trim() || 'almacen-el-paso',
      whatsapp: whatsapp.trim(),
      mensajeBienvenida: mensajeBienvenida.trim(),
      pinVendedor: cleanPin,
    });
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2500);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#064E3B] dark:text-emerald-300 mb-1">
          <Settings className="w-4 h-4 text-[#F97316]" />
          <span>Tuerca de Configuración y Privacidad</span>
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          {isAdmin ? 'Ajustes de Tienda y Privacidad' : 'Mi Panel de Privacidad y Ajustes'}
        </h1>
        <p className="text-xs text-[#475569] dark:text-slate-400">
          {isAdmin
            ? 'Configura la privacidad de mostrador, accede al panel oculto de ganancias y administra la identidad de tu tienda.'
            : 'Consulta tus ganancias acumuladas dentro del panel oculto y gestiona tu acceso en Kazita.'}
        </p>
      </div>

      {/* Hidden Earnings Panel inside Gear (Collapsed by default) */}
      <section className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={handleToggleEarningsPanel}
          aria-expanded={earningsExpanded}
          className="w-full p-5 sm:p-6 flex items-center justify-between gap-4 text-left hover:bg-slate-50/80 dark:hover:bg-emerald-950/30 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#064E3B] text-white flex items-center justify-center shrink-0">
              {earningsExpanded && isPanelUnlocked ? (
                <TrendingUp className="w-5 h-5 text-[#F97316]" />
              ) : (
                <EyeOff className="w-5 h-5 text-[#F97316]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Panel Oculto de Ganancias ($)
                </h2>
                <span className="text-[11px] font-semibold text-[#064E3B] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-lg">
                  {config.pinRequeridoEnTuerca ? 'Protegido con PIN' : 'Acceso en Tuerca'}
                </span>
              </div>
              <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
                {earningsExpanded
                  ? 'Toca aquí para volver a ocultar los valores de ganancias.'
                  : isAdmin
                    ? 'Oculto a primera vista. Toca para revisar margen neto, comisiones y valoración de stock.'
                    : 'Oculto a primera vista. Toca para consultar tu ganancia acumulada y comisión por producto.'}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#064E3B] dark:text-emerald-300 shrink-0">
            <span className="hidden sm:inline">
              {earningsExpanded ? 'Ocultar' : 'Abrir panel'}
            </span>
            {earningsExpanded ? (
              <ChevronUp className="w-5 h-5" />
            ) : (
              <ChevronDown className="w-5 h-5" />
            )}
          </div>
        </button>

        {earningsExpanded && (
          <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-slate-200/80 dark:border-emerald-900/60 space-y-5">
            {!isPanelUnlocked ? (
              <form
                onSubmit={handlePinUnlockSubmit}
                className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-5 max-w-md space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Lock className="w-4 h-4 text-[#F97316]" />
                  <span>Ingresa el PIN de 4 dígitos para ver ganancias</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    autoFocus
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setUnlockPinError(null);
                    }}
                    placeholder="••••"
                    className="flex-1 min-h-[42px] px-3.5 py-2 text-center text-base font-mono font-bold tracking-[0.4em] bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 py-2 text-xs font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl cursor-pointer"
                  >
                    Desbloquear
                  </button>
                </div>
                {unlockPinError && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    {unlockPinError}
                  </p>
                )}
              </form>
            ) : isAdmin ? (
              <div className="space-y-5 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-[#064E3B] text-white rounded-2xl p-4 space-y-1">
                    <div className="text-[11px] text-emerald-200 font-medium">
                      Ganancia Neta Hoy
                    </div>
                    <div className="text-xl font-extrabold font-mono tabular-nums text-[#F97316]">
                      {formatMoney(earningsData.neto)}
                    </div>
                    <div className="text-[11px] text-emerald-100/80">
                      Descontando costo y comisiones
                    </div>
                  </div>

                  <div className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-4 space-y-1">
                    <div className="text-[11px] text-[#475569] dark:text-slate-400 font-medium">
                      Ventas Brutas Hoy
                    </div>
                    <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatMoney(earningsData.bruto)}
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-slate-400">
                      Comisiones equipo: {formatMoney(earningsData.comisiones)}
                    </div>
                  </div>

                  <div className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-4 space-y-1">
                    <div className="text-[11px] text-[#475569] dark:text-slate-400 font-medium">
                      Stock a Precio Venta
                    </div>
                    <div className="text-xl font-bold font-mono tabular-nums text-[#064E3B] dark:text-emerald-300">
                      {formatMoney(earningsData.stockVenta)}
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-slate-400">
                      Costo invertido: {formatMoney(earningsData.stockCosto)}
                    </div>
                  </div>

                  <div className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-4 space-y-1">
                    <div className="text-[11px] text-[#475569] dark:text-slate-400 font-medium">
                      Margen Bruto en Stock
                    </div>
                    <div className="text-xl font-bold font-mono tabular-nums text-[#F97316]">
                      {formatMoney(earningsData.stockMargen)}
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-slate-400">
                      Potencial total en depósito
                    </div>
                  </div>
                </div>

                {earningsData.bySeller.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Detalle por Vendedor (Solo visible para el Dueño)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {earningsData.bySeller.map((s) => (
                        <div
                          key={s.id}
                          className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-3.5 text-xs space-y-1"
                        >
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            {s.nombre} ({s.count})
                          </div>
                          <div className="flex justify-between text-[#475569] dark:text-slate-400">
                            <span>Vendido:</span>
                            <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                              {formatMoney(s.vendido)}
                            </span>
                          </div>
                          <div className="flex justify-between text-[#475569] dark:text-slate-400">
                            <span>Ganancia fija:</span>
                            <span className="font-mono font-bold text-[#F97316]">
                              {formatMoney(s.comision)}
                            </span>
                          </div>
                          <div className="flex justify-between text-[#475569] dark:text-slate-400">
                            <span>Neto tienda:</span>
                            <span className="font-mono font-bold text-[#064E3B] dark:text-emerald-300">
                              {formatMoney(s.neto)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      onLockGearEarnings();
                      setEarningsExpanded(false);
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 text-slate-700 dark:text-slate-200 rounded-xl cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Ocultar ganancias</span>
                  </button>
                </div>
              </div>
            ) : (
              /* VENDEDOR STRICT ISOLATION: ONLY personal earnings & fixed commission per product */
              <div className="space-y-4 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-[#064E3B] text-white rounded-2xl p-4 space-y-1">
                    <div className="text-[11px] text-emerald-200 font-medium">
                      Mi Ganancia Fija Hoy ({activeVendedor?.nombre || 'Vendedor'})
                    </div>
                    <div className="text-2xl font-extrabold font-mono tabular-nums text-[#F97316]">
                      {formatMoney(earningsData.sellerComision)}
                    </div>
                    <div className="text-[11px] text-emerald-100/80">
                      Comisión acumulada en {earningsData.sellerCount} ventas
                    </div>
                  </div>

                  <div className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-4 space-y-1">
                    <div className="text-[11px] text-[#475569] dark:text-slate-400 font-medium">
                      Total Vendido por Mí Hoy
                    </div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatMoney(earningsData.sellerVendido)}
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-slate-400">
                      Ventas completadas en mostrador
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Tu Ganancia Fija por Unidad Vendida
                  </div>
                  <div className="max-h-56 overflow-y-auto rounded-2xl border border-slate-200 dark:border-emerald-900/60 divide-y divide-slate-100 dark:divide-emerald-900/50">
                    {productos
                      .filter((p) => p.activo)
                      .map((p) => (
                        <div
                          key={p.id}
                          className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {p.nombre}
                          </span>
                          <div className="flex items-center gap-3 shrink-0 font-mono">
                            <span className="text-[#475569] dark:text-slate-400">
                              Venta: {formatMoney(p.precioVenta)}
                            </span>
                            <span className="font-bold text-[#F97316]">
                              +{formatMoney(p.gananciaVendedorFija)}
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      onLockGearEarnings();
                      setEarningsExpanded(false);
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 text-slate-700 dark:text-slate-200 rounded-xl cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Ocultar ganancias</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Owner Privacy Switches */}
      {isAdmin && (
        <section className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-200/80 dark:border-emerald-900/60 pb-3">
            <ShieldCheck className="w-5 h-5 text-[#064E3B] dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Privacidad de Pantalla en Mostrador
            </h2>
          </div>

          <div className="space-y-3">
            <label className="flex items-start justify-between gap-4 p-3.5 rounded-2xl bg-[#F3F4F6] dark:bg-[#071310] cursor-pointer">
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Eye className="w-4 h-4 text-[#064E3B] dark:text-emerald-400" />
                  <span>Ocultar valor en $ del stock y costos</span>
                </div>
                <p className="text-xs text-[#475569] dark:text-slate-400">
                  En Inicio, Stock y Equipo se ocultan montos de valoración de stock, costos unitarios
                  y totales monetarios, dejando visibles las unidades físicas.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.ocultarStockValoradoYCostos}
                onChange={(e) =>
                  onUpdateConfig({ ocultarStockValoradoYCostos: e.target.checked })
                }
                className="w-5 h-5 mt-0.5 accent-[#064E3B] shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-4 p-3.5 rounded-2xl bg-[#F3F4F6] dark:bg-[#071310] cursor-pointer">
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#F97316]" />
                  <span>Pedir PIN de 4 dígitos al abrir ganancias en Tuerca</span>
                </div>
                <p className="text-xs text-[#475569] dark:text-slate-400">
                  Si se activa, el Panel Oculto de Ganancias solicitará el PIN de 4 dígitos antes de
                  mostrar los montos.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.pinRequeridoEnTuerca}
                onChange={(e) => {
                  onUpdateConfig({ pinRequeridoEnTuerca: e.target.checked });
                  if (e.target.checked) {
                    onLockGearEarnings();
                  }
                }}
                className="w-5 h-5 mt-0.5 accent-[#064E3B] shrink-0"
              />
            </label>
          </div>
        </section>
      )}

      {/* Store Identity Form (Admin edits; Vendedor sees clean read-only store card with ZERO cross-role hints) */}
      {isAdmin ? (
        <form
          onSubmit={handleSaveStore}
          className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 dark:border-emerald-900/60 pb-3">
            <div className="flex items-center gap-2.5">
              <Store className="w-5 h-5 text-[#064E3B] dark:text-emerald-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Identidad del Comercio y Catálogo en Vivo
              </h2>
            </div>

            <button
              type="button"
              onClick={onOpenPublicCatalog}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B] dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Catálogo en Vivo</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Nombre editable del comercio *
              </label>
              <input
                type="text"
                required
                value={nombreComercio}
                onChange={(e) => setNombreComercio(e.target.value)}
                placeholder="Ej. Almacén El Paso"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-semibold bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Enlace del Catálogo Público
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="almacen-el-paso"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                WhatsApp general de la tienda
              </label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="5491155550101"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#F97316]" />
                <span>PIN de Privacidad (4 dígitos)</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={pinVendedor}
                onChange={(e) => setPinVendedor(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="1234"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono font-bold tracking-widest bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Mensaje de bienvenida del catálogo
            </label>
            <textarea
              rows={2}
              value={mensajeBienvenida}
              onChange={(e) => setMensajeBienvenida(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
            />
          </div>

          {pinError && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
              {pinError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {savedFeedback ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <Check className="w-4 h-4" />
                <span>Cambios guardados en la tienda</span>
              </span>
            ) : (
              <span />
            )}

            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Guardar Cambios</span>
            </button>
          </div>
        </form>
      ) : (
        <section className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Store className="w-5 h-5 text-[#064E3B] dark:text-emerald-400 shrink-0" />
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {config.nombreComercio}
              </div>
              <div className="text-xs text-[#475569] dark:text-slate-400">
                Catálogo público listo para compartir con tus clientes
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenPublicCatalog}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-xl cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Abrir Catálogo en Vivo</span>
          </button>
        </section>
      )}

      {/* Account, APK Download & Optional Demo Reset */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {onOpenDownloadPage && (
          <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#F97316]" />
                <span>App Instalable para Android (APK)</span>
              </h3>
              <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed">
                Comparte el enlace de descarga directo para que tu equipo instale Kazita en sus
                teléfonos Android.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenDownloadPage}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
              <span>Ver página de descarga APK</span>
            </button>
          </div>
        )}

        <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Cuenta Google y Respaldo Cloud
            </h3>
            <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed">
              {firebaseUser
                ? `Conectado como ${firebaseUser.email || firebaseUser.displayName}.`
                : 'Inicia sesión con tu cuenta Google habilitada para sincronizar tu comercio.'}
            </p>
          </div>

          {authError && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
              {authError}
            </div>
          )}

          {firebaseUser ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSignOutGoogle()}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 text-slate-800 dark:text-slate-100 rounded-2xl cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-4 h-4" />
              <span>Desconectar Google</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSignInGoogle()}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-2xl cursor-pointer disabled:opacity-50"
            >
              <LogIn className="w-4 h-4" />
              <span>{authBusy ? 'Conectando...' : 'Conectar con Google'}</span>
            </button>
          )}
        </div>

        {onEnablePushNotifications && (
          <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#F97316]" />
                <span>Notificaciones Push de Encargos (FCM)</span>
              </h3>
              <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed">
                {pushStatus === 'granted'
                  ? 'Activadas. Tanto el Dueño como el Vendedor que compartió el catálogo recibirán alertas al crearse un nuevo encargo, incluso en segundo plano.'
                  : pushStatus === 'denied'
                    ? 'Permiso bloqueado en el navegador. Habilita las notificaciones en la configuración del sitio para recibir alertas en segundo plano.'
                    : pushStatus === 'unsupported'
                      ? 'Este navegador no soporta Web Push en primer/segundo plano; las alertas se mostrarán dentro de Kazita.'
                      : 'Activa las notificaciones push para alertar al Dueño y al Vendedor específico ante cada nuevo encargo.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void onEnablePushNotifications()}
              disabled={pushStatus === 'granted' || pushStatus === 'unsupported'}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-2xl cursor-pointer disabled:opacity-60"
            >
              <Bell className="w-4 h-4 text-[#F97316]" />
              <span>
                {pushStatus === 'granted'
                  ? 'Notificaciones Activas'
                  : 'Activar Notificaciones Push'}
              </span>
            </button>
          </div>
        )}

        {isAdmin && demoMode && (
          <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Datos de Ejemplo del Prototipo
              </h3>
              <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed">
                Restaura el catálogo inicial, stock, ventas del día y encargos de prueba.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 dark:hover:bg-emerald-900 text-slate-800 dark:text-slate-100 rounded-2xl cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restablecer datos de ejemplo</span>
            </button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Restablecer datos de ejemplo"
        description="Se restaurarán los productos, stock, ventas y encargos iniciales y el PIN volverá a 1234."
        confirmLabel="Restablecer"
        cancelLabel="Cancelar"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          onResetDemoData();
          setConfirmResetOpen(false);
        }}
      />
    </div>
  );
}
