import { useState } from 'react';
import { LogIn, ShieldCheck, Database, Users, WifiOff } from 'lucide-react';
import { FIREBASE_META, signInWithGoogle } from '../firebase';
import { useTheme } from '../hooks/useTheme';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { getFriendlyErrorMessage } from '../utils/errorMessages';
import { ThemeToggle } from './ThemeToggle';

export function AuthGate() {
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
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#0B0F17] flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 relative">
      <div className="max-w-4xl w-full mx-auto flex justify-end mb-4">
        <ThemeToggle isDark={isDark} onToggle={toggleTheme} showLabel />
      </div>

      <div className="max-w-4xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-7 sm:p-8 flex flex-col justify-between space-y-8 shadow-xs">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-700 dark:text-blue-300 tracking-wide">
              <span>ComercioPOS</span>
              <span aria-hidden="true">·</span>
              <span>Cloud Firestore &amp; Roles</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
              Gestión comercial con roles y seguridad en Firebase
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Inicia sesión con Google para operar según tu nivel de acceso: Super Usuarios,
              Administradores y Vendedores conectados en tiempo real y con caché offline.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-slate-200/80 dark:border-slate-800">
            <div className="bg-slate-50 dark:bg-[#101620] rounded-2xl p-3.5 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Users className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                <span>3 Niveles RBAC</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Super Usuario, Administrador y Vendedor en tiempo real.
              </p>
            </div>
            <div className="bg-slate-50 dark:bg-[#101620] rounded-2xl p-3.5 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                <span>Security Rules</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reglas estrictas para proteger costos, ganancias y roles.
              </p>
            </div>
            <div className="bg-slate-50 dark:bg-[#101620] rounded-2xl p-3.5 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Database className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                <span>POS &amp; Caché</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Catálogo, carrito atómico, WhatsApp y caché local offline.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-7 sm:p-8 flex flex-col justify-between space-y-6 shadow-xs">
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Iniciar sesión
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Las cuentas nuevas ingresan como Vendedor por defecto; los propietarios autorizados
              acceden automáticamente como Super Usuario.
            </p>
          </div>

          <div className="space-y-4">
            <div className="bg-[#EEF2F6] dark:bg-[#101620] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1.5 font-mono">
              <div className="truncate">Proyecto: {FIREBASE_META.projectId}</div>
              <div className="truncate">Base: {FIREBASE_META.firestoreDatabaseId}</div>
            </div>

            {!isOnline && (
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 text-xs rounded-2xl p-3 flex items-center gap-2">
                <WifiOff className="w-4 h-4 shrink-0" />
                <span>Sin conexión a internet. Conéctate para iniciar sesión.</span>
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
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>{loading ? 'Conectando con Google...' : 'Continuar con Google Sign-In'}</span>
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tu perfil y rol se sincronizan automáticamente con la colección{' '}
            <span className="font-mono text-slate-700 dark:text-slate-300">/usuarios</span>.
          </p>
        </div>
      </div>
    </div>
  );
}
