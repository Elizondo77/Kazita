import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Package,
  Plus,
  Pencil,
  Trash2,
  Search,
  X,
  Lock,
  Unlock,
  Upload,
  Sparkles,
} from 'lucide-react';
import type { Producto } from '../types';
import {
  BLUEPRINT_LIMITS,
  deleteProducto,
  saveProducto,
  type ProductoInput,
} from '../services/firestoreService';
import {
  detectColorsWithGemini,
  fileToResizedBase64,
  generateDescriptionWithGemini,
  getAdminPinStatus,
  setupAdminPin,
  uploadProductPhotoToStorage,
  verifyAdminPin,
  type AdminPinStatus,
} from '../services/aiAndStorageService';
import { getFriendlyErrorMessage } from '../utils/errorMessages';
import { ConfirmDialog } from './ConfirmDialog';

const STUDIO_PRESET_PHOTOS = [
  {
    label: 'Tenis Urbanos',
    url: '/src/assets/images/product_sneakers_1795873037109.jpg',
  },
  {
    label: 'Mochila Técnica',
    url: '/src/assets/images/product_backpack_1795873036498.jpg',
  },
  {
    label: 'Reloj Cronógrafo',
    url: '/src/assets/images/product_watch_1795873037430.jpg',
  },
  {
    label: 'Audífonos Studio',
    url: '/src/assets/images/product_headphones_1795873038078.jpg',
  },
];

interface ProductosViewProps {
  uid: string;
  productos: Producto[];
  loading: boolean;
  pinUnlocked?: boolean;
  onUnlockPin?: () => void;
  onLockPin?: () => void;
}

const PAGE_SIZE = 30;

const EMPTY_FORM: ProductoInput = {
  nombre: '',
  fotos: [],
  colores: [],
  descripcion: '',
  precioVenta: 0,
  costoCompra: 0,
  stock: 0,
  categoria: 'General',
  activo: true,
};

function formatCurrency(val: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(val);
}

interface ProductRowProps {
  producto: Producto;
  pinUnlocked: boolean;
  onEdit: (p: Producto) => void;
  onRequestDelete: (p: Producto) => void;
}

