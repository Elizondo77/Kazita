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
      className={`${dims} bg-[#064E3B] inline-flex items-center justify-center shrink-0 shadow-xs ${className}`}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[78%] h-[78%]"
        aria-hidden="true"
      >
        <path
          d="M9 28L28 12.5L47 28"
          stroke="#FFFFFF"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M10 28C10 32.5 16 32.5 16 28C16 32.5 22 32.5 22 28C22 32.5 28 32.5 28 28C28 32.5 34 32.5 34 28C34 32.5 40 32.5 40 28"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M13 31.5V48.5C13 50.9853 15.0147 53 17.5 53H31"
          stroke="#FFFFFF"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M19.5 53V41.5C19.5 39.0147 21.5147 37 24 37C26.4853 37 28.5 39.0147 28.5 41.5V53"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M35 32.5C35 30.2909 36.7909 28.5 39 28.5H47.6C48.9 28.5 50.1 29.02 51 29.93L56.8 35.73C58.5 37.43 58.5 40.19 56.8 41.89L46.9 51.79C45.2 53.49 42.44 53.49 40.74 51.79L36.2 47.25C35.43 46.48 35 45.44 35 44.35V32.5Z"
          fill="#064E3B"
          stroke="#FFFFFF"
          strokeWidth="3.3"
          strokeLinejoin="round"
        />
        <circle cx="40.5" cy="34" r="1.7" fill="#FFFFFF" />
        <path
          d="M46.5 36.2V47.6M49.9 38.9C49.9 37.55 48.5 36.6 46.5 36.6C44.5 36.6 43.2 37.55 43.2 38.85C43.2 40.2 44.5 40.95 46.5 41.4C48.5 41.85 50 42.6 50 44.1C50 45.6 48.55 46.55 46.5 46.55C44.45 46.55 43 45.6 43 44.15"
          stroke="#F97316"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function KazitaLogo({
  size = 'md',
  variant = 'default',
  stacked = false,
  showWordmark = true,
}: KazitaLogoProps) {
  const dims =
    size === 'sm'
      ? 'w-8 h-8'
      : size === 'lg'
        ? 'w-12 h-12'
        : size === 'xl'
          ? 'w-16 h-16'
          : 'w-9 h-9';
  const textSize =
    size === 'sm'
      ? 'text-lg'
      : size === 'lg'
        ? 'text-2xl'
        : size === 'xl'
          ? 'text-3xl'
          : 'text-xl';

  const strokeColor = variant === 'inverted' ? '#FFFFFF' : '#064E3B';
  const tagBg = variant === 'inverted' ? '#064E3B' : '#FFFFFF';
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
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${dims} shrink-0`}
        aria-hidden="true"
      >
        {/* Pitched roof */}
        <path
          d="M9 28L28 12.5L47 28"
          stroke={strokeColor}
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Scalloped storefront awning */}
        <path
          d="M10 28C10 32.5 16 32.5 16 28C16 32.5 22 32.5 22 28C22 32.5 28 32.5 28 28C28 32.5 34 32.5 34 28C34 32.5 40 32.5 40 28"
          stroke={strokeColor}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Casita walls & arched doorway */}
        <path
          d="M13 31.5V48.5C13 50.9853 15.0147 53 17.5 53H31"
          stroke={strokeColor}
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M19.5 53V41.5C19.5 39.0147 21.5147 37 24 37C26.4853 37 28.5 39.0147 28.5 41.5V53"
          stroke={strokeColor}
          strokeWidth="3.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Tilted price tag with hole and orange $ */}
        <path
          d="M35 32.5C35 30.2909 36.7909 28.5 39 28.5H47.6C48.9 28.5 50.1 29.02 51 29.93L56.8 35.73C58.5 37.43 58.5 40.19 56.8 41.89L46.9 51.79C45.2 53.49 42.44 53.49 40.74 51.79L36.2 47.25C35.43 46.48 35 45.44 35 44.35V32.5Z"
          fill={tagBg}
          className={variant === 'default' ? 'dark:fill-[#0E1E19]' : ''}
          stroke={strokeColor}
          strokeWidth="3.4"
          strokeLinejoin="round"
        />
        <circle cx="40.5" cy="34" r="1.8" fill={strokeColor} />
        <path
          d="M46.5 36.2V47.6M49.9 38.9C49.9 37.55 48.5 36.6 46.5 36.6C44.5 36.6 43.2 37.55 43.2 38.85C43.2 40.2 44.5 40.95 46.5 41.4C48.5 41.85 50 42.6 50 44.1C50 45.6 48.55 46.55 46.5 46.55C44.45 46.55 43 45.6 43 44.15"
          stroke="#F97316"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>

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
