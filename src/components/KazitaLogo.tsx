export const KAZITA_APP_ICON_SRC = '/assets/aistudio/1795956175874_7ce237a6.jpg';
export const KAZITA_BRAND_LOGO_SRC = '/assets/aistudio/1795956114369_cf036f66.jpg';

interface KazitaLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'default' | 'inverted';
  stacked?: boolean;
  showWordmark?: boolean;
}

export function KazitaAppIcon({
  size = 'md',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const dims =
    size === 'sm'
      ? 'w-8 h-8 rounded-xl'
      : size === 'lg'
        ? 'w-14 h-14 rounded-2xl'
        : size === 'xl'
          ? 'w-20 h-20 rounded-3xl'
          : 'w-10 h-10 rounded-xl';

  return (
    <div
      className={`${dims} bg-[#064E3B] overflow-hidden inline-flex items-center justify-center shrink-0 shadow-xs ${className}`}
    >
      <img
        src={KAZITA_APP_ICON_SRC}
        alt="kazita"
        className="w-full h-full object-cover scale-[1.22]"
      />
    </div>
  );
}

export function KazitaBrandLogo({
  size = 'md',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const dims =
    size === 'sm'
      ? 'w-24 h-16 rounded-xl'
      : size === 'lg'
        ? 'w-44 h-32 rounded-2xl'
        : size === 'xl'
          ? 'w-56 h-40 rounded-3xl'
          : 'w-32 h-24 rounded-2xl';

  return (
    <div
      className={`${dims} bg-[#E5E7EB] overflow-hidden inline-flex items-center justify-center shrink-0 shadow-xs border border-slate-200/80 dark:border-emerald-900/50 ${className}`}
    >
      <img
        src={KAZITA_BRAND_LOGO_SRC}
        alt="kazita"
        className="w-full h-full object-cover"
      />
    </div>
  );
}

export function KazitaLogo({
  size = 'md',
  variant = 'default',
  stacked = false,
  showWordmark = true,
}: KazitaLogoProps) {
  const iconSize =
    size === 'xl' ? 'lg' : size === 'lg' ? 'md' : 'sm';
  const textSize =
    size === 'sm'
      ? 'text-lg'
      : size === 'lg'
        ? 'text-2xl'
        : size === 'xl'
          ? 'text-3xl'
          : 'text-xl';

  const textColor =
    variant === 'inverted'
      ? 'text-white'
      : 'text-[#064E3B] dark:text-emerald-300';

  return (
    <div
      className={`inline-flex ${
        stacked ? 'flex-col gap-1.5' : 'flex-row gap-2.5'
      } items-center shrink-0 select-none`}
    >
      <KazitaAppIcon
        size={iconSize}
        className={variant === 'inverted' ? 'border border-white/20' : ''}
      />

      {showWordmark && (
        <span
          className={`${textSize} font-extrabold tracking-tight leading-none whitespace-nowrap lowercase ${textColor}`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          kazita
        </span>
      )}
    </div>
  );
}
