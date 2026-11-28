import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import {
  ANDROID_FIREBASE_AUTH_KT,
  ANDROID_FIRESTORE_REPO_KT,
  ANDROID_GRADLE_SNIPPET,
  ANDROID_MODELS_KT,
  ANDROID_STOCK_VIEWMODEL_KT,
  ANDROID_VENDEDOR_SCREEN_KT,
} from '../data/androidTemplates';
import { FIREBASE_META } from '../firebase';

const FIRESTORE_RULES_PREVIEW = `rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }

    // Colecciones configuradas y desplegadas:
    // - /usuarios/{usuarioId}
    // - /productos/{productoId}
    // - /vendedores/{vendedorId}
    // - /ventas/{ventaId}
    // - /configuracion/{configId} (admin_pin)
    // - /catalogo_publico/{productoId}
    // - /tiendas_publicas/{slug}
  }
}`;

const CODE_SECTIONS = [
  {
    id: 'models',
    label: 'Modelos Kotlin',
    filename: 'ComercioModels.kt',
    code: ANDROID_MODELS_KT,
  },
  {
    id: 'auth',
    label: 'Google Sign-In',
    filename: 'GoogleAuthRepository.kt',
    code: ANDROID_FIREBASE_AUTH_KT,
  },
  {
    id: 'repo',
    label: 'Repository (Flow)',
    filename: 'ComercioRepository.kt',
    code: ANDROID_FIRESTORE_REPO_KT,
  },
  {
    id: 'viewmodel',
    label: 'ViewModel (StateFlow)',
    filename: 'VendedorCatalogoViewModel.kt',
    code: ANDROID_STOCK_VIEWMODEL_KT,
  },
  {
    id: 'compose',
    label: 'UI Vendedor (Compose)',
    filename: 'VendedorCatalogoScreen.kt',
    code: ANDROID_VENDEDOR_SCREEN_KT,
  },
  {
    id: 'gradle',
    label: 'Gradle & Dependencias',
    filename: 'build.gradle.kts',
    code: ANDROID_GRADLE_SNIPPET,
  },
  {
    id: 'rules',
    label: 'Security Rules',
    filename: 'firestore.rules (Resumen)',
    code: FIRESTORE_RULES_PREVIEW,
  },
] as const;

export function AndroidSdkView() {
  const [activeId, setActiveId] = useState<(typeof CODE_SECTIONS)[number]['id']>('models');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const current = CODE_SECTIONS.find((s) => s.id === activeId) || CODE_SECTIONS[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(current.code);
    setCopiedId(current.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-xs">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Configuración Firebase y Código Nativo Android (Kotlin)
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Copia estas clases de datos, el flujo de autenticación con Google Sign-In y el
            repositorio de Cloud Firestore directamente en tu proyecto Android Studio apuntando al
            proyecto aprovisionado.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-200/80 dark:border-slate-800 text-xs">
          <div>
            <div className="text-slate-500 dark:text-slate-400">Firebase Project ID</div>
            <div className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5">
              {FIREBASE_META.projectId}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Firestore Database ID</div>
            <div className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">
              {FIREBASE_META.firestoreDatabaseId}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Google Web Client ID</div>
            <div className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">
              {FIREBASE_META.oAuthClientId}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#101620]">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E8ECF3] dark:bg-[#161D28] rounded-2xl">
            {CODE_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveId(sec.id)}
                className={`min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeId === sec.id
                    ? 'bg-white dark:bg-[#232D3F] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {copiedId === current.id ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar {current.filename}</span>
              </>
            )}
          </button>
        </div>

        <pre className="p-5 text-xs font-mono text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-[#0D131C] overflow-x-auto leading-relaxed">
          <code>{current.code}</code>
        </pre>
      </div>
    </div>
  );
}
