import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ClipboardList,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Package,
  Pencil,
  Plus,
  ShoppingBag,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Encargo,
  KazitaRole,
  KazitaStoreConfig,
  KazitaTab,
  Producto,
  Vendedor,
  Venta,
} from '../types';
import { formatMoney } from '../utils/currency';
import { ProductThumb } from './ProductThumb';

interface KazitaResumenViewProps {
  role: KazitaRole;
  config: KazitaStoreConfig;
  productos: Producto[];
  vendedores: Vendedor[];
  ventas: Venta[];
  encargos: Encargo[];
  activeVendedor: Vendedor | null;
  sellerPrivacyUnlocked: boolean;
  onRequestSellerPin: () => void;
  onLockSellerPrivacy: () => void;
  onUpdateStoreName: (newName: string) => void;
  onNavigate: (tab: KazitaTab) => void;
  onOpenNewProduct: () => void;
}

export function KazitaResumenView({
  role,
  config,
  productos,
  vendedores,
  ventas,
  encargos,
  activeVendedor,
  sellerPrivacyUnlocked,
  onRequestSellerPin,
  onLockSellerPrivacy,
  onUpdateStoreName,
  onNavigate,
  onOpenNewProduct,
}: KazitaResumenViewProps) {
  const isAdmin = role === 'admin';
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(config.nombreComercio);

  const metrics = useMemo(() => {
    const completadas = ventas.filter((v) => !v.anulada && v.estado === 'completada');
    const ventasDelDia = completadas.reduce((acc, v) => acc + v.totalVenta, 0);
    const totalComisionesDia = completadas.reduce((acc, v) => acc + v.totalComision, 0);

    const sellerCompletadas = activeVendedor
      ? completadas.filter((v) => v.vendedorId === activeVendedor.id)
      : completadas;
    const sellerVendido = sellerCompletadas.reduce((acc, v) => acc + v.totalVenta, 0);
    const sellerGanancia = sellerCompletadas.reduce((acc, v) => acc + v.totalComision, 0);

    const stockValoradoVenta = productos.reduce(
      (acc, p) => acc + p.precioVenta * p.stock,
      0
    );
    const stockValoradoCosto = productos.reduce(
      (acc, p) => acc + p.costoCompra * p.stock,
      0
    );
    const totalUnidades = productos.reduce((acc, p) => acc + p.stock, 0);

    // Señas activas en caja: NO se mezclan con ventas completadas/entregadas
    const encargosActivos = encargos.filter(
      (e) => e.estado !== 'completado' && e.estado !== 'cancelado'
    );
    const senasRecibidasCaja = encargosActivos.reduce((acc, e) => acc + e.montoSena, 0);
    const senasConMonto = encargosActivos.filter((e) => e.montoSena > 0).length;

    const alertasStock = productos.filter((p) => p.activo && p.stock <= p.stockMinimo);
    const agotadosCount = alertasStock.filter((p) => p.stock === 0).length;

    return {
      ventasDelDia,
      ventasCount: completadas.length,
      totalComisionesDia,
      sellerVendido,
      sellerGanancia,
      sellerVentasCount: sellerCompletadas.length,
      stockValoradoVenta,
      stockValoradoCosto,
      totalUnidades,
      senasRecibidasCaja,
      encargosActivosCount: encargosActivos.length,
      senasConMonto,
      alertasStock,
      agotadosCount,
    };
  }, [productos, ventas, encargos, activeVendedor]);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftName.trim()) {
      onUpdateStoreName(draftName.trim());
    }
    setEditingName(false);
  };

  return (
    <div className="space-y-6">
      {/* Store Identity Banner in Deep Emerald (#064E3B) */}
      <section className="bg-[#064E3B] dark:bg-[#053D2E] text-white rounded-3xl p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs font-medium text-emerald-200/90 flex items-center gap-2">
              <span>Mi Resumen de Hoy</span>
              <span aria-hidden="true">·</span>
              <span>
                {isAdmin
                  ? 'Vista Dueño / Administrador'
                  : `Vendedor: ${activeVendedor?.nombre || 'Equipo'}`}
              </span>
            </div>

            {editingName ? (
              <form onSubmit={handleSaveName} className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  autoFocus
                  maxLength={60}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="min-h-[40px] px-3.5 py-1.5 text-base font-bold rounded-xl bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  placeholder="Nombre del comercio"
                />
                <button
                  type="submit"
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Guardar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(config.nombreComercio);
                    setEditingName(false);
                  }}
                  className="min-h-[40px] px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-xl cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white truncate">
                  {config.nombreComercio}
                </h1>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(config.nombreComercio);
                      setEditingName(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white/12 hover:bg-white/20 text-emerald-100 rounded-xl transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Editar nombre</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!isAdmin && (
              <button
                type="button"
                onClick={sellerPrivacyUnlocked ? onLockSellerPrivacy : onRequestSellerPin}
                className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-2xl transition-colors cursor-pointer ${
                  sellerPrivacyUnlocked
                    ? 'bg-emerald-800/90 hover:bg-emerald-700 text-emerald-100 border border-emerald-500/40'
                    : 'bg-white/15 hover:bg-white/25 text-white border border-white/20'
                }`}
              >
                {sellerPrivacyUnlocked ? (
                  <>
                    <EyeOff className="w-4 h-4" />
                    <span>Ocultar ganancias</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4 text-[#F97316]" />
                    <span>Ver Mi Ganancia (PIN)</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('nueva_venta')}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl shadow-sm transition-colors whitespace-nowrap cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Nueva Venta</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4 Key Metric Cards in $ */}
      {isAdmin ? (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-[#064E3B] dark:bg-[#0B2D23] text-white rounded-3xl p-5 space-y-2 border border-[#064E3B] dark:border-emerald-900">
            <div className="flex items-center justify-between text-xs font-medium text-emerald-200">
              <span>Stock Valorado (Venta)</span>
              <Package className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-white">
              {formatMoney(metrics.stockValoradoVenta)}
            </div>
            <div className="text-xs text-emerald-200/90 font-mono tabular-nums">
              Costo: {formatMoney(metrics.stockValoradoCosto)} · {metrics.totalUnidades} uds.
            </div>
          </div>

          <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-[#475569] dark:text-slate-400">
              <span>Ventas del Día</span>
              <ShoppingBag className="w-4 h-4 text-[#F97316]" />
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#F97316]">
              {formatMoney(metrics.ventasDelDia)}
            </div>
            <div className="text-xs text-[#475569] dark:text-slate-400 font-mono tabular-nums">
              {metrics.ventasCount} ventas · Comisiones: {formatMoney(metrics.totalComisionesDia)}
            </div>
          </div>

          <div
            onClick={() => onNavigate('encargos')}
            className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-2 cursor-pointer hover:border-[#064E3B]/40 transition-colors"
          >
            <div className="flex items-center justify-between text-xs font-medium text-[#475569] dark:text-slate-400">
              <span>Señas Recibidas (Caja)</span>
              <Wallet className="w-4 h-4 text-[#064E3B] dark:text-emerald-400" />
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatMoney(metrics.senasRecibidasCaja)}
            </div>
            <div className="text-xs text-[#475569] dark:text-slate-400">
              {metrics.senasConMonto} encargos señados · Separado de ventas
            </div>
          </div>

          <div
            onClick={() => onNavigate('productos')}
            className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-2 cursor-pointer hover:border-amber-400 transition-colors"
          >
            <div className="flex items-center justify-between text-xs font-medium text-[#475569] dark:text-slate-400">
              <span>Alertas de Stock</span>
              <AlertTriangle
                className={`w-4 h-4 ${
                  metrics.alertasStock.length > 0 ? 'text-amber-600' : 'text-emerald-600'
                }`}
              />
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {metrics.alertasStock.length}
            </div>
            <div className="text-xs text-[#475569] dark:text-slate-400">
              {metrics.agotadosCount} agotados · {metrics.alertasStock.length - metrics.agotadosCount} en stock mínimo
            </div>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-[#475569] dark:text-slate-400">
              <span>$ Mi Ganancia Hoy</span>
              <button
                type="button"
                onClick={sellerPrivacyUnlocked ? onLockSellerPrivacy : onRequestSellerPin}
                aria-label={sellerPrivacyUnlocked ? 'Ocultar ganancia' : 'Desbloquear con PIN'}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-emerald-950 text-[#064E3B] dark:text-emerald-300 hover:bg-slate-200 cursor-pointer"
              >
                {sellerPrivacyUnlocked ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#F97316]">
              {sellerPrivacyUnlocked ? formatMoney(metrics.sellerGanancia) : '$ ••••'}
            </div>
            <div className="text-xs text-[#475569] dark:text-slate-400 flex items-center gap-1.5">
              {sellerPrivacyUnlocked ? (
                <span>Ganancia fija acumulada hoy</span>
              ) : (
                <>
                  <Lock className="w-3 h-3" />
                  <span>Modo Mostrador · Toca el ojo + PIN</span>
                </>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-[#475569] dark:text-slate-400">
              <span>$ Total Vendido</span>
              <button
                type="button"
                onClick={sellerPrivacyUnlocked ? onLockSellerPrivacy : onRequestSellerPin}
                aria-label={sellerPrivacyUnlocked ? 'Ocultar total vendido' : 'Desbloquear con PIN'}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-emerald-950 text-[#064E3B] dark:text-emerald-300 hover:bg-slate-200 cursor-pointer"
              >
                {sellerPrivacyUnlocked ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {sellerPrivacyUnlocked ? formatMoney(metrics.sellerVendido) : '$ ••••'}
            </div>
            <div className="text-xs text-[#475569] dark:text-slate-400 font-mono tabular-nums">
              {sellerPrivacyUnlocked
                ? `${metrics.sellerVentasCount} ventas para ${config.nombreComercio}`
                : 'Protegido en mostrador'}
            </div>
          </div>

          <div
            onClick={() => onNavigate('encargos')}
            className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-2 cursor-pointer hover:border-[#064E3B]/40 transition-colors"
          >
            <div className="flex items-center justify-between text-xs font-medium text-[#475569] dark:text-slate-400">
              <span>Señas en Caja</span>
              <Wallet className="w-4 h-4 text-[#064E3B] dark:text-emerald-400" />
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatMoney(metrics.senasRecibidasCaja)}
            </div>
            <div className="text-xs text-[#475569] dark:text-slate-400">
              {metrics.encargosActivosCount} encargos en seguimiento
            </div>
          </div>

          <div
            onClick={() => onNavigate('productos')}
            className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-2 cursor-pointer hover:border-amber-400 transition-colors"
          >
            <div className="flex items-center justify-between text-xs font-medium text-[#475569] dark:text-slate-400">
              <span>Alertas de Stock</span>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {metrics.alertasStock.length}
            </div>
            <div className="text-xs text-[#475569] dark:text-slate-400">
              {metrics.agotadosCount} agotados (disponibles por encargo)
            </div>
          </div>
        </section>
      )}

      {/* Accesos Rápidos */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Accesos rápidos
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('nueva_venta')}
            className="min-h-[56px] p-4 rounded-2xl bg-[#F97316] hover:bg-[#EA580C] text-white text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <div>
              <div className="text-sm font-bold">Nueva Venta</div>
              <div className="text-[11px] text-orange-100">Cobro y descuento</div>
            </div>
            <ShoppingBag className="w-5 h-5 shrink-0" />
          </button>

          {isAdmin ? (
            <button
              type="button"
              onClick={onOpenNewProduct}
              className="min-h-[56px] p-4 rounded-2xl bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 hover:border-[#064E3B] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Añadir Producto
                </div>
                <div className="text-[11px] text-[#475569] dark:text-slate-400">
                  Precio y ganancia fija
                </div>
              </div>
              <Plus className="w-5 h-5 text-[#064E3B] dark:text-emerald-400 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('productos')}
              className="min-h-[56px] p-4 rounded-2xl bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 hover:border-[#064E3B] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Stock y Precios
                </div>
                <div className="text-[11px] text-[#475569] dark:text-slate-400">
                  Consulta en vivo
                </div>
              </div>
              <Package className="w-5 h-5 text-[#064E3B] dark:text-emerald-400 shrink-0" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('encargos')}
            className="min-h-[56px] p-4 rounded-2xl bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 hover:border-[#064E3B] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Encargos ({metrics.encargosActivosCount})
              </div>
              <div className="text-[11px] text-[#475569] dark:text-slate-400">
                Señas y entregas
              </div>
            </div>
            <ClipboardList className="w-5 h-5 text-[#064E3B] dark:text-emerald-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('catalogo')}
            className="min-h-[56px] p-4 rounded-2xl bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 hover:border-[#064E3B] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Catálogo en Vivo
              </div>
              <div className="text-[11px] text-[#475569] dark:text-slate-400">
                Vista del cliente
              </div>
            </div>
            <Globe className="w-5 h-5 text-[#064E3B] dark:text-emerald-400 shrink-0" />
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('vendedores')}
              className="min-h-[56px] p-4 rounded-2xl bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 hover:border-[#064E3B] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Ver Vendedores
                </div>
                <div className="text-[11px] text-[#475569] dark:text-slate-400">
                  {vendedores.filter((v) => v.activo).length} en equipo
                </div>
              </div>
              <Users className="w-5 h-5 text-[#064E3B] dark:text-emerald-400 shrink-0" />
            </button>
          )}
        </div>
      </section>

      {/* Two-Column Operational Pulse: Stock Alerts + Recent Sales */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-emerald-900/60 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Semáforo de Stock · Reposición
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('productos')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#064E3B] dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <span>Gestionar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {metrics.alertasStock.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#475569] dark:text-slate-400">
              Todo el inventario supera su stock mínimo de alerta.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-emerald-900/50">
              {metrics.alertasStock.map((p) => {
                const isAgotado = p.stock === 0;
                return (
                  <div
                    key={p.id}
                    className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-emerald-950/30 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl overflow-hidden border border-slate-200 dark:border-emerald-900/60 shrink-0">
                        <ProductThumb src={p.fotos[0]} alt={p.nombre} categoria={p.categoria} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {p.nombre}
                        </div>
                        <div className="text-xs text-[#475569] dark:text-slate-400 flex items-center gap-2">
                          <span
                            className={`font-semibold ${
                              isAgotado
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {isAgotado ? 'Agotado (0 uds.)' : `Stock bajo (${p.stock} uds.)`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Mín. {p.stockMinimo}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono tabular-nums text-[#F97316]">
                        {formatMoney(p.precioVenta)}
                      </div>
                      {isAgotado && (
                        <button
                          type="button"
                          onClick={() => onNavigate('encargos')}
                          className="text-xs font-semibold text-[#064E3B] dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Ver encargos
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-emerald-900/60 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Actividad Reciente de Ventas
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('nueva_venta')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#F97316] hover:underline cursor-pointer"
            >
              <span>Registrar venta</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {ventas.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#475569] dark:text-slate-400">
              Aún no se registraron ventas hoy.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-emerald-900/50">
              {ventas.slice(0, 5).map((v) => (
                <div
                  key={v.id}
                  className="p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {v.items.map((i) => `${i.cantidad}x ${i.nombre}`).join(' · ')}
                    </div>
                    <div className="text-xs text-[#475569] dark:text-slate-400 flex items-center gap-2">
                      <span>{v.vendedorNombre || v.vendedorId}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          v.anulada
                            ? 'text-red-600 dark:text-red-400 font-medium'
                            : 'text-emerald-700 dark:text-emerald-400 font-medium'
                        }
                      >
                        {v.anulada ? 'Anulada' : 'Completada'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm font-bold font-mono tabular-nums ${
                        v.anulada
                          ? 'line-through text-slate-400'
                          : 'text-[#F97316]'
                      }`}
                    >
                      {formatMoney(v.totalVenta)}
                    </div>
                    {(isAdmin || sellerPrivacyUnlocked) && !v.anulada && (
                      <div className="text-xs font-mono tabular-nums text-[#064E3B] dark:text-emerald-400">
                        +{formatMoney(v.totalComision)} vendedor
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
