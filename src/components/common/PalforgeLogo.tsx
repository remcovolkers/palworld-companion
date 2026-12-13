import React, { useId } from 'react';

interface PalSphereMarkProps {
  size?: number;
  className?: string;
}

/**
 * Custom crisp SVG Pal Sphere emblem inspired by Palworld's iconic Paldium sphere.
 * Uses unique per-instance gradient IDs (`useId`) so multiple instances never clash in DOM.
 */
export const PalSphereMark: React.FC<PalSphereMarkProps> = ({ size = 34, className = '' }) => {
  const uid = useId();
  const topId = `${uid}-top`;
  const bottomId = `${uid}-bottom`;
  const ringId = `${uid}-ring`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={topId} x1="10" y1="8" x2="54" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="50%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>
        <linearGradient id={bottomId} x1="12" y1="34" x2="52" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#263242" />
          <stop offset="100%" stopColor="#121821" />
        </linearGradient>
        <linearGradient id={ringId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#bae6fd" />
          <stop offset="55%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#e59a38" />
        </linearGradient>
      </defs>

      {/* Upper Paldium dome */}
      <path
        d="M8 32C8 18.745 18.745 8 32 8C45.255 8 56 18.745 56 32H8Z"
        fill={`url(#${topId})`}
      />
      {/* Lower matte alloy hemisphere */}
      <path
        d="M56 32C56 45.255 45.255 56 32 56C18.745 56 8 45.255 8 32H56Z"
        fill={`url(#${bottomId})`}
      />

      {/* Specular Paldium arc highlight */}
      <path
        d="M16.5 23.5C19.5 17 25 13.5 32 13.5"
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {/* Outer capture shell ring */}
      <circle cx="32" cy="32" r="24" stroke={`url(#${ringId})`} strokeWidth="3" />

      {/* Equatorial capture seam + side latches */}
      <path d="M8 32H21.5M42.5 32H56" stroke="#0c1117" strokeWidth="5.5" />
      <path d="M9.5 32H21.5M42.5 32H54.5" stroke="#38bdf8" strokeWidth="1.6" strokeOpacity="0.85" />

      {/* Center Paldium button */}
      <circle cx="32" cy="32" r="9.5" fill="#10161e" stroke="#e59a38" strokeWidth="2.8" />
      <circle cx="32" cy="32" r="4.8" fill="#38bdf8" />
      <circle cx="30.5" cy="30.5" r="1.6" fill="#e0f2fe" />
    </svg>
  );
};

interface PalforgeLogoProps {
  variant?: 'header' | 'hero' | 'compact';
}

export const PalforgeLogo: React.FC<PalforgeLogoProps> = ({ variant = 'header' }) => {
  if (variant === 'hero') {
    return (
      <div className="inline-flex flex-col items-center gap-2.5">
        <div className="relative inline-flex items-center justify-center p-2.5 rounded-2xl border border-[var(--sem-paldium-border)] bg-[var(--bg-surface-elevated)] shadow-lg">
          <PalSphereMark size={52} />
        </div>
        <div className="text-center">
          <div className="font-display font-extrabold tracking-tight text-2xl sm:text-3xl leading-none flex items-center justify-center gap-1.5">
            <span>
              <span style={{ color: 'var(--sem-paldium)' }}>PAL</span>
              <span className="text-[var(--text-primary)]">FORGE</span>
            </span>
            <span
              className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded-md border"
              style={{
                backgroundColor: 'var(--sem-paldium-soft)',
                borderColor: 'var(--sem-paldium-border)',
                color: 'var(--sem-paldium)',
              }}
            >
              PALWORLD v1.0.5
            </span>
          </div>
          <div className="mt-1 font-mono-tabular text-[11px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
            Palpagos Base &amp; Breeding Companion
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 shrink-0">
      <PalSphereMark size={variant === 'compact' ? 28 : 32} />
      <div className="leading-tight">
        <div className="font-display font-extrabold tracking-tight text-sm sm:text-base flex items-center gap-1.5 whitespace-nowrap">
          <span>
            <span className="text-[#38bdf8]">PAL</span>
            <span>FORGE</span>
          </span>
          <span className="hidden 2xl:inline-block font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#38bdf8]/15 text-[#7dd3fc] border border-[#38bdf8]/30">
            PALWORLD
          </span>
        </div>
        <div className="hidden 2xl:block text-[10px] font-mono-tabular tracking-wider uppercase opacity-80 whitespace-nowrap">
          Base &amp; Breeding · v1.0.5
        </div>
      </div>
    </div>
  );
};
