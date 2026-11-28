import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  ExternalLink,
  KeyRound,
  LogIn,
  LogOut,
  RotateCcw,
  Save,
  Store,
} from 'lucide-react';
import type { KazitaRole, KazitaStoreConfig } from '../types';
import { ConfirmDialog } from './ConfirmDialog';

interface KazitaAjustesViewProps {
  role: KazitaRole;
  config: KazitaStoreConfig;
  onUpdateConfig: (patch: Partial<KazitaStoreConfig>) => void;
  onResetDemoData: () => void;
  onOpenPublicCatalog: () => void;
  firebaseUser: User | null;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  authBusy: boolean;
  authError: string | null;
}

export function KazitaAjustesView({
  role,
  config,
  onUpdateConfig,
  onResetDemoData,
  onOpenPublicCatalog,
  firebaseUser,
  onSignInGoogle,
  onSignOutGoogle,
  authBusy,
  authError,
}: KazitaAjustesViewProps) {
  const isAdmin = role === 'admin';
  const [nombreComercio, setNombreComercio] = useState(config.nombreComercio);
  const [slug, setSlug] = useState(config.slug);
  const [whatsapp, setWhatsapp] = useState(config.whatsapp);
  const [mensajeBienvenida, setMensajeBienvenida] = useState(config.mensajeBienvenida);
  const [pinVendedor, setPinVendedor] = useState(config.pinVendedor);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleSaveStore = (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const cleanPin = pinVendedor.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      setPinError('El PIN de mostrador debe tener exactamente 4 dígitos numéricos.');
      return;
    }

    onUpdateConfig({
      nombreComercio: nombreComercio.trim() || 'Almacén El Paso',
      slug: slug.trim() || 'almacen-el-paso',
      whatsapp: whatsapp.trim(),
      mensajeBienvenida: mensajeBienvenida.trim(),
      pinVendedor: cleanPin,
    });
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2500);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Ajustes de Tienda y Privacidad
        </h1>
        <p className="text-xs text-[#475569] dark:text-slate-400">
          Personaliza el nombre de tu comercio visible en encabezados y catálogo, configura el PIN de privacidad del vendedor o restablece los datos de prueba.
        </p>
      </div>

      {/* Store Identity Form */}
      <form
        onSubmit={handleSaveStore}
        className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 dark:border-emerald-900/60 pb-3">
          <div className="flex items-center gap-2.5">
            <Store className="w-5 h-5 text-[#064E3B] dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Identidad del Comercio y Catálogo en Vivo
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenPublicCatalog}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B] dark:text-emerald-400 hover:underline cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Abrir Catálogo en Vivo</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Nombre editable del comercio *
            </label>
            <input
              type="text"
              required
              disabled={!isAdmin}
              value={nombreComercio}
              onChange={(e) => setNombreComercio(e.target.value)}
              placeholder="Ej. Almacén El Paso"
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-semibold bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl disabled:opacity-60"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Enlace del Catálogo Público
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="almacen-el-paso"
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl disabled:opacity-60"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              WhatsApp de pedidos y consultas
            </label>
            <input
              type="tel"
              disabled={!isAdmin}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="5491155550101"
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl disabled:opacity-60"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#F97316]" />
              <span>PIN Modo Mostrador (4 dígitos)</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              disabled={!isAdmin}
              value={pinVendedor}
              onChange={(e) => setPinVendedor(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="1234"
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono font-bold tracking-widest bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl disabled:opacity-60"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Mensaje de bienvenida del catálogo
          </label>
          <textarea
            rows={2}
            disabled={!isAdmin}
            value={mensajeBienvenida}
            onChange={(e) => setMensajeBienvenida(e.target.value)}
            className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl disabled:opacity-60"
          />
        </div>

        {pinError && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
            {pinError}
          </div>
        )}

        {!isAdmin && (
          <div className="text-xs text-[#475569] dark:text-slate-400">
            Cambia al rol <span className="font-bold">Dueño / Administrador</span> arriba para editar la configuración de la tienda.
          </div>
        )}

        {isAdmin && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {savedFeedback ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <Check className="w-4 h-4" />
                <span>Cambios guardados en la tienda</span>
              </span>
            ) : (
              <span />
            )}

            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Guardar Cambios</span>
            </button>
          </div>
        )}
      </form>

      {/* Prototype Data Reset + Optional Firebase Account */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Datos de Ejemplo del Prototipo
            </h3>
            <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed">
              Restaura el catálogo inicial, stock, ventas del día y encargos de prueba para reiniciar demostraciones.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 dark:hover:bg-emerald-900 text-slate-800 dark:text-slate-100 rounded-2xl cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restablecer datos de ejemplo</span>
          </button>
        </div>

        <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Cuenta Google y Respaldo Cloud
            </h3>
            <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed">
              {firebaseUser
                ? `Conectado como ${firebaseUser.email || firebaseUser.displayName}.`
                : 'Opcional: inicia sesión con Google si deseas vincular tu cuenta a Firebase.'}
            </p>
          </div>

          {authError && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
              {authError}
            </div>
          )}

          {firebaseUser ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSignOutGoogle()}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 text-slate-800 dark:text-slate-100 rounded-2xl cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-4 h-4" />
              <span>Desconectar Google</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSignInGoogle()}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-2xl cursor-pointer disabled:opacity-50"
            >
              <LogIn className="w-4 h-4" />
              <span>{authBusy ? 'Conectando...' : 'Conectar con Google'}</span>
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Restablecer datos de ejemplo"
        description="Se restaurarán los productos, stock, ventas y encargos iniciales de Almacén El Paso y el PIN volverá a 1234."
        confirmLabel="Restablecer"
        cancelLabel="Cancelar"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          onResetDemoData();
          setConfirmResetOpen(false);
        }}
      />
    </div>
  );
}
