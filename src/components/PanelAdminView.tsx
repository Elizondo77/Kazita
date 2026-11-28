import { Fragment, useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Package,
  Search,
  ShieldCheck,
  TrendingUp,
  Unlock,
  X,
} from 'lucide-react';
import type { Producto, Vendedor, Venta } from '../types';
import { anularVenta, saveProducto, saveVendedor } from '../services/firestoreService';
import {
  changeAdminPin,
  getAdminPinStatus,
  setupAdminPin,
  verifyAdminPin,
  type AdminPinStatus,
} from '../services/adminPinService';
import { getFriendlyErrorMessage } from '../utils/errorMessages';
import { ConfirmDialog } from './ConfirmDialog';

interface PanelAdminViewProps {
  uid: string;
  productos: Producto[];
  vendedores: Vendedor[];
  ventas: Venta[];
  loading: boolean;
  pinUnlocked: boolean;
  onUnlockPin: () => void;
  onLockPin: () => void;
}

type PeriodKey = 'dia' | 'semana' | 'mes';
type RankingSort = 'ventas' | 'comision';
type StockThreshold = 'bajo_5' | 'bajo_10' | 'agotados';

const SALES_PAGE_SIZE = 25;

interface PeriodSummary {
  key: PeriodKey;
  label: string;
  sublabel: string;
  completadas: number;
  anuladas: number;
  unidades: number;
  ventasBrutas: number;
  costoTotal: number;
  comisiones: number;
  gananciaNeta: number;
  margenPct: number;
}

function formatCurrency(val: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(val);
}

function formatFecha(fecha: Venta['fecha']): string {
  if (!fecha?.toDate) return 'Sincronizando...';
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(fecha.toDate());
}

function getPeriodBoundaries(now = new Date()) {
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  const dayOfWeek = now.getDay();
  const daysSinceMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const startOfWeek = new Date(startOfDay);
  startOfWeek.setDate(startOfDay.getDate() - daysSinceMonday);

  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

  return { startOfDay, startOfWeek, startOfMonth };
}

function computePeriodSummary(
  key: PeriodKey,
  label: string,
  sublabel: string,
  sinceMs: number,
  ventas: Venta[]
): PeriodSummary {
  let completadas = 0;
  let anuladas = 0;
  let unidades = 0;
  let ventasBrutas = 0;
  let costoTotal = 0;
  let comisiones = 0;
  let gananciaNeta = 0;

  for (const v of ventas) {
    const fechaMs = v.fecha?.toMillis?.();
    const effectiveMs = typeof fechaMs === 'number' ? fechaMs : Date.now();
    if (effectiveMs < sinceMs) continue;

    if (v.anulada || v.estado === 'anulada') {
      anuladas += 1;
      continue;
    }

    completadas += 1;
    ventasBrutas += v.totalVenta;
    comisiones += v.totalComision;
    gananciaNeta += v.totalGananciaNeta;
    for (const item of v.items) {
      unidades += item.cantidad;
      costoTotal += item.costoUnitario * item.cantidad;
    }
  }

  const margenPct = ventasBrutas > 0 ? (gananciaNeta / ventasBrutas) * 100 : 0;
  return {
    key,
    label,
    sublabel,
    completadas,
    anuladas,
    unidades,
    ventasBrutas,
    costoTotal,
    comisiones,
    gananciaNeta,
    margenPct,
  };
}