const ProductRow = memo(function ProductRow({
  producto: p,
  pinUnlocked,
  onEdit,
  onRequestDelete,
}: ProductRowProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const primaryPhoto = p.fotos[0];
  const showFallback = !primaryPhoto || imgFailed;
  const margen = p.precioVenta - p.costoCompra;

  return (
    <tr className="perf-row-item hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
      <td className="py-3 px-4">
        <div className="flex items-center gap-3">
          <div className="w-14 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#0F151F] overflow-hidden shrink-0 flex items-center justify-center">
            {showFallback ? (
              <Package className="w-5 h-5 text-slate-400" />
            ) : (
              <img
                src={primaryPhoto}
                alt={p.nombre}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            )}
          </div>
          <div className="min-w-0">
            <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[240px]">
              {p.nombre}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
              {p.descripcion || 'Sin descripción'}
            </div>
          </div>
        </div>
      </td>
      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
        <div className="font-medium text-slate-800 dark:text-slate-200">{p.categoria}</div>
        <div className="text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
          {p.colores.length > 0 ? p.colores.join(' · ') : 'Sin colores'}
        </div>
      </td>
      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
        {pinUnlocked ? formatCurrency(p.costoCompra) : '••••'}
      </td>
      <td className="py-3 px-4 text-right font-mono tabular-nums">
        <div className="font-medium text-slate-900 dark:text-slate-100">
          {formatCurrency(p.precioVenta)}
        </div>
        {pinUnlocked && (
          <div className="text-xs text-emerald-700 dark:text-emerald-400">
            +{formatCurrency(margen)} margen
          </div>
        )}
      </td>
      <td className="py-3 px-4 text-right font-mono tabular-nums">
        {pinUnlocked ? (
          <div className="inline-flex items-center justify-end gap-1.5">
            <span
              className={
                p.stock <= 0
                  ? 'font-semibold text-red-700 dark:text-red-400'
                  : p.stock <= 5
                    ? 'font-semibold text-amber-700 dark:text-amber-400'
                    : 'font-medium text-slate-900 dark:text-slate-100'
              }
            >
              {p.stock}
            </span>
            {p.stock <= 0 && (
              <span className="text-xs font-sans font-medium text-red-700 dark:text-red-400">
                · Agotado
              </span>
            )}
            {p.stock > 0 && p.stock <= 5 && (
              <span className="text-xs font-sans font-medium text-amber-700 dark:text-amber-400">
                · Bajo
              </span>
            )}
          </div>
        ) : (
          <span
            className={`text-xs font-sans font-medium ${
              p.stock <= 0
                ? 'text-red-700 dark:text-red-400'
                : p.stock <= 5
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {p.stock <= 0 ? 'Agotado' : p.stock <= 5 ? 'Stock bajo (≤ 5)' : 'Disponible'}{' '}
            <span className="font-mono text-slate-400">· ••••</span>
          </span>
        )}
      </td>
      <td className="py-3 px-4 text-xs">
        <span
          className={
            p.activo
              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
              : 'text-slate-500 dark:text-slate-400'
          }
        >
          {p.activo ? 'Activo' : 'Inactivo'}
        </span>
      </td>
      <td className="py-3 px-4 text-right">
        <div className="inline-flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => onEdit(p)}
            aria-label={`Editar ${p.nombre}`}
            className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onRequestDelete(p)}
            aria-label={`Eliminar ${p.nombre}`}
            className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-xl transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </td>
    </tr>
  );
});

export function ProductosView({
  uid,
  productos,
  loading,
  pinUnlocked: controlledPinUnlocked,
  onUnlockPin,
  onLockPin,
}: ProductosViewProps) {
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState<'todos' | 'activos' | 'inactivos'>('todos');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ProductoInput>(EMPTY_FORM);
  const [newFotoUrl, setNewFotoUrl] = useState('');
  const [newColor, setNewColor] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [aiStatusMsg, setAiStatusMsg] = useState<string | null>(null);

  const [productToDelete, setProductToDelete] = useState<Producto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [detectingColors, setDetectingColors] = useState(false);
  const [generatingDesc, setGeneratingDesc] = useState(false);
  const [lastImagePayload, setLastImagePayload] = useState<{
    imageBase64: string;
    mimeType: string;
  } | null>(null);

  const [pinStatus, setPinStatus] = useState<AdminPinStatus | null>(null);
  const [localPinUnlocked, setLocalPinUnlocked] = useState(false);
  const pinUnlocked = controlledPinUnlocked ?? localPinUnlocked;
  const unlockPin = () => {
    setLocalPinUnlocked(true);
    onUnlockPin?.();
  };
  const lockPin = () => {
    setLocalPinUnlocked(false);
    onLockPin?.();
  };
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getAdminPinStatus()
      .then((status) => {
        if (active) setPinStatus(status);
      })
      .catch(() => {
        if (active) setPinStatus({ configured: false, source: 'unset' });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [deferredSearch, statusFilter]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return productos.filter((p) => {
      const matchesSearch =
        !q ||
        p.nombre.toLowerCase().includes(q) ||
        p.categoria.toLowerCase().includes(q) ||
        p.colores.some((c) => c.toLowerCase().includes(q));
      const matchesStatus =
        statusFilter === 'todos' ||
        (statusFilter === 'activos' && p.activo) ||
        (statusFilter === 'inactivos' && !p.activo);
      return matchesSearch && matchesStatus;
    });
  }, [productos, deferredSearch, statusFilter]);

  const visibleProducts = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setNewFotoUrl('');
    setNewColor('');
    setFormError(null);
    setAiStatusMsg(null);
    setLastImagePayload(null);
    setModalOpen(true);
  };

  const openEdit = useCallback((p: Producto) => {
    setForm({
      id: p.id,
      nombre: p.nombre,
      fotos: [...p.fotos],
      colores: [...p.colores],
      descripcion: p.descripcion,
      precioVenta: p.precioVenta,
      costoCompra: p.costoCompra,
      stock: p.stock,
      categoria: p.categoria,
      activo: p.activo,
    });
    setNewFotoUrl('');
    setNewColor('');
    setFormError(null);
    setAiStatusMsg(null);
    setLastImagePayload(null);
    setModalOpen(true);
  }, []);

  const handleRequestDelete = useCallback((p: Producto) => {
    setDeleteError(null);
    setProductToDelete(p);
  }, []);

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) {
      setPinError('Ingresa un PIN válido.');
      return;
    }
    setPinBusy(true);
    setPinError(null);
    try {
      if (pinStatus && !pinStatus.configured) {
        const updated = await setupAdminPin(pinInput.trim());
        setPinStatus(updated);
        unlockPin();
      } else {
        const ok = await verifyAdminPin(pinInput.trim());
        if (ok) {
          unlockPin();
        }
      }
      setPinInput('');
      setPinDialogOpen(false);
    } catch (err) {
      setPinError(getFriendlyErrorMessage(err, 'No se pudo validar el PIN.'));
    } finally {
      setPinBusy(false);
    }
  };

  const handlePhotoFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (form.fotos.length + files.length > BLUEPRINT_LIMITS.FOTOS_MAX_ITEMS) {
      setFormError(`Máximo ${BLUEPRINT_LIMITS.FOTOS_MAX_ITEMS} fotografías por producto.`);
      e.target.value = '';
      return;
    }

    setFormError(null);
    setAiStatusMsg(null);
    setUploadingPhoto(true);
    setDetectingColors(true);

    try {
      for (const file of files) {
        const resized = await fileToResizedBase64(file);
        setLastImagePayload(resized);

        const [storageUrl, detectedColors] = await Promise.all([
          uploadProductPhotoToStorage(file, form.id || 'catalogo'),
          detectColorsWithGemini(resized.imageBase64, resized.mimeType).catch(() => [] as string[]),
        ]);

        setForm((prev) => {
          const nextFotos = prev.fotos.includes(storageUrl)
            ? prev.fotos
            : [...prev.fotos, storageUrl].slice(0, BLUEPRINT_LIMITS.FOTOS_MAX_ITEMS);

          const mergedColors = [...prev.colores];
          for (const color of detectedColors) {
            const exists = mergedColors.some((c) => c.toLowerCase() === color.toLowerCase());
            if (!exists && mergedColors.length < BLUEPRINT_LIMITS.COLORES_MAX_ITEMS) {
              mergedColors.push(color);
            }
          }

          return { ...prev, fotos: nextFotos, colores: mergedColors };
        });

        if (detectedColors.length > 0) {
          setAiStatusMsg(
            `Foto guardada en Firebase Storage · Colores detectados: ${detectedColors.join(', ')}`
          );
        } else {
          setAiStatusMsg('Foto guardada en Firebase Storage.');
        }
      }
    } catch (err) {
      setFormError(
        getFriendlyErrorMessage(
          err,
          'Error al subir la fotografía a Firebase Storage o analizar colores.'
        )
      );
    } finally {
      setUploadingPhoto(false);
      setDetectingColors(false);
      e.target.value = '';
    }
  };

  const handleGenerateDescription = async () => {
    if (!form.nombre.trim()) {
      setFormError('Escribe primero el nombre del producto para generar la descripción.');
      return;
    }
    setGeneratingDesc(true);
    setFormError(null);
    try {
      const descripcion = await generateDescriptionWithGemini({
        nombre: form.nombre,
        categoria: form.categoria,
        colores: form.colores,
        precioVenta: form.precioVenta,
        imageBase64: lastImagePayload?.imageBase64,
        mimeType: lastImagePayload?.mimeType,
      });
      setForm((prev) => ({ ...prev, descripcion }));
      setAiStatusMsg('Descripción generada con Gemini. Puedes editarla libremente.');
    } catch (err) {
      setFormError(
        getFriendlyErrorMessage(err, 'No se pudo generar la descripción con Gemini.')
      );
    } finally {
      setGeneratingDesc(false);
    }
  };

  const addFoto = (urlToAdd: string) => {
    const clean = urlToAdd.trim().slice(0, BLUEPRINT_LIMITS.URL_MAX_LENGTH);
    if (!clean) return;
    if (form.fotos.length >= BLUEPRINT_LIMITS.FOTOS_MAX_ITEMS) {
      setFormError(`Máximo ${BLUEPRINT_LIMITS.FOTOS_MAX_ITEMS} fotografías por producto.`);
      return;
    }
    if (!form.fotos.includes(clean)) {
      setForm((prev) => ({ ...prev, fotos: [...prev.fotos, clean] }));
    }
    setNewFotoUrl('');
  };

  const addColor = () => {
    const clean = newColor.trim().slice(0, BLUEPRINT_LIMITS.COLOR_MAX_LENGTH);
    if (!clean) return;
    if (form.colores.length >= BLUEPRINT_LIMITS.COLORES_MAX_ITEMS) {
      setFormError(`Máximo ${BLUEPRINT_LIMITS.COLORES_MAX_ITEMS} colores por producto.`);
      return;
    }
    if (!form.colores.includes(clean)) {
      setForm((prev) => ({ ...prev, colores: [...prev.colores, clean] }));
    }
    setNewColor('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nombre.trim()) {
      setFormError('El nombre del producto es obligatorio.');
      return;
    }
    if (form.precioVenta < 0 || form.costoCompra < 0 || form.stock < 0) {
      setFormError('Precios y stock deben ser valores positivos o cero.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await saveProducto(uid, form);
      setModalOpen(false);
    } catch (err) {
      setFormError(getFriendlyErrorMessage(err, 'Error al guardar el producto.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!productToDelete || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteProducto(productToDelete.id);
      setProductToDelete(null);
    } catch (err) {
      setDeleteError(getFriendlyErrorMessage(err, 'Error al eliminar el producto.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* PIN Gate Banner for Hidden Fields */}
      <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          {pinUnlocked ? (
            <Unlock className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          ) : (
            <Lock className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
          )}
          <div className="text-xs">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {pinUnlocked
                ? 'Campos confidenciales desbloqueados'
                : 'Campos confidenciales protegidos por PIN'}
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              {' '}
              · Costo de compra y stock real exacto{' '}
              {pinUnlocked ? 'visibles para edición.' : 'ocultos hasta validar PIN.'}
            </span>
          </div>
        </div>

        {pinUnlocked ? (
          <button
            type="button"
            onClick={lockPin}
            className="min-h-[40px] px-4 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Bloquear campos
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setPinError(null);
              setPinDialogOpen(true);
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>
              {pinStatus && !pinStatus.configured ? 'Configurar PIN Admin' : 'Desbloquear con PIN'}
            </span>
          </button>
        )}
      </div>

      {/* PIN Modal */}
      {pinDialogOpen && !pinUnlocked && (
        <div className="fixed inset-0 z-[60] bg-slate-950/50 dark:bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handlePinSubmit}
            className="bg-white dark:bg-[#161D28] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {pinStatus && !pinStatus.configured
                  ? 'Configurar PIN inicial de Administrador'
                  : 'Verificar PIN de Administrador'}
              </h3>
              <button
                type="button"
                onClick={() => setPinDialogOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {pinStatus && !pinStatus.configured
                ? 'Define un PIN (4 a 12 caracteres) para proteger el costo de compra y el stock real exacto.'
                : 'Ingresa el PIN para desbloquear el costo de compra y el stock real exacto.'}
            </p>
            {pinError && (
              <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl p-3">
                {pinError}
              </div>
            )}
            <input
              type="password"
              inputMode="text"
              autoComplete="off"
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder={
                pinStatus && !pinStatus.configured
                  ? 'Crea un PIN (ej. 4829)'
                  : 'PIN de administrador'
              }
              className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPinDialogOpen(false)}
                className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={pinBusy}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-60 cursor-pointer"
              >
                {pinBusy
                  ? 'Validando...'
                  : pinStatus && !pinStatus.configured
                    ? 'Guardar y Desbloquear'
                    : 'Verificar PIN'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Search, Filter & Create */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, color o categoría..."
              className="w-full min-h-[44px] pl-10 pr-3 py-2 text-sm bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-2xl shrink-0">
            {(['todos', 'activos', 'inactivos'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === status
                    ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {status === 'todos' ? 'Todos' : status === 'activos' ? 'Activos' : 'Inactivos'}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo Producto</span>
        </button>
      </div>

      {/* Product Table */}
      {loading ? (
        <div className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl divide-y divide-slate-200 dark:divide-slate-800">
          {[1, 2, 3].map((n) => (
            <div key={n} className="p-4 flex items-center gap-4 animate-pulse">
              <div className="w-16 h-12 bg-slate-200 dark:bg-slate-800 rounded-xl shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
                <div className="h-3 bg-slate-100 dark:bg-slate-800/70 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-3">
          <Package className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Sin productos registrados
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Agrega tu primer producto subiendo fotos a Firebase Storage para detectar colores
              con Gemini Vision y generar su descripción automáticamente.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Crear Primer Producto</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#101620] text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-4">Producto</th>
                    <th className="py-3.5 px-4">Categoría &amp; Colores</th>
                    <th className="py-3.5 px-4 text-right">Costo Compra (PIN)</th>
                    <th className="py-3.5 px-4 text-right">Precio Venta</th>
                    <th className="py-3.5 px-4 text-right">Stock Real (PIN)</th>
                    <th className="py-3.5 px-4">Estado</th>
                    <th className="py-3.5 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 text-sm">
                  {visibleProducts.map((p) => (
                    <ProductRow
                      key={p.id}
                      producto={p}
                      pinUnlocked={pinUnlocked}
                      onEdit={openEdit}
                      onRequestDelete={handleRequestDelete}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {filtered.length > visibleCount && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="min-h-[44px] px-5 py-2.5 text-xs font-semibold bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl transition-colors cursor-pointer"
              >
                Cargar más productos ({filtered.length - visibleCount} restantes)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(productToDelete)}
        title="Eliminar producto"
        description={
          productToDelete
            ? `¿Seguro que deseas eliminar "${productToDelete.nombre}" del catálogo? Esta acción no se puede deshacer.`
            : ''
        }
        confirmLabel="Sí, eliminar producto"
        cancelLabel="Cancelar"
        variant="danger"
        busy={deleting}
        error={deleteError}
        onCancel={() => {
          setDeleteError(null);
          setProductToDelete(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 dark:bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161D28] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-4">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {form.id ? 'Editar Producto' : 'Nuevo Producto'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              {formError && (
                <div className="p-3.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl">
                  {formError}
                </div>
              )}
              {aiStatusMsg && (
                <div className="p-3.5 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl">
                  {aiStatusMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Nombre *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.NOMBRE_MAX_LENGTH}
                    value={form.nombre}
                    onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Categoría *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.CATEGORIA_MAX_LENGTH}
                    value={form.categoria}
                    onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div className="space-y-1.5 max-w-xs">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Precio de Venta (USD) *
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
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {/* Hidden / PIN-Protected Fields */}
              <div className="bg-slate-50 dark:bg-[#101620] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {pinUnlocked ? (
                      <Unlock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    )}
                    <span>Campos Ocultos (Solo Administrador con PIN)</span>
                  </div>
                  {!pinUnlocked && (
                    <button
                      type="button"
                      onClick={() => setPinDialogOpen(true)}
                      className="text-xs font-medium text-blue-700 dark:text-blue-400 underline cursor-pointer"
                    >
                      Desbloquear PIN
                    </button>
                  )}
                </div>

                {pinUnlocked ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Costo de Compra (USD) *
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
                        className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#161D28] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Stock Real Exacto *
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
                        className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#161D28] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    El costo de compra y el stock real exacto están protegidos. Desbloquea el PIN
                    para consultarlos o modificarlos.
                  </p>
                )}
              </div>

              {/* Fotos */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Fotos en Firebase Storage (máx. {BLUEPRINT_LIMITS.FOTOS_MAX_ITEMS})
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handlePhotoFilesSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPhoto || detectingColors}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingPhoto || detectingColors
                        ? 'Subiendo y detectando colores...'
                        : 'Subir foto (Storage + Gemini Vision)'}
                    </span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFotoUrl}
                    onChange={(e) => setNewFotoUrl(e.target.value)}
                    placeholder="O pega una URL externa de imagen..."
                    className="flex-1 min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <button
                    type="button"
                    onClick={() => addFoto(newFotoUrl)}
                    className="min-h-[42px] px-3.5 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    Agregar URL
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Catálogo estudio:</span>
                  {STUDIO_PRESET_PHOTOS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => addFoto(preset.url)}
                      className="underline hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                    >
                      + {preset.label}
                    </button>
                  ))}
                </div>

                {form.fotos.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 pt-1">
                    {form.fotos.map((url, idx) => (
                      <div
                        key={url + idx}
                        className="relative group rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#101620] overflow-hidden aspect-[4/3]"
                      >
                        <img
                          src={url}
                          alt={`Foto ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              fotos: prev.fotos.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute top-1 right-1 px-2 py-0.5 text-[11px] bg-slate-900/80 text-white rounded-lg hover:bg-red-600 cursor-pointer"
                        >
                          Quitar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Colores */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Colores (detectados automáticamente con Gemini Vision o agregados manualmente)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newColor}
                    onChange={(e) => setNewColor(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addColor();
                      }
                    }}
                    placeholder="Ej. Negro Mate, Blanco Marfil"
                    className="flex-1 min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <button
                    type="button"
                    onClick={addColor}
                    className="min-h-[42px] px-3.5 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    Agregar Color
                  </button>
                </div>
                {form.colores.length > 0 && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    {form.colores.map((c, idx) => (
                      <span
                        key={c + idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200"
                      >
                        <span>{c}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              colores: prev.colores.filter((_, i) => i !== idx),
                            }))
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

              {/* Descripción */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Descripción comercial (editable)
                  </label>
                  <button
                    type="button"
                    disabled={generatingDesc}
                    onClick={handleGenerateDescription}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {generatingDesc ? 'Generando con Gemini...' : 'Generar con Gemini'}
                    </span>
                  </button>
                </div>
                <textarea
                  rows={3}
                  maxLength={BLUEPRINT_LIMITS.DESCRIPCION_MAX_LENGTH}
                  value={form.descripcion}
                  onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                  placeholder="Describe las ventajas, materiales y detalles del producto..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={form.activo}
                  onChange={(e) => setForm({ ...form, activo: e.target.checked })}
                  className="rounded border-slate-300 dark:border-slate-700"
                />
                <span>Producto activo para ventas</span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200/80 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingPhoto}
                  className="min-h-[42px] px-5 py-2 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Guardando...' : form.id ? 'Guardar Cambios' : 'Crear Producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
