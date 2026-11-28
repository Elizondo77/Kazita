import { useEffect, useState } from 'react';
import { Delete, Eye, Lock, ShieldCheck, X } from 'lucide-react';

interface SellerPinModalProps {
  open: boolean;
  onClose: () => void;
  onVerify: (pin: string) => boolean;
}

export function SellerPinModal({ open, onClose, onVerify }: SellerPinModalProps) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDigits('');
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (/^\d$/.test(e.key)) {
        setDigits((prev) => {
          if (prev.length >= 4) return prev;
          const next = prev + e.key;
          if (next.length === 4) {
            setTimeout(() => {
              const ok = onVerify(next);
              if (ok) {
                onClose();
              } else {
                setError('PIN incorrecto. Intenta nuevamente.');
                setDigits('');
              }
            }, 80);
          }
          return next;
        });
        setError(null);
      } else if (e.key === 'Backspace') {
        setDigits((prev) => prev.slice(0, -1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose, onVerify]);

  if (!open) return null;

  const handleTapDigit = (d: string) => {
    if (digits.length >= 4) return;
    setError(null);
    const next = digits + d;
    setDigits(next);
    if (next.length === 4) {
      setTimeout(() => {
        const ok = onVerify(next);
        if (ok) {
          onClose();
        } else {
          setError('PIN incorrecto. Prueba con el PIN de mostrador.');
          setDigits('');
        }
      }, 90);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/60 dark:bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="kazita-pin-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/70 w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#064E3B] text-white flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="kazita-pin-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                Modo Mostrador · PIN
              </h3>
              <p className="text-xs text-[#475569] dark:text-slate-400">
                Desbloquea tus ganancias y ventas del día
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar teclado PIN"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#F3F4F6] dark:bg-[#071310] border border-slate-200 dark:border-emerald-900/60 rounded-2xl p-4 text-center space-y-2">
          <div className="flex items-center justify-center gap-3 py-1">
            {[0, 1, 2, 3].map((slot) => {
              const filled = slot < digits.length;
              return (
                <div
                  key={slot}
                  className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center font-mono text-lg font-bold transition-colors ${
                    filled
                      ? 'border-[#064E3B] bg-[#064E3B]/10 text-[#064E3B] dark:border-emerald-400 dark:bg-emerald-950/60 dark:text-emerald-200'
                      : 'border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0E1E19] text-slate-400'
                  }`}
                >
                  {filled ? '•' : ''}
                </div>
              );
            })}
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs text-[#475569] dark:text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#064E3B] dark:text-emerald-400" />
            <span>
              PIN rápido de prueba:{' '}
              <span className="font-mono font-bold text-[#F97316]">1234</span>
            </span>
          </div>
        </div>

        {error && (
          <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl px-3.5 py-2.5 text-center font-medium">
            {error}
          </div>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => handleTapDigit(n)}
              className="min-h-[52px] rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-[0.98] dark:bg-[#142A22] dark:hover:bg-[#19352B] text-lg font-mono font-bold text-slate-900 dark:text-slate-100 transition-all cursor-pointer"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[52px] rounded-2xl text-xs font-semibold text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#142A22] transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => handleTapDigit('0')}
            className="min-h-[52px] rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-[0.98] dark:bg-[#142A22] dark:hover:bg-[#19352B] text-lg font-mono font-bold text-slate-900 dark:text-slate-100 transition-all cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setDigits((prev) => prev.slice(0, -1))}
            aria-label="Borrar dígito"
            className="min-h-[52px] rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-[#142A22] dark:hover:bg-[#19352B] flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#475569] dark:text-slate-400">
          <Lock className="w-3 h-3" />
          <span>Privacidad en mostrador: evita que el cliente vea tus comisiones.</span>
        </div>
      </div>
    </div>
  );
}
