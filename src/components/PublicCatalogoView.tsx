import { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Lock,
  MessageCircle,
  RefreshCw,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import type { CatalogoPublicoItem, TiendaPublica } from '../types';
import {
  buildWhatsAppInquiryUrl,
  getTiendaPublica,
  subscribeCatalogoPublico,
} from '../services/firestoreService';
import { useTheme } from '../hooks/useTheme';
import { getFriendlyErrorMessage } from '../utils/errorMessages';
import { ThemeToggle } from './ThemeToggle';

interface PublicCatalogoViewProps {
  slug: string;
  isPreviewAuthenticated?: boolean;
  onExitPublicCatalog: () => void;
}

const PAGE_SIZE = 24;

function formatPrice(value: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(value);
}

function ProductImageFrame({
  fotos,
  nombre,
  disponible,
  pocoStock,
  onOpenDetail,
}: {
  fotos: string[];
  nombre: string;
  disponible: boolean;
  pocoStock: boolean;
  onOpenDetail?: () => void;
}) {
  const [idx, setIdx] = useState(0);
  const [broken, setBroken] = useState<Record<number, boolean>>({});
  const validIndex = fotos.length > 0 ? Math.min(idx, fotos.length - 1) : 0;
  const currentUrl = fotos[validIndex];

  return (
    <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-[#0F151F] overflow-hidden group">
      {currentUrl && !broken[validIndex] ? (
        <img
          src={currentUrl}
          alt={nombre}
          loading="lazy"
          decoding="async"
          onClick={onOpenDetail}
          onError={() => setBroken((prev) => ({ ...prev, [validIndex]: true }))}
          className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
            onOpenDetail ? 'cursor-pointer' : ''
          }`}
        />
      ) : (
        <div
          onClick={onOpenDetail}
          className={`w-full h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 gap-2 ${
            onOpenDetail ? 'cursor-pointer' : ''
          }`}
        >
          <ImageOff className="w-8 h-8 stroke-[1.5]" />
          <span className="text-xs">Sin fotografía</span>
        </div>
      )}

      {!disponible && (
        <div className="absolute top-3 left-3 px-2.5 py-1 bg-slate-900/85 text-white text-xs font-medium rounded-xl">
          Agotado
        </div>
      )}
      {disponible && pocoStock && (
        <div className="absolute top-3 left-3 px-2.5 py-1 bg-amber-500/95 text-slate-950 text-xs font-semibold rounded-xl">
          Últimas unidades
        </div>
      )}

      {fotos.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Foto anterior"
            onClick={(e) => {
              e.stopPropagation();
              setIdx((prev) => (prev - 1 + fotos.length) % fotos.length);
            }}
            className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 dark:bg-slate-900/85 text-slate-800 dark:text-slate-100 flex items-center justify-center shadow-sm hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Siguiente foto"
            onClick={(e) => {
              e.stopPropagation();
              setIdx((prev) => (prev + 1) % fotos.length);
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 dark:bg-slate-900/85 text-slate-800 dark:text-slate-100 flex items-center justify-center shadow-sm hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <div className="absolute bottom-2.5 inset-x-0 flex justify-center gap-1.5 pointer-events-none">
            {fotos.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === validIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/60'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

interface PublicProductCardProps {
  item: CatalogoPublicoItem;
  chosenColor?: string;
  hasWhatsapp: boolean;
  whatsappNumber: string;
  storeTitle: string;
  onSelectColor: (itemId: string, color: string) => void;
  onOpenDetail: (item: CatalogoPublicoItem) => void;
}

const PublicProductCard = memo(function PublicProductCard({
  item,
  chosenColor,
  hasWhatsapp,
  whatsappNumber,
  storeTitle,
  onSelectColor,
  onOpenDetail,
}: PublicProductCardProps) {
  const waUrl = hasWhatsapp
    ? buildWhatsAppInquiryUrl(whatsappNumber, {
        productName: item.nombre,
        price: item.precioVenta,
        color: chosenColor,
        storeName: storeTitle,
      })
    : undefined;

  return (
    <article className="perf-list-item bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden flex flex-col transition-shadow hover:shadow-md shadow-xs">
      <ProductImageFrame
        fotos={item.fotos}
        nombre={item.nombre}
        disponible={item.disponible}
        pocoStock={item.pocoStock}
        onOpenDetail={() => onOpenDetail(item)}
      />

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {item.categoria}
              </div>
              <h2
                onClick={() => onOpenDetail(item)}
                className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug cursor-pointer hover:underline"
              >
                {item.nombre}
              </h2>
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
              {formatPrice(item.precioVenta)}
            </div>
          </div>

          {item.descripcion && (
            <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
              {item.descripcion}
            </p>
          )}

          {item.colores.length > 0 && (
            <div className="space-y-1.5 pt-0.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Colores:{' '}
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {chosenColor}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {item.colores.map((color) => {
                  const isSelected = chosenColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => onSelectColor(item.id, color)}
                      className={`px-2.5 py-1 text-xs rounded-xl border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-700 dark:bg-blue-600 text-white border-blue-700 dark:border-blue-600 font-medium'
                          : 'bg-slate-50 dark:bg-[#101620] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {color}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2">
          {hasWhatsapp && waUrl ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-sm font-semibold bg-emerald-600 text-white rounded-2xl hover:bg-emerald-700 active:scale-[0.99] transition-all"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>Consultar por WhatsApp</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 rounded-2xl cursor-not-allowed"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>WhatsApp no configurado</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenDetail(item)}
            className="px-3.5 min-h-[44px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-2xl transition-colors cursor-pointer shrink-0"
          >
            Detalles
          </button>
        </div>
      </div>
    </article>
  );
});

export function PublicCatalogoView({
  slug,
  isPreviewAuthenticated = false,
  onExitPublicCatalog,
}: PublicCatalogoViewProps) {
  const { isDark, toggleTheme } = useTheme();
  const [items, setItems] = useState<CatalogoPublicoItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [tienda, setTienda] = useState<TiendaPublica | null>(null);
  const [loadingTienda, setLoadingTienda] = useState(true);

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedColors, setSelectedColors] = useState<Record<string, string>>({});
  const [detailItem, setDetailItem] = useState<CatalogoPublicoItem | null>(null);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [deferredSearch, selectedCategory]);

  useEffect(() => {
    setLoadingItems(true);
    setLoadError(null);
    const unsub = subscribeCatalogoPublico(
      (list) => {
        setItems(list);
        setLoadingItems(false);
      },
      (err) => {
        setLoadError(
          getFriendlyErrorMessage(
            err,
            'No pudimos cargar el catálogo en este momento. Intenta de nuevo.'
          )
        );
        setLoadingItems(false);
      }
    );
    return () => unsub();
  }, [retryNonce]);

  useEffect(() => {
    let active = true;
    setLoadingTienda(true);
    getTiendaPublica(slug)
      .then((data) => {
        if (!active) return;
        setTienda(data);
        setLoadingTienda(false);
      })
      .catch(() => {
        if (active) setLoadingTienda(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.categoria) set.add(item.categoria);
    }
    return ['Todas', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory !== 'Todas' && item.categoria !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.nombre.toLowerCase().includes(q) ||
        item.descripcion.toLowerCase().includes(q) ||
        item.categoria.toLowerCase().includes(q) ||
        item.colores.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [items, deferredSearch, selectedCategory]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  );

  const storeTitle = tienda?.nombreTienda || 'Catálogo ComercioPOS';
  const advisorName = tienda?.vendedorNombre || null;
  const whatsappNumber = tienda?.whatsapp || '';
  const hasWhatsapp = whatsappNumber.length >= 7;

  const getChosenColor = (item: CatalogoPublicoItem): string | undefined => {
    return selectedColors[item.id] ?? item.colores[0];
  };

  const handleSelectColor = useCallback((itemId: string, color: string) => {
    setSelectedColors((prev) => ({ ...prev, [itemId]: color }));
  }, []);

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Compact Sticky Header (<= 56px) */}
      <header className="h-14 sticky top-0 z-30 bg-white/95 dark:bg-[#131924]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-blue-700 dark:bg-blue-600 text-white flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {storeTitle}
            </div>
            {advisorName && (
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Asesor: {advisorName}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle isDark={isDark} onToggle={toggleTheme} />
          <button
            type="button"
            onClick={onExitPublicCatalog}
            className="inline-flex items-center gap-1.5 px-3 min-h-[38px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-2xl transition-colors shrink-0 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{isPreviewAuthenticated ? 'Volver al panel' : 'Acceso equipo'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
        {/* Store Intro & WhatsApp Status */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {storeTitle}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                {tienda?.mensajeBienvenida ||
                  'Explora nuestros productos disponibles, elige tu color favorito y consúltanos directo por WhatsApp.'}
              </p>
            </div>
            {hasWhatsapp && (
              <a
                href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
                  `Hola ${advisorName || ''}, estoy viendo tu catálogo (${storeTitle}) y quiero hacer una consulta.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-sm font-semibold bg-emerald-600 text-white rounded-2xl hover:bg-emerald-700 transition-colors shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Chat directo por WhatsApp</span>
              </a>
            )}
          </div>

          {!loadingTienda && !hasWhatsapp && (
            <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-2xl text-xs sm:text-sm text-amber-900 dark:text-amber-200">
              Este enlace público aún no tiene un número de WhatsApp configurado. El vendedor puede
              agregar su número desde la sección <span className="font-semibold">Ajustes</span> de
              la app.
            </div>
          )}
        </section>

        {/* Search & Category Controls */}
        <section className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto, color o categoría..."
              className="w-full pl-10 pr-4 min-h-[44px] text-sm bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          {categories.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 min-h-[40px] text-xs font-medium rounded-2xl border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-700 dark:bg-blue-600 text-white border-blue-700 dark:border-blue-600'
                        : 'bg-white dark:bg-[#151C27] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Product Grid */}
        {loadingItems ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-200 dark:bg-slate-800" />
                <div className="p-4 space-y-3">
                  <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
                  <div className="h-3 bg-slate-100 dark:bg-slate-800/70 rounded w-full" />
                  <div className="h-10 bg-slate-200 dark:bg-slate-800 rounded-2xl w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-4">
            <p className="text-sm text-red-600 dark:text-red-400">{loadError}</p>
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-2xl cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reintentar</span>
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-2">
            <ShoppingBag className="w-8 h-8 text-slate-400 mx-auto" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              No encontramos productos disponibles
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Intenta limpiar tu búsqueda o seleccionar otra categoría.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {visibleItems.map((item) => (
                <PublicProductCard
                  key={item.id}
                  item={item}
                  chosenColor={getChosenColor(item)}
                  hasWhatsapp={hasWhatsapp}
                  whatsappNumber={whatsappNumber}
                  storeTitle={storeTitle}
                  onSelectColor={handleSelectColor}
                  onOpenDetail={setDetailItem}
                />
              ))}
            </div>

            {filteredItems.length > visibleCount && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="min-h-[44px] px-5 py-2.5 text-xs font-semibold bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl transition-colors cursor-pointer"
                >
                  Ver más productos ({filteredItems.length - visibleCount} restantes)
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Mobile-friendly Bottom Sheet / Modal Detail View */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 dark:bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="bg-white dark:bg-[#161D28] w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200/80 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 bg-white/95 dark:bg-[#161D28]/95 backdrop-blur px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <div className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {detailItem.categoria}
              </div>
              <button
                type="button"
                aria-label="Cerrar detalle"
                onClick={() => setDetailItem(null)}
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ProductImageFrame
              fotos={detailItem.fotos}
              nombre={detailItem.nombre}
              disponible={detailItem.disponible}
              pocoStock={detailItem.pocoStock}
            />

            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
                  {detailItem.nombre}
                </h2>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                  {formatPrice(detailItem.precioVenta)}
                </div>
              </div>

              {detailItem.descripcion && (
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {detailItem.descripcion}
                </p>
              )}

              {detailItem.colores.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Selecciona un color para consultar:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {detailItem.colores.map((color) => {
                      const chosen = getChosenColor(detailItem) === color;
                      return (
                        <button
                          key={color}
                          type="button"
                          onClick={() => handleSelectColor(detailItem.id, color)}
                          className={`px-3 min-h-[38px] text-xs rounded-xl border transition-colors cursor-pointer ${
                            chosen
                              ? 'bg-blue-700 dark:bg-blue-600 text-white border-blue-700 dark:border-blue-600 font-medium'
                              : 'bg-slate-50 dark:bg-[#101620] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {color}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-2">
                {hasWhatsapp ? (
                  <a
                    href={buildWhatsAppInquiryUrl(whatsappNumber, {
                      productName: detailItem.nombre,
                      price: detailItem.precioVenta,
                      color: getChosenColor(detailItem),
                      storeName: storeTitle,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-5 min-h-[48px] text-sm font-semibold bg-emerald-600 text-white rounded-2xl hover:bg-emerald-700 transition-colors"
                  >
                    <MessageCircle className="w-5 h-5" />
                    <span>Consultar por WhatsApp</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="w-full inline-flex items-center justify-center gap-2 px-5 min-h-[48px] text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 rounded-2xl cursor-not-allowed"
                  >
                    <MessageCircle className="w-5 h-5" />
                    <span>WhatsApp del vendedor no configurado</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <footer className="border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131924] py-5 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        {storeTitle} · Catálogo digital en vivo
      </footer>
    </div>
  );
}
