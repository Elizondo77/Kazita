import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  ClipboardList,
  Eye,
  EyeOff,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { KazitaRole, Producto } from '../types';
import type { SaveProductoPayload } from '../services/kazitaStore';
import { formatMoney } from '../utils/currency';
import { ProductThumb } from './ProductThumb';
import { ConfirmDialog } from './ConfirmDialog';

const STUDIO_PHOTOS = [
  { label: 'Tenis Urbanos', url: '/src/assets/images/product_sneakers_1795873037109.jpg' },
  { label: 'Mochila 22L', url: '/src/assets/images/product_backpack_1795873036498.jpg' },
  { label: 'Cronógrafo', url: '/src/assets/images/product_watch_1795873037430.jpg' },
  { label: 'Audífonos', url: '/src/assets/images/product_headphones_1795873038078.jpg' },
];

interface KazitaStockViewProps {
  role: KazitaRole;
  productos: Producto[];
  hideMonetaryValues?: boolean;
  onSaveProducto: (input: SaveProductoPayload) => Producto;
  onDeleteProducto: (id: string) => void;
  openNewOnMount?: boolean;
  onConsumedOpenNew?: () => void;
}

const EMPTY_FORM: SaveProductoPayload = {
  nombre: '',
  categoria: 'General',
  stock: 10,
  stockMinimo: 5,
  precioVenta: 0,
  costoCompra: 0,
  gananciaVendedorFija: 0,
  descripcion: '',
  fotos: [],
  colores: [],
  activo: true,
  permitirEncargoSinStock: true,
};

function getSemaforo(stock: number, stockMinimo: number) {
  if (stock <= 0) {
    return {
      key: 'agotado' as const,
      label: 'Agotado',
      dotClass: 'bg-red-600',
      textClass: 'text-red-700 dark:text-red-400',
      bgClass: 'bg-red-50 dark:bg-red-950/40',
    };
  }
  if (stock <= stockMinimo) {
    return {
      key: 'bajo' as const,
      label: 'Stock bajo',
      dotClass: 'bg-amber-500',
      textClass: 'text-amber-700 dark:text-amber-400',
      bgClass: 'bg-amber-50 dark:bg-amber-950/40',
    };
  }
  return {
    key: 'normal' as const,
    label: 'Disponible',
    dotClass: 'bg-emerald-600',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    bgClass: 'bg-emerald-50 dark:bg-emerald-950/40',
  };
}

