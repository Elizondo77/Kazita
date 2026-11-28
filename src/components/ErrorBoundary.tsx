import React from 'react';
import { AlertCircle, ChevronDown, RefreshCw } from 'lucide-react';
import { getFriendlyErrorMessage } from '../utils/errorMessages';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  showDetails: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', showDetails: false };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, message: error.message || 'Error inesperado en la aplicación.' };
  }

  render() {
    if (this.state.hasError) {
      let parsedError: { error?: string; operationType?: string; path?: string } | null = null;
      try {
        parsedError = JSON.parse(this.state.message);
      } catch {
        parsedError = null;
      }

      const friendlyMessage = getFriendlyErrorMessage(this.state.message);

      return (
        <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#0B0F17] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-7 space-y-5 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Algo no salió como esperábamos
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {friendlyMessage}
                </p>
              </div>
            </div>

            {parsedError?.path && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => this.setState((s) => ({ showDetails: !s.showDetails }))}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  <span>Detalles técnicos</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      this.state.showDetails ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {this.state.showDetails && (
                  <div className="text-xs font-mono bg-slate-50 dark:bg-[#0F151F] border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 text-slate-700 dark:text-slate-300 space-y-1">
                    <div>Operación: {parsedError.operationType}</div>
                    <div>Ruta: {parsedError.path}</div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recargar aplicación</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
