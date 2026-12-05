import type { SwapActionItem } from '../types/palworld';

/**
 * Formats large ROI/output percentage gains cleanly:
 * - <= 500%: "+45%" (or "+45% output")
 * - > 500%:  "6.2×" (or "6.2× output") — avoids unreadable "+13374% ROI" walls
 */
export function formatRoiGain(gainPct: number, suffix?: string): string {
  const safe = Number.isFinite(gainPct) ? Math.max(0, Math.round(gainPct)) : 0;
  if (safe > 500) {
    const mult = 1 + safe / 100;
    const formatted = mult >= 100 ? `${Math.round(mult)}×` : `${mult.toFixed(1).replace(/\.0$/, '')}×`;
    return suffix ? `${formatted} ${suffix}` : formatted;
  }
  return suffix ? `+${safe}% ${suffix}` : `+${safe}%`;
}

/**
 * Produces an honest, non-fabricated gain badge for a Base Command swap item.
 */
export function formatSwapGainBadge(swap: Pick<SwapActionItem, 'actionType' | 'gainPct' | 'gainLabel' | 'removeScore'>): string {
  if (swap.gainLabel) return swap.gainLabel;
  if (swap.actionType === 'deploy_empty') return 'Vult slot';
  if (!swap.removeScore || swap.removeScore.totalScore <= 0) return 'Geschikte rol';
  return formatRoiGain(swap.gainPct, 'output');
}

/**
 * Converts Palworld UE5 world coordinates (from BaseCampSaveData Transform)
 * into approximate in-game Palworld map coordinates (X, Y).
 * Note: UE X corresponds to North/South (Map Y) and UE Y to East/West (Map X).
 */
export function ueToPalworldMapCoords(ueX: number, ueY: number): { x: number; y: number } {
  const mapX = Math.round((ueY - 157999) / 459);
  const mapY = Math.round((ueX + 123888) / 459);
  return { x: mapX, y: mapY };
}