export function PanelAdminView({
  uid,
  productos,
  vendedores,
  ventas,
  loading,
  pinUnlocked,
  onUnlockPin,
  onLockPin,
}: PanelAdminViewProps) {
  const [pinStatus, setPinStatus] = useState<AdminPinStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [showPinGateInput, setShowPinGateInput] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinGateError, setPinGateError] = useState<string | null>(null);

  const [activePeriod, setActivePeriod] = useState<PeriodKey>('dia');
  const [rankingSort, setRankingSort] = useState<RankingSort>('ventas');
  const [stockThreshold, setStockThreshold] = useState<StockThreshold>('bajo_5');

  const [restockingId, setRestockingId] = useState<string | null>(null);
  const [stockMsg, setStockMsg] = useState<string | null>(null);
  const [stockError, setStockError] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const [salesSearch, setSalesSearch] = useState('');
  const deferredSalesSearch = useDeferredValue(salesSearch);
  const [salesFilter, setSalesFilter] = useState<'todas' | 'completada' | 'anulada'>('todas');
  const [visibleSalesCount, setVisibleSalesCount] = useState(SALES_PAGE_SIZE);
  const [expandedVentaId, setExpandedVentaId] = useState<string | null>(null);
  const [ventaToAnular, setVentaToAnular] = useState<Venta | null>(null);
  const [anulando, setAnulando] = useState(false);
  const [anularError, setAnularError] = useState<string | null>(null);
  const [anularSuccess, setAnularSuccess] = useState<string | null>(null);

  const [commissionDrafts, setCommissionDrafts] = useState<Record<string, string>>({});
  const [savingCommissionId, setSavingCommissionId] = useState<string | null>(null);
  const [savedCommissionId, setSavedCommissionId] = useState<string | null>(null);
  const [commissionError, setCommissionError] = useState<string | null>(null);

  const [currentPinField, setCurrentPinField] = useState('');
  const [newPinField, setNewPinField] = useState('');
  const [confirmNewPinField, setConfirmNewPinField] = useState('');
  const [showChangePins, setShowChangePins] = useState(false);
  const [confirmChangePinOpen, setConfirmChangePinOpen] = useState(false);
  const [changingPin, setChangingPin] = useState(false);
  const [changePinError, setChangePinError] = useState<string | null>(null);
  const [changePinSuccess, setChangePinSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setStatusLoading(true);
    void getAdminPinStatus()
      .then((status) => {
        if (active) {
          setPinStatus(status);
          setStatusLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setPinStatus({ configured: false, source: 'unset' });
          setStatusLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setVisibleSalesCount(SALES_PAGE_SIZE);
  }, [deferredSalesSearch, salesFilter]);

  useEffect(() => {
    setCommissionDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const v of vendedores) {
        next[v.id] = prev[v.id] !== undefined ? prev[v.id] : v.comisionFija.toFixed(2);
      }
      return next;
    });
  }, [vendedores]);

  const handleGateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinGateError(null);

    if (!pinInput.trim()) {
      setPinGateError('Ingresa un PIN válido.');
      return;
    }

    if (pinStatus && !pinStatus.configured) {
      if (pinInput.trim() !== pinConfirmInput.trim()) {
        setPinGateError('Los PIN ingresados no coinciden.');
        return;
      }
      setPinBusy(true);
      try {
        const updated = await setupAdminPin(pinInput.trim());
        setPinStatus(updated);
        setPinInput('');
        setPinConfirmInput('');
        onUnlockPin();
      } catch (err) {
        setPinGateError(getFriendlyErrorMessage(err, 'No se pudo guardar el PIN.'));
      } finally {
        setPinBusy(false);
      }
      return;
    }

    setPinBusy(true);
    try {
      const ok = await verifyAdminPin(pinInput.trim());
      if (ok) {
        setPinInput('');
        onUnlockPin();
      }
    } catch (err) {
      setPinGateError(getFriendlyErrorMessage(err, 'PIN incorrecto.'));
    } finally {
      setPinBusy(false);
    }
  };

  const periodSummaries = useMemo(() => {
    const { startOfDay, startOfWeek, startOfMonth } = getPeriodBoundaries();
    const dia = computePeriodSummary(
      'dia',
      'Ganancias del Día',
      'Hoy desde las 00:00',
      startOfDay.getTime(),
      ventas
    );
    const semana = computePeriodSummary(
      'semana',
      'Ganancias de la Semana',
      'Desde el lunes actual',
      startOfWeek.getTime(),
      ventas
    );
    const mes = computePeriodSummary(
      'mes',
      'Ganancias del Mes',
      'Mes calendario actual',
      startOfMonth.getTime(),
      ventas
    );
    return { dia, semana, mes };
  }, [ventas]);

  const selectedPeriodSummary = periodSummaries[activePeriod];

  const vendedorMap = useMemo(() => {
    const m: Record<string, Vendedor> = {};
    for (const v of vendedores) m[v.id] = v;
    return m;
  }, [vendedores]);

  const rankingVendedores = useMemo(() => {
    const stats = new Map<
      string,
      {
        id: string;
        nombre: string;
        email: string;
        comisionFija: number;
        activo: boolean;
        ventasCount: number;
        unidades: number;
        totalVentas: number;
        totalComision: number;
        gananciaNeta: number;
      }
    >();

    for (const v of vendedores) {
      stats.set(v.id, {
        id: v.id,
        nombre: v.nombre,
        email: v.email,
        comisionFija: v.comisionFija,
        activo: v.activo,
        ventasCount: 0,
        unidades: 0,
        totalVentas: 0,
        totalComision: 0,
        gananciaNeta: 0,
      });
    }

    for (const venta of ventas) {
      if (venta.anulada || venta.estado === 'anulada') continue;
      const existing = stats.get(venta.vendedorId) || {
        id: venta.vendedorId,
        nombre: venta.vendedorId,
        email: 'Sin ficha activa',
        comisionFija: 0,
        activo: true,
        ventasCount: 0,
        unidades: 0,
        totalVentas: 0,
        totalComision: 0,
        gananciaNeta: 0,
      };
      existing.ventasCount += 1;
      existing.totalVentas += venta.totalVenta;
      existing.totalComision += venta.totalComision;
      existing.gananciaNeta += venta.totalGananciaNeta;
      for (const item of venta.items) {
        existing.unidades += item.cantidad;
      }
      stats.set(venta.vendedorId, existing);
    }

    const list = Array.from(stats.values());
    list.sort((a, b) => {
      if (rankingSort === 'comision') {
        if (b.totalComision !== a.totalComision) return b.totalComision - a.totalComision;
        return b.totalVentas - a.totalVentas;
      }
      if (b.totalVentas !== a.totalVentas) return b.totalVentas - a.totalVentas;
      return b.totalComision - a.totalComision;
    });
    return list;
  }, [vendedores, ventas, rankingSort]);

  const maxRankingValue = useMemo(() => {
    if (rankingVendedores.length === 0) return 1;
    const top = Math.max(
      ...rankingVendedores.map((r) => (rankingSort === 'comision' ? r.totalComision : r.totalVentas))
    );
    return top > 0 ? top : 1;
  }, [rankingVendedores, rankingSort]);

  const lowStockProducts = useMemo(() => {
    return productos
      .filter((p) => {
        if (stockThreshold === 'agotados') return p.stock <= 0;
        if (stockThreshold === 'bajo_10') return p.stock <= 10;
        return p.stock <= 5;
      })
      .sort((a, b) => a.stock - b.stock || a.nombre.localeCompare(b.nombre));
  }, [productos, stockThreshold]);

  const filteredVentas = useMemo(() => {
    const q = deferredSalesSearch.trim().toLowerCase();
    return ventas.filter((v) => {
      const matchesStatus = salesFilter === 'todas' || v.estado === salesFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      const vendName = (vendedorMap[v.vendedorId]?.nombre || v.vendedorId).toLowerCase();
      return v.id.toLowerCase().includes(q) || vendName.includes(q);
    });
  }, [ventas, salesFilter, deferredSalesSearch, vendedorMap]);

  const visibleVentas = useMemo(
    () => filteredVentas.slice(0, visibleSalesCount),
    [filteredVentas, visibleSalesCount]
  );

  const handleQuickRestock = async (prod: Producto, addUnits: number) => {
    if (restockingId) return;
    setRestockingId(prod.id);
    setStockError(null);
    setStockMsg(null);
    try {
      const nextStock = prod.stock + addUnits;
      await saveProducto(uid, {
        id: prod.id,
        nombre: prod.nombre,
        fotos: prod.fotos,
        colores: prod.colores,
        descripcion: prod.descripcion,
        precioVenta: prod.precioVenta,
        costoCompra: prod.costoCompra,
        stock: nextStock,
        categoria: prod.categoria,
        activo: prod.activo,
      });
      setStockMsg(`Stock de "${prod.nombre}" actualizado a ${nextStock} uds.`);
    } catch (err) {
      setStockError(getFriendlyErrorMessage(err, 'No se pudo actualizar el stock.'));
    } finally {
      setRestockingId(null);
    }
  };

  const handleSaveCommission = async (vendedor: Vendedor) => {
    const raw = commissionDrafts[vendedor.id] ?? '';
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setCommissionError(`Ingresa una comisión fija válida (≥ 0) para ${vendedor.nombre}.`);
      return;
    }

    setSavingCommissionId(vendedor.id);
    setCommissionError(null);
    setSavedCommissionId(null);
    try {
      await saveVendedor(uid, {
        id: vendedor.id,
        nombre: vendedor.nombre,
        email: vendedor.email,
        whatsapp: vendedor.whatsapp || '',
        comisionFija: Number(parsed.toFixed(2)),
        activo: vendedor.activo,
      });
      setSavedCommissionId(vendedor.id);
      setTimeout(() => {
        setSavedCommissionId((curr) => (curr === vendedor.id ? null : curr));
      }, 2500);
    } catch (err) {
      setCommissionError(
        getFriendlyErrorMessage(err, 'No se pudo actualizar la comisión fija.')
      );
    } finally {
      setSavingCommissionId(null);
    }
  };

  const handleAnular = async (venta: Venta) => {
    if (anulando) return;
    setAnulando(true);
    setAnularError(null);
    setAnularSuccess(null);
    try {
      await anularVenta(venta);
      setVentaToAnular(null);
      setAnularSuccess(
        `Venta ${venta.id} anulada correctamente. El stock de todos sus productos fue devuelto al inventario.`
      );
    } catch (err) {
      setAnularError(getFriendlyErrorMessage(err, 'Error al anular la venta.'));
    } finally {
      setAnulando(false);
    }
  };

  const handleRequestChangePin = (e: React.FormEvent) => {
    e.preventDefault();
    setChangePinError(null);
    setChangePinSuccess(null);

    if (!currentPinField.trim()) {
      setChangePinError('Ingresa tu PIN actual.');
      return;
    }
    if (!newPinField.trim()) {
      setChangePinError('Ingresa el nuevo PIN.');
      return;
    }
    if (newPinField.trim() !== confirmNewPinField.trim()) {
      setChangePinError('La confirmación del nuevo PIN no coincide.');
      return;
    }

    setConfirmChangePinOpen(true);
  };

  const handleConfirmChangePin = async () => {
    setChangingPin(true);
    try {
      const updated = await changeAdminPin(currentPinField.trim(), newPinField.trim());
      setPinStatus(updated);
      setCurrentPinField('');
      setNewPinField('');
      setConfirmNewPinField('');
      setConfirmChangePinOpen(false);
      setChangePinSuccess('PIN de administrador actualizado y cifrado correctamente en Firestore.');
    } catch (err) {
      setChangePinError(getFriendlyErrorMessage(err, 'No se pudo actualizar el PIN.'));
      setConfirmChangePinOpen(false);
    } finally {
      setChangingPin(false);
    }
  };

  if (!pinUnlocked) {
    const isInitialSetup = pinStatus !== null && !pinStatus.configured;

    return (
      <div className="min-h-[65vh] flex items-center justify-center py-8">
        <div className="max-w-md w-full bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-7 space-y-6 shadow-xs">
          <div className="space-y-2 text-center">
            <div className="w-12 h-12 rounded-2xl bg-blue-700 dark:bg-blue-600 text-white flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {statusLoading
                ? 'Verificando seguridad...'
                : isInitialSetup
                  ? 'Configurar PIN de Administrador'
                  : 'Panel de Administrador Protegido'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {isInitialSetup
                ? 'Define un PIN maestro (4 a 12 caracteres) para proteger ganancias netas, rankings, comisiones fijas y configuración del panel.'
                : 'Ingresa el PIN correcto para acceder a ganancias, ranking de vendedores, reposición de stock, anulación de ventas y edición de comisiones.'}
            </p>
          </div>

          {statusLoading ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Consultando estado del PIN en Firestore...
            </div>
          ) : (
            <form onSubmit={handleGateSubmit} className="space-y-4">
              {pinGateError && (
                <div className="p-3.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl">
                  {pinGateError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isInitialSetup ? 'Nuevo PIN de Administrador' : 'PIN de Administrador'}
                </label>
                <div className="relative">
                  <input
                    type={showPinGateInput ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="off"
                    autoFocus
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder={isInitialSetup ? 'Ej. 4829' : 'Ingresa el PIN'}
                    className="w-full min-h-[44px] pr-10 pl-3.5 py-2.5 text-sm font-mono tracking-widest bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPinGateInput((v) => !v)}
                    aria-label={showPinGateInput ? 'Ocultar PIN' : 'Mostrar PIN'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPinGateInput ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {isInitialSetup && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Confirmar PIN
                  </label>
                  <input
                    type={showPinGateInput ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="off"
                    value={pinConfirmInput}
                    onChange={(e) => setPinConfirmInput(e.target.value)}
                    placeholder="Repite el PIN"
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono tracking-widest bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={pinBusy}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Unlock className="w-4 h-4" />
                <span>
                  {pinBusy
                    ? 'Validando PIN...'
                    : isInitialSetup
                      ? 'Guardar PIN y Entrar'
                      : 'Desbloquear Panel'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Panel de Administrador desbloqueado
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Acceso validado por PIN · Control de ganancias, comisiones, bajo stock y anulaciones
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLockPin}
          className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-2xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Bloquear Panel</span>
        </button>
      </div>

      {/* 1. Resumen de ganancias */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Resumen de Ganancias por Periodo
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Utilidad neta real tras descontar costos de compra y comisiones fijas de ventas
              completadas
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-2xl w-fit">
            {(
              [
                { id: 'dia', label: 'Día (Hoy)' },
                { id: 'semana', label: 'Semana' },
                { id: 'mes', label: 'Mes' },
              ] as const
            ).map((period) => (
              <button
                key={period.id}
                type="button"
                onClick={() => setActivePeriod(period.id)}
                className={`min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePeriod === period.id
                    ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {period.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {([periodSummaries.dia, periodSummaries.semana, periodSummaries.mes] as const).map(
            (summary) => {
              const isSelected = summary.key === activePeriod;
              return (
                <button
                  key={summary.key}
                  type="button"
                  onClick={() => setActivePeriod(summary.key)}
                  className={`text-left bg-white dark:bg-[#151C27] rounded-3xl p-5 space-y-3 transition-colors cursor-pointer border shadow-xs ${
                    isSelected
                      ? 'border-blue-700 dark:border-blue-400 ring-2 ring-blue-700/15 dark:ring-blue-400/20'
                      : 'border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {summary.label}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {summary.sublabel}
                    </span>
                  </div>

                  <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {loading ? '...' : formatCurrency(summary.gananciaNeta)}
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                    <span>Ventas: {formatCurrency(summary.ventasBrutas)}</span>
                    <span>
                      {summary.completadas} ops · {summary.unidades} uds.
                    </span>
                  </div>
                </button>
              );
            }
          )}
        </div>

        <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 grid grid-cols-2 lg:grid-cols-5 gap-4 shadow-xs">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Periodo seleccionado</div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
              {selectedPeriodSummary.label}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              {selectedPeriodSummary.completadas} completadas · {selectedPeriodSummary.anuladas}{' '}
              anuladas
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Ingresos Brutos</div>
            <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {formatCurrency(selectedPeriodSummary.ventasBrutas)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Costo Mercancía</div>
            <div className="text-base font-semibold font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-1">
              -{formatCurrency(selectedPeriodSummary.costoTotal)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Comisiones Vendedores</div>
            <div className="text-base font-semibold font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-1">
              -{formatCurrency(selectedPeriodSummary.comisiones)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Margen Neto Real</div>
            <div className="text-base font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              {formatCurrency(selectedPeriodSummary.gananciaNeta)}{' '}
              <span className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                ({selectedPeriodSummary.margenPct.toFixed(1)}%)
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Ranking de Vendedores & Productos con Bajo Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ranking de Vendedores
              </h3>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-2xl">
              <button
                type="button"
                onClick={() => setRankingSort('ventas')}
                className={`min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  rankingSort === 'ventas'
                    ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Por Ventas
              </button>
              <button
                type="button"
                onClick={() => setRankingSort('comision')}
                className={`min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  rankingSort === 'comision'
                    ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Por Comisión
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-6 space-y-3 animate-pulse">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-10 bg-slate-100 dark:bg-slate-800 rounded-xl" />
              ))}
            </div>
          ) : rankingVendedores.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No hay vendedores ni ventas registradas todavía.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#101620] text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 w-12">#</th>
                    <th className="py-2.5 px-4">Vendedor</th>
                    <th className="py-2.5 px-4 text-right">Ops / Uds.</th>
                    <th className="py-2.5 px-4 text-right">Total Ventas</th>
                    <th className="py-2.5 px-4 text-right">Comisión</th>
                    <th className="py-2.5 px-4 text-right">Ganancia Neta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                  {rankingVendedores.map((row, idx) => {
                    const metricVal =
                      rankingSort === 'comision' ? row.totalComision : row.totalVentas;
                    const barPct = Math.min(100, Math.round((metricVal / maxRankingValue) * 100));

                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {row.nombre}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                            {row.email}
                          </div>
                          <div className="mt-1.5 h-1.5 w-full max-w-[180px] bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                rankingSort === 'comision'
                                  ? 'bg-emerald-600 dark:bg-emerald-400'
                                  : 'bg-blue-700 dark:bg-blue-400'
                              }`}
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                          {row.ventasCount} · {row.unidades}u
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                          {formatCurrency(row.totalVentas)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(row.totalComision)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatCurrency(row.gananciaNeta)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Productos con Bajo Stock
            </h3>

            <div className="flex items-center gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-2xl">
              {(
                [
                  { id: 'bajo_5', label: '≤ 5' },
                  { id: 'bajo_10', label: '≤ 10' },
                  { id: 'agotados', label: 'Agotados' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStockThreshold(opt.id)}
                  className={`min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    stockThreshold === opt.id
                      ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {stockMsg && (
            <div className="mx-4 mt-3 p-2.5 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl flex items-center justify-between gap-2">
              <span>{stockMsg}</span>
              <button
                type="button"
                onClick={() => setStockMsg(null)}
                className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {stockError && (
            <div className="mx-4 mt-3 p-2.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl">
              {stockError}
            </div>
          )}

          {lowStockProducts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No hay productos con alerta de inventario bajo este umbral.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800 max-h-96 overflow-y-auto">
              {lowStockProducts.map((p) => {
                const photo = p.fotos[0];
                const showFallback = !photo || failedImages[p.id];
                const isOut = p.stock <= 0;

                return (
                  <div
                    key={p.id}
                    className="perf-row-item px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#0F151F] overflow-hidden shrink-0 flex items-center justify-center">
                        {showFallback ? (
                          <Package className="w-4 h-4 text-slate-400" />
                        ) : (
                          <img
                            src={photo}
                            alt={p.nombre}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImages((prev) => ({ ...prev, [p.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {p.nombre}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <span>{p.categoria}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-mono tabular-nums font-semibold ${
                              isOut
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {isOut ? 'Agotado (0)' : `${p.stock} uds.`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={restockingId === p.id}
                        onClick={() => void handleQuickRestock(p, 5)}
                        className="min-h-[34px] px-2.5 py-1.5 text-xs font-mono font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        +5
                      </button>
                      <button
                        type="button"
                        disabled={restockingId === p.id}
                        onClick={() => void handleQuickRestock(p, 10)}
                        className="min-h-[34px] px-2.5 py-1.5 text-xs font-mono font-medium bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-xl disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        +10
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* 3. Lista de Todas las Ventas */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Todas las Ventas ({filteredVentas.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Consulta el historial completo y anula operaciones con reposición automática de stock
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={salesSearch}
                onChange={(e) => setSalesSearch(e.target.value)}
                placeholder="Buscar ID o vendedor..."
                className="min-h-[40px] pl-10 pr-3 py-1.5 text-xs bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20 w-52"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-2xl">
              {(['todas', 'completada', 'anulada'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setSalesFilter(status)}
                  className={`min-h-[32px] px-3 py-1 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    salesFilter === status
                      ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {status === 'todas'
                    ? 'Todas'
                    : status === 'completada'
                      ? 'Completadas'
                      : 'Anuladas'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {anularSuccess && (
          <div className="p-3.5 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <span>{anularSuccess}</span>
            </div>
            <button
              type="button"
              onClick={() => setAnularSuccess(null)}
              className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          {filteredVentas.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No hay ventas que coincidan con el filtro seleccionado.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#101620] text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Venta &amp; Fecha</th>
                    <th className="py-3 px-4">Vendedor</th>
                    <th className="py-3 px-4 text-right">Ítems</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Comisión</th>
                    <th className="py-3 px-4 text-right">Ganancia Neta</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 text-sm">
                  {visibleVentas.map((v) => {
                    const isExpanded = expandedVentaId === v.id;
                    const vend = vendedorMap[v.vendedorId];
                    return (
                      <Fragment key={v.id}>
                        <tr className="perf-row-item hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setExpandedVentaId(isExpanded ? null : v.id)}
                              className="inline-flex items-center gap-2 text-left cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                              <div>
                                <div className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                                  {v.id}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400">
                                  {formatFecha(v.fecha)}
                                </div>
                              </div>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-slate-800 dark:text-slate-200">
                            {vend ? vend.nombre : v.vendedorId}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {v.items.reduce((acc, it) => acc + it.cantidad, 0)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                            {formatCurrency(v.totalVenta)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {formatCurrency(v.totalComision)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(v.totalGananciaNeta)}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div
                              className={
                                v.anulada
                                  ? 'text-red-700 dark:text-red-400 font-medium'
                                  : 'text-emerald-700 dark:text-emerald-400 font-medium'
                              }
                            >
                              {v.estado === 'anulada' ? 'Anulada' : 'Completada'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            {!v.anulada && v.estado !== 'anulada' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAnularError(null);
                                  setAnularSuccess(null);
                                  setVentaToAnular(v);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-colors cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Anular</span>
                              </button>
                            )}
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-slate-50/70 dark:bg-[#101620]">
                            <td colSpan={8} className="px-6 sm:px-8 py-4">
                              <table className="w-full text-xs border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                                    <th className="py-1.5 text-left">Producto</th>
                                    <th className="py-1.5 text-right">Cant.</th>
                                    <th className="py-1.5 text-right">P. Unitario</th>
                                    <th className="py-1.5 text-right">C. Unitario</th>
                                    <th className="py-1.5 text-right">Comisión</th>
                                    <th className="py-1.5 text-right">Ganancia Neta</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                                  {v.items.map((item, idx) => (
                                    <tr key={item.productoId + idx}>
                                      <td className="py-1.5 text-slate-800 dark:text-slate-200">
                                        {item.nombre}
                                      </td>
                                      <td className="py-1.5 text-right font-mono tabular-nums">
                                        {item.cantidad}
                                      </td>
                                      <td className="py-1.5 text-right font-mono tabular-nums">
                                        {formatCurrency(item.precioUnitario)}
                                      </td>
                                      <td className="py-1.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                        {formatCurrency(item.costoUnitario)}
                                      </td>
                                      <td className="py-1.5 text-right font-mono tabular-nums">
                                        {formatCurrency(item.comision)}
                                      </td>
                                      <td className="py-1.5 text-right font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                                        {formatCurrency(item.gananciaNeta)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {filteredVentas.length > visibleSalesCount && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setVisibleSalesCount((prev) => prev + SALES_PAGE_SIZE)}
              className="min-h-[42px] px-5 py-2 text-xs font-semibold bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl transition-colors cursor-pointer"
            >
              Cargar más ventas ({filteredVentas.length - visibleSalesCount} restantes)
            </button>
          </div>
        )}
      </section>

      {/* 4. Edición de Comisiones Fijas & Cambio de PIN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Editar Comisiones Fijas de Vendedores
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Define la comisión fija en USD por unidad vendida para cada integrante del equipo
            </p>
          </div>

          {commissionError && (
            <div className="mx-5 mt-4 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl">
              {commissionError}
            </div>
          )}

          {vendedores.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No hay vendedores registrados para configurar comisiones.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {vendedores.map((v) => {
                const draftVal = commissionDrafts[v.id] ?? v.comisionFija.toFixed(2);
                const numericDraft = Number(draftVal);
                const hasChanged =
                  Number.isFinite(numericDraft) &&
                  Math.abs(numericDraft - v.comisionFija) > 0.0001;
                const isSaving = savingCommissionId === v.id;
                const isSaved = savedCommissionId === v.id;

                return (
                  <div
                    key={v.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {v.nombre}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <span className="truncate">{v.email}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            v.activo
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400'
                          }
                        >
                          {v.activo ? 'Activo' : 'Inactivo'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="relative w-32">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                          $
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`Comisión fija para ${v.nombre}`}
                          value={draftVal}
                          onChange={(e) =>
                            setCommissionDrafts((prev) => ({
                              ...prev,
                              [v.id]: e.target.value,
                            }))
                          }
                          className="w-full min-h-[38px] pl-6 pr-2.5 py-1.5 text-sm font-mono tabular-nums text-right bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={!hasChanged || isSaving}
                        onClick={() => void handleSaveCommission(v)}
                        className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                          isSaved
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white disabled:opacity-40'
                        }`}
                      >
                        {isSaved && <Check className="w-3.5 h-3.5" />}
                        <span>
                          {isSaving ? 'Guardando...' : isSaved ? 'Guardado' : 'Guardar'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-xs">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-[#EEF2F6] dark:bg-[#101620] flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Cambiar PIN de Administrador
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Actualiza el PIN maestro guardado de forma cifrada en Firestore
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowChangePins((v) => !v)}
              aria-label={showChangePins ? 'Ocultar PINs' : 'Mostrar PINs'}
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl cursor-pointer"
            >
              {showChangePins ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <form onSubmit={handleRequestChangePin} className="space-y-3.5">
            {changePinError && (
              <div className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl">
                {changePinError}
              </div>
            )}
            {changePinSuccess && (
              <div className="p-3 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl flex items-center justify-between gap-2">
                <span>{changePinSuccess}</span>
                <button
                  type="button"
                  onClick={onLockPin}
                  className="font-semibold underline whitespace-nowrap cursor-pointer"
                >
                  Probar bloqueo
                </button>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                PIN actual
              </label>
              <input
                type={showChangePins ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="off"
                value={currentPinField}
                onChange={(e) => setCurrentPinField(e.target.value)}
                placeholder="Ingresa tu PIN actual"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Nuevo PIN (4 a 12 caracteres)
              </label>
              <input
                type={showChangePins ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="off"
                value={newPinField}
                onChange={(e) => setNewPinField(e.target.value)}
                placeholder="Nuevo PIN alfanumérico"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Confirmar nuevo PIN
              </label>
              <input
                type={showChangePins ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="off"
                value={confirmNewPinField}
                onChange={(e) => setConfirmNewPinField(e.target.value)}
                placeholder="Repite el nuevo PIN"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <button
              type="submit"
              disabled={changingPin}
              className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {changingPin ? 'Actualizando PIN...' : 'Actualizar PIN de Administrador'}
            </button>
          </form>
        </section>
      </div>

      {/* Confirmación para cambiar PIN */}
      <ConfirmDialog
        open={confirmChangePinOpen}
        title="Confirmar cambio de PIN"
        description="El nuevo PIN reemplazará de inmediato al anterior para todos los administradores."
        confirmLabel="Actualizar PIN"
        busy={changingPin}
        onCancel={() => setConfirmChangePinOpen(false)}
        onConfirm={() => void handleConfirmChangePin()}
      />

      {/* Confirmation Modal for Anular Venta */}
      {ventaToAnular && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 dark:bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161D28] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/70 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Confirmar anulación de venta
                  </h3>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {ventaToAnular.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={anulando}
                onClick={() => setVentaToAnular(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {anularError && (
              <div className="p-3.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl">
                {anularError}
              </div>
            )}

            <div className="space-y-3 text-sm">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Esta transacción atómica marcará la venta como{' '}
                <span className="font-semibold text-slate-900 dark:text-slate-100">anulada</span>,
                registrará la fecha de anulación y devolverá automáticamente al stock las siguientes
                unidades:
              </p>

              <div className="bg-slate-50 dark:bg-[#101620] border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {ventaToAnular.items.map((item, idx) => (
                  <div
                    key={item.productoId + idx}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {item.nombre}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      +{item.cantidad} {item.cantidad === 1 ? 'ud.' : 'uds.'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
                <span>
                  Vendedor:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {vendedorMap[ventaToAnular.vendedorId]?.nombre || ventaToAnular.vendedorId}
                  </strong>
                </span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-semibold">
                  Total: {formatCurrency(ventaToAnular.totalVenta)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                disabled={anulando}
                onClick={() => setVentaToAnular(null)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={anulando}
                onClick={() => void handleAnular(ventaToAnular)}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-red-600 text-white rounded-2xl hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                <Ban className="w-4 h-4" />
                <span>{anulando ? 'Anulando venta...' : 'Confirmar Anulación'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
