interface KazitaLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'inverted';
}

export function KazitaLogo({ size = 'md', variant = 'default' }: KazitaLogoProps) {
  const dims =
    size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  const houseFill = variant === 'inverted' ? '#FFFFFF' : '#064E3B';
  const roofStroke = variant === 'inverted' ? '#FFFFFF' : '#064E3B';
  const textColor =
    variant === 'inverted'
      ? 'text-white'
      : 'text-[#064E3B] dark:text-emerald-300';

  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${dims} shrink-0`}
        aria-hidden="true"
      >
        {/* Minimalist storefront / casita silhouette */}
        <path
          d="M5 17.5L20 6L35 17.5"
          stroke={roofStroke}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 16.5V31.5C8.5 32.8807 9.61929 34 11 34H22.5"
          stroke={houseFill}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Price tag with $ symbol in Vibrant Coral (#F97316) */}
        <path
          d="M21.5 19.5C21.5 18.3954 22.3954 17.5 23.5 17.5H29.4C30.0627 17.5 30.6983 17.7634 31.167 18.2321L35.2679 22.333C36.2442 23.3093 36.2442 24.8922 35.2679 25.8685L28.8685 32.2679C27.8922 33.2442 26.3093 33.2442 25.333 32.2679L21.7321 28.667C21.2634 28.1983 21 27.5627 21 26.9L21.5 19.5Z"
          fill="#F97316"
        />
        <circle cx="24.5" cy="21" r="1.25" fill="#FFFFFF" />
        {/* Crisp $ symbol inside price tag */}
        <path
          d="M28.3 22.4V28.4M29.9 23.8C29.9 23.15 29.25 22.7 28.3 22.7C27.35 22.7 26.75 23.15 26.75 23.75C26.75 24.4 27.35 24.75 28.3 24.95C29.25 25.15 29.95 25.5 29.95 26.2C29.95 26.9 29.25 27.35 28.3 27.35C27.35 27.35 26.65 26.9 26.65 26.2"
          stroke="#FFFFFF"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`${textSize} font-extrabold tracking-tight leading-none whitespace-nowrap ${textColor}`}
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Kazita
      </span>
    </div>
  );
}
