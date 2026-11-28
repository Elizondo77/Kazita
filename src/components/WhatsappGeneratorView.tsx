import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  MessageSquareShare,
  Search,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import type { Producto } from '../types';
import {
  fetchProductImageBlob,
  generateWhatsappPostWithGemini,
} from '../services/aiAndStorageService';
import {
  drawCollageToCanvas,
  renderCollageBlob,
  type CollageAspect,
  type CollageTheme,
} from '../services/collageBuilder';
import { getFriendlyErrorMessage } from '../utils/errorMessages';

interface WhatsappGeneratorViewProps {
  productos: Producto[];
  vendedorNombre: string;
}

type FormatoPost = 'destacado' | 'catalogo' | 'oferta';
type VisualTab = 'collage' | 'imagenes';

function formatCurrency(val: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(val);
}

function buildLocalWhatsappTemplate(
  selectedProductos: Producto[],
  formato: FormatoPost,
  notaExtra: string,
  vendedorNombre: string
): string {
  if (selectedProductos.length === 0) {
    return 'Selecciona uno o varios productos del listado para generar tu publicación lista para WhatsApp.';
  }

  if (formato === 'catalogo' || selectedProductos.length > 1) {
    const header =
      formato === 'oferta'
        ? `🔥 *Selección Especial — ${vendedorNombre}* 🔥`
        : `🛍️ *Catálogo Disponible — ${vendedorNombre}*`;
    const lines = [
      header,
      '',
      ...selectedProductos.map((p) => {
        const colores = p.colores.length > 0 ? ` · Colores: ${p.colores.join(', ')}` : '';
        const desc = p.descripcion
          ? `\n   _${p.descripcion.slice(0, 110)}${p.descripcion.length > 110 ? '...' : ''}_`
          : '';
        return `✅ *${p.nombre}* — *${formatCurrency(p.precioVenta)}*${colores}${desc}`;
      }),
      '',
      `📲 ${notaExtra.trim()}`,
    ].filter(Boolean);
    return lines.join('\n');
  }

  const p = selectedProductos[0];
  if (formato === 'oferta') {
    return [
      `🔥 *¡DISPONIBLE HOY! ${p.nombre}* 🔥`,
      `💰 Precio especial: *${formatCurrency(p.precioVenta)}*`,
      p.colores.length > 0 ? `🎨 Colores: ${p.colores.join(', ')}` : '',
      '',
      p.descripcion,
      '',
      `⚡ ${notaExtra.trim()}`,
      `👤 Atención directa: *${vendedorNombre}*`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `✨ *${p.nombre}* ✨`,
    `🏷️ ${p.categoria} · 💰 *${formatCurrency(p.precioVenta)}*`,
    p.colores.length > 0 ? `🎨 Colores: ${p.colores.join(', ')}` : '',
    '',
    p.descripcion,
    '',
    `📲 ${notaExtra.trim()}`,
    `👤 Asesor: *${vendedorNombre}*`,
  ]
    .filter(Boolean)
    .join('\n');
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function WhatsappGeneratorView({
  productos,
  vendedorNombre,
}: WhatsappGeneratorViewProps) {
  const activeProductos = useMemo(() => productos.filter((p) => p.activo), [productos]);

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    activeProductos[0] ? [activeProductos[0].id] : []
  );
  const [formato, setFormato] = useState<FormatoPost>('destacado');
  const [notaExtra, setNotaExtra] = useState(
    'Envíos rápidos y atención personalizada. Escríbeme para apartar el tuyo.'
  );

  useEffect(() => {
    if (activeProductos.length === 0) return;
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => activeProductos.some((p) => p.id === id));
      return valid.length > 0 ? valid : [activeProductos[0].id];
    });
  }, [activeProductos]);

  const filteredProductos = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return activeProductos;
    return activeProductos.filter(
      (p) => p.nombre.toLowerCase().includes(q) || p.categoria.toLowerCase().includes(q)
    );
  }, [activeProductos, deferredSearch]);

  const selectedProductos = useMemo(
    () => activeProductos.filter((p) => selectedIds.includes(p.id)),
    [activeProductos, selectedIds]
  );

  const [customText, setCustomText] = useState<string | null>(null);
  const [generatingGemini, setGeneratingGemini] = useState(false);
  const [geminiUsed, setGeminiUsed] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  const fallbackText = useMemo(
    () => buildLocalWhatsappTemplate(selectedProductos, formato, notaExtra, vendedorNombre),
    [selectedProductos, formato, notaExtra, vendedorNombre]
  );

  const displayMessage = customText !== null ? customText : fallbackText;

  const [visualTab, setVisualTab] = useState<VisualTab>('collage');
  const [collageAspect, setCollageAspect] = useState<CollageAspect>('cuadrado');
  const [collageTheme, setCollageTheme] = useState<CollageTheme>('claro');
  const [collageTitulo, setCollageTitulo] = useState('Colección Disponible');
  const [mostrarPrecios, setMostrarPrecios] = useState(true);
  const [mostrarColores, setMostrarColores] = useState(true);
  const [renderingCollage, setRenderingCollage] = useState(false);
  const [sharingBusy, setSharingBusy] = useState(false);
  const [copiedCollage, setCopiedCollage] = useState(false);
  const [visualStatus, setVisualStatus] = useState<string | null>(null);
  const [visualError, setVisualError] = useState<string | null>(null);
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (visualTab !== 'collage' || selectedProductos.length === 0 || !canvasRef.current) return;
    let cancelled = false;
    setRenderingCollage(true);
    setVisualError(null);

    void drawCollageToCanvas(canvasRef.current, {
      productos: selectedProductos,
      aspect: collageAspect,
      theme: collageTheme,
      titulo: collageTitulo,
      subtitulo: '',
      vendedorNombre,
      mostrarPrecios,
      mostrarColores,
    })
      .catch((err) => {
        if (!cancelled) {
          setVisualError(
            getFriendlyErrorMessage(err, 'No se pudo generar el collage visual.')
          );
        }
      })
      .finally(() => {
        if (!cancelled) setRenderingCollage(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    visualTab,
    selectedProductos,
    collageAspect,
    collageTheme,
    collageTitulo,
    vendedorNombre,
    mostrarPrecios,
    mostrarColores,
  ]);

  const toggleProduct = (id: string) => {
    setCustomText(null);
    setGeminiUsed(false);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllVisible = () => {
    setCustomText(null);
    setGeminiUsed(false);
    setSelectedIds(filteredProductos.map((p) => p.id));
  };

  const clearSelection = () => {
    setCustomText(null);
    setGeminiUsed(false);
    setSelectedIds([]);
  };

  const handleGenerateWithGemini = async () => {
    if (selectedProductos.length === 0) {
      setTextError('Selecciona al menos un producto para generar el texto con Gemini.');
      return;
    }
    setGeneratingGemini(true);
    setTextError(null);
    try {
      const texto = await generateWhatsappPostWithGemini({
        productos: selectedProductos.map((p) => ({
          nombre: p.nombre,
          categoria: p.categoria,
          precioVenta: p.precioVenta,
          descripcion: p.descripcion,
          colores: p.colores,
          stock: p.stock,
        })),
        formato,
        vendedorNombre,
        notaExtra,
      });
      setCustomText(texto);
      setGeminiUsed(true);
    } catch (err) {
      setTextError(
        getFriendlyErrorMessage(err, 'No se pudo generar la publicación con Gemini.')
      );
    } finally {
      setGeneratingGemini(false);
    }
  };

  const handleCopyText = async () => {
    await navigator.clipboard.writeText(displayMessage);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 1800);
  };

  const handleDownloadCollage = async () => {
    if (!canvasRef.current || selectedProductos.length === 0) return;
    setVisualError(null);
    setVisualStatus(null);
    try {
      const blob = await renderCollageBlob(canvasRef.current);
      triggerBlobDownload(blob, `collage_comerciopos_${Date.now()}.png`);
      setVisualStatus('Collage descargado en formato PNG listo para WhatsApp.');
    } catch (err) {
      setVisualError(getFriendlyErrorMessage(err, 'Error al descargar el collage.'));
    }
  };

  const handleCopyCollage = async () => {
    if (!canvasRef.current || selectedProductos.length === 0) return;
    setVisualError(null);
    setVisualStatus(null);
    try {
      const blob = await renderCollageBlob(canvasRef.current);
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedCollage(true);
        setVisualStatus('Collage copiado. Pega (Ctrl+V / Cmd+V) directamente en WhatsApp Web.');
        setTimeout(() => setCopiedCollage(false), 2000);
      } else {
        triggerBlobDownload(blob, `collage_comerciopos_${Date.now()}.png`);
        setVisualStatus(
          'Tu navegador no permite copiar imágenes al portapapeles; se descargó el PNG.'
        );
      }
    } catch (err) {
      setVisualError(
        getFriendlyErrorMessage(err, 'No se pudo copiar la imagen del collage.')
      );
    }
  };

  const handleShareCollageAndText = async () => {
    if (!canvasRef.current || selectedProductos.length === 0) return;
    setSharingBusy(true);
    setVisualError(null);
    setVisualStatus(null);
    try {
      const blob = await renderCollageBlob(canvasRef.current);
      const file = new File([blob], `catalogo_${Date.now()}.png`, { type: 'image/png' });

      if (
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: collageTitulo || 'Catálogo ComercioPOS',
          text: displayMessage,
          files: [file],
        });
        setVisualStatus('Collage y publicación compartidos correctamente.');
      } else {
        await navigator.clipboard.writeText(displayMessage);
        triggerBlobDownload(blob, `collage_comerciopos_${Date.now()}.png`);
        setVisualStatus(
          'Texto copiado al portapapeles y collage descargado en PNG. Adjúntalo en WhatsApp.'
        );
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setVisualError(getFriendlyErrorMessage(err, 'No se pudo compartir el collage.'));
    } finally {
      setSharingBusy(false);
    }
  };

  const selectedImages = useMemo(() => {
    const items: { key: string; productoNombre: string; precioVenta: number; url: string }[] = [];
    for (const p of selectedProductos) {
      p.fotos.forEach((url, idx) => {
        items.push({
          key: `${p.id}_${idx}`,
          productoNombre: p.nombre,
          precioVenta: p.precioVenta,
          url,
        });
      });
    }
    return items;
  }, [selectedProductos]);

  const handleShareAllSelectedImages = async () => {
    if (selectedImages.length === 0) return;
    setSharingBusy(true);
    setVisualError(null);
    setVisualStatus(null);

    try {
      const files: File[] = [];
      for (let i = 0; i < Math.min(selectedImages.length, 10); i++) {
        const item = selectedImages[i];
        const blob = await fetchProductImageBlob(item.url);
        const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
        const safeName = item.productoNombre
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .slice(0, 32);
        files.push(
          new File([blob], `${safeName}_${i + 1}.${ext}`, { type: blob.type || 'image/jpeg' })
        );
      }

      if (
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files })
      ) {
        await navigator.share({
          title: 'Productos ComercioPOS',
          text: displayMessage,
          files,
        });
        setVisualStatus(`${files.length} imagen(es) compartidas correctamente.`);
      } else {
        await navigator.clipboard.writeText(displayMessage);
        for (const f of files) {
          triggerBlobDownload(f, f.name);
        }
        setVisualStatus(
          `Texto copiado y ${files.length} imagen(es) descargadas para adjuntar en WhatsApp.`
        );
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setVisualError(
        getFriendlyErrorMessage(err, 'No se pudieron preparar las imágenes seleccionadas.')
      );
    } finally {
      setSharingBusy(false);
    }
  };

  const handleDownloadSingleImage = async (url: string, nombre: string) => {
    setVisualError(null);
    try {
      const blob = await fetchProductImageBlob(url);
      const ext = blob.type.includes('png') ? 'png' : 'jpg';
      const safeName = nombre.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40);
      triggerBlobDownload(blob, `${safeName}.${ext}`);
      setVisualStatus(`Imagen de "${nombre}" descargada.`);
    } catch (err) {
      setVisualError(getFriendlyErrorMessage(err, 'Error al descargar la imagen.'));
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(displayMessage)}`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column */}
      <div className="lg:col-span-5 bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 space-y-5 shadow-xs">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            1. Seleccionar Productos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Elige uno o varios productos para redactar la publicación con Gemini y armar su collage.
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto o categoría..."
              className="w-full min-h-[42px] pl-10 pr-3 py-2 text-sm bg-slate-50 dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:bg-white dark:focus:bg-[#101620]"
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {selectedProductos.length} de {activeProductos.length} seleccionados
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={selectAllVisible}
                className="font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Seleccionar todos
              </button>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="font-medium text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>
        </div>

        {activeProductos.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#101620] border border-slate-200 dark:border-slate-800 rounded-2xl">
            No hay productos activos disponibles en el catálogo.
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/80 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl">
            {filteredProductos.map((p) => {
              const checked = selectedIds.includes(p.id);
              const photo = p.fotos[0];
              const showFallback = !photo || failedThumbs[p.id];

              return (
                <label
                  key={p.id}
                  className={`perf-row-item flex items-center justify-between gap-3 p-2.5 cursor-pointer text-sm transition-colors ${
                    checked
                      ? 'bg-blue-50/70 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProduct(p.id)}
                      className="rounded border-slate-300 dark:border-slate-700 shrink-0"
                    />
                    <div className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#0F151F] overflow-hidden shrink-0 flex items-center justify-center">
                      {showFallback ? (
                        <ImageIcon className="w-4 h-4 text-slate-400" />
                      ) : (
                        <img
                          src={photo}
                          alt={p.nombre}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedThumbs((prev) => ({ ...prev, [p.id]: true }))
                          }
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {p.nombre}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {p.categoria}
                        {' · '}
                        <span
                          className={
                            p.stock <= 0
                              ? 'text-red-700 dark:text-red-400 font-medium'
                              : p.stock <= 5
                                ? 'text-amber-700 dark:text-amber-400 font-medium'
                                : 'text-emerald-700 dark:text-emerald-400 font-medium'
                          }
                        >
                          {p.stock <= 0
                            ? 'Agotado'
                            : p.stock <= 5
                              ? `Bajo (${p.stock})`
                              : `${p.stock} uds.`}
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                    {formatCurrency(p.precioVenta)}
                  </span>
                </label>
              );
            })}
          </div>
        )}

        <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Estilo del mensaje
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-2xl">
              {(
                [
                  { id: 'destacado', label: 'Destacado' },
                  { id: 'catalogo', label: 'Catálogo' },
                  { id: 'oferta', label: 'Oferta Flash' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setFormato(opt.id);
                    setCustomText(null);
                    setGeminiUsed(false);
                  }}
                  className={`min-h-[34px] px-2.5 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                    formato === opt.id
                      ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Llamado a la acción / Nota adicional
            </label>
            <textarea
              rows={2}
              value={notaExtra}
              onChange={(e) => {
                setNotaExtra(e.target.value);
                if (!geminiUsed) setCustomText(null);
              }}
              placeholder="Ej. Entregas hoy mismo, envíos a todo el país..."
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <button
            type="button"
            disabled={generatingGemini || selectedProductos.length === 0}
            onClick={() => void handleGenerateWithGemini()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {generatingGemini
                ? 'Redactando publicación con Gemini...'
                : 'Generar Texto Atractivo con Gemini'}
            </span>
          </button>
        </div>
      </div>

      {/* Right Column */}
      <div className="lg:col-span-7 space-y-6">
        <section className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquareShare className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                2. Texto listo para WhatsApp
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                · {geminiUsed ? 'Generado con Gemini' : 'Plantilla rápida (editable)'}
              </span>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {displayMessage.length} caracteres
            </span>
          </div>

          {textError && (
            <div className="p-3.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl">
              {textError}
            </div>
          )}

          <textarea
            rows={8}
            value={displayMessage}
            onChange={(e) => setCustomText(e.target.value)}
            aria-label="Texto de publicación para WhatsApp"
            className="w-full text-sm text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl p-4 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:bg-white dark:focus:bg-[#101620]"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={selectedProductos.length === 0}
              onClick={() => void handleCopyText()}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedText ? (
                <Check className="w-4 h-4 text-emerald-300" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copiedText ? 'Copiado' : 'Copiar'}</span>
            </button>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-emerald-600 text-white rounded-2xl hover:bg-emerald-700 transition-colors whitespace-nowrap"
            >
              <MessageSquareShare className="w-4 h-4" />
              <span>Abrir en WhatsApp</span>
            </a>

            {customText !== null && (
              <button
                type="button"
                onClick={() => {
                  setCustomText(null);
                  setGeminiUsed(false);
                }}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
              >
                Restaurar plantilla
              </button>
            )}
          </div>
        </section>

        <section className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                3. Collage e Imágenes para Compartir
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Crea un collage atractivo o comparte directamente las fotos de los productos
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-2xl">
              <button
                type="button"
                onClick={() => setVisualTab('collage')}
                className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                  visualTab === 'collage'
                    ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Collage</span>
              </button>
              <button
                type="button"
                onClick={() => setVisualTab('imagenes')}
                className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                  visualTab === 'imagenes'
                    ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Imágenes ({selectedImages.length})</span>
              </button>
            </div>
          </div>

          {visualStatus && (
            <div className="p-3 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl flex items-center justify-between gap-2">
              <span>{visualStatus}</span>
              <button
                type="button"
                onClick={() => setVisualStatus(null)}
                className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {visualError && (
            <div className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl">
              {visualError}
            </div>
          )}

          {selectedProductos.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#101620] border border-slate-200 dark:border-slate-800 rounded-2xl">
              Selecciona al menos un producto a la izquierda para generar el collage o compartir sus
              imágenes.
            </div>
          ) : visualTab === 'collage' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Título del collage
                  </label>
                  <input
                    type="text"
                    maxLength={50}
                    value={collageTitulo}
                    onChange={(e) => setCollageTitulo(e.target.value)}
                    placeholder="Ej. Novedades de Hoy"
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Formato
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-xl">
                    {(
                      [
                        { id: 'cuadrado', label: '1:1 Chat' },
                        { id: 'historia', label: 'Estado' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setCollageAspect(f.id)}
                        className={`px-2 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                          collageAspect === f.id
                            ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Tema visual
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-xl">
                    {(
                      [
                        { id: 'claro', label: 'Claro' },
                        { id: 'oscuro', label: 'Oscuro' },
                        { id: 'verde', label: 'Verde' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setCollageTheme(t.id)}
                        className={`px-2 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                          collageTheme === t.id
                            ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mostrarPrecios}
                    onChange={(e) => setMostrarPrecios(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-700"
                  />
                  <span>Mostrar precios</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mostrarColores}
                    onChange={(e) => setMostrarColores(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-700"
                  />
                  <span>Mostrar categoría y colores</span>
                </label>
                {selectedProductos.length > 6 && (
                  <span className="text-slate-500 dark:text-slate-400">
                    · Mostrando los primeros 6 productos en la cuadrícula
                  </span>
                )}
              </div>

              <div className="bg-slate-100 dark:bg-[#0D131C] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center relative">
                {renderingCollage && (
                  <div className="absolute top-3 right-3 px-2.5 py-1 text-[11px] font-medium bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl">
                    Actualizando collage...
                  </div>
                )}
                <canvas
                  ref={canvasRef}
                  className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white max-w-full h-auto ${
                    collageAspect === 'historia' ? 'max-h-[460px]' : 'max-h-[420px]'
                  }`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={sharingBusy || renderingCollage}
                  onClick={() => void handleShareCollageAndText()}
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-emerald-600 text-white rounded-2xl hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{sharingBusy ? 'Preparando...' : 'Compartir Collage + Texto'}</span>
                </button>

                <button
                  type="button"
                  disabled={renderingCollage}
                  onClick={() => void handleCopyCollage()}
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedCollage ? (
                    <Check className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>{copiedCollage ? 'Collage copiado' : 'Copiar Collage'}</span>
                </button>

                <button
                  type="button"
                  disabled={renderingCollage}
                  onClick={() => void handleDownloadCollage()}
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar PNG</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {selectedImages.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#101620] border border-slate-200 dark:border-slate-800 rounded-2xl">
                  Los productos seleccionados no tienen fotografías cargadas todavía.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-600 dark:text-slate-300">
                      {selectedImages.length} fotografía(s) de los productos seleccionados
                    </span>
                    <button
                      type="button"
                      disabled={sharingBusy}
                      onClick={() => void handleShareAllSelectedImages()}
                      className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-2xl hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>
                        {sharingBusy
                          ? 'Preparando imágenes...'
                          : 'Compartir Imágenes + Texto'}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {selectedImages.map((img) => (
                      <div
                        key={img.key}
                        className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50 dark:bg-[#101620] flex flex-col"
                      >
                        <div className="aspect-[4/3] bg-slate-100 dark:bg-[#0D131C] overflow-hidden">
                          <img
                            src={img.url}
                            alt={img.productoNombre}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-2.5 flex items-center justify-between gap-2 bg-white dark:bg-[#151C27] border-t border-slate-200/80 dark:border-slate-800">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                              {img.productoNombre}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(img.precioVenta)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void handleDownloadSingleImage(img.url, img.productoNombre)
                            }
                            aria-label={`Descargar imagen de ${img.productoNombre}`}
                            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
