import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  Globe,
  MessageCircle,
  Minus,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Encargo,
  KazitaStoreConfig,
  Producto,
  Vendedor,
  Venta,
} from '../types';
import type { CreateEncargoPayload } from '../services/kazitaStore';
import { buildWhatsAppInquiryUrl, normalizeWhatsappDigits } from '../services/firestoreService';
import { formatMoney } from '../utils/currency';
import { KazitaLogo } from './KazitaLogo';
import { ProductThumb } from './ProductThumb';
import { ThemeToggle } from './ThemeToggle';

interface KazitaCatalogoVivoViewProps {
  config: KazitaStoreConfig;
  productos: Producto[];
  vendedores?: Vendedor[];
  isDark: boolean;
  onToggleTheme: () => void;
  onRegistrarVenta: (params: {
    vendedorId: string;
    items: { productoId: string; cantidad: number }[];
    origen?: 'mostrador' | 'catalogo';
  }) => Venta;
  onCrearEncargo: (payload: CreateEncargoPayload) => Encargo;
  onNavigateToEncargos?: () => void;
  onExitCatalog?: () => void;
  onOpenFullScreenRoute?: () => void;
  embedded?: boolean;
}

interface CartLine {
  productoId: string;
  cantidad: number;
}

export function KazitaCatalogoVivoView({
  config,
  productos,
  vendedores = [],
  isDark,
  onToggleTheme,
  onRegistrarVenta,
  onCrearEncargo,
  onNavigateToEncargos,
  onExitCatalog,
  onOpenFullScreenRoute,
  embedded = true,
}: KazitaCatalogoVivoViewProps) {
  const [search, setSearch] = useState('');
  const [categoria, setCategoria] = useState('Todas');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCatalogMsg, setCopiedCatalogMsg] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);

  const sellersWithWhatsapp = useMemo(
    () =>
      vendedores.filter(
        (v) => v.activo && normalizeWhatsappDigits(v.whatsapp || '').length >= 7
      ),
    [vendedores]
  );
  const [selectedSellerId, setSelectedSellerId] = useState<string>(
    () => sellersWithWhatsapp[0]?.id || ''
  );
  const activeSellerContact = useMemo(
    () =>
      sellersWithWhatsapp.find((v) => v.id === selectedSellerId) ||
      sellersWithWhatsapp[0] ||
      null,
    [sellersWithWhatsapp, selectedSellerId]
  );

  const [clienteNombreCompra, setClienteNombreCompra] = useState('');
  const [checkoutSuccess, setCheckoutSuccess] = useState<string | null>(null);
  const [checkoutWaUrl, setCheckoutWaUrl] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Encargo modal state for out-of-stock products
  const [encargoProduct, setEncargoProduct] = useState<Producto | null>(null);
  const [encargoQty, setEncargoQty] = useState(1);
  const [encargoCliente, setEncargoCliente] = useState('');
  const [encargoTelefono, setEncargoTelefono] = useState('');
  const [encargoNota, setEncargoNota] = useState('');
  const [encargoSuccess, setEncargoSuccess] = useState<Encargo | null>(null);

  const activeProducts = useMemo(
    () => productos.filter((p) => p.activo),
    [productos]
  );

  const categorias = useMemo(() => {
    const set = new Set(activeProducts.map((p) => p.categoria || 'General'));
    return ['Todas', ...Array.from(set)];
  }, [activeProducts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (categoria !== 'Todas' && (p.categoria || 'General') !== categoria) {
        return false;
      }
      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        p.categoria.toLowerCase().includes(q) ||
        p.descripcion.toLowerCase().includes(q) ||
        p.colores.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [activeProducts, categoria, search]);

  const prodMap = useMemo(
    () => new Map(activeProducts.map((p) => [p.id, p])),
    [activeProducts]
  );

  const cartDetails = useMemo(() => {
    return cart
      .map((line) => {
        const prod = prodMap.get(line.productoId);
        if (!prod || prod.stock <= 0) return null;
        const cantidad = Math.min(line.cantidad, prod.stock);
        if (cantidad <= 0) return null;
        return {
          prod,
          cantidad,
          subtotal: Number((prod.precioVenta * cantidad).toFixed(2)),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [cart, prodMap]);

  const cartTotal = useMemo(
    () => cartDetails.reduce((acc, item) => acc + item.subtotal, 0),
    [cartDetails]
  );
  const cartCount = useMemo(
    () => cartDetails.reduce((acc, item) => acc + item.cantidad, 0),
    [cartDetails]
  );

  const publicUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/c/${config.slug}`
      : `https://kazita.app/c/${config.slug}`;

  const storeWaDigits = normalizeWhatsappDigits(config.whatsapp);
  const effectiveWaDigits = activeSellerContact
    ? normalizeWhatsappDigits(activeSellerContact.whatsapp || '')
    : storeWaDigits;

  const shareCatalogMessage = useMemo(() => {
    const featured = activeProducts.slice(0, 8).map((p) => {
      const status =
        p.stock > 0
          ? `${formatMoney(p.precioVenta)} (${p.stock} disp.)`
          : p.permitirEncargoSinStock !== false
            ? `${formatMoney(p.precioVenta)} (Por encargo)`
            : `${formatMoney(p.precioVenta)} (Agotado)`;
      return `• ${p.nombre}: ${status}`;
    });
    const extra =
      activeProducts.length > 8
        ? `...y ${activeProducts.length - 8} productos más disponibles.`
        : '';

    return [
      `🛍️ *${config.nombreComercio}* — Catálogo Interactivo en Vivo`,
      config.mensajeBienvenida,
      '',
      ...featured,
      extra,
      '',
      `👉 Tocá este enlace para ver stock en tiempo real, filtrar y armar tu pedido:`,
      publicUrl,
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n');
  }, [activeProducts, config.mensajeBienvenida, config.nombreComercio, publicUrl]);

  const whatsappCatalogShareUrl = `https://wa.me/?text=${encodeURIComponent(shareCatalogMessage)}`;
  const telegramShareUrl = `https://t.me/share/url?url=${encodeURIComponent(publicUrl)}&text=${encodeURIComponent(
    `🛍️ ${config.nombreComercio} — Catálogo Interactivo en Vivo\n${config.mensajeBienvenida}`
  )}`;
  const facebookShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(publicUrl)}`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCopyFullCatalogMessage = async () => {
    try {
      await navigator.clipboard.writeText(shareCatalogMessage);
      setCopiedCatalogMsg(true);
      setTimeout(() => setCopiedCatalogMsg(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleNativeShareOtherNetworks = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${config.nombreComercio} · Catálogo Interactivo`,
          text: shareCatalogMessage,
          url: publicUrl,
        });
        return;
      } catch {
        // user dismissed or unsupported; fall back to inline social options
      }
    }
    setShareMenuOpen((prev) => !prev);
  };

  const addToCart = (prod: Producto) => {
    if (prod.stock <= 0) return;
    setCheckoutSuccess(null);
    setCheckoutError(null);
    setCart((prev) => {
      const existing = prev.find((l) => l.productoId === prod.id);
      if (!existing) return [...prev, { productoId: prod.id, cantidad: 1 }];
      if (existing.cantidad >= prod.stock) return prev;
      return prev.map((l) =>
        l.productoId === prod.id ? { ...l, cantidad: l.cantidad + 1 } : l
      );
    });
  };

  const updateCartQty = (productoId: string, delta: number) => {
    const prod = prodMap.get(productoId);
    const maxStock = prod?.stock ?? 0;
    setCart((prev) =>
      prev
        .map((l) => {
          if (l.productoId !== productoId) return l;
          const next = Math.min(maxStock, l.cantidad + delta);
          return next > 0 ? { ...l, cantidad: next } : null;
        })
        .filter((l): l is CartLine => Boolean(l))
    );
  };

  const handleConfirmCatalogPurchase = (e: React.FormEvent) => {
    e.preventDefault();
    if (cartDetails.length === 0) return;
    setCheckoutError(null);
    try {
      const customerName = clienteNombreCompra.trim();
      const orderLines = cartDetails
        .map(
          (d) =>
            `• ${d.cantidad}x ${d.prod.nombre} (${formatMoney(d.subtotal)})`
        )
        .join('\n');
      const venta = onRegistrarVenta({
        vendedorId: 'catalogo_online',
        items: cartDetails.map((d) => ({
          productoId: d.prod.id,
          cantidad: d.cantidad,
        })),
        origen: 'catalogo',
      });
      setCart([]);
      setCartOpen(false);
      setCheckoutSuccess(
        `Pedido confirmado (${formatMoney(venta.totalVenta)})${
          customerName ? ` para ${customerName}` : ''
        }. El stock en vivo se descontó automáticamente.`
      );
      if (effectiveWaDigits.length >= 7) {
        const waOrderMsg = [
          `Hola${activeSellerContact ? ` ${activeSellerContact.nombre}` : ''}, confirmé este pedido desde el catálogo interactivo de *${config.nombreComercio}*:`,
          orderLines,
          `Total: ${formatMoney(venta.totalVenta)}`,
          customerName ? `Cliente: ${customerName}` : '',
        ]
          .filter(Boolean)
          .join('\n');
        setCheckoutWaUrl(
          `https://wa.me/${effectiveWaDigits}?text=${encodeURIComponent(waOrderMsg)}`
        );
      } else {
        setCheckoutWaUrl(null);
      }
      setClienteNombreCompra('');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'No se pudo procesar el pedido.');
    }
  };

  const openEncargoModal = (prod: Producto) => {
    if (prod.permitirEncargoSinStock === false) return;
    setEncargoProduct(prod);
    setEncargoQty(1);
    setEncargoCliente('');
    setEncargoTelefono('');
    setEncargoNota('');
  };

  const handleSubmitEncargo = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !encargoProduct ||
      encargoProduct.permitirEncargoSinStock === false ||
      !encargoCliente.trim() ||
      !encargoTelefono.trim()
    ) {
      return;
    }
    const created = onCrearEncargo({
      productoId: encargoProduct.id,
      cantidad: encargoQty,
      clienteNombre: encargoCliente,
      clienteTelefono: encargoTelefono,
      notaConsulta:
        encargoNota.trim() ||
        'Solicitado desde el Catálogo en Vivo por producto sin stock.',
      origen: 'catalogo',
      vendedorId: activeSellerContact?.id,
    });
    setEncargoProduct(null);
    setEncargoSuccess(created);
  };

  return (
    <div
      className={
        embedded
          ? 'space-y-6'
          : 'min-h-screen bg-[#E5E7EB] dark:bg-[#071310] text-slate-900 dark:text-slate-100 pb-24'
      }
    >
      {/* Top Bar (Standalone vs Embedded Preview) */}
      {!embedded && (
        <header className="sticky top-0 z-30 bg-[#064E3B] text-white border-b border-emerald-900/60 px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {onExitCatalog && (
              <button
                type="button"
                onClick={onExitCatalog}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/12 hover:bg-white/20 text-white rounded-xl cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Volver al Panel</span>
              </button>
            )}
            <KazitaLogo size="sm" variant="inverted" />
            <span className="text-emerald-300/70">/</span>
            <span className="font-bold text-sm sm:text-base truncate">
              {config.nombreComercio}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Carrito ({cartCount})</span>
            </button>
          </div>
        </header>
      )}

      <div className={embedded ? 'space-y-5' : 'max-w-6xl mx-auto p-4 sm:p-8 space-y-6'}>
        {/* Public Store Banner & Simulated Live Link */}
        <section className="bg-[#064E3B] dark:bg-[#053D2E] text-white rounded-3xl p-5 sm:p-7 space-y-4 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-200">
                <span className="w-2 h-2 rounded-full bg-[#F97316]" />
                <span>Catálogo Interactivo con Stock en Vivo · Vista Cliente</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {config.nombreComercio}
              </h1>
              <p className="text-xs sm:text-sm text-emerald-100/90 max-w-2xl">
                {config.mensajeBienvenida}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {embedded && onOpenFullScreenRoute && (
                <button
                  type="button"
                  onClick={onOpenFullScreenRoute}
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white/14 hover:bg-white/22 text-white rounded-2xl cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir enlace público</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>
                  Mi Carrito ({cartCount}) · {formatMoney(cartTotal)}
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-3 pt-3 border-t border-white/15">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs text-emerald-100 min-w-0">
                <Globe className="w-4 h-4 text-[#F97316] shrink-0" />
                <span className="font-mono truncate">{publicUrl}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={whatsappCatalogShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-[#25D366] hover:bg-[#1EBE5D] text-slate-950 rounded-xl transition-colors shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Enviar a WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleNativeShareOtherNetworks()}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 text-white rounded-xl cursor-pointer shrink-0"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Otras redes</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-white text-[#064E3B] hover:bg-emerald-50 rounded-xl cursor-pointer shrink-0"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Enlace copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar enlace</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {shareMenuOpen && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10 text-xs">
                <span className="text-emerald-200/90 font-medium mr-1">
                  Compartir catálogo en:
                </span>
                <a
                  href={telegramShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 bg-white/12 hover:bg-white/20 text-white font-semibold rounded-xl"
                >
                  <span>Telegram</span>
                </a>
                <a
                  href={facebookShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 bg-white/12 hover:bg-white/20 text-white font-semibold rounded-xl"
                >
                  <span>Facebook</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyFullCatalogMessage()}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 bg-white/12 hover:bg-white/20 text-white font-semibold rounded-xl cursor-pointer"
                >
                  {copiedCatalogMsg ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Catálogo copiado para Instagram / TikTok</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar catálogo completo (Instagram / TikTok)</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Feedback Banners */}
        {checkoutSuccess && (
          <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-emerald-900 dark:text-emerald-100">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{checkoutSuccess}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {checkoutWaUrl && (
                <a
                  href={checkoutWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-xl"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>Enviar pedido por WhatsApp</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setCheckoutSuccess(null);
                  setCheckoutWaUrl(null);
                }}
                className="p-1.5 text-emerald-700 dark:text-emerald-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {encargoSuccess && (
          <div className="bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800/70 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-slate-900 dark:text-slate-100">
            <div className="flex items-start sm:items-center gap-2.5">
              <ClipboardList className="w-5 h-5 text-[#F97316] shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <span className="font-bold">¡Encargo enviado!</span>{' '}
                <span>
                  {encargoSuccess.cantidad}× {encargoSuccess.productoNombre} a nombre de{' '}
                  {encargoSuccess.clienteNombre} ({formatMoney(encargoSuccess.totalEncargo)}).
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {effectiveWaDigits.length >= 7 && (
                <a
                  href={`https://wa.me/${effectiveWaDigits}?text=${encodeURIComponent(
                    `Hola${activeSellerContact ? ` ${activeSellerContact.nombre}` : ''}, soy ${encargoSuccess.clienteNombre} (${encargoSuccess.clienteTelefono}). Acabo de enviar un encargo de ${encargoSuccess.cantidad}x ${encargoSuccess.productoNombre} desde ${config.nombreComercio}.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-[#25D366] hover:bg-[#1EBE5D] text-slate-950 rounded-xl"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Avisar por WhatsApp</span>
                </a>
              )}
              {onNavigateToEncargos && (
                <button
                  type="button"
                  onClick={() => {
                    setEncargoSuccess(null);
                    onNavigateToEncargos();
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 text-xs font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-xl cursor-pointer"
                >
                  Ver en Encargos
                </button>
              )}
              <button
                type="button"
                onClick={() => setEncargoSuccess(null)}
                className="p-1.5 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Search & Category Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto, categoría o color..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#064E3B]/30"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {categorias.map((cat) => {
              const active = categoria === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoria(cat)}
                  className={`min-h-[42px] px-4 py-2 text-xs font-semibold rounded-2xl whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#064E3B] text-white'
                      : 'bg-white dark:bg-[#0E1E19] text-[#475569] dark:text-slate-300 border border-slate-200 dark:border-emerald-900/60'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Seller WhatsApp Selector */}
        {sellersWithWhatsapp.length > 0 && (
          <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <MessageCircle className="w-4 h-4 text-[#064E3B] dark:text-emerald-400 shrink-0" />
              <span>Asesor de ventas por WhatsApp:</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {sellersWithWhatsapp.map((seller) => {
                const selected = activeSellerContact?.id === seller.id;
                return (
                  <button
                    key={seller.id}
                    type="button"
                    onClick={() => setSelectedSellerId(seller.id)}
                    className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#064E3B] text-white'
                        : 'bg-slate-100 dark:bg-[#071310] text-[#475569] dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {seller.nombre}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-12 text-center text-sm text-[#475569] dark:text-slate-400">
            No encontramos productos que coincidan con tu búsqueda.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProducts.map((p) => {
              const outOfStock = p.stock <= 0;
              const allowsEncargo = p.permitirEncargoSinStock !== false;
              const lowStock = p.stock > 0 && p.stock <= p.stockMinimo;
              const inCart = cartDetails.find((d) => d.prod.id === p.id);
              const waUrl =
                effectiveWaDigits.length >= 7
                  ? buildWhatsAppInquiryUrl(effectiveWaDigits, {
                      productName: p.nombre,
                      price: p.precioVenta,
                      storeName: config.nombreComercio,
                    })
                  : null;

              return (
                <article
                  key={p.id}
                  className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[16/10] bg-slate-100 dark:bg-[#071310] overflow-hidden relative">
                      <ProductThumb
                        src={p.fotos[0]}
                        alt={p.nombre}
                        categoria={p.categoria}
                      />
                    </div>

                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#475569] dark:text-slate-400">
                          {p.categoria}
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              outOfStock
                                ? 'bg-red-600'
                                : lowStock
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600'
                            }`}
                          />
                          <span
                            className={
                              outOfStock
                                ? 'text-red-600 dark:text-red-400'
                                : lowStock
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                            }
                          >
                            {outOfStock
                              ? allowsEncargo
                                ? 'Agotado · Por encargo'
                                : 'Agotado · Sin encargo'
                              : lowStock
                                ? `Últimas ${p.stock} uds.`
                                : `Disponible (${p.stock} uds.)`}
                          </span>
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                        {p.nombre}
                      </h3>

                      <p className="text-xs text-[#475569] dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {p.descripcion}
                      </p>

                      {p.colores.length > 0 && (
                        <div className="text-[11px] text-[#475569] dark:text-slate-400">
                          Colores: {p.colores.join(' · ')}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-emerald-900/50 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-2xl font-extrabold font-mono tabular-nums text-[#F97316]">
                        {formatMoney(p.precioVenta)}
                      </div>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#064E3B] dark:text-emerald-400 hover:underline"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Consultar</span>
                        </a>
                      )}
                    </div>

                    {outOfStock ? (
                      allowsEncargo ? (
                        <button
                          type="button"
                          onClick={() => openEncargoModal(p)}
                          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-2xl transition-colors cursor-pointer"
                        >
                          <ClipboardList className="w-4 h-4 text-[#F97316]" />
                          <span>Pedir por Encargo</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-slate-100 dark:bg-[#071310] text-slate-500 dark:text-slate-400 rounded-2xl cursor-not-allowed"
                        >
                          <Ban className="w-4 h-4" />
                          <span>Sin stock · No admite encargo</span>
                        </button>
                      )
                    ) : inCart ? (
                      <div className="flex items-center justify-between gap-2 bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-1.5">
                        <button
                          type="button"
                          onClick={() => updateCartQty(p.id, -1)}
                          aria-label="Quitar uno"
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center bg-white dark:bg-[#0E1E19] rounded-xl text-slate-800 dark:text-slate-100 cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="text-sm font-bold font-mono tabular-nums">
                          {inCart.cantidad} en carrito
                        </span>
                        <button
                          type="button"
                          disabled={inCart.cantidad >= p.stock}
                          onClick={() => updateCartQty(p.id, 1)}
                          aria-label="Sumar uno"
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center bg-[#F97316] disabled:opacity-40 text-white rounded-xl cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addToCart(p)}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl transition-colors cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        <span>Agregar al carrito</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating Mobile Cart Bar if items > 0 */}
      {cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:w-80 z-30">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full min-h-[52px] px-5 py-3 bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-2xl shadow-xl flex items-center justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingCart className="w-5 h-5 text-[#F97316]" />
              <span className="text-sm font-bold">{cartCount} artículos</span>
            </div>
            <span className="text-base font-extrabold font-mono tabular-nums text-[#F97316]">
              {formatMoney(cartTotal)}
            </span>
          </button>
        </div>
      )}

      {/* Client Cart Drawer */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-[2px] flex justify-end"
          onClick={() => setCartOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white dark:bg-[#0E1E19] h-full flex flex-col justify-between p-6 shadow-2xl border-l border-slate-200 dark:border-emerald-900/70"
          >
            <div className="space-y-4 overflow-y-auto flex-1 pr-1">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-emerald-900/60 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Tu Carrito · {config.nombreComercio}
                  </h2>
                  <p className="text-xs text-[#475569] dark:text-slate-400">
                    Stock sincronizado en tiempo real
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-800 rounded-xl cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {cartDetails.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#475569] dark:text-slate-400 space-y-2">
                  <ShoppingCart className="w-8 h-8 text-slate-300 mx-auto" />
                  <p>Tu carrito está vacío. Agrega productos disponibles para comprar.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {cartDetails.map(({ prod, cantidad, subtotal }) => (
                    <div
                      key={prod.id}
                      className="p-3 rounded-2xl bg-[#F3F4F6] dark:bg-[#071310] flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {prod.nombre}
                        </div>
                        <div className="text-xs font-mono text-[#475569] dark:text-slate-400">
                          {formatMoney(prod.precioVenta)} c/u · Máx. {prod.stock}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateCartQty(prod.id, -1)}
                          className="w-8 h-8 rounded-lg bg-white dark:bg-[#0E1E19] flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center text-xs font-mono font-bold">
                          {cantidad}
                        </span>
                        <button
                          type="button"
                          disabled={cantidad >= prod.stock}
                          onClick={() => updateCartQty(prod.id, 1)}
                          className="w-8 h-8 rounded-lg bg-white dark:bg-[#0E1E19] disabled:opacity-40 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <div className="w-20 text-right text-sm font-bold font-mono text-[#F97316]">
                          {formatMoney(subtotal)}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) => prev.filter((l) => l.productoId !== prod.id))
                          }
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cartDetails.length > 0 && (
              <form
                onSubmit={handleConfirmCatalogPurchase}
                className="pt-4 border-t border-slate-200 dark:border-emerald-900/60 space-y-3"
              >
                {checkoutError && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
                    {checkoutError}
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tu nombre (opcional)
                  </label>
                  <input
                    type="text"
                    value={clienteNombreCompra}
                    onChange={(e) => setClienteNombreCompra(e.target.value)}
                    placeholder="Ej. Ana Torres"
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#F3F4F6] dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-[#475569] dark:text-slate-400">
                    Total a pagar
                  </span>
                  <span className="text-2xl font-extrabold font-mono tabular-nums text-[#F97316]">
                    {formatMoney(cartTotal)}
                  </span>
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[48px] px-5 py-3 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer"
                >
                  Confirmar Compra en Vivo
                </button>
              </form>
            )}
          </aside>
        </div>
      )}

      {/* Modal: Pedir por Encargo (cuando Stock = 0) */}
      {encargoProduct && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 dark:bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setEncargoProduct(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/70 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-emerald-900/60 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Pedir por Encargo
                </h2>
                <p className="text-xs text-[#475569] dark:text-slate-400">
                  Producto agotado · Tu pedido llegará a la tienda para coordinar seña
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEncargoProduct(null)}
                className="p-2 text-slate-400 hover:text-slate-800 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitEncargo} className="space-y-4">
              <div className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {encargoProduct.nombre}
                  </div>
                  <div className="text-xs text-[#475569] dark:text-slate-400">
                    Precio de lista: {formatMoney(encargoProduct.precioVenta)}
                  </div>
                </div>
                <div className="text-lg font-extrabold font-mono text-[#F97316] shrink-0">
                  {formatMoney(encargoProduct.precioVenta * encargoQty)}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Cantidad
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    required
                    value={encargoQty}
                    onChange={(e) =>
                      setEncargoQty(Math.max(1, parseInt(e.target.value, 10) || 1))
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>
                <div className="col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tu nombre *
                  </label>
                  <input
                    type="text"
                    required
                    value={encargoCliente}
                    onChange={(e) => setEncargoCliente(e.target.value)}
                    placeholder="Ej. Marcos Silva"
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  WhatsApp de contacto *
                </label>
                <input
                  type="tel"
                  required
                  value={encargoTelefono}
                  onChange={(e) => setEncargoTelefono(e.target.value)}
                  placeholder="Ej. 5491155551234"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Detalles o consulta (opcional)
                </label>
                <textarea
                  rows={2}
                  value={encargoNota}
                  onChange={(e) => setEncargoNota(e.target.value)}
                  placeholder="Talle, color preferido o consulta sobre fecha de entrega..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEncargoProduct(null)}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 py-2 text-sm font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-2xl cursor-pointer"
                >
                  Enviar Encargo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
