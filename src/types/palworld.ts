export type WorkType =
  | 'kindling'
  | 'watering'
  | 'planting'
  | 'generating_electricity'
  | 'handiwork'
  | 'gathering'
  | 'lumbering'
  | 'mining'
  | 'medicine_production'
  | 'cooling'
  | 'transporting'
  | 'farming';

export type BaseRoleType = WorkType | 'breeding_pen' | 'ranch_specific' | 'aura_support';

export type FreeWorkerReason = WorkType | 'aura_support' | 'breeding_pen';

export type PalElement =
  | 'Neutral'
  | 'Fire'
  | 'Water'
  | 'Grass'
  | 'Electric'
  | 'Ice'
  | 'Ground'
  | 'Dark'
  | 'Dragon';

export type Gender = 'Male' | 'Female' | 'Unknown';

export type PassiveTier = 'rainbow' | 'gold' | 'silver' | 'white' | 'negative';

export type PassiveCategory =
  | 'work'
  | 'movement'
  | 'sustain'
  | 'breeding'
  | 'combat'
  | 'trainer'
  | 'negative';

export type SurgerySource =
  | 'default'          // Built-in at Pal Surgery Table (Gold only)
  | 'vendor_bounty'    // Permanent unlock from Bounty Officer (e.g. Artisan)
  | 'vendor_arena'     // Permanent unlock from Arena Merchant (e.g. Runner)
  | 'disposable_relic' // Consumable implant (cannot assume infinite supply)
  | 'breed_only';      // Must be inherited/bred (or Yakumo catch)

export interface PassiveSkillDef {
  id: string;                 // Unreal internal ID, e.g. 'Rare', 'CraftSpeed_up2', 'Legend'
  aliases?: string[];         // Alternative UE IDs across versions
  name: string;               // Display name, e.g. 'Remarkable Craftsmanship'
  tier: PassiveTier;
  category?: PassiveCategory;
  workSpeedBonus: number;     // e.g. 0.75 for +75%
  moveSpeedBonus: number;     // e.g. 0.30 for +30%
  sanDrainReduction: number;  // e.g. 0.20 for 20% slower SAN drop
  hungerReduction: number;    // e.g. 0.20 for 20% slower hunger
  breedingSpeedBonus: number; // e.g. 1.00 for Philanthropist (+100%)
  isNocturnal: boolean;       // Works through night (Nocturnal, Vampiric)
  surgerySource: SurgerySource;
  surgeryGoldCost?: number;
  description: string;
  isUnknownFallback?: boolean;
}

export interface PalSpeciesDef {
  id: string;                 // Unreal CharacterID, e.g. 'Anubis', 'BlackMetalDragon'
  dexNo: string;              // e.g. '100', '098B'
  name: string;               // Display name, e.g. 'Astegon'
  elements: PalElement[];
  isDark: boolean;            // Free 24/7 work uptime
  workSuitabilities: Partial<Record<WorkType, number>>;
  combiRank: number;          // Palworld breeding power (lower = stronger/rarer)
  indexOrder: number;         // Tie-breaker order from DT_PalMonsterParameter
  maleProbability: number;    // 0..100
  transportSpeed: number;     // Relative base transport run speed (default ~400-800)
  ranchDrops?: string[];      // e.g. ['Milk'], ['Egg'], ['Honey']
  auraEffect?: string;        // e.g. 'SAN drain -15% aura' (Shroomer Noct)
  selfOnlyBreed?: boolean;    // Only producible by X + X (Legendaries / Raid Bosses / Chikipi)
  isUnknownFallback?: boolean;
}

export interface UniqueBreedingCombo {
  parentA: string; // Species ID
  parentB: string; // Species ID
  child: string;   // Species ID
}

export type PalLocationType =
  | 'base'
  | 'palbox'
  | 'dps'
  | 'party'
  | 'viewing_cage'
  | 'global_palbox'
  | 'unknown';

export interface PalLocation {
  type: PalLocationType;
  baseId?: string;
  baseName?: string;
  page?: number; // 1-indexed Palbox / DPS page (30 slots/page)
  slot?: number; // 1-indexed slot on page (1..30) or Party slot (1..5)
  containerId?: string;
  label: string; // e.g. 'P.4 · S.12' or 'Base 1 · S.3'
}

