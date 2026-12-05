import React, { useState } from 'react';
import palIconsManifest from '../../data/palIconsManifest.json';
import { resolveSpecies } from '../../data/registry';
import { ELEMENT_META, ElementGlyph, normalizeElement } from './PalworldIcons';

const AVAILABLE_ICON_IDS = new Set<string>(palIconsManifest.availableIds ?? []);

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', { box: string; text: string; badge: string }> = {
  xs: { box: 'h-7 w-7 rounded-md', text: 'text-[10px]', badge: 'h-3 w-3 text-[7px]' },
  sm: { box: 'h-9 w-9 rounded-lg', text: 'text-xs', badge: 'h-3.5 w-3.5 text-[8px]' },
  md: { box: 'h-11 w-11 rounded-xl', text: 'text-sm', badge: 'h-4 w-4 text-[9px]' },
  lg: { box: 'h-14 w-14 rounded-xl', text: 'text-base', badge: 'h-4.5 w-4.5 text-[10px]' },
};

interface PalAvatarProps {
  speciesId: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isAlpha?: boolean;
  isLucky?: boolean;
  className?: string;
}

/**
 * Renders a crisp bundled Palworld WebP portrait from `/icons/pals/<id>.webp`
 * using the build-time manifest (zero 404 requests), framed with an element-tinted rim
 * and optional Alpha / Lucky micro-badges. Falls back gracefully to an element monogram.
 */
export const PalAvatar: React.FC<PalAvatarProps> = ({
  speciesId,
  size = 'md',
  isAlpha = false,
  isLucky = false,
  className = '',
}) => {
  const sp = resolveSpecies(speciesId);
  const primaryElem = normalizeElement(sp.elements[0]);
  const elemMeta = ELEMENT_META[primaryElem];
  const hasLocalIcon = AVAILABLE_ICON_IDS.has(sp.id);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const iconSrc = hasLocalIcon ? `${import.meta.env.BASE_URL}icons/pals/${sp.id}.webp` : null;
  const showImage = Boolean(iconSrc && failedSrc !== iconSrc);
  const sz = SIZE_CLASSES[size];

  const initials = sp.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      className={`relative shrink-0 select-none ${sz.box} ${className}`}
      style={{
        backgroundColor: elemMeta.bgSoft,
        border: `1.5px solid ${elemMeta.border}`,
      }}
      title={`${sp.name}${sp.dexNo !== '???' ? ` (#${sp.dexNo})` : ''} · ${sp.elements.join(' / ')}`}
    >
      {showImage && iconSrc ? (
        <img
          src={iconSrc}
          alt={sp.name}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(iconSrc)}
          className="h-full w-full object-cover rounded-[inherit]"
        />
      ) : (
        <div className="h-full w-full flex flex-col items-center justify-center rounded-[inherit] gap-0.5">
          <ElementGlyph element={primaryElem} size={size === 'xs' ? 11 : size === 'sm' ? 13 : 15} />
          <span
            className={`font-display font-bold leading-none ${sz.text}`}
            style={{ color: elemMeta.accent }}
          >
            {initials || '?'}
          </span>
        </div>
      )}

      {/* Alpha Boss Micro-Badge */}
      {isAlpha && (
        <span
          title="Alpha Pal"
          className={`absolute -top-1 -right-1 rounded-full flex items-center justify-center font-bold border border-[#0f1215] shadow-sm ${sz.badge}`}
          style={{ backgroundColor: '#e8624a', color: '#ffffff' }}
        >
          α
        </span>
      )}

      {/* Lucky Sparkle Micro-Badge */}
      {isLucky && !isAlpha && (
        <span
          title="Lucky Pal"
          className={`absolute -top-1 -right-1 rounded-full flex items-center justify-center font-bold border border-[#0f1215] shadow-sm ${sz.badge}`}
          style={{ backgroundColor: '#e4b64c', color: '#101214' }}
        >
          ✦
        </span>
      )}
    </div>
  );
};
