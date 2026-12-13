import rawAcquisition from './acquisition.json';
import { resolveSpecies } from './registry';

export interface WildEggSource {
  zone: string;
  tier: number;
  egg: string;
  chancePct: number;
  isAlpha: boolean;
}

export interface SanctuarySource {
  name: string;
  minLv: number;
  maxLv: number;
  chancePct: number;
}

export interface PalAcquisitionInfo {
  eggs?: WildEggSource[];
  sanctuaries?: SanctuarySource[];
}

const ACQ_MAP = rawAcquisition as Record<string, PalAcquisitionInfo>;

export function getAcquisitionForSpecies(speciesId: string): PalAcquisitionInfo | null {
  const sp = resolveSpecies(speciesId);
  return ACQ_MAP[sp.id] ?? ACQ_MAP[speciesId] ?? null;
}
