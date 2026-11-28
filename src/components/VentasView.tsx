import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Receipt,
  Plus,
  ChevronDown,
  ChevronRight,
  Ban,
  X,
  Trash2,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import type { Producto, UserRole, Vendedor, Venta } from '../types';
import { anularVenta, registrarVenta } from '../services/firestoreService';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { getFriendlyErrorMessage } from '../utils/errorMessages';
import { ConfirmDialog } from './ConfirmDialog';

interface VentasViewProps {
  uid: string;
  rol: UserRole;
  vendedorProfile?: Vendedor | null;
  ventas: Venta[];
  productos: Producto[];
  vendedores: Vendedor[];
  loading: boolean;
}

interface DraftLine {
  productoId: string;
  cantidad: number;
}

const PAGE_SIZE = 30;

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

export function VentasView({
  uid,
  rol,
  vendedorProfile,
  ventas,
  productos,
  vendedores,
  loading,
}: VentasViewProps) {
  const { isOnline } = useNetworkStatus();
  const isPrivileged = rol === 'super_usuario' || rol === 'admin';
  const [filterEstado, setFilterEstado] = useState<'todas' | 'completada' | 'anulada'>('todas');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [ventaToAnular, setVentaToAnular] = useState<Venta | null>(null);
  const [anulando, setAnulando] = useState(false);
  const [anularError, setAnularError] = useState<string | null>(null);
  const [anularSuccess, setAnularSuccess] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmNewSaleOpen, setConfirmNewSaleOpen] = useState(false);

  const activeVendedores = useMemo(() => vendedores.filter((v) => v.activo), [vendedores]);
  const activeProductos = useMemo(
    () => productos.filter((p) => p.activo && p.stock > 0),
    [productos]
  );

  const [selectedVendedorId, setSelectedVendedorId] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filterEstado]);

  const vendedorMap = useMemo(() => {
    const m: Record<string, Vendedor> = {};
    for (const v of vendedores) m[v.id] = v;
    return m;
  }, [vendedores]);

  const productoMap = useMemo(() => {
    const m: Record<string, Producto> = {};
    for (const p of productos) m[p.id] = p;
    return m;
  }, [productos]);

  const filteredVentas = useMemo(() => {
    if (filterEstado === 'todas') return ventas;
    return ventas.filter((v) => v.estado === filterEstado);
  }, [ventas, filterEstado]);

  const visibleVentas = useMemo(
    () => filteredVentas.slice(0, visibleCount),
    [filteredVentas, visibleCount]
  );

  const vendedorSummary = useMemo(() => {
    const completadas = ventas.filter((v) => !v.anulada && v.estado === 'completada');
    return {
      count: completadas.length,
      totalVendido: completadas.reduce((acc, v) => acc + v.totalVenta, 0),
      totalComision: completadas.reduce((acc, v) => acc + v.totalComision, 0),
    };
  }, [ventas]);

  const openNewSale = () => {
    if (isPrivileged) {
      setSelectedVendedorId(activeVendedores[0]?.id || uid);
    } else {
      setSelectedVendedorId(vendedorProfile?.id || uid);
    }
    setLines(activeProductos[0] ? [{ productoId: activeProductos[0].id, cantidad: 1 }] : []);
    setError(null);
    setModalOpen(true);
  };

  const selectedVendedor = isPrivileged ? vendedorMap[selectedVendedorId] : vendedorProfile;
  const comisionUnitaria = selectedVendedor?.comisionFija ?? 10.0;

  const calculatedTotals = useMemo(() => {
    let totalVenta = 0;
    let totalComision = 0;
    let totalGananciaNeta = 0;

    const previewLines = lines.map((line) => {
      const prod = productoMap[line.productoId];
      if (!prod) {
        return {
          ...line,
          nombre: 'Producto no disponible',
          precioUnitario: 0,
          costoUnitario: 0,
          comision: 0,
          gananciaNeta: 0,
          subtotal: 0,
          maxStock: 0,
        };
      }
      const cantidad = Math.max(1, Math.floor(line.cantidad));
      const comision = comisionUnitaria * cantidad;
      const subtotal = prod.precioVenta * cantidad;
      const gananciaNeta = (prod.precioVenta - prod.costoCompra) * cantidad - comision;

      totalVenta += subtotal;
      totalComision += comision;
      totalGananciaNeta += gananciaNeta;

      return {
        ...line,
        nombre: prod.nombre,
        precioUnitario: prod.precioVenta,
        costoUnitario: prod.costoCompra,
        comision,
        gananciaNeta,
        subtotal,
        maxStock: prod.stock,
      };
    });

    return { previewLines, totalVenta, totalComision, totalGananciaNeta };
  }, [lines, productoMap, comisionUnitaria]);

  const handleRequestSubmitSale = (e: React.FormEvent) => {
    e.preventDefault();
    const targetVendedorId = isPrivileged ? selectedVendedorId : vendedorProfile?.id || uid;
    if (!targetVendedorId) {
      setError('Selecciona un vendedor activo.');
      return;
    }
    if (lines.length === 0) {
      setError('Agrega al menos un producto a la venta.');
      return;
    }
    if (!isOnline) {
      setError('Necesitas conexión a internet para registrar una venta atómica.');
      return;
    }
    setError(null);
    setConfirmNewSaleOpen(true);
  };

  const handleConfirmSale = async () => {
    const targetVendedorId = isPrivileged ? selectedVendedorId : vendedorProfile?.id || uid;
    setSaving(true);
    setError(null);
    try {
      await registrarVenta(
        uid,
        targetVendedorId,
        lines.map((l) => ({
          productoId: l.productoId,
          cantidad: l.cantidad,
          comisionUnitaria,
        }))
      );
      setConfirmNewSaleOpen(false);
      setModalOpen(false);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'No se pudo registrar la venta.'));
      setConfirmNewSaleOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleAnular = async (venta: Venta) => {
    if (!isPrivileged || anulando) return;
    if (!isOnline) {
      setAnularError('Necesitas conexión a internet para anular la venta y devolver el stock.');
      return;
    }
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

  return (
    <div className="space-y-6">
      {!isPrivileged && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 space-y-1 shadow-xs">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Mis Ventas Completadas
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {vendedorSummary.count}
            </div>
          </div>
          <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 space-y-1 shadow-xs">
            <div className="text-xs text-slate-500 dark:text-slate-400">Monto Total Vendido</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(vendedorSummary.totalVendido)}
            </div>
          </div>
          <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 space-y-1 shadow-xs">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Mis Comisiones Ganadas
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatCurrency(vendedorSummary.totalComision)}
            </div>
          </div>
        </div>
      )}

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

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-2xl w-fit">
          {(['todas', 'completada', 'anulada'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilterEstado(status)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterEstado === status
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

        <button
          type="button"
          onClick={openNewSale}
          disabled={(isPrivileged && activeVendedores.length === 0) || activeProductos.length === 0}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Registrar Venta</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl divide-y divide-slate-200 dark:divide-slate-800">
          {[1, 2, 3].map((n) => (
            <div key={n} className="p-4 flex items-center justify-between animate-pulse">
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/4" />
              <div className="h-4 bg-slate-100 dark:bg-slate-800/70 rounded w-1/5" />
            </div>
          ))}
        </div>
      ) : filteredVentas.length === 0 ? (
        <div className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-3">
          <Receipt className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Sin ventas registradas
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {isPrivileged
                ? 'Registra una venta para descontar stock en Firestore y calcular comisiones y ganancia neta.'
                : 'Aún no tienes ventas registradas. Usa el catálogo o el botón superior para registrar tu primera venta.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#101620] text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-4">Venta &amp; Fecha</th>
                    {isPrivileged && <th className="py-3.5 px-4">Vendedor</th>}
                    <th className="py-3.5 px-4 text-right">Ítems</th>
                    <th className="py-3.5 px-4 text-right">Total Venta</th>
                    <th className="py-3.5 px-4 text-right">Comisión</th>
                    {isPrivileged && <th className="py-3.5 px-4 text-right">Ganancia Neta</th>}
                    <th className="py-3.5 px-4">Estado</th>
                    {isPrivileged && <th className="py-3.5 px-4 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 text-sm">
                  {visibleVentas.map((v) => {
                    const isExpanded = expandedId === v.id;
                    const vend = vendedorMap[v.vendedorId];
                    const colSpanCount = isPrivileged ? 8 : 5;
                    return (
                      <Fragment key={v.id}>
                        <tr className="perf-row-item hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : v.id)}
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
                          {isPrivileged && (
                            <td className="py-3 px-4 text-slate-800 dark:text-slate-200">
                              {vend ? vend.nombre : v.vendedorId}
                            </td>
                          )}
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {v.items.reduce((acc, it) => acc + it.cantidad, 0)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                            {formatCurrency(v.totalVenta)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                            {formatCurrency(v.totalComision)}
                          </td>
                          {isPrivileged && (
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(v.totalGananciaNeta)}
                            </td>
                          )}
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
                            {v.anulada && v.fechaAnulacion && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {formatFecha(v.fechaAnulacion)}
                              </div>
                            )}
                          </td>
                          {isPrivileged && (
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
                          )}
                        </tr>
                        {isExpanded && (
                          <tr className="bg-slate-50/70 dark:bg-[#101620]">
                            <td colSpan={colSpanCount} className="px-6 sm:px-8 py-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                                  Desglose de ítems de la venta
                                </div>
                                {v.anulada && (
                                  <div className="text-xs text-red-700 dark:text-red-400 font-medium">
                                    Anulada
                                    {v.fechaAnulacion ? ` el ${formatFecha(v.fechaAnulacion)}` : ''} ·
                                    Stock devuelto
                                  </div>
                                )}
                              </div>
                              <table className="w-full text-xs border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                                    <th className="py-1.5 text-left">Producto</th>
                                    <th className="py-1.5 text-right">Cant.</th>
                                    <th className="py-1.5 text-right">P. Unitario</th>
                                    {isPrivileged && <th className="py-1.5 text-right">C. Unitario</th>}
                                    <th className="py-1.5 text-right">Comisión</th>
                                    {isPrivileged && (
                                      <th className="py-1.5 text-right">Ganancia Neta</th>
                                    )}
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
                                      {isPrivileged && (
                                        <td className="py-1.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                          {formatCurrency(item.costoUnitario)}
                                        </td>
                                      )}
                                      <td className="py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                        {formatCurrency(item.comision)}
                                      </td>
                                      {isPrivileged && (
                                        <td className="py-1.5 text-right font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                                          {formatCurrency(item.gananciaNeta)}
                                        </td>
                                      )}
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
          </div>

          {filteredVentas.length > visibleCount && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="min-h-[44px] px-5 py-2.5 text-xs font-semibold bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl transition-colors cursor-pointer"
              >
                Cargar más ventas ({filteredVentas.length - visibleCount} restantes)
              </button>
            </div>
          )}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 dark:bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161D28] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-4">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Registrar Nueva Venta
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRequestSubmitSale} className="space-y-5">
              {error && (
                <div className="p-3.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl">
                  {error}
                </div>
              )}

              {isPrivileged && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Vendedor *
                  </label>
                  <select
                    value={selectedVendedorId}
                    onChange={(e) => setSelectedVendedorId(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-[#101620] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    {activeVendedores.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nombre} — Comisión fija: {formatCurrency(v.comisionFija)} / ud.
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Ítems de la Venta
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (!activeProductos[0]) return;
                      setLines((prev) => [
                        ...prev,
                        { productoId: activeProductos[0].id, cantidad: 1 },
                      ]);
                    }}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 underline hover:text-blue-900 cursor-pointer"
                  >
                    + Agregar producto
                  </button>
                </div>

                <div className="space-y-2">
                  {calculatedTotals.previewLines.map((line, index) => (
                    <div
                      key={index}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-3 bg-slate-50 dark:bg-[#101620] border border-slate-200 dark:border-slate-800 rounded-2xl"
                    >
                      <div className="sm:col-span-6">
                        <select
                          value={line.productoId}
                          onChange={(e) => {
                            const updated = [...lines];
                            updated[index] = { ...updated[index], productoId: e.target.value };
                            setLines(updated);
                          }}
                          className="w-full min-h-[38px] px-2.5 py-1.5 text-sm border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-[#161D28] text-slate-900 dark:text-slate-100"
                        >
                          {activeProductos.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nombre} ({formatCurrency(p.precioVenta)} ·{' '}
                              {p.stock <= 5 ? `Stock bajo: ${p.stock}` : `Stock: ${p.stock}`})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, line.maxStock)}
                          value={line.cantidad}
                          onChange={(e) => {
                            const val = Math.max(1, parseInt(e.target.value, 10) || 1);
                            const updated = [...lines];
                            updated[index] = { ...updated[index], cantidad: val };
                            setLines(updated);
                          }}
                          className="w-full min-h-[38px] px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-[#161D28] text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="sm:col-span-3 text-right font-mono tabular-nums text-xs">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {formatCurrency(line.subtotal)}
                        </div>
                        {isPrivileged ? (
                          <div className="text-emerald-700 dark:text-emerald-400">
                            Neto: {formatCurrency(line.gananciaNeta)}
                          </div>
                        ) : (
                          <div className="text-emerald-700 dark:text-emerald-400">
                            Comisión: {formatCurrency(line.comision)}
                          </div>
                        )}
                      </div>
                      <div className="sm:col-span-1 text-right">
                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setLines(lines.filter((_, i) => i !== index))}
                            className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-200/80 dark:border-slate-800 pt-4 grid grid-cols-2 sm:grid-cols-3 gap-4 text-right">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Total Venta</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCurrency(calculatedTotals.totalVenta)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Total Comisión</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatCurrency(calculatedTotals.totalComision)}
                  </div>
                </div>
                {isPrivileged && (
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Ganancia Neta</div>
                    <div className="text-base font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(calculatedTotals.totalGananciaNeta)}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 py-2 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Procesando...' : 'Revisar y Confirmar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmación antes de registrar venta */}
      <ConfirmDialog
        open={confirmNewSaleOpen}
        title="Confirmar registro de venta"
        description="Se ejecutará una transacción atómica en Firestore para descontar stock, calcular comisión y registrar el folio."
        confirmLabel="Confirmar Venta"
        cancelLabel="Seguir editando"
        busy={saving}
        onCancel={() => setConfirmNewSaleOpen(false)}
        onConfirm={() => void handleConfirmSale()}
      >
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span>Vendedor</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {selectedVendedor?.nombre || 'Vendedor actual'}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span>Comisión total</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(calculatedTotals.totalComision)}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm font-bold text-slate-900 dark:text-slate-100 pt-1 border-t border-slate-200 dark:border-slate-700">
            <span>Total Venta</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(calculatedTotals.totalVenta)}
            </span>
          </div>
        </div>
      </ConfirmDialog>

      {/* Confirmación antes de anular venta */}
      {ventaToAnular && isPrivileged && (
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
                Esta acción ejecutará una transacción atómica en Firestore que marcará la venta
                como <span className="font-semibold text-slate-900 dark:text-slate-100">anulada</span>,
                registrará la fecha de anulación y devolverá automáticamente al inventario las
                siguientes unidades:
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
