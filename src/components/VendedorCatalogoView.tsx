import { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Package,
  Radio,
  Search,
  ShoppingCart,
  Trash2,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type { Producto, Vendedor } from '../types';
import { registrarVenta, type VentaResult } from '../services/firestoreService';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { getFriendlyErrorMessage } from '../utils/errorMessages';
import { ConfirmDialog } from './ConfirmDialog';
import {
  getStockStatus,
  LOW_STOCK_THRESHOLD,
  useStateFlow,
  type StateFlow,
  type StockFlowState,
  type StockLevel,
  type StockChangeDelta,
} from '../services/stockFlow';

interface VendedorCatalogoViewProps {
  uid: string;
  vendedorProfile?: Vendedor | null;
  stockFlow: StateFlow<StockFlowState>;
  onViewVentas: () => void;
}

interface CartEntry {
  productoId: string;
  cantidad: number;
}

type StockFilter = 'todos' | StockLevel;

const PAGE_SIZE = 24;

function formatCurrency(val: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(val);
}

function formatTime(ms: number | null): string {
  if (!ms) return 'Sincronizando...';
  return new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(ms));
}

interface ProductCatalogCardProps {
  producto: Producto;
  inCartQty: number;
  deltaInfo?: StockChangeDelta;
  hasRecentChange: boolean;
  onAddToCart: (p: Producto) => void;
  onUpdateQty: (productoId: string, delta: number) => void;
}

