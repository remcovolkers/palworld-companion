import React from 'react';
import type { BaseRoleType, PalElement } from '../../types/palworld';

export interface ElementStyleMeta {
  label: string;
  accent: string;
  bgSoft: string;
  border: string;
}

export const ELEMENT_META: Record<PalElement, ElementStyleMeta> = {
  Neutral: {
    label: 'Neutral',
    accent: 'var(--el-neutral)',
    bgSoft: 'var(--el-neutral-soft)',
    border: 'var(--el-neutral-border)',
  },
  Fire: {
    label: 'Fire',
    accent: 'var(--el-fire)',
    bgSoft: 'var(--el-fire-soft)',
    border: 'var(--el-fire-border)',
  },
  Water: {
    label: 'Water',
    accent: 'var(--el-water)',
    bgSoft: 'var(--el-water-soft)',
    border: 'var(--el-water-border)',
  },
  Grass: {
    label: 'Grass',
    accent: 'var(--el-grass)',
    bgSoft: 'var(--el-grass-soft)',
    border: 'var(--el-grass-border)',
  },
  Electric: {
    label: 'Electric',
    accent: 'var(--el-electric)',
    bgSoft: 'var(--el-electric-soft)',
    border: 'var(--el-electric-border)',
  },
  Ice: {
    label: 'Ice',
    accent: 'var(--el-ice)',
    bgSoft: 'var(--el-ice-soft)',
    border: 'var(--el-ice-border)',
  },
  Ground: {
    label: 'Ground',
    accent: 'var(--el-ground)',
    bgSoft: 'var(--el-ground-soft)',
    border: 'var(--el-ground-border)',
  },
  Dark: {
    label: 'Dark',
    accent: 'var(--el-dark)',
    bgSoft: 'var(--el-dark-soft)',
    border: 'var(--el-dark-border)',
  },
  Dragon: {
    label: 'Dragon',
    accent: 'var(--el-dragon)',
    bgSoft: 'var(--el-dragon-soft)',
    border: 'var(--el-dragon-border)',
  },
};

export function normalizeElement(raw: string | undefined): PalElement {
  switch ((raw ?? '').toLowerCase()) {
    case 'fire':
      return 'Fire';
    case 'water':
    case 'aqua':
      return 'Water';
    case 'grass':
    case 'leaf':
      return 'Grass';
    case 'electric':
    case 'electricity':
    case 'thunder':
      return 'Electric';
    case 'ice':
      return 'Ice';
    case 'ground':
    case 'earth':
      return 'Ground';
    case 'dark':
      return 'Dark';
    case 'dragon':
      return 'Dragon';
    default:
      return 'Neutral';
  }
}

export const ElementGlyph: React.FC<{ element: PalElement; size?: number; className?: string }> = ({
  element,
  size = 12,
  className = '',
}) => {
  const color = ELEMENT_META[element]?.accent ?? 'var(--el-neutral)';
  switch (element) {
    case 'Fire':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M8.5 1.8C8.9 4.5 6.4 5.7 6.4 8.2C6.4 9.5 7.3 10.4 8.2 10.4C9.5 10.4 10.3 9.2 10.1 7.6C11.9 8.7 13 10.4 13 12.1C13 13.9 11 14.8 8.2 14.8C5.1 14.8 3 12.8 3 10.1C3 6.9 5.5 4.2 8.5 1.8Z" fill={color} />
        </svg>
      );
    case 'Water':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M8 1.8C8 1.8 3.2 7.2 3.2 10.4C3.2 13 5.3 14.8 8 14.8C10.7 14.8 12.8 13 12.8 10.4C12.8 7.2 8 1.8 8 1.8Z" fill={color} />
        </svg>
      );
    case 'Grass':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M13.5 2.5C7.6 2.5 3.3 5.8 2.8 11.4L2.5 13.5L4.6 13.2C10.2 12.7 13.5 8.4 13.5 2.5Z" fill={color} />
          <path d="M3.5 12.5L9.5 6.5" stroke="var(--bg-surface)" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'Electric':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M9.4 1.5L3.2 9H7.5L6.5 14.5L12.8 7H8.5L9.4 1.5Z" fill={color} />
        </svg>
      );
    case 'Ice':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M8 1.8L13.5 8L8 14.2L2.5 8L8 1.8Z" fill={color} />
          <path d="M8 4.6L10.8 8L8 11.4L5.2 8L8 4.6Z" fill="#0f172a" fillOpacity="0.35" />
        </svg>
      );
    case 'Ground':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M1.8 13.2L6.2 4.2L9.2 9.4L11 6.8L14.2 13.2H1.8Z" fill={color} />
        </svg>
      );
    case 'Dark':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M11.6 11.2C8.3 11.2 5.8 8.7 5.8 5.4C5.8 4.1 6.2 2.9 6.9 2C4.1 2.6 2 5 2 8.1C2 11.6 4.8 14.3 8.3 14.3C10.9 14.3 13.1 12.8 14 10.6C13.3 11 12.5 11.2 11.6 11.2Z" fill={color} />
        </svg>
      );
    case 'Dragon':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M3 13L5.2 4.2L8 6.4L10.8 2.2L13 13L8 10.6L3 13Z" fill={color} />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="5.2" stroke={color} strokeWidth="2.2" />
          <circle cx="8" cy="8" r="2" fill={color} />
        </svg>
      );
  }
};

interface ElementBadgeProps {
  element: string;
  showLabel?: boolean;
  size?: 'xs' | 'sm';
}