export interface PalIvs {
  hp: number;      // 0..100 (Talent_HP)
  attack: number;  // 0..100 (Talent_Shot)
  defense: number; // 0..100 (Talent_Defense)
}

export interface ParsedPal {
  instanceId: string;         // Stable UE GUID across re-uploads
  speciesId: string;          // Raw UE CharacterID (BOSS_ stripped)
  nickname?: string;
  gender: Gender;
  level: number;
  isAlpha: boolean;
  isLucky: boolean;
  condenseRank: number;       // 0..4 stars (converted from UE Rank 1..5)
  workSpeedSoulRank: number;  // 0..20 Pal Soul craft speed rank (0%..+60%)
  passives: string[];         // Array of passive IDs (0..4)
  ivs?: PalIvs;               // Individual Values (0..100) from Talent_HP/Shot/Defense
  disabledWorks?: WorkType[]; // Monitoring Stand OffWorkSuitabilityList
  appliedBooks: Partial<Record<WorkType, number>>; // GotWorkSuitabilityAddRankList
  ownerPlayerUid?: string;
  ownerPlayerName?: string;
  guildId?: string;
  location: PalLocation;
}

export interface ParsedPlayer {
  playerUid: string;
  playerName: string;
  guildId?: string;
  guildName?: string;
  palboxContainerId?: string;
  partyContainerId?: string;
  palCount: number;
}

export interface ParsedGuild {
  guildId: string;
  guildName: string;
  playerUids: string[];
  baseIds: string[];
  baseCampLevel?: number;
}

export interface ParsedBaseCamp {
  baseId: string;
  name: string;
  guildId?: string;
  workerContainerId?: string;
  workerInstanceIds: string[];
  detectedBreedingPens: number;
  detectedRanches?: number;
  baseCampLevel?: number;
  coordinates?: { x: number; y: number; z: number };
  mapCoords?: { x: number; y: number };
}

// ---------------------------------------------------------------------------
// Spoiler-Free Egg Overview & Ranch Passive Income Snapshot Types
// ---------------------------------------------------------------------------

export type EggBucket = 'pen' | 'incubator' | 'chest' | 'inventory';

export interface EggLocationCounts {
  pen: number;
  incubator: number;
  chest: number;
  inventory: number;
  total: number;
}

export type EggsBySpeciesMap = Record<string, EggLocationCounts>;

export interface BredEggLocation {
  speciesId: string;
  bucket: EggBucket;
  containerLabel: string;
  baseLabel: string;
  count: number;
}

export interface WildEggLocation {
  bucket: EggBucket;
  containerLabel: string;
  baseLabel: string;
  count: number;
}

export interface EggOverview {
  incubatorsTotal: number;
  incubatorsOccupied: number;
  bredTotal: number;
  bredLocations: BredEggLocation[];
  wildEggs: {
    total: number;
    byLocation: WildEggLocation[];
  };
}

export interface ActiveRanchPalSnapshot {
  instanceId: string;
  speciesId: string;
  level: number;
  condenseRank: number; // 0..4 stars
  passives: string[];
  farmingLevel: number;
  farmingDisabled: boolean;
  distractingWorksEnabled: WorkType[];
}

export interface RanchBaseSnapshot {
  baseId: string;
  baseLabel: string;
  ranchCount: number;
  ranchSlots: number;
  activeRanchPals: ActiveRanchPalSnapshot[];
}

export interface RanchOverview {
  totalRanches: number;
  totalRanchSlots: number;
  bases: RanchBaseSnapshot[];
  itemStock: Record<string, number>;
}

export interface SaveSnapshot {
  version: number;
  sourceType: 'level_sav' | 'world_zip' | 'global_palbox' | 'json_import' | 'demo';
  fileName: string;
  worldName?: string;    // In-game world name extracted from LevelMeta.sav when available
  worldDirName?: string; // Folder identifier e.g. 'F4E29A1B7C8D405391A6B3E8C2D70419'
  importedAt: string; // ISO timestamp
  compressionDetected?: string; // e.g. 'PlZ (zlib)', 'PlM (Oodle)', 'Demo'
  isDedicatedServer: boolean;
  players: ParsedPlayer[];
  guilds: ParsedGuild[];
  bases: ParsedBaseCamp[];
  pals: ParsedPal[];
  eggsBySpecies?: EggsBySpeciesMap;
  eggOverview?: EggOverview;
  ranchOverview?: RanchOverview;
  warnings: string[];
}

