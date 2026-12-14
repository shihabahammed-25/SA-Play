interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export function BrandLogo({ size = 30, showWordmark = true }: BrandLogoProps) {
  return (
    <div className="inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="10"
          fill="#111114"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.25"
        />
        {/* Minimalist Acoustic Bars + Play Prism */}
        <path
          d="M10.5 14.5V21.5"
          stroke="var(--accent-color)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M15 11V25"
          stroke="#FAFAFA"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M20 12.2L27.2 18L20 23.8V12.2Z"
          fill="var(--accent-color)"
        />
      </svg>

      {showWordmark && (
        <span className="text-base sm:text-lg font-bold tracking-tight text-[#FAFAFA] leading-none whitespace-nowrap">
          SA <span className="text-[var(--accent-color)]">Play</span>
        </span>
      )}
    </div>
  );
}
