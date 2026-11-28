import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  MessageCircle,
  RefreshCw,
  Save,
  Settings,
  Store,
} from 'lucide-react';
import type { Producto, TiendaPublica, UserRole, Usuario, Vendedor } from '../types';
import {
  BLUEPRINT_LIMITS,
  buildPublicCatalogoUrls,
  normalizeCatalogoSlug,
  normalizeWhatsappDigits,
  saveAjustesTiendaPublica,
  syncPublicCatalogFromProductos,
} from '../services/firestoreService';
import { getFriendlyErrorMessage } from '../utils/errorMessages';

interface AjustesViewProps {
  uid: string;
  rol: UserRole;
  usuario: Usuario | null;
  vendedorProfile: Vendedor | null;
  vendedores: Vendedor[];
  tiendasPublicas: TiendaPublica[];
  productos: Producto[];
  onPreviewCatalog: (slug: string) => void;
}

export function AjustesView({
  uid,
  rol,
  usuario,
  vendedorProfile,
  vendedores,
  tiendasPublicas,
  productos,
  onPreviewCatalog,
}: AjustesViewProps) {
  const isAdminOrSuper = rol === 'super_usuario' || rol === 'admin';

  const ownTienda = useMemo(() => {
    if (usuario?.catalogoSlug) {
      const bySlug = tiendasPublicas.find((t) => t.id === usuario.catalogoSlug);
      if (bySlug) return bySlug;
    }
    return tiendasPublicas.find((t) => t.ownerId === uid) || null;
  }, [tiendasPublicas, usuario?.catalogoSlug, uid]);

  const [slug, setSlug] = useState('');
  const [nombreTienda, setNombreTienda] = useState('');
  const [vendedorNombre, setVendedorNombre] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [mensajeBienvenida, setMensajeBienvenida] = useState('');
  const [activo, setActivo] = useState(true);

  const [saving, setSaving] = useState(false);
  const [syncingCatalog, setSyncingCatalog] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'live' | 'hosting' | null>(null);

  const [selectedVendedorId, setSelectedVendedorId] = useState<string>('');
  const [vendedorWhatsapp, setVendedorWhatsapp] = useState('');
  const [vendedorSlug, setVendedorSlug] = useState('');
  const [savingVendedorLink, setSavingVendedorLink] = useState(false);

  useEffect(() => {
    const defaultName = usuario?.nombre || vendedorProfile?.nombre || 'Asesor ComercioPOS';
    const initialSlug =
      ownTienda?.id ||
      usuario?.catalogoSlug ||
      normalizeCatalogoSlug(defaultName) ||
      'mi-catalogo';
    const initialWhatsapp =
      ownTienda?.whatsapp || usuario?.whatsapp || vendedorProfile?.whatsapp || '';

    setSlug(initialSlug);
    setNombreTienda(ownTienda?.nombreTienda || `Catálogo ${defaultName}`);
    setVendedorNombre(ownTienda?.vendedorNombre || defaultName);
    setWhatsapp(initialWhatsapp);
    setMensajeBienvenida(
      ownTienda?.mensajeBienvenida ||
        'Explora nuestros productos disponibles y consulta por WhatsApp.'
    );
    setActivo(ownTienda ? ownTienda.activo : true);
  }, [ownTienda, usuario, vendedorProfile]);

  const activeUrls = useMemo(
    () => buildPublicCatalogoUrls(slug || ownTienda?.id || 'general'),
    [slug, ownTienda?.id]
  );

  const activeProductsCount = useMemo(
    () => productos.filter((p) => p.activo).length,
    [productos]
  );

  const handleCopy = async (text: string, key: 'live' | 'hosting') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setFeedback({
        type: 'err',
        text: 'No se pudo copiar automáticamente; selecciona y copia el enlace manualmente.',
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanSlug = normalizeCatalogoSlug(slug);
    const cleanDigits = normalizeWhatsappDigits(whatsapp);

    if (!cleanSlug) {
      setFeedback({
        type: 'err',
        text: 'Define un identificador (slug) válido para tu enlace público.',
      });
      return;
    }
    if (cleanDigits.length < 7) {
      setFeedback({
        type: 'err',
        text: 'Ingresa tu número de WhatsApp con código de país (mínimo 7 dígitos, ej. 5215512345678).',
      });
      return;
    }

    setSaving(true);
    try {
      const saved = await saveAjustesTiendaPublica({
        uid,
        rol,
        slug: cleanSlug,
        nombreTienda: nombreTienda.trim() || `Catálogo ${vendedorNombre.trim() || 'ComercioPOS'}`,
        vendedorNombre: vendedorNombre.trim() || usuario?.nombre || 'Asesor',
        whatsapp: cleanDigits,
        mensajeBienvenida: mensajeBienvenida.trim(),
        activo,
        syncOwnUsuarioProfile: true,
        vendedorDocId: vendedorProfile?.id,
      });
      setSlug(saved.id);
      setWhatsapp(saved.whatsapp);
      if (isAdminOrSuper && productos.length > 0) {
        await syncPublicCatalogFromProductos(productos);
      }
      setFeedback({
        type: 'ok',
        text: 'Configuración guardada. Tu número de WhatsApp y enlace público ya están activos.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: getFriendlyErrorMessage(err, 'No se pudo guardar la configuración.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSyncCatalog = async () => {
    setSyncingCatalog(true);
    setFeedback(null);
    try {
      const count = await syncPublicCatalogFromProductos(productos);
      setFeedback({
        type: 'ok',
        text:
          count > 0
            ? `Se sincronizaron ${count} productos al catálogo público.`
            : 'El catálogo público ya estaba al día con tu inventario.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: getFriendlyErrorMessage(err, 'Error al sincronizar el catálogo público.'),
      });
    } finally {
      setSyncingCatalog(false);
    }
  };

  const handleSelectVendedorAdmin = (vId: string) => {
    setSelectedVendedorId(vId);
    const vend = vendedores.find((v) => v.id === vId);
    if (!vend) return;
    const defaultSlug = normalizeCatalogoSlug(vend.nombre) || vend.id;
    const existingStore = tiendasPublicas.find((t) => t.id === defaultSlug);
    setVendedorSlug(existingStore?.id || defaultSlug);
    setVendedorWhatsapp(existingStore?.whatsapp || vend.whatsapp || '');
  };

  const handleSaveVendedorStore = async (e: React.FormEvent) => {
    e.preventDefault();
    const vend = vendedores.find((v) => v.id === selectedVendedorId);
    if (!vend) return;

    setSavingVendedorLink(true);
    setFeedback(null);
    try {
      await saveAjustesTiendaPublica({
        uid,
        rol,
        slug: vendedorSlug || normalizeCatalogoSlug(vend.nombre),
        nombreTienda: `Catálogo ${vend.nombre}`,
        vendedorNombre: vend.nombre,
        whatsapp: vendedorWhatsapp,
        mensajeBienvenida: `Asesoría directa con ${vend.nombre}. Consulta disponibilidad al instante.`,
        activo: true,
        syncOwnUsuarioProfile: false,
        vendedorDocId: vend.id,
      });
      setFeedback({
        type: 'ok',
        text: `Enlace público y WhatsApp actualizados para ${vend.nombre}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: getFriendlyErrorMessage(err, 'Error al guardar el WhatsApp del vendedor.'),
      });
    } finally {
      setSavingVendedorLink(false);
    }
  };

  const shareMessageUrl = `https://wa.me/?text=${encodeURIComponent(
    `Mira nuestro catálogo actualizado y consúltame por WhatsApp aquí: ${activeUrls.liveUrl}`
  )}`;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-6 space-y-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-[#EEF2F6] dark:bg-[#101620] rounded-2xl text-blue-700 dark:text-blue-400 shrink-0">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                WhatsApp y Catálogo Público Compartible
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Configura tu número de WhatsApp para recibir consultas directas desde el link
                público sin que tus clientes tengan que iniciar sesión.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onPreviewCatalog(activeUrls.slug)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Abrir Catálogo Público</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`p-3.5 text-sm rounded-2xl border ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Tu número de WhatsApp (con código de país) *
              </label>
              <div className="relative">
                <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={BLUEPRINT_LIMITS.WHATSAPP_MAX_LENGTH}
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(normalizeWhatsappDigits(e.target.value))}
                  placeholder="Ej. 5215512345678"
                  className="w-full min-h-[44px] pl-10 pr-3 py-2.5 text-sm font-mono tabular-nums bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Solo dígitos incluyendo lada internacional (ej. 52 México, 1 EE.UU., 57 Colombia).
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Identificador único del enlace (slug) *
              </label>
              <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden bg-white dark:bg-[#101620] focus-within:ring-2 focus-within:ring-blue-600/20">
                <span className="px-3 py-2.5 text-xs font-mono bg-slate-50 dark:bg-[#161D28] text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-700 shrink-0">
                  /c/
                </span>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.SLUG_MAX_LENGTH}
                  value={slug}
                  onChange={(e) => setSlug(normalizeCatalogoSlug(e.target.value))}
                  placeholder="sofia-mendoza"
                  className="w-full min-h-[44px] px-3 py-2.5 text-sm font-mono bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Solo minúsculas, números y guiones. Define tu URL personal compartible.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Nombre visible de la tienda / catálogo *
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.NOMBRE_MAX_LENGTH}
                value={nombreTienda}
                onChange={(e) => setNombreTienda(e.target.value)}
                placeholder="Ej. Boutique Sofía"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Nombre del asesor en el catálogo *
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.NOMBRE_MAX_LENGTH}
                value={vendedorNombre}
                onChange={(e) => setVendedorNombre(e.target.value)}
                placeholder="Tu nombre"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Mensaje de bienvenida para clientes
            </label>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.MENSAJE_BIENVENIDA_MAX_LENGTH}
              value={mensajeBienvenida}
              onChange={(e) => setMensajeBienvenida(e.target.value)}
              placeholder="Ej. Envíos a todo el país. Toca cualquier producto para cotizar por WhatsApp."
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={activo}
                onChange={(e) => setActivo(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700"
              />
              <span>Mantener enlace público habilitado</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Guardando...' : 'Guardar Ajustes'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Shareable URL card */}
      <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-xs">
        <div className="flex items-center gap-2.5">
          <Link2 className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Tu Enlace Público Compartible
          </h3>
        </div>

        <div className="space-y-3">
          <div className="p-3.5 bg-slate-50 dark:bg-[#101620] border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Enlace en vivo de la app
              </div>
              <div className="text-sm font-mono text-slate-900 dark:text-slate-100 truncate">
                {activeUrls.liveUrl}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopy(activeUrls.liveUrl, 'live')}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                {copiedKey === 'live' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar link</span>
                  </>
                )}
              </button>
              <a
                href={shareMessageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-xl hover:bg-emerald-700"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Enviar por WhatsApp</span>
              </a>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 dark:bg-[#101620] border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                <span>Ruta para Firebase Hosting</span>
              </div>
              <div className="text-xs font-mono text-slate-700 dark:text-slate-300 truncate">
                {activeUrls.firebaseHostingUrl}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(activeUrls.firebaseHostingUrl, 'hosting')}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0 cursor-pointer"
            >
              {copiedKey === 'hosting' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Firebase URL</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Admin tools */}
      {isAdminOrSuper && (
        <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-6 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-[#EEF2F6] dark:bg-[#101620] rounded-2xl text-blue-700 dark:text-blue-400 shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Administración del Catálogo Público y Equipo
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {activeProductsCount} productos activos en inventario listos para mostrarse sin
                  costos ni stock exacto.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={syncingCatalog}
              onClick={() => void handleSyncCatalog()}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${syncingCatalog ? 'animate-spin' : ''}`} />
              <span>{syncingCatalog ? 'Sincronizando...' : 'Sincronizar Productos'}</span>
            </button>
          </div>

          {vendedores.length > 0 && (
            <form onSubmit={handleSaveVendedorStore} className="space-y-4">
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Asignar WhatsApp y link público a un vendedor del equipo
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Vendedor
                  </label>
                  <select
                    value={selectedVendedorId}
                    onChange={(e) => handleSelectVendedorAdmin(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="">Selecciona un vendedor...</option>
                    {vendedores.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    WhatsApp (dígitos)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    disabled={!selectedVendedorId}
                    value={vendedorWhatsapp}
                    onChange={(e) => setVendedorWhatsapp(normalizeWhatsappDigits(e.target.value))}
                    placeholder="5215512345678"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Slug (/c/...)
                  </label>
                  <input
                    type="text"
                    disabled={!selectedVendedorId}
                    value={vendedorSlug}
                    onChange={(e) => setVendedorSlug(normalizeCatalogoSlug(e.target.value))}
                    placeholder="sofia-mendoza"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-900"
                  />
                </div>
              </div>

              {selectedVendedorId && (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                    {buildPublicCatalogoUrls(vendedorSlug).liveUrl}
                  </span>
                  <button
                    type="submit"
                    disabled={savingVendedorLink}
                    className="min-h-[40px] px-4 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-60 cursor-pointer shrink-0"
                  >
                    {savingVendedorLink ? 'Guardando...' : 'Guardar WhatsApp del vendedor'}
                  </button>
                </div>
              )}
            </form>
          )}

          {tiendasPublicas.length > 0 && (
            <div className="pt-2 space-y-2">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Enlaces públicos configurados ({tiendasPublicas.length})
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                {tiendasPublicas.map((t) => {
                  const urls = buildPublicCatalogoUrls(t.id);
                  return (
                    <div
                      key={t.id}
                      className="p-3 bg-white dark:bg-[#101620] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {t.nombreTienda}{' '}
                          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                            · {t.vendedorNombre}
                          </span>
                        </div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                          {urls.liveUrl} · +{t.whatsapp}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPreviewCatalog(t.id)}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer self-start sm:self-center shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Ver</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