export interface WorldProfileMeta {
  id: string;
  name: string;
  customName?: boolean; // True once user manually renamed the profile
  worldDirName?: string;
  sourceType: SaveSnapshot['sourceType'];
  fileName: string;
  palCount: number;
  baseCount: number;
  eggCount: number;
  importedAt: string;
  lastSyncedAt: number | null;
  lastSaveFileModifiedAt: number | null;
  linkedFolderName?: string | null;
  linkedSubDirName?: string | null;
  isDemo?: boolean;
}

export interface WorldProfileConfig {
  bases: BaseConfig[];
  selectedBaseId: string | null;
  activePens: ActiveBreedingPen[];
  selectedActivePenId: string | null;
  comfortableZoneIds: string[];
  selectedPlayerUid: string | null;
  includeGuildPals: boolean;
  excludePartyPals: boolean;
  excludedNicknamePrefixes: string[];
  excludePrefixesFromBreeding: boolean;
  protectedPalIds: string[];
  nightMode247: boolean;
  surgery: SurgeryConfig;
  upgradeGoalProfile: UpgradeGoalPreference;
  pinnedUpgradeIds: string[];
  appliedSwapIds: string[];
  checkedSwapIds: string[];
  autoSyncEnabled: boolean;
}

// ---------------------------------------------------------------------------
// Multi-Base Configuration & Optimization Types
// ---------------------------------------------------------------------------

export interface TraitProfile {
  desiredTraits: string[];    // Preferred passive IDs in priority order
  requireNocturnal: boolean;  // Value 24/7 Dark/Nocturnal heavily
  weightWorkSpeed: number;    // 0..1
  weightMoveSpeed: number;    // 0..1
  weightSanity: number;       // 0..1
  weightCondense: number;     // 0..1
}

export interface BaseRoleSlotConfig {
  id: string;
  role: BaseRoleType;
  label: string;
  count: number;
  requiredSpeciesIds?: string[]; // e.g. ['CowPal'] for Milk Ranch, ['MushroomDragon_Dark'] for Aura
  customTraits?: string[];       // Optional user override of desired passive IDs
  pinnedPalIds: Record<number, string>; // slotIndex (0..count-1) -> Pal instanceId
}

export type BaseTemplateKey = 'mining' | 'farm_breed_ranch' | 'main_production' | 'custom';

export interface BaseConfig {
  id: string;
  name: string;
  template: BaseTemplateKey;
  linkedSaveBaseId?: string; // Links to a ParsedBaseCamp.baseId for Current vs Recommended diff
  mapCoords?: { x: number; y: number };
  maxSlots: number;          // 1..50 (server configurable)
  breedingPens: number;      // Each pen reserves 2 slots
  priority: number;          // 1 = highest priority in global allocation
  roles: BaseRoleSlotConfig[];
  defaultWorkTraits?: string[]; // Optional base-wide desired traits for work/production roles
  freeWorkerRequirements?: Record<string, FreeWorkerReason[]>; // Per-Pal explicit reasons in Vrij beheer (keyed by palInstanceId)
  needsCapacitySync?: boolean; // Transient flag from v1->v2 migration for legacy placeholder bases
}

export interface ScoreBreakdown {
  totalScore: number;
  effectiveLevel: number;
  baseSuitability: number;
  condenseBonus: number;
  appliedBookBonus: number;
  workSpeedMultiplier: number;
  moveSpeedMultiplier: number;
  uptimeFactor: number;
  is247: boolean;
  isDarkFree247: boolean;
  matchedTraits: string[];
  missingTraits: string[];
  theoreticalMaxScore: number;
  efficiencyPct: number; // 0..100 compared to idealized worker for this role
  badges: string[];      // e.g. ['Mining Lv 5', '+155% WS', 'Dark 24/7', '★4']
  whySummary: string;    // Concise 1-line explanation
  metricDetail?: string; // Non-redundant breakdown line for WorkerSlotCard (no badge/24-7 echo)
}

