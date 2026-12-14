import type { ParsedPal } from '../types/palworld';

const MAX_PREFIX_LENGTH = 24;

/**
 * Normalizes a user-entered nickname exclusion prefix (trimmed, max 24 chars).
 */
export function normalizeNicknamePrefix(raw: string): string {
  return raw.trim().slice(0, MAX_PREFIX_LENGTH);
}

/**
 * Deduplicates and cleans a list of nickname prefixes (case-insensitive, preserving first casing).
 */
export function sanitizeExcludedNicknamePrefixes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = normalizeNicknamePrefix(item);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

/**
 * Returns the first matching exclusion prefix for a Pal's nickname (case-insensitive),
 * supporting both direct prefixes (`EXP Anubis`, `exp_01`, `EXP-1`) and bracketed prefixes (`[EXP] Anubis`).
 */
export function getMatchingExcludedPrefix(
  pal: Pick<ParsedPal, 'nickname'>,
  prefixes: readonly string[],
): string | null {
  if (!prefixes || prefixes.length === 0) return null;
  const rawNick = pal.nickname?.trim();
  if (!rawNick) return null;

  const nickLower = rawNick.toLowerCase();
  const unbracketedLower = nickLower.replace(/^[\[\(\{]+/, '').trimStart();

  for (const prefix of prefixes) {
    const pLower = prefix.trim().toLowerCase();
    if (!pLower) continue;
    if (nickLower.startsWith(pLower) || unbracketedLower.startsWith(pLower)) {
      return prefix;
    }
  }
  return null;
}

export function isPalExcludedByPrefix(
  pal: Pick<ParsedPal, 'nickname'>,
  prefixes: readonly string[],
): boolean {
  return getMatchingExcludedPrefix(pal, prefixes) !== null;
}

/**
 * Auto-detects recurring short nickname prefixes in the loaded save (e.g. `EXP`, `RAID`, `BOSS`)
 * so players can exclude them in 1 click without typing.
 */
export function detectNicknamePrefixSuggestions(
  pals: readonly Pick<ParsedPal, 'nickname'>[],
  activePrefixes: readonly string[],
  minCount = 2,
): Array<{ prefix: string; count: number }> {
  const activeLower = new Set(activePrefixes.map((p) => p.trim().toLowerCase()));
  const counts = new Map<string, { labelCounts: Map<string, number>; palCount: number }>();

  for (const pal of pals) {
    const raw = pal.nickname?.trim();
    if (!raw) continue;

    // Match leading tag like "EXP Anubis", "EXP_1", "EXP-Orserk", "[EXP] Anubis", "EXP01"
    const match = raw.match(/^[\[\(\{]?([A-Za-z][A-Za-z0-9]{1,9})(?:[\]\)\}]|[\s_\-:/|]|$)/);
    if (!match) continue;
    let token = match[1]!;

    // If token looks like "EXP01" or "EXP2", collapse trailing digits to "EXP"
    const alphaLead = token.match(/^([A-Za-z]{2,8})\d+$/);
    if (alphaLead) {
      token = alphaLead[1]!;
    }

    const key = token.toLowerCase();
    if (activeLower.has(key)) continue;

    let bucket = counts.get(key);
    if (!bucket) {
      bucket = { labelCounts: new Map(), palCount: 0 };
      counts.set(key, bucket);
    }
    bucket.palCount += 1;
    bucket.labelCounts.set(token, (bucket.labelCounts.get(token) ?? 0) + 1);
  }

  const results: Array<{ prefix: string; count: number }> = [];
  for (const bucket of counts.values()) {
    if (bucket.palCount < minCount) continue;
    let bestLabel = '';
    let bestHits = -1;
    for (const [lbl, hits] of bucket.labelCounts.entries()) {
      if (hits > bestHits) {
        bestHits = hits;
        bestLabel = lbl;
      }
    }
    if (bestLabel) {
      results.push({ prefix: bestLabel, count: bucket.palCount });
    }
  }

  return results
    .sort((a, b) => b.count - a.count || a.prefix.localeCompare(b.prefix))
    .slice(0, 3);
}