const ProductCatalogCard = memo(function ProductCatalogCard({
  producto: p,
  inCartQty,
  deltaInfo,
  hasRecentChange,
  onAddToCart,
  onUpdateQty,
}: ProductCatalogCardProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  const safeIdx = p.fotos.length > 0 ? Math.min(activeIdx, p.fotos.length - 1) : 0;
  const photo = p.fotos[safeIdx] || p.fotos[0];
  const showFallback = !photo || failedImages[safeIdx];
  const stockStatus = getStockStatus(p.stock);
  const disponible = p.stock > 0;

  const statusBannerClass =
    stockStatus.level === 'agotado'
      ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300'
      : stockStatus.level === 'bajo'
        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300'
        : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-300';

  return (
    <div
      className={`perf-list-item bg-white dark:bg-[#151C27] border rounded-3xl overflow-hidden flex flex-col justify-between transition-colors shadow-xs ${
        hasRecentChange
          ? 'border-blue-700 dark:border-blue-400 ring-2 ring-blue-700/15 dark:ring-blue-400/20'
          : 'border-slate-200/90 dark:border-slate-800'
      }`}
    >
      <div>
        <div className="aspect-[4/3] bg-slate-100 dark:bg-[#0F151F] border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-center overflow-hidden">
          {showFallback ? (
            <Package className="w-8 h-8 text-slate-400 dark:text-slate-500" />
          ) : (
            <img
              src={photo}
              alt={p.nombre}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setFailedImages((prev) => ({ ...prev, [safeIdx]: true }))}
              className={`w-full h-full object-cover transition-opacity ${
                !disponible ? 'opacity-55 grayscale-[35%]' : ''
              }`}
            />
          )}
        </div>

        {p.fotos.length > 1 && (
          <div className="px-4 pt-3 flex items-center gap-1.5 overflow-x-auto">
            {p.fotos.map((thumbUrl, idx) => (
              <button
                key={thumbUrl + idx}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`w-11 h-9 rounded-xl border overflow-hidden shrink-0 cursor-pointer ${
                  idx === safeIdx
                    ? 'border-blue-700 dark:border-blue-400 ring-1 ring-blue-700/30'
                    : 'border-slate-200 dark:border-slate-700 opacity-70 hover:opacity-100'
                }`}
              >
                <img
                  src={thumbUrl}
                  alt={`${p.nombre} ${idx + 1}`}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}

        <div className="p-4 space-y-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{p.categoria}</span>
              {hasRecentChange && deltaInfo && (
                <span className="font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-300">
                  En vivo ({deltaInfo.delta > 0 ? `+${deltaInfo.delta}` : deltaInfo.delta})
                </span>
              )}
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {p.nombre}
            </h3>
          </div>

          <div
            className={`flex items-center justify-between gap-2 px-3 py-2 border rounded-2xl text-xs font-medium ${statusBannerClass}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {stockStatus.level === 'agotado' ? (
                <XCircle className="w-4 h-4 shrink-0" />
              ) : stockStatus.level === 'bajo' ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">{stockStatus.label}</span>
            </div>
            <span className="font-mono tabular-nums shrink-0">{stockStatus.detail}</span>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
            {p.descripcion}
          </p>
          {p.colores.length > 0 && (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Colores: {p.colores.join(' · ')}
            </div>
          )}
        </div>
      </div>

      <div className="px-4 pb-4 pt-3 flex items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800/80">
        <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
          {formatCurrency(p.precioVenta)}
        </div>

        {!disponible ? (
          <button
            type="button"
            disabled
            className="min-h-[42px] px-4 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 rounded-2xl whitespace-nowrap shrink-0"
          >
            Sin existencias
          </button>
        ) : inCartQty > 0 ? (
          <div className="inline-flex items-center gap-1.5 bg-[#EEF2F6] dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl p-1 shrink-0">
            <button
              type="button"
              onClick={() => onUpdateQty(p.id, -1)}
              aria-label={`Restar ${p.nombre}`}
              className="w-8 h-8 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              -
            </button>
            <span className="min-w-[2rem] text-center text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {inCartQty}
            </span>
            <button
              type="button"
              disabled={inCartQty >= p.stock}
              onClick={() => onUpdateQty(p.id, 1)}
              aria-label={`Sumar ${p.nombre}`}
              className="w-8 h-8 bg-blue-700 dark:bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-800 dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 cursor-pointer"
            >
              +
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onAddToCart(p)}
            className="min-h-[42px] px-4 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Agregar al carrito
          </button>
        )}
      </div>
    </div>
  );
});

export function VendedorCatalogoView({
  uid,
  vendedorProfile,
  stockFlow,
  onViewVentas,
}: VendedorCatalogoViewProps) {
  const stockState = useStateFlow(stockFlow);
  const { productos, loading, connected, fromCache, lastSnapshotAt, recentChanges, summary } =
    stockState;
  const { isOnline } = useNetworkStatus();

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [categoriaFilter, setCategoriaFilter] = useState('Todas');
  const [stockFilter, setStockFilter] = useState<StockFilter>('todos');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [confirmSaleOpen, setConfirmSaleOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stockNotice, setStockNotice] = useState<string | null>(null);
  const [lastSaleReceipt, setLastSaleReceipt] = useState<VentaResult | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const comisionUnitaria = vendedorProfile?.comisionFija ?? 10.0;
  const vendedorId = vendedorProfile?.id || uid;

  useEffect(() => {
    if (Object.keys(recentChanges).length === 0) return;
    const timer = window.setInterval(() => setNowTick(Date.now()), 2000);
    return () => window.clearInterval(timer);
  }, [recentChanges]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [deferredSearch, categoriaFilter, stockFilter]);

  const productosById = useMemo(() => {
    const map: Record<string, Producto> = {};
    for (const p of productos) {
      map[p.id] = p;
    }
    return map;
  }, [productos]);

  useEffect(() => {
    if (cart.length === 0) return;

    const adjustments: string[] = [];
    let changed = false;

    const nextCart = cart
      .map((entry) => {
        const live = productosById[entry.productoId];
        if (!live || !live.activo || live.stock <= 0) {
          changed = true;
          adjustments.push(
            live ? `"${live.nombre}" se agotó` : 'Un producto dejó de estar disponible'
          );
          return null;
        }
        if (entry.cantidad > live.stock) {
          changed = true;
          adjustments.push(`"${live.nombre}" ajustado a ${live.stock} uds. disponibles`);
          return { ...entry, cantidad: live.stock };
        }
        return entry;
      })
      .filter((entry): entry is CartEntry => entry !== null);

    if (changed) {
      setCart(nextCart);
      setStockNotice(`Stock actualizado en vivo: ${adjustments.join(' · ')}.`);
    }
  }, [cart, productosById]);

  const categories = useMemo(() => {
    const set = new Set<string>(['Todas']);
    for (const p of productos) {
      if (p.activo && p.categoria) set.add(p.categoria);
    }
    return Array.from(set);
  }, [productos]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return productos.filter((p) => {
      if (!p.activo) return false;
      const matchesQuery =
        !q ||
        p.nombre.toLowerCase().includes(q) ||
        p.descripcion.toLowerCase().includes(q) ||
        p.categoria.toLowerCase().includes(q) ||
        p.colores.some((c) => c.toLowerCase().includes(q));
      const matchesCat = categoriaFilter === 'Todas' || p.categoria === categoriaFilter;
      const level = getStockStatus(p.stock).level;
      const matchesStock = stockFilter === 'todos' || level === stockFilter;
      return matchesQuery && matchesCat && matchesStock;
    });
  }, [productos, deferredSearch, categoriaFilter, stockFilter]);

  const visibleProducts = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const cartQtyById = useMemo(() => {
    const map: Record<string, number> = {};
    for (const entry of cart) {
      map[entry.productoId] = entry.cantidad;
    }
    return map;
  }, [cart]);

  const resolvedCartItems = useMemo(() => {
    return cart
      .map((entry) => {
        const producto = productosById[entry.productoId];
        if (!producto) return null;
        return { producto, cantidad: entry.cantidad };
      })
      .filter((item): item is { producto: Producto; cantidad: number } => item !== null);
  }, [cart, productosById]);

  const addToCart = useCallback((producto: Producto) => {
    if (producto.stock <= 0) return;
    setLastSaleReceipt(null);
    setError(null);
    setStockNotice(null);
    setCart((prev) => {
      const existing = prev.find((item) => item.productoId === producto.id);
      if (existing) {
        if (existing.cantidad >= producto.stock) {
          setError(`Alcanzaste las ${producto.stock} unidades disponibles de "${producto.nombre}".`);
          return prev;
        }
        return prev.map((item) =>
          item.productoId === producto.id ? { ...item, cantidad: item.cantidad + 1 } : item
        );
      }
      return [...prev, { productoId: producto.id, cantidad: 1 }];
    });
  }, []);

  const setItemQty = useCallback(
    (productoId: string, nextQty: number) => {
      setError(null);
      setStockNotice(null);
      const live = productosById[productoId];
      if (!live) return;

      const cleanQty = Math.floor(Number.isFinite(nextQty) ? nextQty : 0);
      if (cleanQty <= 0) {
        setCart((prev) => prev.filter((item) => item.productoId !== productoId));
        return;
      }

      if (cleanQty > live.stock) {
        setError(`Solo quedan ${live.stock} unidades disponibles de "${live.nombre}".`);
        setCart((prev) =>
          prev.map((item) =>
            item.productoId === productoId ? { ...item, cantidad: live.stock } : item
          )
        );
        return;
      }

      setCart((prev) => {
        const exists = prev.some((item) => item.productoId === productoId);
        if (!exists) return [...prev, { productoId, cantidad: cleanQty }];
        return prev.map((item) =>
          item.productoId === productoId ? { ...item, cantidad: cleanQty } : item
        );
      });
    },
    [productosById]
  );

  const updateQty = useCallback(
    (productoId: string, delta: number) => {
      setCart((prev) => {
        const current = prev.find((c) => c.productoId === productoId)?.cantidad ?? 0;
        const nextQty = current + delta;
        const live = productosById[productoId];
        if (!live) return prev;
        if (nextQty <= 0) return prev.filter((item) => item.productoId !== productoId);
        if (nextQty > live.stock) {
          setError(`Solo quedan ${live.stock} unidades disponibles de "${live.nombre}".`);
          return prev.map((item) =>
            item.productoId === productoId ? { ...item, cantidad: live.stock } : item
          );
        }
        setError(null);
        setStockNotice(null);
        return prev.map((item) =>
          item.productoId === productoId ? { ...item, cantidad: nextQty } : item
        );
      });
    },
    [productosById]
  );

  const totals = useMemo(() => {
    const totalVenta = resolvedCartItems.reduce(
      (acc, it) => acc + it.producto.precioVenta * it.cantidad,
      0
    );
    const totalUnits = resolvedCartItems.reduce((acc, it) => acc + it.cantidad, 0);
    const totalComision = Number((totalUnits * comisionUnitaria).toFixed(2));
    return {
      totalProductos: resolvedCartItems.length,
      totalVenta: Number(totalVenta.toFixed(2)),
      totalUnits,
      totalComision,
    };
  }, [resolvedCartItems, comisionUnitaria]);

  const handleCheckout = async () => {
    if (resolvedCartItems.length === 0 || submitting) return;
    if (!isOnline) {
      setError('Necesitas conexión a internet para confirmar la venta atómica en Firestore.');
      setConfirmSaleOpen(false);
      return;
    }
    setSubmitting(true);
    setError(null);
    setStockNotice(null);
    setLastSaleReceipt(null);
    try {
      const receipt = await registrarVenta(
        uid,
        vendedorId,
        resolvedCartItems.map((item) => ({
          productoId: item.producto.id,
          cantidad: item.cantidad,
          comisionUnitaria,
        }))
      );
      setCart([]);
      setConfirmSaleOpen(false);
      setLastSaleReceipt(receipt);
    } catch (err) {
      setError(
        getFriendlyErrorMessage(
          err,
          'No se pudo completar la transacción atómica de venta.'
        )
      );
      setConfirmSaleOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Firestore Snapshot Status & Summary */}
      <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#EEF2F6] dark:bg-[#101620] border border-slate-200/80 dark:border-slate-800 flex items-center justify-center shrink-0">
            <Radio
              className={`w-4 h-4 ${
                connected
                  ? fromCache
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-400'
              }`}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <span>
                {connected
                  ? fromCache
                    ? 'Escucha activa · Caché local'
                    : 'Stock en vivo · Firestore Snapshots'
                  : 'Conectando con Firestore...'}
              </span>
              {connected && !fromCache && (
                <span
                  aria-label="Conexión en tiempo real activa"
                  className="inline-block w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-pulse"
                />
              )}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Último snapshot: {formatTime(lastSnapshotAt)}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs">
          <div>
            <div className="text-slate-500 dark:text-slate-400">Activos</div>
            <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {summary.totalActivos}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Disponibles</div>
            <div className="text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {summary.disponibles}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">
              Stock bajo (≤ {LOW_STOCK_THRESHOLD})
            </div>
            <div
              className={`text-sm font-bold font-mono tabular-nums ${
                summary.stockBajo > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              {summary.stockBajo}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Agotados</div>
            <div
              className={`text-sm font-bold font-mono tabular-nums ${
                summary.agotados > 0
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              {summary.agotados}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nombre, color o categoría..."
                  className="w-full min-h-[44px] pl-10 pr-3 py-2 text-sm bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-2xl w-fit">
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'disponible', label: 'Disponibles' },
                    { id: 'bajo', label: `Stock bajo (≤ ${LOW_STOCK_THRESHOLD})` },
                    { id: 'agotado', label: 'Agotados' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStockFilter(opt.id)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      stockFilter === opt.id
                        ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {categories.length > 2 && (
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-2xl w-fit">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoriaFilter(cat)}
                    className={`min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      categoriaFilter === cat
                        ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-3 animate-pulse"
                >
                  <div className="h-40 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
                  <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-2/3" />
                  <div className="h-3 bg-slate-100 dark:bg-slate-800/70 rounded w-full" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-2">
              <Package className="w-8 h-8 text-slate-400 mx-auto" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Catálogo sin resultados
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No hay productos activos que coincidan con tu búsqueda o filtro de stock.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {visibleProducts.map((p) => {
                  const deltaInfo = recentChanges[p.id];
                  const hasRecentChange = Boolean(deltaInfo && nowTick - deltaInfo.changedAt < 8000);
                  return (
                    <ProductCatalogCard
                      key={p.id}
                      producto={p}
                      inCartQty={cartQtyById[p.id] ?? 0}
                      deltaInfo={deltaInfo}
                      hasRecentChange={hasRecentChange}
                      onAddToCart={addToCart}
                      onUpdateQty={updateQty}
                    />
                  );
                })}
              </div>

              {filtered.length > visibleCount && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="min-h-[44px] px-5 py-2.5 text-xs font-semibold bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl transition-colors cursor-pointer"
                  >
                    Mostrar más productos ({filtered.length - visibleCount} restantes)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Carrito de Venta */}
        <div className="lg:col-span-4 bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 space-y-4 lg:sticky lg:top-24 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <ShoppingCart className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <span>Carrito de Venta</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {totals.totalProductos} prod. · {totals.totalUnits} uds.
              </span>
              {resolvedCartItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCart([]);
                    setError(null);
                    setStockNotice(null);
                  }}
                  className="text-xs text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  Vaciar
                </button>
              )}
            </div>
          </div>

          {!isOnline && (
            <div className="p-3 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-2xl flex items-start gap-2">
              <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Estás sin conexión. Puedes preparar tu carrito, pero confirmar la venta atómica
                requiere conexión a internet.
              </span>
            </div>
          )}

          {stockNotice && (
            <div className="p-3 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-2xl flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{stockNotice}</span>
            </div>
          )}

          {error && (
            <div className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 rounded-2xl flex items-start gap-2">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {lastSaleReceipt && (
            <div className="p-3.5 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <span>Venta registrada y stock descontado</span>
              </div>
              <div className="font-mono tabular-nums text-emerald-900 dark:text-emerald-100">
                Folio: {lastSaleReceipt.ventaId} · {lastSaleReceipt.totalUnidades} uds.
              </div>
              <div className="flex items-center justify-between font-mono tabular-nums">
                <span>Total: {formatCurrency(lastSaleReceipt.totalVenta)}</span>
                <span>Comisión: {formatCurrency(lastSaleReceipt.totalComision)}</span>
              </div>
              <button
                type="button"
                onClick={onViewVentas}
                className="inline-flex items-center gap-1 font-medium text-emerald-900 dark:text-emerald-200 underline hover:text-emerald-700 cursor-pointer"
              >
                <span>Ver en Mis Ventas</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {resolvedCartItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Agrega uno o varios productos del catálogo para armar la venta.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {resolvedCartItems.map((item) => {
                const liveStock = item.producto.stock;
                const isLow = liveStock <= LOW_STOCK_THRESHOLD;
                const lineSubtotal = item.producto.precioVenta * item.cantidad;
                return (
                  <div key={item.producto.id} className="py-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {item.producto.nombre}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatCurrency(item.producto.precioVenta)} c/u ·{' '}
                          <span className={isLow ? 'text-amber-700 dark:text-amber-400 font-medium' : ''}>
                            {liveStock} disp.
                          </span>
                        </div>
                      </div>
                      <div className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                        {formatCurrency(lineSubtotal)}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateQty(item.producto.id, -1)}
                          aria-label={`Disminuir ${item.producto.nombre}`}
                          className="w-8 h-8 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, liveStock)}
                          value={item.cantidad}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (Number.isNaN(val)) return;
                            setItemQty(item.producto.id, val);
                          }}
                          aria-label={`Cantidad de ${item.producto.nombre}`}
                          className="w-12 h-8 text-center text-xs font-mono tabular-nums bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                        <button
                          type="button"
                          disabled={item.cantidad >= liveStock}
                          onClick={() => updateQty(item.producto.id, 1)}
                          aria-label={`Aumentar ${item.producto.nombre}`}
                          className="w-8 h-8 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setItemQty(item.producto.id, 0)}
                        aria-label={`Quitar ${item.producto.nombre}`}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Quitar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="border-t border-slate-200/80 dark:border-slate-800 pt-4 space-y-2 text-sm">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Comisión fija ({formatCurrency(comisionUnitaria)}/ud.)</span>
              <span className="font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                {formatCurrency(totals.totalComision)}
              </span>
            </div>
            <div className="flex items-center justify-between text-base font-bold text-slate-900 dark:text-slate-100">
              <span>Total a cobrar</span>
              <span className="font-mono tabular-nums">{formatCurrency(totals.totalVenta)}</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
              Transacción atómica en Firestore: valida existencias de todos los ítems, descuenta
              stock, calcula comisión y registra la venta en una sola operación.
            </p>
          </div>

          <button
            type="button"
            disabled={resolvedCartItems.length === 0 || submitting || !isOnline}
            onClick={() => setConfirmSaleOpen(true)}
            className="w-full min-h-[46px] py-2.5 px-4 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 transition-colors cursor-pointer"
          >
            {submitting ? 'Ejecutando transacción...' : 'Confirmar Venta'}
          </button>
        </div>
      </div>

      {/* Confirmación antes de registrar venta */}
      <ConfirmDialog
        open={confirmSaleOpen}
        title="Confirmar venta"
        description="Se descontará el stock en vivo y se registrará la venta con tu comisión en una transacción atómica."
        confirmLabel="Registrar venta"
        cancelLabel="Revisar carrito"
        busy={submitting}
        onCancel={() => setConfirmSaleOpen(false)}
        onConfirm={() => void handleCheckout()}
      >
        <div className="space-y-2.5 text-xs">
          <div className="divide-y divide-slate-200/70 dark:divide-slate-800 max-h-44 overflow-y-auto">
            {resolvedCartItems.map((item) => (
              <div key={item.producto.id} className="py-1.5 flex items-center justify-between gap-2">
                <span className="text-slate-800 dark:text-slate-200 truncate">
                  {item.cantidad}× {item.producto.nombre}
                </span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 shrink-0">
                  {formatCurrency(item.producto.precioVenta * item.cantidad)}
                </span>
              </div>
            ))}
          </div>
          <div className="border-t border-slate-200 dark:border-slate-700 pt-2 flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">Comisión estimada</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(totals.totalComision)}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm font-bold text-slate-900 dark:text-slate-100">
            <span>Total a cobrar</span>
            <span className="font-mono tabular-nums">{formatCurrency(totals.totalVenta)}</span>
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}