export interface AssignedSlotResult {
  baseId: string;
  roleConfigId: string;
  role: BaseRoleType;
  roleLabel: string;
  slotIndex: number;         // 0-based within role
  displaySlotNumber: number; // 1-based within base
  isPinned: boolean;
  desiredTraits?: string[];  // Effective custom traits (role override > base defaultWorkTraits)
  recommendedPal: ParsedPal | null;
  recommendedScore: ScoreBreakdown | null;
  currentPal: ParsedPal | null; // Currently deployed in this base in the save
  currentScore: ScoreBreakdown | null;
  status: 'optimal' | 'swap_recommended' | 'upgrade_opportunity' | 'open_slot';
  deltaPct: number; // Output gain if swapped
  gainLabel?: string; // Honest formatted label e.g. '+38%', '6.2×', 'Vult slot', 'Geschikte rol'
  swapId?: string; // Matches SwapActionItem.id when status === 'swap_recommended'
  swapActionType?: 'replace' | 'deploy_empty';
  swapReasonLine?: string; // Shared 1-line reason matching LiveActionQueue
}

export interface SwapActionItem {
  id: string; // Deterministic ID for checklist persistence
  baseId: string;
  baseName: string;
  roleLabel: string;
  slotNumber: number;
  actionType: 'replace' | 'deploy_empty';
  removePal: ParsedPal | null;
  deployPal: ParsedPal;
  deployScore: ScoreBreakdown;
  removeScore: ScoreBreakdown | null;
  gainPct: number;
  absoluteGain?: number;
  gainLabel?: string;
  reasonLine: string; // e.g. 'Mining Lv 3 → Lv 5 · 24/7 Dark'
  sourceCoord: string; // e.g. 'P.4 · S.12'
  isSameSpeciesUpgrade?: boolean; // True when a "Blijft hier" Pal has a stronger same-species upgrade in Palbox
}

export interface FreeBaseWorker {
  pal: ParsedPal;
  inferredRole: BaseRoleType;
  inferredScore: ScoreBreakdown;
  desiredTraits?: string[];
  allSuitabilities: Array<{ workType: WorkType; effectiveLevel: number }>;
  topSuitabilities: Array<{ workType: WorkType; effectiveLevel: number }>;
  requiredReasons: FreeWorkerReason[]; // All user-selected reasons (WorkTypes + aura_support / breeding_pen)
  requiredWorkTypes: WorkType[]; // Filtered WorkTypes from requiredReasons (for multi-skill evaluation)
  hasExplicitReason: boolean; // True once user indicated why this Pal is deployed here
  availableExtraReasons: Array<'aura_support' | 'breeding_pen'>;
  isProtected: boolean;
  claimedByBaseId?: string;
  claimedByBaseName?: string;
  // Optional direct swap suggestion when requiredReasons or "Blijft hier" same-species upgrade finds a stronger Pal
  recommendedReplacement?: ParsedPal;
  recommendedScore?: ScoreBreakdown;
  isSameSpeciesSwap?: boolean;
  swapId?: string;
  swapGainPct?: number;
  swapGainLabel?: string;
  swapReasonLine?: string;
}

export interface BaseOptimizationResult {
  baseId: string;
  baseName: string;
  priority: number;
  maxSlots: number;
  reservedBreedingSlots: number;
  configuredSlotCount: number; // Expanded worker slots configured via base.roles (0 when empty)
  assignedCount: number;
  openCount: number;
  activeInSaveCount: number; // Total real in-game active workers in linked save base
  currentEfficiencyPct: number;   // Roster Fit % (current vs best possible from owned roster)
  projectedEfficiencyPct: number; // Roster Fit % after applying swaps (up to 100%)
  avgSuitabilityLevel?: number;   // Average effective work suitability Lv of assigned workers
  endgamePotentialPct?: number;   // Secondary tooltip telemetry vs endgame meta ceiling
  slots: AssignedSlotResult[];
  freeActiveWorkers: FreeBaseWorker[]; // Active save-base Pals not bound to any fixed role quota
  swaps: SwapActionItem[];
}