export function KazitaStockView({
  role,
  productos,
  hideMonetaryValues = false,
  onSaveProducto,
  onDeleteProducto,
  openNewOnMount = false,
  onConsumedOpenNew,
}: KazitaStockViewProps) {
  const isAdmin = role === 'admin';
  const showUnitCost = isAdmin && !hideMonetaryValues;
  const [search, setSearch] = useState('');
  const [semaforoFilter, setSemaforoFilter] = useState<
    'todos' | 'normal' | 'bajo' | 'agotado' | 'deshabilitados'
  >('todos');
  const [modalOpen, setModalOpen] = useState(openNewOnMount);
  const [form, setForm] = useState<SaveProductoPayload>(EMPTY_FORM);
  const [newColor, setNewColor] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [productToDelete, setProductToDelete] = useState<Producto | null>(null);

  if (openNewOnMount && onConsumedOpenNew) {
    setTimeout(() => onConsumedOpenNew(), 0);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return productos.filter((p) => {
      const sem = getSemaforo(p.stock, p.stockMinimo);
      if (semaforoFilter === 'deshabilitados') {
        if (p.activo) return false;
      } else if (semaforoFilter !== 'todos' && sem.key !== semaforoFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        p.categoria.toLowerCase().includes(q) ||
        p.colores.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [productos, search, semaforoFilter]);

  const counts = useMemo(() => {
    let bajo = 0;
    let agotado = 0;
    let deshabilitados = 0;
    for (const p of productos) {
      if (!p.activo) deshabilitados += 1;
      if (p.stock <= 0) agotado += 1;
      else if (p.stock <= p.stockMinimo) bajo += 1;
    }
    return { bajo, agotado, deshabilitados };
  }, [productos]);

  const toggleProductoActivo = (p: Producto) => {
    onSaveProducto({
      id: p.id,
      nombre: p.nombre,
      categoria: p.categoria,
      stock: p.stock,
      stockMinimo: p.stockMinimo,
      precioVenta: p.precioVenta,
      costoCompra: p.costoCompra,
      gananciaVendedorFija: p.gananciaVendedorFija,
      descripcion: p.descripcion,
      fotos: p.fotos,
      colores: p.colores,
      activo: !p.activo,
      permitirEncargoSinStock: p.permitirEncargoSinStock !== false,
    });
  };

  const toggleProductoEncargoSinStock = (p: Producto) => {
    onSaveProducto({
      id: p.id,
      nombre: p.nombre,
      categoria: p.categoria,
      stock: p.stock,
      stockMinimo: p.stockMinimo,
      precioVenta: p.precioVenta,
      costoCompra: p.costoCompra,
      gananciaVendedorFija: p.gananciaVendedorFija,
      descripcion: p.descripcion,
      fotos: p.fotos,
      colores: p.colores,
      activo: p.activo,
      permitirEncargoSinStock: p.permitirEncargoSinStock === false,
    });
  };

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setNewColor('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (p: Producto) => {
    setForm({
      id: p.id,
      nombre: p.nombre,
      categoria: p.categoria,
      stock: p.stock,
      stockMinimo: p.stockMinimo,
      precioVenta: p.precioVenta,
      costoCompra: p.costoCompra,
      gananciaVendedorFija: p.gananciaVendedorFija,
      descripcion: p.descripcion,
      fotos: [...p.fotos],
      colores: [...p.colores],
      activo: p.activo,
      permitirEncargoSinStock: p.permitirEncargoSinStock !== false,
    });
    setNewColor('');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nombre.trim()) {
      setFormError('El nombre del producto es obligatorio.');
      return;
    }
    if (form.precioVenta < 0 || form.costoCompra < 0 || form.gananciaVendedorFija < 0) {
      setFormError('Los montos en $ deben ser mayores o iguales a cero.');
      return;
    }
    onSaveProducto(form);
    setModalOpen(false);
  };

  const margenTiendaPreview =
    form.precioVenta - form.costoCompra - form.gananciaVendedorFija;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {isAdmin ? 'Stock y Gestión de Productos' : 'Consulta de Productos y Stock'}
          </h1>
          <p className="text-xs text-[#475569] dark:text-slate-400">
            {isAdmin
              ? 'Gestiona precios ($), unidades disponibles y alertas de reposición. Las ganancias detalladas están ocultas en Ajustes.'
              : 'Consulta precios ($) y stock disponible en tiempo real. Tus ganancias personales se consultan desde Ajustes.'}
          </p>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openCreate}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Añadir Producto</span>
            </button>
          </div>
        )}
      </div>

      {/* Search + Semáforo Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar producto, categoría o color..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/30"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/80 dark:bg-[#0E1E19] border border-slate-300/60 dark:border-emerald-900/60 rounded-2xl overflow-x-auto">
          {[
            { id: 'todos', label: `Todos (${productos.length})` },
            { id: 'normal', label: 'Disponible' },
            { id: 'bajo', label: `Stock bajo (${counts.bajo})` },
            { id: 'agotado', label: `Agotados (${counts.agotado})` },
            { id: 'deshabilitados', label: `Deshabilitados (${counts.deshabilitados})` },
          ].map((tab) => {
            const active = semaforoFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSemaforoFilter(tab.id as typeof semaforoFilter)}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#064E3B] text-white'
                    : 'text-[#475569] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Cards & Desktop Table */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-12 text-center space-y-3">
          <Package className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm text-[#475569] dark:text-slate-400">
            No encontramos productos con ese filtro.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile / Tablet Card Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:hidden gap-4">
            {filtered.map((p) => {
              const sem = getSemaforo(p.stock, p.stockMinimo);
              const allowsEncargo = p.permitirEncargoSinStock !== false;
              return (
                <article
                  key={p.id}
                  className={`perf-list-item bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-4 space-y-3 transition-opacity ${
                    p.activo ? '' : 'opacity-70'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-16 h-16 rounded-2xl overflow-hidden border border-slate-200 dark:border-emerald-900/60 shrink-0">
                      <ProductThumb src={p.fotos[0]} alt={p.nombre} categoria={p.categoria} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-medium text-[#475569] dark:text-slate-400">
                        {p.categoria}
                        {!p.activo && ' · Deshabilitado'}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                        {p.nombre}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className={`inline-flex items-center gap-1.5 font-semibold ${sem.textClass}`}>
                          <span className={`w-2 h-2 rounded-full ${sem.dotClass}`} />
                          <span>
                            {sem.label} · {p.stock} uds.
                          </span>
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={
                            allowsEncargo
                              ? 'text-[#064E3B] dark:text-emerald-400 font-medium'
                              : 'text-slate-500 dark:text-slate-400 font-medium'
                          }
                        >
                          {allowsEncargo ? 'Admite encargo' : 'Sin encargo'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-emerald-900/40 text-xs">
                    <div>
                      <div className="text-[#475569] dark:text-slate-400">Precio Venta</div>
                      <div className="text-base font-bold font-mono tabular-nums text-[#F97316]">
                        {formatMoney(p.precioVenta)}
                      </div>
                    </div>

                    <div>
                      <div className="text-[#475569] dark:text-slate-400">Stock Mínimo</div>
                      <div className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                        {p.stockMinimo} uds.
                      </div>
                    </div>

                    {showUnitCost && (
                      <div className="col-span-2">
                        <div className="text-[#475569] dark:text-slate-400">Costo Unitario</div>
                        <div className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                          {formatMoney(p.costoCompra)}
                        </div>
                      </div>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => toggleProductoActivo(p)}
                          className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-xl cursor-pointer transition-colors ${
                            p.activo
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-300 hover:bg-emerald-100'
                              : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 hover:bg-red-100'
                          }`}
                        >
                          {p.activo ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          <span>{p.activo ? 'Habilitado' : 'Deshabilitado'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleProductoEncargoSinStock(p)}
                          className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-xl cursor-pointer transition-colors ${
                            allowsEncargo
                              ? 'bg-slate-100 dark:bg-emerald-950 text-[#064E3B] dark:text-emerald-300 hover:bg-slate-200'
                              : 'bg-slate-100 dark:bg-[#071310] text-slate-500 dark:text-slate-400 hover:bg-slate-200'
                          }`}
                        >
                          {allowsEncargo ? (
                            <ClipboardList className="w-3.5 h-3.5" />
                          ) : (
                            <Ban className="w-3.5 h-3.5" />
                          )}
                          <span>{allowsEncargo ? 'Encargo: Sí' : 'Encargo: No'}</span>
                        </button>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-100 dark:bg-emerald-950 text-slate-800 dark:text-slate-200 rounded-xl hover:bg-slate-200 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setProductToDelete(p)}
                          aria-label={`Eliminar ${p.nombre}`}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Desktop High-Contrast Table */}
          <div className="hidden lg:block bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#091713] text-xs font-semibold text-[#475569] dark:text-slate-400">
                    <th className="py-3.5 px-4">Producto</th>
                    <th className="py-3.5 px-4">Semáforo Stock</th>
                    <th className="py-3.5 px-4">Estado / Encargo sin stock</th>
                    <th className="py-3.5 px-4 text-right">Precio Venta ($)</th>
                    {showUnitCost && <th className="py-3.5 px-4 text-right">Costo Unit. ($)</th>}
                    {isAdmin && <th className="py-3.5 px-4 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-emerald-900/40 text-sm">
                  {filtered.map((p) => {
                    const sem = getSemaforo(p.stock, p.stockMinimo);
                    const allowsEncargo = p.permitirEncargoSinStock !== false;
                    return (
                      <tr
                        key={p.id}
                        className={`perf-row-item hover:bg-slate-50/90 dark:hover:bg-emerald-950/30 transition-colors ${
                          p.activo ? '' : 'opacity-65'
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-200 dark:border-emerald-900/60 shrink-0">
                              <ProductThumb
                                src={p.fotos[0]}
                                alt={p.nombre}
                                categoria={p.categoria}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-slate-100">
                                {p.nombre}
                              </div>
                              <div className="text-xs text-[#475569] dark:text-slate-400">
                                {p.categoria}
                                {p.colores.length > 0 ? ` · ${p.colores.join(', ')}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${sem.dotClass}`} />
                            <div>
                              <div className={`text-xs font-semibold ${sem.textClass}`}>
                                {sem.label}
                              </div>
                              <div className="text-xs font-mono tabular-nums text-[#475569] dark:text-slate-400">
                                {p.stock} uds. (mín. {p.stockMinimo})
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          {isAdmin ? (
                            <div className="flex flex-col items-start gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleProductoActivo(p)}
                                className={`min-h-[30px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                                  p.activo
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-300 hover:bg-emerald-100'
                                    : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 hover:bg-red-100'
                                }`}
                              >
                                {p.activo ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5" />
                                )}
                                <span>{p.activo ? 'Habilitado' : 'Deshabilitado'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleProductoEncargoSinStock(p)}
                                className={`min-h-[28px] inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium rounded-lg cursor-pointer transition-colors ${
                                  allowsEncargo
                                    ? 'bg-slate-100 dark:bg-emerald-950/40 text-[#064E3B] dark:text-emerald-300 hover:bg-slate-200'
                                    : 'bg-slate-100 dark:bg-[#071310] text-slate-500 dark:text-slate-400 hover:bg-slate-200'
                                }`}
                              >
                                {allowsEncargo ? (
                                  <ClipboardList className="w-3 h-3" />
                                ) : (
                                  <Ban className="w-3 h-3" />
                                )}
                                <span>
                                  {allowsEncargo
                                    ? 'Encargo sin stock: Sí'
                                    : 'Encargo sin stock: No'}
                                </span>
                              </button>
                            </div>
                          ) : (
                            <div className="text-xs text-[#475569] dark:text-slate-400 space-y-0.5">
                              <div className="font-semibold text-slate-800 dark:text-slate-200">
                                {p.activo ? 'Habilitado' : 'Deshabilitado'}
                              </div>
                              <div>{allowsEncargo ? 'Admite encargo' : 'Sin encargo'}</div>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-[#F97316]">
                          {formatMoney(p.precioVenta)}
                        </td>

                        {showUnitCost && (
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {formatMoney(p.costoCompra)}
                          </td>
                        )}

                        {isAdmin && (
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEdit(p)}
                                aria-label={`Editar ${p.nombre}`}
                                className="p-2 text-slate-600 dark:text-slate-300 hover:text-[#064E3B] hover:bg-slate-100 dark:hover:bg-emerald-950 rounded-xl cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setProductToDelete(p)}
                                aria-label={`Eliminar ${p.nombre}`}
                                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(productToDelete)}
        title="Eliminar producto"
        description={
          productToDelete
            ? `¿Seguro que deseas eliminar "${productToDelete.nombre}" de ${productsLabel(productos)}?`
            : ''
        }
        confirmLabel="Sí, eliminar"
        cancelLabel="Cancelar"
        variant="danger"
        onCancel={() => setProductToDelete(null)}
        onConfirm={() => {
          if (productToDelete) {
            onDeleteProducto(productToDelete.id);
            setProductToDelete(null);
          }
        }}
      />

      {/* Create / Edit Modal (Admin) */}
      {modalOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/70 w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-emerald-900/60 pb-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {form.id ? 'Editar Producto' : 'Añadir Nuevo Producto'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-800 dark:hover:text-white rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-2xl">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Nombre del producto *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nombre}
                    onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                    placeholder="Ej. Campera Urbana Esmeralda"
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/30"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Categoría *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.categoria}
                    onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                    placeholder="Calzado, Audio..."
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/30"
                  />
                </div>
              </div>

              {/* Financial & Stock Math Block */}
              <div className="bg-[#F3F4F6] dark:bg-[#071310] border border-slate-200 dark:border-emerald-900/60 rounded-2xl p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Precio de Venta ($) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={form.precioVenta}
                      onChange={(e) =>
                        setForm({ ...form, precioVenta: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono font-bold tabular-nums bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900 rounded-xl text-[#F97316]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Costo Unitario ($) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={form.costoCompra}
                      onChange={(e) =>
                        setForm({ ...form, costoCompra: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900 rounded-xl text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#064E3B] dark:text-emerald-300">
                      Ganancia Vendedor Fija ($) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={form.gananciaVendedorFija}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          gananciaVendedorFija: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono font-bold tabular-nums bg-white dark:bg-[#0E1E19] border-2 border-[#064E3B]/40 dark:border-emerald-700 rounded-xl text-[#064E3B] dark:text-emerald-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Stock Disponible *
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      required
                      value={form.stock}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          stock: Math.max(0, parseInt(e.target.value, 10) || 0),
                        })
                      }
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900 rounded-xl text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                      <span>Stock Mínimo de Alerta *</span>
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      required
                      value={form.stockMinimo}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          stockMinimo: Math.max(0, parseInt(e.target.value, 10) || 0),
                        })
                      }
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900 rounded-xl text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-emerald-900/60 text-xs">
                  <span className="text-[#475569] dark:text-slate-400">
                    Margen neto tienda por unidad (Precio − Costo − Ganancia Vendedor):
                  </span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      margenTiendaPreview >= 0
                        ? 'text-[#064E3B] dark:text-emerald-400'
                        : 'text-red-600'
                    }`}
                  >
                    {formatMoney(margenTiendaPreview)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Descripción
                </label>
                <textarea
                  rows={2}
                  value={form.descripcion}
                  onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                  placeholder="Descripción breve visible para vendedores y clientes en el catálogo..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/30"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Foto de producto (opcional)
                </label>
                <div className="flex flex-wrap gap-2 text-xs">
                  {STUDIO_PHOTOS.map((preset) => {
                    const selected = form.fotos[0] === preset.url;
                    return (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() =>
                          setForm({ ...form, fotos: selected ? [] : [preset.url] })
                        }
                        className={`px-3 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#064E3B] text-white border-[#064E3B]'
                            : 'bg-slate-50 dark:bg-[#071310] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-emerald-900'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Colores disponibles
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newColor}
                    onChange={(e) => setNewColor(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (newColor.trim() && !form.colores.includes(newColor.trim())) {
                          setForm({ ...form, colores: [...form.colores, newColor.trim()] });
                          setNewColor('');
                        }
                      }
                    }}
                    placeholder="Ej. Esmeralda, Negro"
                    className="flex-1 min-h-[40px] px-3.5 py-1.5 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newColor.trim() && !form.colores.includes(newColor.trim())) {
                        setForm({ ...form, colores: [...form.colores, newColor.trim()] });
                        setNewColor('');
                      }
                    }}
                    className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-emerald-950 text-slate-800 dark:text-slate-200 rounded-xl cursor-pointer"
                  >
                    Agregar
                  </button>
                </div>
                {form.colores.length > 0 && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    {form.colores.map((c, idx) => (
                      <span
                        key={c + idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 dark:bg-emerald-950 rounded-lg text-slate-800 dark:text-slate-200"
                      >
                        <span>{c}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              colores: form.colores.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Visibilidad en catálogo y comportamiento sin stock */}
              <div className="bg-[#F3F4F6] dark:bg-[#071310] border border-slate-200 dark:border-emerald-900/60 rounded-2xl p-4 space-y-3">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Visibilidad y pedidos por encargo
                </div>
                <label className="flex items-start justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Producto habilitado
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-slate-400">
                      Si lo deshabilitas, se oculta del catálogo en vivo y de Nueva Venta sin eliminarse.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.activo}
                    onChange={(e) => setForm({ ...form, activo: e.target.checked })}
                    className="mt-0.5 h-5 w-5 accent-[#064E3B] rounded cursor-pointer shrink-0"
                  />
                </label>

                <div className="border-t border-slate-200 dark:border-emerald-900/50 pt-3">
                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Permitir encargo al quedar sin stock
                      </div>
                      <div className="text-[11px] text-[#475569] dark:text-slate-400">
                        Cuando el stock llegue a 0, define si clientes y vendedores pueden encargarlo.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={form.permitirEncargoSinStock !== false}
                      onChange={(e) =>
                        setForm({ ...form, permitirEncargoSinStock: e.target.checked })
                      }
                      className="mt-0.5 h-5 w-5 accent-[#F97316] rounded cursor-pointer shrink-0"
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-emerald-900/60">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-6 py-2 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl transition-colors cursor-pointer"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function productsLabel(list: Producto[]): string {
  return list.length > 0 ? 'tu inventario' : 'la tienda';
}
