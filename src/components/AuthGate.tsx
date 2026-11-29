import { useState } from 'react';
import {
  Clock,
  EyeOff,
  LogIn,
  ShieldCheck,
  Smartphone,
  Store,
  UserCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import { signInWithGoogle } from '../firebase';
import { useTheme } from '../hooks/useTheme';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { getFriendlyErrorMessage } from '../utils/errorMessages';
import type { KazitaDemoRole } from '../types';
import { KAZITA_APP_VERSION } from '../types';
import { KazitaAppIcon, KazitaLogo } from './KazitaLogo';
import { ThemeToggle } from './ThemeToggle';

interface AuthGateProps {
  onEnterDemoRole?: (role: KazitaDemoRole) => void;
  onOpenDownloadPage?: () => void;
}

export function AuthGate({ onEnterDemoRole, onOpenDownloadPage }: AuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { isDark, toggleTheme } = useTheme();
  const { isOnline } = useNetworkStatus();

  const handleSignIn = async () => {
    if (!isOnline) {
      setError('Necesitas conexión a internet para iniciar sesión con Google.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(
        getFriendlyErrorMessage(
          err,
          'No se pudo completar el inicio de sesión con Google.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#E5E7EB] dark:bg-[#071310] flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-3 mb-6">
        <KazitaLogo size="lg" />
        <div className="flex items-center gap-2.5">
          {onOpenDownloadPage && (
            <button
              type="button"
              onClick={onOpenDownloadPage}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/70 text-[#064E3B] dark:text-emerald-300 hover:border-[#F97316] rounded-xl transition-colors cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#F97316]" />
              <span>Descargar APK</span>
            </button>
          )}
          <span className="text-xs font-mono font-semibold text-[#475569] dark:text-slate-400">
            v{KAZITA_APP_VERSION}
          </span>
          <ThemeToggle isDark={isDark} onToggle={toggleTheme} showLabel />
        </div>
      </div>

      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Brand & Architecture Panel */}
        <div className="lg:col-span-7 bg-[#064E3B] dark:bg-[#052920] text-white rounded-3xl p-7 sm:p-9 flex flex-col justify-between space-y-8 shadow-sm">
          <div className="space-y-5">
            <div className="flex items-center gap-3.5">
              <KazitaAppIcon size="lg" className="border border-white/15" />
              <div>
                <div className="text-xs font-semibold text-emerald-200 uppercase tracking-wider">
                  Plataforma Comercial Multi-Tienda
                </div>
                <div className="text-sm font-medium text-emerald-100/90">
                  Stock en vivo · Ventas en equipo · Encargos con seña ($)
                </div>
              </div>
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
              Control total de tu comercio con acceso seguro por Google
            </h1>
            <p className="text-sm text-emerald-100/90 leading-relaxed max-w-xl">
              Cada negocio opera de forma privada y aislada: el Super Usuario gestiona licencias,
              cupos de administradores y vendedores, días habilitados y actualizaciones{' '}
              <span className="font-bold text-white">sin ver jamás ventas, costos ni stock</span> de
              terceros.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-5 border-t border-white/15">
            <div className="bg-white/10 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <EyeOff className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>Privacidad Real</span>
              </div>
              <p className="text-xs text-emerald-100/85 leading-relaxed">
                Ganancias ocultas en Ajustes y modo privacidad para stock valorado.
              </p>
            </div>

            <div className="bg-white/10 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Users className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>Roles Aislados</span>
              </div>
              <p className="text-xs text-emerald-100/85 leading-relaxed">
                Cada cuenta ingresa exclusivamente a su vista asignada sin accesos cruzados.
              </p>
            </div>

            <div className="bg-white/10 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Clock className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>Control 24h Offline</span>
              </div>
              <p className="text-xs text-emerald-100/85 leading-relaxed">
                Respaldo local con límite de 24 hs sin conexión ampliable por licencia.
              </p>
            </div>
          </div>
        </div>

        {/* Right Google Sign-In Card */}
        <div className="lg:col-span-5 bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-7 sm:p-8 flex flex-col justify-between space-y-6 shadow-sm">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#064E3B] dark:text-emerald-300">
              <ShieldCheck className="w-4 h-4 text-[#F97316]" />
              <span>Acceso Unificado Kazita</span>
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              Inicia sesión con Google
            </h2>
            <p className="text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
              Ingresa con tu cuenta de Google autorizada para acceder directamente a tu rol asignado.
            </p>
          </div>

          <div className="space-y-4">
            {!isOnline && (
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 text-xs rounded-2xl p-3 flex items-center gap-2">
                <WifiOff className="w-4 h-4 shrink-0" />
                <span>Sin conexión a internet. Conéctate para autenticar con Google.</span>
              </div>
            )}

            {error && (
              <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 text-xs rounded-2xl p-3.5">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleSignIn}
              disabled={loading}
              className="w-full min-h-[50px] inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl disabled:opacity-60 transition-colors cursor-pointer shadow-xs"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>{loading ? 'Conectando con Google...' : 'Continuar con Google'}</span>
            </button>

            {onEnterDemoRole && (
              <div className="pt-3 border-t border-slate-200/80 dark:border-emerald-900/50 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                  Explorar prototipo local como:
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => onEnterDemoRole('super_usuario')}
                    className="w-full min-h-[40px] inline-flex items-center justify-between px-3.5 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 dark:hover:bg-emerald-900 text-[#064E3B] dark:text-emerald-200 rounded-xl transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#F97316]" />
                      <span>Super Usuario (Licencias + Mis Tiendas)</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#475569] dark:text-emerald-300/80">
                      Entrar
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onEnterDemoRole('admin')}
                    className="w-full min-h-[40px] inline-flex items-center justify-between px-3.5 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 dark:hover:bg-emerald-900 text-[#064E3B] dark:text-emerald-200 rounded-xl transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Store className="w-4 h-4 text-[#064E3B] dark:text-emerald-400" />
                      <span>Dueño / Administrador</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#475569] dark:text-emerald-300/80">
                      Entrar
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onEnterDemoRole('vendedor')}
                    className="w-full min-h-[40px] inline-flex items-center justify-between px-3.5 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 dark:hover:bg-emerald-900 text-[#064E3B] dark:text-emerald-200 rounded-xl transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-[#F97316]" />
                      <span>Vendedor de Mostrador</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#475569] dark:text-emerald-300/80">
                      Entrar
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <p className="text-[11px] text-[#475569] dark:text-slate-400 leading-relaxed">
            La cuenta del dueño y su equipo de vendedores se validan automáticamente al iniciar
            sesión con Google dentro de los cupos habilitados.
          </p>
        </div>
      </div>
    </div>
  );
}