export interface GlobalOptimizationResult {
  bases: BaseOptimizationResult[];
  assignedPalIds: Record<string, string>; // palInstanceId -> baseId
  totalAssigned: number;
  totalCapacity: number;
  totalSwaps: number;
}

// ---------------------------------------------------------------------------
// Breeding Helper — Easy Upgrade Mode Types
// ---------------------------------------------------------------------------

export type UpgradeGoalProfile = 'achievable_now' | 'endgame_bis';
export type UpgradeGoalPreference = 'auto' | UpgradeGoalProfile;

export interface SurgeryConfig {
  enabled: boolean;
  unlockedVendorImplants: string[]; // e.g. ['CraftSpeed_up2' (Artisan), 'MoveSpeed_up_2' (Runner)]
}

export type CatchZoneTier = 'early' | 'mid' | 'mid_alpha' | 'late' | 'endgame_alpha' | 'endgame';

export interface CatchZoneSpawnEntry {
  id: string; // Species ID matching pals.json
  minLv: number;
  maxLv: number;
  kind?: 'alpha'; // Omitted when 'wild' for compact JSON
  av?: 'day' | 'night'; // Omitted when 'both'
  x?: number;
  y?: number;
  area?: string; // Real geographic region name for Overworld Alpha/Boss tiers
}

export interface CatchZoneDef {
  id: string;
  name: string;
  subtitle: string;
  minLevel: number;
  maxLevel: number;
  tier: CatchZoneTier;
  spawns: CatchZoneSpawnEntry[];
}

export interface CatchSourceInfo {
  speciesId: string;
  speciesName: string;
  zoneId: string;
  zoneName: string;
  areaHint?: string; // e.g. 'Verdant Brook' for Overworld Bosses tier
  minLevel: number;
  maxLevel: number;
  kind: 'wild' | 'alpha';
  availability: 'day' | 'night' | 'both';
  mapCoords?: { x: number; y: number };
  neededGender?: 'Male' | 'Female'; // Required wild gender when breeding with Surgery OFF
}

export interface BreedingStep {
  stepNumber: 1 | 2;
  parentA: ParsedPal | { syntheticFromStep: 1; speciesId: string; speciesName: string; neededTraits: string[] };
  parentB: ParsedPal | { wildCatch: CatchSourceInfo };
  resultSpeciesId: string;
  resultSpeciesName: string;
  targetTraitsOnChild: string[];
  genderCheck: 'valid' | 'same_gender_needs_reverser' | 'unknown_gender';
  junkTraitCount: number;
  isUniqueCombo: boolean;
}

export type UpgradeRouteType =
  | 'instant_surgery'                // 0 eggs! All missing traits available on Pal Surgery Table
  | 'direct_catch'                   // 0 eggs! Catch superior species directly in a selected zone
  | 'direct_catch_plus_surgery'      // 0 eggs! Catch superior species + Surgery Finish
  | 'catch_1parent_breed_pure'       // Catch 1 wild parent + 1-step breed with owned Palbox parent
  | 'catch_1parent_breed_plus_surgery' // Catch 1 wild parent + 1-step breed + Surgery Finish
  | 'breed_1step_plus_surgery'       // 1-step breed for Rainbow/rare trait + Surgery finish
  | 'breed_2step_plus_surgery'       // 2-step cross-species trait transfer + Surgery finish
  | 'breed_1step_pure'               // 1-step breed (Surgery off or all traits breed-only)
  | 'breed_2step_pure'               // 2-step cross-species breed
  | 'missing_trait';                 // Required breed-only trait not owned anywhere in save

export interface UpgradeSuitabilityEntry {
  workType: WorkType;
  effectiveLevel: number;
  prevLevel?: number; // Populated on targetSuitabilities for Lv X → Lv Y comparison
  isPrimaryRole: boolean;
}

