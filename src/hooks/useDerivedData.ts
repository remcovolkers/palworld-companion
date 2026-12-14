import { useMemo } from 'react';
import { useAppStore } from '../store/useAppStore';
import { optimizeMultiBase } from '../engines/baseOptimizer';
import { computeEasyUpgrades } from '../engines/breedingSolver';
import { canonicalPassiveId } from '../data/registry';
import { isPalExcludedByPrefix } from '../utils/palFilters';
import type { ParsedPal, UpgradeGoalProfile } from '../types/palworld';

const ELITE_DONOR_TRAITS = new Set([
  'CraftSpeed_up3',          // Remarkable Craftsmanship
  'Vampire',                 // Vampiric
  'MoveSpeed_up_3',          // Swift
  'PAL_Sanity_Down_3',       // Heart of the Immovable King
  'PAL_FullStomach_Down_3',  // Mastery of Fasting
  'Legend',                  // Legend
]);

const BASE_RAINBOW_TRAITS = new Set([
  'CraftSpeed_up3',
  'MoveSpeed_up_3',
  'Vampire',
  'PAL_Sanity_Down_3',
  'PAL_FullStomach_Down_3',
]);

export function useDerivedCompanionData() {
  const snapshot = useAppStore((s) => s.snapshot);
  const selectedPlayerUid = useAppStore((s) => s.selectedPlayerUid);
  const includeGuildPals = useAppStore((s) => s.includeGuildPals);
  const bases = useAppStore((s) => s.bases);
  const nightMode247 = useAppStore((s) => s.nightMode247);
  const excludePartyPals = useAppStore((s) => s.excludePartyPals);
  const excludedNicknamePrefixes = useAppStore((s) => s.excludedNicknamePrefixes);
  const excludePrefixesFromBreeding = useAppStore((s) => s.excludePrefixesFromBreeding);
  const protectedPalIds = useAppStore((s) => s.protectedPalIds);
  const surgery = useAppStore((s) => s.surgery);
  const upgradeModeTab = useAppStore((s) => s.upgradeModeTab);
  const upgradeGoalProfilePref = useAppStore((s) => s.upgradeGoalProfile);
  const comfortableZoneIds = useAppStore((s) => s.comfortableZoneIds);

  // Filter Pals by Player / Guild selection with singleplayer base-worker resilience
  // and strict Dedicated Server guild isolation
  const filteredPals = useMemo<ParsedPal[]>(() => {
    if (!snapshot) return [];
    if (!selectedPlayerUid) return snapshot.pals;

    // Singleplayer defense-in-depth: never drop guild/base workers for a solo world
    const isSoloWorld = !snapshot.isDedicatedServer && snapshot.players.length <= 1;
    if (isSoloWorld) {
      return snapshot.pals;
    }

    const selectedPlayer = snapshot.players.find((p) => p.playerUid === selectedPlayerUid);
    const guildId = selectedPlayer?.guildId;

    const playerGuildBaseIds = new Set<string>();
    const guildMemberUids = new Set<string>();
    if (guildId) {
      for (const g of snapshot.guilds) {
        if (g.guildId === guildId) {
          for (const bid of g.baseIds) playerGuildBaseIds.add(bid);
          for (const uid of g.playerUids) guildMemberUids.add(uid);
        }
      }
      for (const b of snapshot.bases) {
        if (b.guildId === guildId) playerGuildBaseIds.add(b.baseId);
      }
      for (const pl of snapshot.players) {
        if (pl.guildId === guildId) guildMemberUids.add(pl.playerUid);
      }
    }

    const belongsToSelectedGuild = (pal: ParsedPal): boolean =>
      Boolean(
        guildId &&
          (pal.guildId === guildId ||
            (pal.ownerPlayerUid && guildMemberUids.has(pal.ownerPlayerUid)) ||
            (pal.location.baseId && playerGuildBaseIds.has(pal.location.baseId))),
      );

    return snapshot.pals.filter((pal) => {
      if (pal.ownerPlayerUid === selectedPlayerUid) return true;
      if (pal.location.type === 'global_palbox') return true;
      if (pal.location.type === 'dps') {
        if (!pal.ownerPlayerUid && !pal.guildId) return true;
        if (includeGuildPals && belongsToSelectedGuild(pal)) return true;
        return false;
      }
      if (
        (pal.location.type === 'base' || pal.location.type === 'viewing_cage') &&
        pal.location.baseId &&
        playerGuildBaseIds.has(pal.location.baseId)
      ) {
        return true;
      }
      if (includeGuildPals && belongsToSelectedGuild(pal)) return true;
      return false;
    });
  }, [snapshot, selectedPlayerUid, includeGuildPals]);

  // Detect whether player owns at least 1 base Rainbow trait for smart Easy Upgrade auto-profile
  const hasAnyBaseRainbowTrait = useMemo(() => {
    for (const pal of filteredPals) {
      for (const rawPid of pal.passives) {
        if (BASE_RAINBOW_TRAITS.has(canonicalPassiveId(rawPid))) {
          return true;
        }
      }
    }
    return false;
  }, [filteredPals]);

  const effectiveUpgradeGoalProfile: UpgradeGoalProfile =
    upgradeGoalProfilePref === 'auto'
      ? hasAnyBaseRainbowTrait
        ? 'endgame_bis'
        : 'achievable_now'
      : upgradeGoalProfilePref;

  const protectedSet = useMemo(() => new Set(protectedPalIds), [protectedPalIds]);

  const breedingEligiblePals = useMemo(() => {
    if (!excludePrefixesFromBreeding || excludedNicknamePrefixes.length === 0) {
      return filteredPals;
    }
    return filteredPals.filter((pal) => !isPalExcludedByPrefix(pal, excludedNicknamePrefixes));
  }, [filteredPals, excludePrefixesFromBreeding, excludedNicknamePrefixes]);

  // Global Multi-Base Allocation
  const optimization = useMemo(() => {
    if (!snapshot) return null;
    return optimizeMultiBase(bases, filteredPals, {
      nightMode247,
      excludePartyPals,
      protectedPalIds: protectedSet,
      excludedNicknamePrefixes,
    });
  }, [
    snapshot,
    bases,
    filteredPals,
    nightMode247,
    excludePartyPals,
    protectedSet,
    excludedNicknamePrefixes,
  ]);

  // Easy Upgrade Opportunities (for active tab mode + progression-aware goal profile + comfortable catch zones)
  const upgrades = useMemo(() => {
    if (!optimization || breedingEligiblePals.length === 0) return [];
    return computeEasyUpgrades(optimization.bases, breedingEligiblePals, {
      mode: upgradeModeTab,
      goalProfile: effectiveUpgradeGoalProfile,
      nightMode247,
      surgery,
      comfortableZoneIds,
    });
  }, [
    optimization,
    breedingEligiblePals,
    upgradeModeTab,
    effectiveUpgradeGoalProfile,
    nightMode247,
    surgery,
    comfortableZoneIds,
  ]);

  // Also precompute same-species upgrades for Base Command Live Action Queue
  const sameSpeciesUpgrades = useMemo(() => {
    if (!optimization || breedingEligiblePals.length === 0) return [];
    if (upgradeModeTab === 'same_species') return upgrades;
    return computeEasyUpgrades(optimization.bases, breedingEligiblePals, {
      mode: 'same_species',
      goalProfile: effectiveUpgradeGoalProfile,
      nightMode247,
      surgery,
      comfortableZoneIds,
    });
  }, [
    optimization,
    breedingEligiblePals,
    upgradeModeTab,
    upgrades,
    effectiveUpgradeGoalProfile,
    nightMode247,
    surgery,
    comfortableZoneIds,
  ]);

  // Trait Donor Radar: mark cleanest/rarest carriers of elite Rainbow traits ("Niet condensen!")
  const traitDonorMap = useMemo(() => {
    const map = new Map<string, string[]>(); // palInstanceId -> elite trait IDs it protects
    const carriersByTrait = new Map<string, ParsedPal[]>();

    for (const pal of filteredPals) {
      for (const rawPid of pal.passives) {
        const cid = canonicalPassiveId(rawPid);
        if (!ELITE_DONOR_TRAITS.has(cid)) continue;
        const arr = carriersByTrait.get(cid) ?? [];
        arr.push(pal);
        carriersByTrait.set(cid, arr);
      }
    }

    for (const [traitId, carriers] of carriersByTrait.entries()) {
      // Protect up to the 3 cleanest carriers (fewest total passives) per elite trait
      const sorted = [...carriers].sort((a, b) => a.passives.length - b.passives.length);
      for (const pal of sorted.slice(0, 3)) {
        const existing = map.get(pal.instanceId) ?? [];
        if (!existing.includes(traitId)) {
          existing.push(traitId);
          map.set(pal.instanceId, existing);
        }
      }
    }

    return map;
  }, [filteredPals]);

  // Safe Condense Fodder count per species (not assigned to any base, not party, not protected, not trait donor)
  const safeFodderBySpecies = useMemo(() => {
    const counts = new Map<string, number>();
    const assigned = optimization?.assignedPalIds ?? {};

    for (const pal of filteredPals) {
      if (pal.location.type === 'party') continue;
      if (pal.location.type === 'base') continue; // Never count active base workers (incl. quota-free bases) as condense fodder
      if (assigned[pal.instanceId]) continue;
      if (protectedSet.has(pal.instanceId)) continue;
      if (
        excludedNicknamePrefixes.length > 0 &&
        isPalExcludedByPrefix(pal, excludedNicknamePrefixes)
      ) {
        continue;
      }
      if (traitDonorMap.has(pal.instanceId)) continue;
      if (pal.condenseRank > 0) continue; // Don't suggest already-condensed Pals as fodder
      if (Object.values(pal.appliedBooks).some((v) => (v ?? 0) > 0)) continue;
      counts.set(pal.speciesId, (counts.get(pal.speciesId) ?? 0) + 1);
    }

    return counts;
  }, [filteredPals, optimization, protectedSet, excludedNicknamePrefixes, traitDonorMap]);

  return {
    snapshot,
    filteredPals,
    breedingEligiblePals,
    optimization,
    upgrades,
    sameSpeciesUpgrades,
    traitDonorMap,
    safeFodderBySpecies,
    effectiveUpgradeGoalProfile,
    hasAnyBaseRainbowTrait,
  };
}
