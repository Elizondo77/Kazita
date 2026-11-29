import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Download,
  Lock,
  MessageCircle,
  Package,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { KAZITA_APP_VERSION } from '../types';
import { KazitaAppIcon, KazitaLogo } from './KazitaLogo';
import { ThemeToggle } from './ThemeToggle';

// Reemplaza TU-USUARIO y el nombre exacto del archivo .apk publicado en GitHub Releases
export const KAZITA_APK_DOWNLOAD_URL =
  'https://github.com/TU-USUARIO/kazita/releases/latest/download/kazita-android.apk';

interface KazitaDownloadPageProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onBack?: () => void;
}

const FEATURES = [
  {
    icon: Package,
    title: 'Stock y precios en $ siempre al día',
    description:
      'Controla tus productos, unidades disponibles y alertas de reposición desde tu celular, incluso si trabajas con varios vendedores.',
  },
  {
    icon: Lock,
    title: 'Ganancias privadas en la tuerca',
    description:
      'Las comisiones y ganancias quedan ocultas detrás del ícono de tuerca (con PIN opcional de 4 dígitos) para atender en el mostrador con tranquilidad.',
  },
  {
    icon: MessageCircle,
    title: 'Catálogo en vivo por WhatsApp',
    description:
      'Comparte el enlace de tu tienda para que tus clientes consulten disponibilidad y escriban directo al WhatsApp del vendedor elegido.',
  },
  {
    icon: ClipboardList,
    title: 'Encargos con seña y aviso automático',
    description:
      'Anota señas en $ cuando un producto se agota y avisa por WhatsApp con un toque apenas vuelva a ingresar mercadería.',
  },
];

const INSTALL_STEPS = [
  {
    step: '1',
    title: 'Descarga el instalador',
    text: 'Toca el botón naranja "Descargar APK para Android" para bajar la última versión oficial de Kazita en tu teléfono.',
  },
  {
    step: '2',
    title: 'Abre el archivo descargado',
    text: 'Cuando termine la descarga, toca la notificación de tu celular o abre la carpeta Descargas y selecciona el archivo .apk.',
  },
  {
    step: '3',
    title: 'Permite la instalación',
    text: 'Si Android te muestra un aviso de seguridad, toca "Configuración" y activa "Permitir desde esta fuente" por única vez.',
  },
  {
    step: '4',
    title: 'Instala e ingresa con Google',
    text: 'Toca "Instalar", abre Kazita desde tu pantalla de inicio y entra con tu cuenta de Google habilitada.',
  },
];

export function KazitaDownloadPage({
  isDark,
  onToggleTheme,
  onBack,
}: KazitaDownloadPageProps) {
  return (
    <div className="min-h-screen bg-[#E5E7EB] dark:bg-[#071310] text-slate-900 dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#064E3B] dark:bg-[#052920] text-white border-b border-white/10 px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/12 hover:bg-white/20 text-white rounded-xl cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Volver</span>
            </button>
          )}
          <KazitaLogo size="md" variant="inverted" />
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs font-mono text-emerald-200 hidden sm:inline">
            Android v{KAZITA_APP_VERSION}
          </span>
          <ThemeToggle
            isDark={isDark}
            onToggle={onToggleTheme}
            className="!bg-white/10 !border-white/15 !text-white hover:!bg-white/20"
          />
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Hero Download Card */}
        <section className="bg-[#064E3B] dark:bg-[#052920] text-white rounded-3xl p-6 sm:p-10 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <KazitaAppIcon size="xl" className="border-2 border-white/20" />
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-200 uppercase tracking-wider">
                <Smartphone className="w-4 h-4 text-[#F97316]" />
                <span>Aplicación Oficial para Android</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
                Lleva tu comercio en el bolsillo con kazita
              </h1>
              <p className="text-sm sm:text-base text-emerald-100/90 leading-relaxed max-w-2xl">
                Organiza tu stock, registra ventas en equipo, comparte tu catálogo en vivo y
                controla encargos con seña en $ de forma simple y segura.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
            {/* Reemplaza KAZITA_APK_DOWNLOAD_URL arriba con tu usuario de GitHub y nombre exacto del .apk */}
            <a
              href={KAZITA_APK_DOWNLOAD_URL}
              download="kazita-android.apk"
              className="min-h-[54px] inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-base font-extrabold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl shadow-lg transition-colors"
            >
              <Download className="w-5 h-5" />
              <span>Descargar APK para Android</span>
            </a>

            <div className="inline-flex items-center gap-2 text-xs text-emerald-100/90 px-2">
              <ShieldCheck className="w-4 h-4 text-[#F97316] shrink-0" />
              <span>Instalador directo (.apk) · Gratis para tu equipo habilitado</span>
            </div>
          </div>
        </section>

        {/* ¿Qué incluye Kazita? */}
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
              ¿Qué incluye Kazita?
            </h2>
            <p className="text-sm text-[#475569] dark:text-slate-400">
              Todo lo que necesitas para atender tu tienda rápido y cuidar la privacidad de tus números.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-2.5"
                >
                  <div className="w-10 h-10 rounded-2xl bg-[#064E3B] text-white flex items-center justify-center">
                    <Icon className="w-5 h-5 text-[#F97316]" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                    {item.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Cómo instalar la APK en tu celular */}
        <section className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="space-y-1">
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
              Cómo instalar la APK en tu celular Android
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-400">
              Sigue estos 4 pasos simples en menos de un minuto.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {INSTALL_STEPS.map((s) => (
              <div
                key={s.step}
                className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-4 flex items-start gap-3.5"
              >
                <div className="w-8 h-8 rounded-xl bg-[#F97316] text-white font-mono font-extrabold text-sm flex items-center justify-center shrink-0">
                  {s.step}
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {s.title}
                  </h3>
                  <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                    {s.text}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-200/80 dark:border-emerald-900/60 flex flex-wrap items-center justify-between gap-3 text-xs text-[#475569] dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4 text-[#064E3B] dark:text-emerald-400" />
              <span>Compatible con teléfonos Android 8.0 o superior</span>
            </span>
            <a
              href={KAZITA_APK_DOWNLOAD_URL}
              download="kazita-android.apk"
              className="font-bold text-[#F97316] hover:underline"
            >
              Descargar APK ahora
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