export interface EasyUpgradeOpportunity {
  id: string;
  mode: 'same_species' | 'better_species';
  baseId: string;
  baseName: string;
  role: BaseRoleType;
  roleLabel: string;
  currentPal: ParsedPal;
  currentScore: ScoreBreakdown;
  targetSpeciesId: string;
  targetSpeciesName: string;
  targetTraits: string[];
  projectedScore: number;
  roiGainPct: number;
  routeType: UpgradeRouteType;
  surgeryTraitsToApply: string[]; // Traits solved in 20s via Surgery Table
  breedRequiredTraits: string[];  // Traits that must be bred
  missingFromCollectionTraits: string[];
  steps: BreedingStep[];
  catchSource?: CatchSourceInfo; // Populated for direct_catch / direct_catch_plus_surgery
  estimatedDifficultyScore: number; // Lower = easier (0 = instant surgery)
  hasAppliedBooksWarning: boolean;
  appliedBooksDetail?: string;
  canTransferCondenseStars: boolean; // True when same species and condenseRank > 0
  needsPalReverser: boolean;
  missingTraitTip?: string;
  suitabilityJumpLabel?: string; // e.g. 'Kindling Lv 1 → Lv 3'
  currentSuitabilities?: UpgradeSuitabilityEntry[];
  targetSuitabilities?: UpgradeSuitabilityEntry[];
}

export interface ParserProgressEvent {
  stage: 'reading' | 'decompressing' | 'scanning_gvas' | 'linking_containers' | 'done' | 'error';
  progressPct: number;
  message: string;
}

// ---------------------------------------------------------------------------
// Active Breeding Pens (Multi-Pen Focus Tracker)
// ---------------------------------------------------------------------------

export type DesiredGender = 'any' | 'Male' | 'Female';

export interface ActiveBreedingPenStep {
  parentASpeciesId: string;
  parentBSpeciesId: string;
  childSpeciesId: string;
  parentAInstanceId?: string;
  parentBInstanceId?: string;
  parentACoord?: string;
  parentBCoord?: string;
  targetPassives?: string[]; // Step-specific canonical passive IDs (e.g. Step 1 subset vs Step 2 full target)
  neededChildGender?: DesiredGender; // Step-specific needed child gender (e.g. opposite of Step 2 partner)
  isUniqueCombo?: boolean;
  needsPalReverser?: boolean;
}

export interface ActiveBreedingPen {
  id: string;
  createdAt: string;
  label?: string;
  finalTargetSpeciesId: string;
  steps: ActiveBreedingPenStep[];
  currentStepIndex: number; // 0 for 1-step or Step 1 of 2-step, 1 for Step 2
  targetEggCount: number; // 1..999 (Condense presets: 1, 4, 20, 52, 116)
  desiredGender: DesiredGender;
  desiredPassives: string[]; // Canonical passive IDs
  baselineInstanceIds: string[]; // Existing child species instanceIds when started/reset
  notes?: string;
}

// ---------------------------------------------------------------------------
// Feedback Hub & Copy-to-Prompt Types (100% Client-Side, IndexedDB-backed)
// ---------------------------------------------------------------------------

export type FeedbackPage =
  | 'Base Command → Bases & Werkers'
  | 'Base Command → Ranch & Inkomen'
  | 'Base Command → Mounts'
  | 'Breeding → Easy Upgrade'
  | 'Breeding → Breeding Explorer'
  | 'Breeding → Actieve Pennen'
  | 'Eieren Overzicht'
  | 'Trait Vault & Palbox'
  | 'Save & Sync'
  | 'Algemeen / Hele app';

export type FeedbackCategory = 'Bug' | 'Idee' | 'Verbetering' | 'UI / Design';

export type FeedbackStatus = 'open' | 'in_progress' | 'done';

export interface FeedbackContextSnapshot {
  screen: FeedbackPage;
  selectedBaseName?: string;
  activeSpeciesName?: string;
  totalPals: number;
  totalBases: number;
  totalEggs: number;
  nightMode247: boolean;
  surgeryEnabled: boolean;
  theme: 'dark' | 'light';
  viewport: string;
  saveSource: string;
}

export interface FeedbackItem {
  id: string;
  createdAt: string;
  updatedAt?: string;
  page: FeedbackPage;
  category: FeedbackCategory;
  title: string;
  description: string;
  status: FeedbackStatus;
  context?: FeedbackContextSnapshot;
  screenshotDataUrl?: string;
  screenshotName?: string;
  screenshotSizeKb?: number;
}
