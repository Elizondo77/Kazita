import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  Lock,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type { KazitaRole, Producto, Vendedor, Venta } from '../types';
import { formatMoney } from '../utils/currency';
import { ProductThumb } from './ProductThumb';
import { ConfirmDialog } from './ConfirmDialog';

interface KazitaNuevaVentaViewProps {
  role: KazitaRole;
  productos: Producto[];
  vendedores: Vendedor[];
  ventas: Venta[];
  activeVendedor: Vendedor | null;
  sellerPrivacyUnlocked: boolean;
  onRequestSellerPin: () => void;
  onLockSellerPrivacy: () => void;
  onRegistrarVenta: (params: {
    vendedorId: string;
    items: { productoId: string; cantidad: number }[];
  }) => Venta;
  onAnularVenta: (ventaId: string) => void;
  onGoToEncargosWithProduct: (productoId: string) => void;
}

interface CartLine {
  productoId: string;
  cantidad: number;
}

function formatTime(ms?: number): string {
  if (!ms) return 'Recién';
  return new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function KazitaNuevaVentaView({
  role,
  productos,
  vendedores,
  ventas,
  activeVendedor,
  sellerPrivacyUnlocked,
  onRequestSellerPin,
  onLockSellerPrivacy,
  onRegistrarVenta,
  onAnularVenta,
  onGoToEncargosWithProduct,
}: KazitaNuevaVentaViewProps) {
  const isAdmin = role === 'admin';
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedVendedorId, setSelectedVendedorId] = useState(
    activeVendedor?.id || vendedores[0]?.id || ''
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [ventaToAnular, setVentaToAnular] = useState<Venta | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const effectiveVendedorId = isAdmin
    ? selectedVendedorId || vendedores[0]?.id || ''
    : activeVendedor?.id || vendedores[0]?.id || '';

  const productoMap = useMemo(() => {
    const map = new Map<string, Producto>();
    for (const p of productos) map.set(p.id, p);
    return map;
  }, [productos]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return productos.filter((p) => {
      if (!p.activo) return false;
      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        p.categoria.toLowerCase().includes(q)
      );
    });
  }, [productos, search]);

  const qtyByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) map.set(line.productoId, line.cantidad);
    return map;
  }, [cart]);

  const cartTotals = useMemo(() => {
    let totalVenta = 0;
    let totalComision = 0;
    let totalUnidades = 0;

    const lines = cart
      .map((line) => {
        const prod = productoMap.get(line.productoId);
        if (!prod) return null;
        const subtotal = prod.precioVenta * line.cantidad;
        const gananciaVendedor = prod.gananciaVendedorFija * line.cantidad;
        totalVenta += subtotal;
        totalComision += gananciaVendedor;
        totalUnidades += line.cantidad;
        return {
          ...line,
          prod,
          subtotal,
          gananciaVendedor,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return { lines, totalVenta, totalComision, totalUnidades };
  }, [cart, productoMap]);

  const addToCart = (prod: Producto) => {
    setFeedback(null);
    if (prod.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((l) => l.productoId === prod.id);
      if (existing) {
        if (existing.cantidad >= prod.stock) return prev;
        return prev.map((l) =>
          l.productoId === prod.id ? { ...l, cantidad: l.cantidad + 1 } : l
        );
      }
      return [...prev, { productoId: prod.id, cantidad: 1 }];
    });
  };

  const updateCartQty = (productoId: string, nextQty: number) => {
    const prod = productoMap.get(productoId);
    const max = prod?.stock ?? 0;
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((l) => l.productoId !== productoId));
      return;
    }
    setCart((prev) =>
      prev.map((l) =>
        l.productoId === productoId
          ? { ...l, cantidad: Math.min(max, nextQty) }
          : l
      )
    );
  };

  const handleConfirmSale = () => {
    try {
      const created = onRegistrarVenta({
        vendedorId: effectiveVendedorId,
        items: cart,
      });
      setCart([]);
      setConfirmOpen(false);
      setFeedback({
        type: 'ok',
        text: `Venta registrada por ${formatMoney(created.totalVenta)}. El stock se descontó automáticamente.`,
      });
    } catch (err) {
      setConfirmOpen(false);
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo completar la venta.',
      });
    }
  };

  const visibleVentas = useMemo(() => {
    if (isAdmin) return ventas;
    if (!activeVendedor) return ventas;
    return ventas.filter((v) => v.vendedorId === activeVendedor.id);
  }, [ventas, isAdmin, activeVendedor]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Nueva Venta
          </h1>
          <p className="text-xs text-[#475569] dark:text-slate-400">
            Selecciona productos, ajusta cantidades y confirma para descontar stock y sumar ganancias al instante.
          </p>
        </div>

        {!isAdmin && (
          <button
            type="button"
            onClick={sellerPrivacyUnlocked ? onLockSellerPrivacy : onRequestSellerPin}
            className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-2xl border transition-colors cursor-pointer shrink-0 ${
              sellerPrivacyUnlocked
                ? 'bg-[#064E3B] text-white border-[#064E3B]'
                : 'bg-white dark:bg-[#0E1E19] text-slate-800 dark:text-slate-200 border-slate-300 dark:border-emerald-900'
            }`}
          >
            {sellerPrivacyUnlocked ? (
              <>
                <EyeOff className="w-4 h-4" />
                <span>Ocultar ganancia fija</span>
              </>
            ) : (
              <>
                <Eye className="w-4 h-4 text-[#F97316]" />
                <span>Ver mi ganancia (PIN)</span>
              </>
            )}
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs sm:text-sm flex items-center gap-2.5 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Split POS Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Product Picker */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto para vender..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/30"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredProducts.map((p) => {
              const inCartQty = qtyByProductId.get(p.id) || 0;
              const outOfStock = p.stock <= 0;
              const lowStock = p.stock > 0 && p.stock <= p.stockMinimo;

              return (
                <div
                  key={p.id}
                  className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-2xl p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-14 h-14 rounded-xl overflow-hidden border border-slate-200 dark:border-emerald-900/60 shrink-0">
                      <ProductThumb src={p.fotos[0]} alt={p.nombre} categoria={p.categoria} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] text-[#475569] dark:text-slate-400">
                        {p.categoria}
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                        {p.nombre}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold tabular-nums text-[#F97316]">
                          {formatMoney(p.precioVenta)}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={`font-semibold ${
                            outOfStock
                              ? 'text-red-600 dark:text-red-400'
                              : lowStock
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {outOfStock ? 'Agotado' : `${p.stock} disp.`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {outOfStock ? (
                    <button
                      type="button"
                      onClick={() => onGoToEncargosWithProduct(p.id)}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 text-[#064E3B] dark:text-emerald-300 rounded-xl transition-colors cursor-pointer"
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>Sin stock · Cargar Encargo</span>
                    </button>
                  ) : inCartQty > 0 ? (
                    <div className="flex items-center justify-between bg-[#064E3B]/8 dark:bg-emerald-950/60 rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() => updateCartQty(p.id, inCartQty - 1)}
                        aria-label="Restar unidad"
                        className="w-10 h-9 rounded-lg bg-white dark:bg-[#0E1E19] flex items-center justify-center text-slate-800 dark:text-slate-100 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="font-mono font-bold text-sm tabular-nums text-[#064E3B] dark:text-emerald-200">
                        {inCartQty} en carrito
                      </span>
                      <button
                        type="button"
                        disabled={inCartQty >= p.stock}
                        onClick={() => updateCartQty(p.id, inCartQty + 1)}
                        aria-label="Sumar unidad"
                        className="w-10 h-9 rounded-lg bg-white dark:bg-[#0E1E19] flex items-center justify-center text-slate-800 dark:text-slate-100 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => addToCart(p)}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-xl transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Agregar a la venta</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Active Sale Cart & Summary */}
        <aside className="lg:col-span-5 bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-5 lg:sticky lg:top-20">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-emerald-900/60 pb-3.5">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#F97316]" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Detalle de Venta
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#475569] dark:text-slate-400">
              {cartTotals.totalUnidades} uds.
            </span>
          </div>

          {isAdmin ? (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Vendedor que realiza la venta
              </label>
              <select
                value={effectiveVendedorId}
                onChange={(e) => setSelectedVendedorId(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl text-slate-900 dark:text-slate-100"
              >
                {vendedores
                  .filter((v) => v.activo)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nombre}
                    </option>
                  ))}
              </select>
            </div>
          ) : (
            <div className="text-xs text-[#475569] dark:text-slate-400 flex items-center justify-between bg-slate-50 dark:bg-[#071310] px-3.5 py-2.5 rounded-xl">
              <span>Vendedor activo</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {activeVendedor?.nombre || 'Vendedor'}
              </span>
            </div>
          )}

          {cartTotals.lines.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 dark:border-emerald-900/60 rounded-2xl">
              <ShoppingBag className="w-7 h-7 text-slate-300 dark:text-emerald-800 mx-auto" />
              <p className="text-xs text-[#475569] dark:text-slate-400 px-4">
                Toca cualquier producto disponible para armar el ticket de venta.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-emerald-900/40 max-h-[280px] overflow-y-auto pr-1">
              {cartTotals.lines.map(({ prod, cantidad, subtotal, gananciaVendedor }) => (
                <div key={prod.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {prod.nombre}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#475569] dark:text-slate-400">
                      {cantidad} × {formatMoney(prod.precioVenta)}
                      {(isAdmin || sellerPrivacyUnlocked) && (
                        <span className="text-[#064E3B] dark:text-emerald-400 ml-2">
                          (+{formatMoney(gananciaVendedor)} gan.)
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold text-sm tabular-nums text-slate-900 dark:text-slate-100">
                      {formatMoney(subtotal)}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(prod.id, 0)}
                      aria-label={`Quitar ${prod.nombre}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#475569] dark:text-slate-400">
                Ganancia fija del vendedor
              </span>
              {isAdmin || sellerPrivacyUnlocked ? (
                <span className="font-mono font-bold tabular-nums text-[#064E3B] dark:text-emerald-400">
                  +{formatMoney(cartTotals.totalComision)}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onRequestSellerPin}
                  className="inline-flex items-center gap-1 font-mono text-xs text-[#475569] dark:text-slate-400 hover:text-[#064E3B] cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                  <span>$ ••••</span>
                  <Eye className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-emerald-900/60">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Total a Cobrar
              </span>
              <span className="text-2xl font-extrabold font-mono tabular-nums text-[#F97316]">
                {formatMoney(cartTotals.totalVenta)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={cartTotals.lines.length === 0}
            onClick={() => setConfirmOpen(true)}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-45 text-white rounded-2xl shadow-sm transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Confirmar Venta ({formatMoney(cartTotals.totalVenta)})</span>
          </button>
        </aside>
      </div>

      {/* Historial de Ventas */}
      <section className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-emerald-900/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#064E3B] dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isAdmin ? 'Historial de Ventas del Día' : 'Mis Ventas Registradas'}
            </h3>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#475569] dark:text-slate-400">
            {visibleVentas.length} operaciones
          </span>
        </div>

        {visibleVentas.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#475569] dark:text-slate-400">
            No hay ventas registradas todavía.
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-emerald-900/40">
            {visibleVentas.map((v) => (
              <div
                key={v.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {v.items.map((i) => `${i.cantidad}x ${i.nombre}`).join(' · ')}
                  </div>
                  <div className="text-xs text-[#475569] dark:text-slate-400 flex flex-wrap items-center gap-2">
                    <span>{formatTime(v.fechaMs)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{v.vendedorNombre || v.vendedorId}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        v.anulada
                          ? 'text-red-600 dark:text-red-400 font-semibold'
                          : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      }
                    >
                      {v.anulada ? 'Anulada (stock devuelto)' : 'Completada'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <div className="text-right">
                    <div
                      className={`text-base font-bold font-mono tabular-nums ${
                        v.anulada ? 'line-through text-slate-400' : 'text-[#F97316]'
                      }`}
                    >
                      {formatMoney(v.totalVenta)}
                    </div>
                    {!v.anulada && (
                      <div className="text-xs font-mono tabular-nums text-[#064E3B] dark:text-emerald-400">
                        {isAdmin || sellerPrivacyUnlocked
                          ? `+${formatMoney(v.totalComision)} vendedor`
                          : 'Ganancia: $ ••••'}
                      </div>
                    )}
                  </div>

                  {isAdmin && !v.anulada && (
                    <button
                      type="button"
                      onClick={() => setVentaToAnular(v)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 rounded-xl cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Anular</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirmar Venta"
        description={`Se cobrará ${formatMoney(cartTotals.totalVenta)} y se descontarán ${cartTotals.totalUnidades} unidades del stock en vivo.`}
        confirmLabel="Sí, registrar venta"
        cancelLabel="Seguir editando"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmSale}
      />

      <ConfirmDialog
        open={Boolean(ventaToAnular)}
        title="Anular venta y devolver stock"
        description={
          ventaToAnular
            ? `¿Deseas anular esta venta de ${formatMoney(ventaToAnular.totalVenta)}? El stock de todos sus productos volverá al inventario.`
            : ''
        }
        confirmLabel="Sí, anular venta"
        cancelLabel="Cancelar"
        variant="danger"
        onCancel={() => setVentaToAnular(null)}
        onConfirm={() => {
          if (ventaToAnular) {
            onAnularVenta(ventaToAnular.id);
            setVentaToAnular(null);
          }
        }}
      />
    </div>
  );
}
