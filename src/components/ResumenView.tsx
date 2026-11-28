import { useMemo, useState } from 'react';
import { Database, ArrowRight } from 'lucide-react';
import type { ActiveTab, Producto, UserRole, Vendedor, Venta } from '../types';
import { seedSampleData } from '../services/firestoreService';
import { getFriendlyErrorMessage } from '../utils/errorMessages';

interface ResumenViewProps {
  uid: string;
  rol: UserRole;
  productos: Producto[];
  vendedores: Vendedor[];
  ventas: Venta[];
  loading: boolean;
  onNavigate: (tab: ActiveTab) => void;
}

function formatCurrency(val: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(val);
}

export function ResumenView({
  uid,
  rol,
  productos,
  vendedores,
  ventas,
  loading,
  onNavigate,
}: ResumenViewProps) {
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const completadas = ventas.filter((v) => !v.anulada && v.estado === 'completada');
    const totalIngresos = completadas.reduce((acc, v) => acc + v.totalVenta, 0);
    const totalComisiones = completadas.reduce((acc, v) => acc + v.totalComision, 0);
    const totalGananciaNeta = completadas.reduce((acc, v) => acc + v.totalGananciaNeta, 0);
    const productosActivos = productos.filter((p) => p.activo).length;
    const stockTotal = productos.reduce((acc, p) => acc + p.stock, 0);
    const valorInventarioCosto = productos.reduce((acc, p) => acc + p.costoCompra * p.stock, 0);
    const vendedoresActivos = vendedores.filter((v) => v.activo).length;

    return {
      ventasCount: completadas.length,
      totalIngresos,
      totalComisiones,
      totalGananciaNeta,
      productosActivos,
      stockTotal,
      valorInventarioCosto,
      vendedoresActivos,
    };
  }, [productos, vendedores, ventas]);

  const vendedorMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const v of vendedores) m[v.id] = v.nombre;
    return m;
  }, [vendedores]);

  const reportePorVendedor = useMemo(() => {
    const map: Record<
      string,
      { id: string; nombre: string; ventas: number; total: number; comision: number; neto: number }
    > = {};
    for (const v of ventas) {
      if (v.anulada || v.estado === 'anulada') continue;
      if (!map[v.vendedorId]) {
        map[v.vendedorId] = {
          id: v.vendedorId,
          nombre: vendedorMap[v.vendedorId] || v.vendedorId,
          ventas: 0,
          total: 0,
          comision: 0,
          neto: 0,
        };
      }
      map[v.vendedorId].ventas += 1;
      map[v.vendedorId].total += v.totalVenta;
      map[v.vendedorId].comision += v.totalComision;
      map[v.vendedorId].neto += v.totalGananciaNeta;
    }
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [ventas, vendedorMap]);

  const handleSeed = async () => {
    setSeeding(true);
    setSeedError(null);
    try {
      await seedSampleData(uid);
    } catch (err) {
      setSeedError(getFriendlyErrorMessage(err, 'Error al inicializar colecciones.'));
    } finally {
      setSeeding(false);
    }
  };

  const isEmptyDatabase =
    !loading && productos.length === 0 && vendedores.length === 0 && ventas.length === 0;

  return (
    <div className="space-y-6">
      {isEmptyDatabase && (
        <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Inicializar colecciones en Cloud Firestore
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Tu base de datos aún no tiene registros. Crea los primeros documentos en{' '}
              <span className="font-mono text-slate-800 dark:text-slate-200">productos</span>,{' '}
              <span className="font-mono text-slate-800 dark:text-slate-200">vendedores</span> y{' '}
              <span className="font-mono text-slate-800 dark:text-slate-200">ventas</span> con un
              clic para probar la app al instante.
            </p>
            {seedError && (
              <p className="text-xs text-red-600 dark:text-red-400 pt-1">{seedError}</p>
            )}
          </div>
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Database className="w-4 h-4" />
            <span>{seeding ? 'Creando colecciones...' : 'Inicializar Colecciones'}</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3 animate-pulse"
            >
              <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-1/2" />
              <div className="h-7 bg-slate-200 dark:bg-slate-800 rounded w-2/3" />
              <div className="h-3 bg-slate-100 dark:bg-slate-800/70 rounded w-3/4" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 space-y-2 shadow-xs">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Ventas Completadas
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(metrics.totalIngresos)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {metrics.ventasCount} operaciones registradas
            </div>
          </div>

          <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 space-y-2 shadow-xs">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Ganancia Neta
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatCurrency(metrics.totalGananciaNeta)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Después de costos y comisiones
            </div>
          </div>

          <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 space-y-2 shadow-xs">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Comisiones Generadas
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(metrics.totalComisiones)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {metrics.vendedoresActivos} vendedores activos
            </div>
          </div>

          <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 space-y-2 shadow-xs">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Inventario (Costo Real)
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(metrics.valorInventarioCosto)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {metrics.stockTotal} uds. · {metrics.productosActivos} activos
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Últimas Ventas
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('ventas')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <span>Ver todas</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {ventas.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No hay ventas registradas todavía.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#101620] text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">ID</th>
                    <th className="py-2.5 px-4">Vendedor</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-4 text-right">Ganancia Neta</th>
                    <th className="py-2.5 px-4">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                  {ventas.slice(0, 6).map((v) => (
                    <tr
                      key={v.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                        {v.id}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">
                        {vendedorMap[v.vendedorId] || v.vendedorId}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(v.totalVenta)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(v.totalGananciaNeta)}
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        <span
                          className={
                            v.anulada
                              ? 'text-red-700 dark:text-red-400 font-medium'
                              : 'text-emerald-700 dark:text-emerald-400 font-medium'
                          }
                        >
                          {v.estado === 'anulada' ? 'Anulada' : 'Completada'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Reporte por Vendedor
            </h3>
            {rol === 'super_usuario' && (
              <button
                type="button"
                onClick={() => onNavigate('usuarios')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Gestión de Usuarios
              </button>
            )}
          </div>

          {reportePorVendedor.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Sin ventas completadas para generar reporte.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#101620] text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Vendedor</th>
                    <th className="py-2.5 px-4 text-right">Ventas</th>
                    <th className="py-2.5 px-4 text-right">Comisión</th>
                    <th className="py-2.5 px-4 text-right">Ganancia Neta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                  {reportePorVendedor.map((r) => (
                    <tr
                      key={r.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {r.nombre}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatCurrency(r.total)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {formatCurrency(r.comision)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                        {formatCurrency(r.neto)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
