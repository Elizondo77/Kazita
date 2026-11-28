import { useState } from 'react';
import { Package, Shirt, Sparkles, Tag, Watch, Headphones, Backpack } from 'lucide-react';

interface ProductThumbProps {
  src?: string;
  alt: string;
  categoria?: string;
  className?: string;
}

function getCategoryVisual(categoria?: string) {
  const cat = (categoria || '').toLowerCase();
  if (cat.includes('reloj')) return Watch;
  if (cat.includes('audio')) return Headphones;
  if (cat.includes('accesor')) return Backpack;
  if (cat.includes('indument') || cat.includes('ropa')) return Shirt;
  if (cat.includes('hogar')) return Sparkles;
  if (cat.includes('calzado')) return Tag;
  return Package;
}

export function ProductThumb({ src, alt, categoria, className = '' }: ProductThumbProps) {
  const [failed, setFailed] = useState(false);
  const Icon = getCategoryVisual(categoria);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`w-full h-full bg-gradient-to-br from-[#064E3B]/10 via-slate-100 to-[#F97316]/10 dark:from-[#064E3B]/40 dark:via-[#0E1E19] dark:to-[#F97316]/15 flex flex-col items-center justify-center gap-1.5 p-3 text-center select-none ${className}`}
    >
      <div className="w-9 h-9 rounded-xl bg-white/90 dark:bg-[#071310]/80 border border-[#064E3B]/15 dark:border-emerald-800/60 flex items-center justify-center text-[#064E3B] dark:text-emerald-300 shadow-xs">
        <Icon className="w-4 h-4" />
      </div>
      {categoria && (
        <span className="text-[10px] font-semibold tracking-wide text-[#475569] dark:text-emerald-200/70 truncate max-w-full">
          {categoria}
        </span>
      )}
    </div>
  );
}
