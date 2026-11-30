import {
  AlertTriangle,
  Bell,
  Clock,
  Lock,
  LogOut,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import type { Negocio, PlataformaConfig } from '../types';
import { KAZITA_APP_VERSION } from '../types';
import { KazitaLogo } from './KazitaLogo';

import { getDaysRemaining, isLicenseExpiringSoon } from '../services/kazitaGovernanceService';

interface KazitaOwnerExpiryNoticeProps {
  negocio: Negocio | null;
  onDismiss: () => void;
}

export function KazitaOwnerExpiryNotice({
  negocio,
  onDismiss,
}: KazitaOwnerExpiryNoticeProps) {
  if (!negocio || !isLicenseExpiringSoon(negocio, 3)) return null;
  const daysLeft = getDaysRemaining(negocio.fechaVencimientoMs);

  return (
    <div
      role="status"
      className="bg-amber-50/95 dark:bg-amber-950/45 border border-amber-200/90 dark:border-amber-800/70 text-amber-950 dark:text-amber-100 px-4 py-2.5 rounded-2xl flex items-center justify-between gap-3 shadow-2xs"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Clock className="w-4 h-4 text-[#F97316] shrink-0" />
        <p className="text-xs leading-snug">
          <span className="font-bold">
            Tu licencia vence en {daysLeft} {daysLeft === 1 ? 'día' : 'días'}
          </span>{' '}
          <span className="text-amber-900/80 dark:text-amber-200/85">
            ({negocio.nombreComercio}). Puedes seguir operando con normalidad; coordina tu renovación cuando gustes.
          </span>
        </p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Cerrar recordatorio de licencia"
        className="p-1 text-amber-700 hover:text-amber-950 dark:text-amber-300 dark:hover:text-white rounded-lg cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

interface KazitaUpdateBannerProps {
  config: PlataformaConfig;
  onDismiss: () => void;
}

export function KazitaUpdateBanner({ config, onDismiss }: KazitaUpdateBannerProps) {
  if (!config.avisoActivo) return null;

  return (
    <div className="bg-[#064E3B] dark:bg-[#052920] text-white px-4 sm:px-6 py-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <Bell className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5 sm:mt-0" />
        <div className="text-xs space-y-0.5 min-w-0">
          <div className="font-bold text-white">
            {config.avisoTitulo || 'Actualización de Kazita disponible'} (v{config.versionMinima})
          </div>
          <div className="text-emerald-100/90">{config.avisoMensaje}</div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Actualizar ahora</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar aviso"
          className="p-1.5 text-emerald-200 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export type AccessLockReason =
  | 'auth_error'
  | 'pending_activation'
  | 'account_blocked'
  | 'license_expired'
  | 'update_required'
  | 'offline_expired';

interface KazitaBlockedScreenProps {
  reason: AccessLockReason;
  userEmail?: string | null;
  authError?: string | null;
  negocio?: Negocio | null;
  plataformaConfig?: PlataformaConfig | null;
  offlineHours?: number;
  demoMode?: boolean;
  onSignOut: () => void;
  onRetryConnection?: () => void;
}

export function KazitaBlockedScreen({
  reason,
  userEmail,
  authError,
  negocio,
  plataformaConfig,
  offlineHours,
  demoMode = false,
  onSignOut,
  onRetryConnection,
}: KazitaBlockedScreenProps) {
  const copy = {
    auth_error: {
      icon: ShieldAlert,
      title: 'No se pudo completar el ingreso con Google',
      body:
        authError ||
        `Ocurrió un error verificando la cuenta ${userEmail || 'de Google'} en Firestore. Revisa tu conexión o los permisos de la cuenta e intenta nuevamente.`,
      actionLabel: 'Reintentar validación',
    },
    pending_activation: {
      icon: ShieldAlert,
      title: 'Cuenta pendiente de habilitación',
      body: `Tu cuenta de Google (${userEmail || 'sin correo'}) aún no fue asignada a un comercio activo. Pídele al Super Usuario que te habilite como Dueño o al Dueño de tu tienda que te agregue como Vendedor.`,
      actionLabel: 'Reintentar verificación',
    },
    account_blocked: {
      icon: Lock,
      title: 'Cuenta de negocio bloqueada',
      body:
        negocio?.motivoBloqueo ||
        `El acceso para "${negocio?.nombreComercio || 'este comercio'}" fue bloqueado temporalmente por el Super Usuario.`,
      actionLabel: 'Verificar estado',
    },
    license_expired: {
      icon: Clock,
      title: 'Suscripción de días vencida',
      body: `Los días habilitados para "${negocio?.nombreComercio || 'tu negocio'}" finalizaron. Contacta al Super Usuario de Kazita para renovar los días de uso.`,
      actionLabel: 'Verificar renovación',
    },
    update_required: {
      icon: AlertTriangle,
      title: 'Actualización obligatoria requerida',
      body: `Tu versión actual (${KAZITA_APP_VERSION}) es anterior a la versión mínima exigida (${plataformaConfig?.versionMinima || 'actual'}). ${plataformaConfig?.avisoMensaje || 'Actualiza la app para continuar operando.'}`,
      actionLabel: 'Actualizar aplicación',
    },
    offline_expired: {
      icon: WifiOff,
      title: `Límite sin conexión superado (${negocio?.maxHorasOffline ?? 24} hs)`,
      body: demoMode
        ? `Simulaste ${offlineHours ?? 24} hs sin conexión a internet. Kazita protege la tienda bloqueando el acceso tras superar el límite de ${negocio?.maxHorasOffline ?? 24} hs offline.`
        : `Llevas ${offlineHours ?? 24} hs sin conexión a internet. Por seguridad de licencia, Kazita permite hasta ${negocio?.maxHorasOffline ?? 24} hs sin conexión salvo que el Super Usuario amplíe ese límite.`,
      actionLabel: 'Reintentar conexión',
    },
  }[reason];

  const Icon = copy.icon;

  return (
    <div className="min-h-screen bg-[#E5E7EB] dark:bg-[#071310] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/70 rounded-3xl p-7 space-y-6 shadow-sm">
        <div className="flex items-center justify-between">
          <KazitaLogo size="md" />
          <span className="text-xs font-mono text-[#475569] dark:text-slate-400">
            v{KAZITA_APP_VERSION}
          </span>
        </div>

        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
            <Icon className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {copy.title}
            </h2>
            <p className="text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
              {copy.body}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => (onRetryConnection ? onRetryConnection() : window.location.reload())}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{copy.actionLabel}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 text-slate-800 dark:text-slate-100 rounded-2xl cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Salir</span>
          </button>
        </div>
      </div>
    </div>
  );
}