export const ElementBadge: React.FC<ElementBadgeProps> = ({
  element,
  showLabel = false,
  size = 'xs',
}) => {
  const norm = normalizeElement(element);
  const meta = ELEMENT_META[norm];
  return (
    <span
      title={meta.label}
      className={`inline-flex items-center gap-1 rounded border font-mono-tabular leading-none shrink-0 ${
        size === 'xs'
          ? showLabel
            ? 'px-1.5 py-0.5 text-[10px]'
            : 'h-4.5 w-4.5 justify-center'
          : 'px-2 py-0.5 text-[11px]'
      }`}
      style={{
        backgroundColor: meta.bgSoft,
        borderColor: meta.border,
        color: meta.accent,
      }}
    >
      <ElementGlyph element={norm} size={size === 'xs' ? 10 : 12} />
      {showLabel && <span className="font-semibold text-[var(--text-primary)]">{meta.label}</span>}
    </span>
  );
};

const WORK_ROLE_COLORS: Record<BaseRoleType, string> = {
  kindling: 'var(--work-kindling)',
  watering: 'var(--work-watering)',
  planting: 'var(--work-planting)',
  generating_electricity: 'var(--work-electric)',
  handiwork: 'var(--work-handiwork)',
  gathering: 'var(--work-gathering)',
  lumbering: 'var(--work-lumbering)',
  mining: 'var(--work-mining)',
  medicine_production: 'var(--work-medicine)',
  cooling: 'var(--work-cooling)',
  transporting: 'var(--work-transport)',
  farming: 'var(--work-farming)',
  ranch_specific: 'var(--work-farming)',
  breeding_pen: 'var(--work-breeding)',
  aura_support: 'var(--work-aura)',
};

interface WorkIconProps {
  role: BaseRoleType;
  size?: number;
  className?: string;
}

/**
 * Crisp Palworld-inspired Work Suitability inline SVG icon set for all 12 base jobs + special roles.
 */
export const WorkIcon: React.FC<WorkIconProps> = ({ role, size = 14, className = '' }) => {
  const color = WORK_ROLE_COLORS[role] ?? 'var(--work-mining)';

  switch (role) {
    case 'kindling':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M8.4 1.8C8.8 4.6 6.2 5.9 6.2 8.2C6.2 9.4 7.1 10.3 8 10.3C9.3 10.3 10.1 9.1 9.9 7.6C11.7 8.7 12.8 10.4 12.8 12.1C12.8 13.8 10.9 14.8 8.1 14.8C5.1 14.8 3.2 12.9 3.2 10.2C3.2 7 5.6 4.2 8.4 1.8Z" fill={color} />
        </svg>
      );
    case 'watering':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M8 1.8C8 1.8 3.4 7.2 3.4 10.4C3.4 12.9 5.4 14.6 8 14.6C10.6 14.6 12.6 12.9 12.6 10.4C12.6 7.2 8 1.8 8 1.8Z" fill={color} />
        </svg>
      );
    case 'planting':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M8 14V7.5M8 7.5C8 4.8 5.8 3 3 3.2C3.2 6 5.2 7.5 8 7.5ZM8 8.8C8 6.1 10.2 4.3 13 4.5C12.8 7.3 10.8 8.8 8 8.8Z" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'generating_electricity':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M9.4 1.5L3.3 8.9H7.6L6.6 14.5L12.7 7.1H8.4L9.4 1.5Z" fill={color} />
        </svg>
      );
    case 'handiwork':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M10.4 2.4C9.2 3.6 9.1 5.4 9.9 6.6L3.4 13.1C2.9 13.6 2.9 14.3 3.4 14.8C3.9 15.3 4.6 15.3 5.1 14.8L11.6 8.3C12.8 9.1 14.5 8.9 15.2 7.4L13.2 7.4L11.8 6L11.8 4L13.6 2.2C12.5 1.6 11.2 1.7 10.4 2.4Z" fill={color} />
        </svg>
      );
    case 'gathering':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M3 13.5L8.2 8.3M8.2 8.3C10.5 6 12.6 4.4 13.5 2.5C11.4 3.1 9.5 4.2 7.9 5.8C6.9 6.8 6.8 7.6 8.2 8.3Z" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'lumbering':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M3 13.2L10.2 6M8.2 3.2L13 8C11.6 9.4 9.7 9.6 8.4 8.4L7.6 7.6C6.4 6.3 6.6 4.4 8.2 3.2Z" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'mining':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M3.2 13.2L9.6 6.8M4.5 4.2C6.8 2.6 10.3 3.2 12.8 5.7C13.3 6.2 13.7 6.8 14 7.5M10.4 6L12.6 3.8" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'medicine_production':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" stroke={color} strokeWidth="1.6" />
          <path d="M8 5.2V10.8M5.2 8H10.8" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'cooling':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M8 2V14M2 8H14M3.8 3.8L12.2 12.2M12.2 3.8L3.8 12.2" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'transporting':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M2.5 5.2L8 2.4L13.5 5.2V10.8L8 13.6L2.5 10.8V5.2Z" stroke={color} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M2.5 5.2L8 8L13.5 5.2M8 8V13.6" stroke={color} strokeWidth="1.4" />
        </svg>
      );
    case 'farming':
    case 'ranch_specific':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M2.5 13V6.8L8 2.8L13.5 6.8V13H2.5Z" stroke={color} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M6.2 13V9.2H9.8V13" stroke={color} strokeWidth="1.5" />
        </svg>
      );
    case 'breeding_pen':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M8 2.2C5.4 2.2 3.5 6.4 3.5 9.6C3.5 12.4 5.4 14 8 14C10.6 14 12.5 12.4 12.5 9.6C12.5 6.4 10.6 2.2 8 2.2Z" stroke={color} strokeWidth="1.6" />
        </svg>
      );
    case 'aura_support':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M8 2L9.6 6.4L14 8L9.6 9.6L8 14L6.4 9.6L2 8L6.4 6.4L8 2Z" fill={color} />
        </svg>
      );
  }
};
