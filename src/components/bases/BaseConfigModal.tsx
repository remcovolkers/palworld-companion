import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Eraser,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  Wheat,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { ALL_PASSIVES } from '../../data/registry';
import {
  BASE_MODULES,
  BASE_TRAIT_PRESETS,
  DEFAULT_ROLE_PROFILES,
  formatTraitEffectTag,
  getEffectiveRoleTraitSource,
  getModuleStatus,
  resolveDesiredTraitsForSlot,
  usesBaseDefaultWorkTraits,
  type BaseModuleKey,
} from '../../data/baseTemplates';
import { WorkIcon } from '../common/PalworldIcons';
import type { BaseConfig, BaseRoleType, BaseTemplateKey, PassiveSkillDef } from '../../types/palworld';

const SELECTABLE_ROLES: Array<{ role: BaseRoleType; shortLabel: string; label: string }> = [
  { role: 'mining', shortLabel: 'Mining', label: 'Mining · Ore & Coal' },
  { role: 'handiwork', shortLabel: 'Handiwork', label: 'Handiwork · Production' },
  { role: 'kindling', shortLabel: 'Kindling', label: 'Kindling · Smelting / Cooking' },
  { role: 'transporting', shortLabel: 'Transport', label: 'Transporting · Logistics' },
  { role: 'planting', shortLabel: 'Planting', label: 'Planting · Crops' },
  { role: 'watering', shortLabel: 'Watering', label: 'Watering · Mill & Crops' },
  { role: 'gathering', shortLabel: 'Gathering', label: 'Gathering · Harvest' },
  { role: 'lumbering', shortLabel: 'Lumbering', label: 'Lumbering · Wood' },
  { role: 'generating_electricity', shortLabel: 'Electric', label: 'Electricity · Oil & Power' },
  { role: 'cooling', shortLabel: 'Cooling', label: 'Cooling · Fridge / Crusher' },
  { role: 'medicine_production', shortLabel: 'Medicine', label: 'Medicine · Crafting' },
  { role: 'farming', shortLabel: 'Ranching', label: 'Ranching · General' },
  { role: 'aura_support', shortLabel: 'SAN Aura', label: 'SAN Aura Support' },
];

function traitSortPriority(p: PassiveSkillDef): number {
  if (p.workSpeedBonus > 0) return 10 - p.workSpeedBonus * 10;
  if (p.isNocturnal) return 20 - (p.tier === 'rainbow' ? 1 : 0);
  if (p.sanDrainReduction > 0 || p.hungerReduction > 0) {
    return 30 - (p.sanDrainReduction + p.hungerReduction) * 10;
  }
  if (p.moveSpeedBonus > 0) return 40 - p.moveSpeedBonus * 10;
  if (p.breedingSpeedBonus > 0) return 50;
  return 60;
}

const CURATED_BASE_TRAITS = ALL_PASSIVES.filter(
  (p) =>
    p.tier !== 'negative' &&
    (p.workSpeedBonus > 0 ||
      p.moveSpeedBonus > 0 ||
      p.sanDrainReduction > 0 ||
      p.hungerReduction > 0 ||
      p.breedingSpeedBonus > 0 ||
      p.isNocturnal),
).sort((a, b) => traitSortPriority(a) - traitSortPriority(b));

function sameTraitSet(a: string[] | undefined, b: string[] | undefined): boolean {
  if (!a || a.length === 0) return !b || b.length === 0;
  if (!b || b.length === 0) return false;
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((id) => setA.has(id));
}

interface AddBaseTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBaseCreated?: (baseId: string, template: BaseTemplateKey) => void;
}

export const AddBaseTemplateModal: React.FC<AddBaseTemplateModalProps> = ({
  open,
  onOpenChange,
  onBaseCreated,
}) => {
  const addBaseFromTemplate = useAppStore((s) => s.addBaseFromTemplate);

  const templates: Array<{
    key: BaseTemplateKey;
    title: string;
    desc: string;
    pills: string[];
    featured?: boolean;
  }> = [
    {
      key: 'custom',
      title: 'Lege / Custom Base',
      desc: 'Start écht blanco met 0 rollen. Kies direct je eigen trait-voorkeur, optionele Eigen food productie en exacte rollen.',
      pills: ['0 rollen (blanco)', 'Eigen trait-voorkeur', '+ Eigen food productie'],
      featured: true,
    },
    {
      key: 'mining',
      title: 'Mining Outpost',
      desc: 'Geoptimaliseerd voor Ore, Coal, Quartz & Oil met Mining + Movement-Speed Transporters + SAN Aura.',
      pills: ['8× Mining', '4× Transport', '1× Cooling', '1× Electric', '1× SAN Aura'],
    },
    {
      key: 'farm_breed_ranch',
      title: 'Farm, Breed & Ranch Base',
      desc: 'Complete Cake- & Breeding-hub: 2 Breeding Pens (4 gereserveerde slots) + Mozzarina, Chikipi, Beegarde + Farming & Cooking.',
      pills: ['2 Breeding Pens', 'Mozzarina / Chikipi / Beegarde', 'Plant / Water / Gather', 'Kindling'],
    },
    {
      key: 'main_production',
      title: 'Main Production Base',
      desc: 'Hoofdbasis voor Assembly Lines, Smelting, Power & Logistiek met maximale Work Speed.',
      pills: ['5× Handiwork', '3× Kindling', '2× Electric', '3× Transport', '1× Cooling'],
    },
  ];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px]" />
        <Dialog.Content
          data-testid="add-base-modal"
          className="fixed z-50 inset-x-0 bottom-0 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 w-full md:max-w-xl max-h-[90dvh] flex flex-col overflow-hidden rounded-t-2xl md:rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl"
        >
          <div className="shrink-0 flex items-center justify-between gap-2 px-5 py-4 border-b border-[var(--border-subtle)]">
            <div>
              <Dialog.Title className="font-display text-lg font-semibold">
                Nieuwe Base Toevoegen
              </Dialog.Title>
              <Dialog.Description className="text-xs text-[var(--text-secondary)]">
                Start standaard met Zelf instellen (0 vaste rollen) of kies optioneel een 1-klik blauwdruk.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Sluiten"
                className="min-h-10 min-w-10 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)] inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] grid grid-cols-1 gap-3">
            {templates.map((t) => (
              <button
                key={t.key}
                type="button"
                data-testid={`template-option-${t.key}`}
                onClick={() => {
                  const createdId = addBaseFromTemplate(t.key);
                  onOpenChange(false);
                  onBaseCreated?.(createdId, t.key);
                }}
                className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                  t.featured
                    ? 'border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] hover:border-[var(--sem-paldium)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-accent)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display font-semibold text-sm text-[var(--text-primary)]">
                    {t.title}
                  </div>
                  {t.featured && (
                    <span className="font-mono-tabular text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--sem-paldium-border)] text-[var(--sem-paldium)]">
                      Opent configurator
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">{t.desc}</p>
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {t.pills.map((p) => (
                    <span
                      key={p}
                      className="font-mono-tabular text-[11px] px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                    >
                      {p}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

interface BaseSettingsModalProps {
  base: BaseConfig | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialRoleId?: string | null;
}

const MODULE_ICONS: Record<BaseModuleKey, React.ComponentType<{ className?: string }>> = {
  self_food: UtensilsCrossed,
  cake_ranch: Wheat,
};

export const BaseSettingsModal: React.FC<BaseSettingsModalProps> = ({
  base,
  open,
  onOpenChange,
  initialRoleId = null,
}) => {
  const renameBase = useAppStore((s) => s.renameBase);
  const updateBaseMaxSlots = useAppStore((s) => s.updateBaseMaxSlots);
  const updateBaseBreedingPens = useAppStore((s) => s.updateBaseBreedingPens);
  const updateBaseDefaultWorkTraits = useAppStore((s) => s.updateBaseDefaultWorkTraits);
  const applyBaseModule = useAppStore((s) => s.applyBaseModule);
  const applyTemplateToBase = useAppStore((s) => s.applyTemplateToBase);
  const clearBaseRoles = useAppStore((s) => s.clearBaseRoles);
  const updateRoleCount = useAppStore((s) => s.updateRoleCount);
  const updateRoleCustomTraits = useAppStore((s) => s.updateRoleCustomTraits);
  const addRoleToBase = useAppStore((s) => s.addRoleToBase);
  const removeRoleFromBase = useAppStore((s) => s.removeRoleFromBase);
  const removeBase = useAppStore((s) => s.removeBase);
  const basesCount = useAppStore((s) => s.bases.length);

  const selectedBaseTraits = base?.defaultWorkTraits ?? [];
  const isPresetMatch = BASE_TRAIT_PRESETS.some((p) => sameTraitSet(base?.defaultWorkTraits, p.traits));
  const hasCustomNonPresetTraits = selectedBaseTraits.length > 0 && !isPresetMatch;

  const [expandedRoleId, setExpandedRoleId] = useState<string | null>(initialRoleId);
  const [customTraitsOpen, setCustomTraitsOpen] = useState<boolean>(hasCustomNonPresetTraits);
  const hasCustomNonPresetRef = React.useRef(hasCustomNonPresetTraits);
  hasCustomNonPresetRef.current = hasCustomNonPresetTraits;

  // Sync disclosure & focused role ONLY when modal opens or switches bases (never yank-close mid-edit!)
  useEffect(() => {
    if (open) {
      setExpandedRoleId(initialRoleId);
      setCustomTraitsOpen(hasCustomNonPresetRef.current);
    }
  }, [open, base?.id, initialRoleId]);

  if (!base) return null;

  const totalConfiguredSlots = base.roles.reduce((s, r) => s + r.count, 0);
  const reservedBreeding = base.breedingPens * 2;
  const availableWorkerSlots = Math.max(0, base.maxSlots - reservedBreeding);
  const isOverCapacity = totalConfiguredSlots > availableWorkerSlots;

  const toggleBaseTrait = (traitId: string) => {
    if (selectedBaseTraits.includes(traitId)) {
      const next = selectedBaseTraits.filter((id) => id !== traitId);
      updateBaseDefaultWorkTraits(base.id, next.length > 0 ? next : undefined);
    } else if (selectedBaseTraits.length < 4) {
      updateBaseDefaultWorkTraits(base.id, [...selectedBaseTraits, traitId]);
    }
  };

  const toggleTraitForRole = (
    roleId: string,
    roleType: BaseRoleType,
    currentCustom: string[] | undefined,
    traitId: string,
  ) => {
    const inherited = resolveDesiredTraitsForSlot(base, { role: roleType, customTraits: currentCustom });
    const baseList = currentCustom ?? inherited ?? [...DEFAULT_ROLE_PROFILES[roleType].desiredTraits];
    if (baseList.includes(traitId)) {
      const next = baseList.filter((id) => id !== traitId);
      updateRoleCustomTraits(base.id, roleId, next.length > 0 ? next : undefined);
    } else if (baseList.length < 4) {
      updateRoleCustomTraits(base.id, roleId, [...baseList, traitId]);
    }
  };

  const roleCountMap = new Map<BaseRoleType, number>();
  for (const r of base.roles) {
    if (r.role !== 'ranch_specific') {
      roleCountMap.set(r.role, (roleCountMap.get(r.role) ?? 0) + r.count);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px]" />
        <Dialog.Content
          data-testid="base-settings-modal"
          className="fixed z-50 inset-x-0 bottom-0 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 w-full md:max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden rounded-t-2xl md:rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl"
        >
          {/* Sticky Header */}
          <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[var(--sem-accent)] shrink-0" />
                <Dialog.Title className="font-display text-base sm:text-lg font-semibold leading-tight">
                  Base &amp; Traits instellen
                </Dialog.Title>
              </div>
              <Dialog.Description className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
                Naam, slots, traits, bouwstenen &amp; rollen
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Sluiten"
                className="min-h-10 min-w-10 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
            {/* 1. Base Metadata Row + Slot Budget */}
            <section className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <label className="block col-span-2 sm:col-span-1">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Base Naam</span>
                  <input
                    type="text"
                    value={base.name}
                    onChange={(e) => renameBase(base.id, e.target.value)}
                    className="mt-1 w-full min-h-10 px-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--sem-accent)]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Max Pal Slots
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={base.maxSlots}
                    onChange={(e) => {
                      const v = Number.parseInt(e.target.value, 10);
                      if (!Number.isNaN(v)) updateBaseMaxSlots(base.id, v);
                    }}
                    className="mt-1 w-full min-h-10 px-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono-tabular text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--sem-accent)]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Breeding Pens (×2)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={base.breedingPens}
                    onChange={(e) => {
                      const v = Number.parseInt(e.target.value, 10);
                      updateBaseBreedingPens(base.id, Number.isNaN(v) ? 0 : v);
                    }}
                    className="mt-1 w-full min-h-10 px-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono-tabular text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--sem-accent)]"
                  />
                </label>
              </div>

              <div className="px-3 py-2 rounded-md bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
                <span>
                  Worker-slots ingedeeld: <strong>{totalConfiguredSlots}</strong> / {availableWorkerSlots}
                </span>
                {reservedBreeding > 0 && (
                  <span className="text-[var(--text-secondary)]">
                    +{reservedBreeding} gereserveerd ({base.breedingPens} Breeding Pens)
                  </span>
                )}
                {isOverCapacity && (
                  <span className="text-[var(--sem-action-coral)] font-semibold">
                    Over capaciteit (extra slots worden afgekapt)
                  </span>
                )}
              </div>
            </section>

            {/* 1B. Base Mode & Optional Templates (1-click switch between Zelf instellen & Template) */}
            <section data-testid="base-mode-section" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-mono-tabular uppercase tracking-wider text-[var(--text-muted)]">
                  Base-modus &amp; Templates
                </div>
                <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)] whitespace-nowrap shrink-0">
                  {base.roles.length === 0 ? 'Vrij beheer' : 'Vaste rollen'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    {
                      key: 'custom' as BaseTemplateKey,
                      label: 'Zelf instellen',
                      sub: '0 vaste rollen · kies per Pal',
                      active: base.roles.length === 0,
                    },
                    {
                      key: 'mining' as BaseTemplateKey,
                      label: 'Mining',
                      sub: 'Ore, Coal & Transport',
                      active: base.roles.length > 0 && base.template === 'mining',
                    },
                    {
                      key: 'farm_breed_ranch' as BaseTemplateKey,
                      label: 'Farm & Ranch',
                      sub: 'Cake, Crops & Ranch',
                      active: base.roles.length > 0 && base.template === 'farm_breed_ranch',
                    },
                    {
                      key: 'main_production' as BaseTemplateKey,
                      label: 'Main Prod',
                      sub: 'Handiwork, Smelt & Power',
                      active: base.roles.length > 0 && base.template === 'main_production',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    data-testid={`base-mode-${opt.key}`}
                    aria-pressed={opt.active}
                    onClick={() => {
                      applyTemplateToBase(base.id, opt.key);
                      if (opt.key === 'custom') setExpandedRoleId(null);
                    }}
                    className={`min-h-12 p-2.5 rounded-lg border text-left flex flex-col items-start justify-start transition-colors cursor-pointer ${
                      opt.active
                        ? 'border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="text-xs font-semibold leading-tight">{opt.label}</div>
                    <div className="text-[11px] leading-snug opacity-80 mt-0.5">{opt.sub}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* 2. Base-Wide Desired Traits (Work & Production) */}
            <section
              data-testid="base-trait-preferences"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[var(--sem-paldium)] shrink-0" />
                  <h3 className="font-display font-semibold text-sm text-[var(--text-primary)]">
                    Gewenste Traits voor deze Base
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                    {selectedBaseTraits.length > 0
                      ? `${selectedBaseTraits.length}/4 actief`
                      : 'Slim per rol'}
                  </span>
                  {selectedBaseTraits.length > 0 && (
                    <button
                      type="button"
                      data-testid="reset-base-traits-btn"
                      onClick={() => updateBaseDefaultWorkTraits(base.id, undefined)}
                      className="text-xs inline-flex items-center gap-1 text-[var(--sem-paldium)] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </button>
                  )}
                </div>
              </div>

              {/* 1-Click Trait Presets (2-line wrapped descriptions — never clipped!) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {BASE_TRAIT_PRESETS.map((preset) => {
                  const isActive = sameTraitSet(base.defaultWorkTraits, preset.traits);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`trait-preset-${preset.id}`}
                      aria-pressed={isActive}
                      onClick={() => updateBaseDefaultWorkTraits(base.id, preset.traits)}
                      className={`min-h-14 p-2.5 rounded-lg border text-left flex flex-col items-start justify-start transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <div className="text-xs font-semibold leading-tight">{preset.label}</div>
                      <div className="text-[11px] leading-snug opacity-85 mt-1">{preset.description}</div>
                    </button>
                  );
                })}
              </div>

              {/* Compact 1-Line Disclosure for Free Max-4 Custom Trait Selector */}
              <button
                type="button"
                data-testid="toggle-custom-base-traits"
                aria-expanded={customTraitsOpen}
                onClick={() => setCustomTraitsOpen((prev) => !prev)}
                className="w-full min-h-10 sm:min-h-9 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <span className="truncate">
                    Zelf traits aanpassen ({selectedBaseTraits.length}/4)
                  </span>
                  {hasCustomNonPresetTraits && (
                    <span className="font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium)] shrink-0">
                      Eigen
                    </span>
                  )}
                </span>
                {customTraitsOpen ? (
                  <ChevronUp className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />
                )}
              </button>

              {customTraitsOpen && (
                <div
                  data-testid="custom-base-traits-grid"
                  className="flex flex-wrap gap-1.5 pt-0.5"
                >
                  {CURATED_BASE_TRAITS.map((trait) => {
                    const selected = selectedBaseTraits.includes(trait.id);
                    const maxedOut = !selected && selectedBaseTraits.length >= 4;
                    const statTag = formatTraitEffectTag(trait);
                    return (
                      <button
                        key={trait.id}
                        type="button"
                        data-testid={`base-trait-chip-${trait.id}`}
                        aria-pressed={selected}
                        disabled={maxedOut}
                        onClick={() => toggleBaseTrait(trait.id)}
                        className={`min-h-10 sm:min-h-9 px-2.5 py-1 rounded-md text-xs border inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          selected
                            ? 'bg-[var(--sem-optimal-soft)] border-[var(--sem-optimal-border)] text-[var(--sem-optimal)] font-semibold'
                            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <span>{trait.name}</span>
                        {statTag && (
                          <span className="font-mono-tabular text-[10px] opacity-75">{statTag}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                Geldt voor alle werk- &amp; productierollen (én Easy Upgrade).{' '}
                <strong className="text-[var(--text-primary)]">Transporting</strong> (Move Speed),{' '}
                <strong className="text-[var(--text-primary)]">Cooling</strong> (24/7 &amp; Sustain), Breeding en SAN Aura behouden standaard hun eigen rol-profiel, tenzij je ze per rol overschrijft.
              </p>
            </section>

            {/* 3. Modular 1-Click Building Blocks (Eigen food productie & Cake Ranch) */}
            <section data-testid="base-modules-section" className="space-y-2">
              <div className="text-xs font-mono-tabular uppercase tracking-wider text-[var(--text-muted)]">
                Snelle Bouwstenen (1-klik modules)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(Object.keys(BASE_MODULES) as BaseModuleKey[]).map((key) => {
                  const mod = BASE_MODULES[key];
                  const status = getModuleStatus(base.roles, key);
                  const Icon = MODULE_ICONS[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      data-testid={`module-btn-${key}`}
                      onClick={() => applyBaseModule(base.id, key)}
                      className={`min-h-14 p-3 rounded-xl border text-left flex items-start justify-between gap-2.5 transition-colors cursor-pointer ${
                        status.active
                          ? 'border-[var(--sem-optimal-border)] bg-[var(--sem-optimal-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-paldium)]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center shrink-0 mt-0.5">
                          <Icon
                            className={`h-4 w-4 ${
                              status.active ? 'text-[var(--sem-optimal)]' : 'text-[var(--sem-paldium)]'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-display font-semibold text-xs sm:text-sm text-[var(--text-primary)]">
                            {mod.title}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">
                            {mod.subtitle}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                          status.active
                            ? 'bg-[var(--bg-surface)] text-[var(--sem-optimal)] border border-[var(--sem-optimal-border)]'
                            : 'bg-[var(--bg-surface)] text-[var(--sem-paldium)] border border-[var(--sem-paldium-border)]'
                        }`}
                      >
                        {status.active ? (
                          <>
                            <Check className="h-3 w-3" /> Actief
                          </>
                        ) : (
                          `+${status.missingSlots} slots`
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4. 1-Click Quick Role Chips */}
            <section data-testid="quick-add-roles" className="space-y-2">
              <div className="text-xs font-mono-tabular uppercase tracking-wider text-[var(--text-muted)]">
                Losse Rol Toevoegen (+1 slot per klik)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SELECTABLE_ROLES.map((opt) => {
                  const existingCount = roleCountMap.get(opt.role) ?? 0;
                  return (
                    <button
                      key={opt.role}
                      type="button"
                      data-testid={`quick-role-btn-${opt.role}`}
                      onClick={() => addRoleToBase(base.id, opt.role, opt.label)}
                      className={`min-h-10 sm:min-h-9 px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        existingCount > 0
                          ? 'border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:border-[var(--sem-accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--sem-accent)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Plus className="h-3 w-3 opacity-65 shrink-0" />
                      <WorkIcon role={opt.role} size={13} />
                      <span>{opt.shortLabel}</span>
                      {existingCount > 0 && (
                        <span className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.2 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                          {existingCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 5. Active Role List & Per-Role Trait Override */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-mono-tabular uppercase tracking-wider text-[var(--text-muted)]">
                  Ingestelde Rollen ({base.roles.length})
                </div>
                {base.roles.length > 0 && (
                  <button
                    type="button"
                    data-testid="clear-base-roles-btn"
                    onClick={() => {
                      clearBaseRoles(base.id);
                      setExpandedRoleId(null);
                    }}
                    className="min-h-10 sm:min-h-9 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] hover:text-[var(--sem-action-coral)] hover:border-[var(--sem-action-coral)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eraser className="h-3.5 w-3.5" /> Rollen leegmaken
                  </button>
                )}
              </div>

              {base.roles.length === 0 ? (
                <div
                  data-testid="settings-empty-roles"
                  className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-5 text-center space-y-1.5"
                >
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    Nog geen rollen ingesteld (0 slots)
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
                    Kies hierboven een bouwsteen zoals <strong>Eigen food productie</strong> of klik op losse rol-chips om precies de workers toe te voegen die jij wilt.
                  </p>
                </div>
              ) : (
                base.roles.map((r) => {
                  const isExpanded = expandedRoleId === r.id;
                  const traitSource = getEffectiveRoleTraitSource(base, r);
                  const resolvedCustom = resolveDesiredTraitsForSlot(base, r);
                  const activeTraits = resolvedCustom ?? DEFAULT_ROLE_PROFILES[r.role].desiredTraits;

                  const sourceLabel =
                    traitSource === 'role_custom'
                      ? 'Eigen rol-traits actief'
                      : traitSource === 'base_default'
                        ? 'Volgt base-voorkeur'
                        : 'Standaard rol-profiel';

                  return (
                    <div
                      key={r.id}
                      data-testid={`settings-role-row-${r.role}`}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="h-7 w-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center shrink-0">
                            <WorkIcon role={r.role} size={15} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                              {r.label}
                            </div>
                            <div
                              className="text-[11px]"
                              style={{
                                color:
                                  traitSource === 'role_custom'
                                    ? 'var(--sem-paldium)'
                                    : traitSource === 'base_default'
                                      ? 'var(--sem-optimal)'
                                      : 'var(--text-secondary)',
                              }}
                            >
                              {sourceLabel}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setExpandedRoleId(isExpanded ? null : r.id)}
                            className={`min-h-9 px-2.5 rounded border text-xs font-medium cursor-pointer ${
                              isExpanded
                                ? 'border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--sem-accent)]'
                            }`}
                          >
                            Traits ({activeTraits.length})
                          </button>

                          <div className="inline-flex items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                            <button
                              type="button"
                              aria-label={`Minder ${r.label}`}
                              onClick={() => updateRoleCount(base.id, r.id, r.count - 1)}
                              className="min-h-9 min-w-9 text-sm font-bold hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            >
                              −
                            </button>
                            <span className="w-8 text-center font-mono-tabular text-xs font-semibold">
                              {r.count}
                            </span>
                            <button
                              type="button"
                              aria-label={`Meer ${r.label}`}
                              onClick={() => updateRoleCount(base.id, r.id, r.count + 1)}
                              className="min-h-9 min-w-9 text-sm font-bold hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            aria-label={`Verwijder ${r.label}`}
                            onClick={() => removeRoleFromBase(base.id, r.id)}
                            className="min-h-9 min-w-9 rounded border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--sem-action-coral)] hover:border-[var(--sem-action-coral)] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-3 pt-3 border-t border-[var(--border-subtle)]">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                            <span className="text-xs text-[var(--text-secondary)]">
                              Override voor <strong>{r.label}</strong> (max. 4 traits):
                            </span>
                            {r.customTraits && (
                              <button
                                type="button"
                                onClick={() => updateRoleCustomTraits(base.id, r.id, undefined)}
                                className="text-xs inline-flex items-center gap-1 text-[var(--sem-paldium)] hover:underline cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" /> Reset naar{' '}
                                {usesBaseDefaultWorkTraits(r.role) && selectedBaseTraits.length > 0
                                  ? 'base-voorkeur'
                                  : 'default'}
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {CURATED_BASE_TRAITS.map((trait) => {
                              const selected = activeTraits.includes(trait.id);
                              const maxedOut = !selected && activeTraits.length >= 4;
                              const statTag = formatTraitEffectTag(trait);
                              return (
                                <button
                                  key={trait.id}
                                  type="button"
                                  disabled={maxedOut}
                                  onClick={() =>
                                    toggleTraitForRole(r.id, r.role, r.customTraits, trait.id)
                                  }
                                  className={`min-h-8 px-2.5 py-1 rounded text-xs border inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                    selected
                                      ? 'bg-[var(--sem-optimal-soft)] border-[var(--sem-optimal-border)] text-[var(--sem-optimal)] font-semibold'
                                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                                  }`}
                                >
                                  <span>{trait.name}</span>
                                  {statTag && (
                                    <span className="font-mono-tabular text-[10px] opacity-75">
                                      {statTag}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          </div>

          {/* Sticky Footer (Always reachable on mobile 390x844 with live slot budget!) */}
          <div className="shrink-0 px-4 sm:px-5 py-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-center justify-between gap-2">
            {basesCount > 1 ? (
              <button
                type="button"
                onClick={() => {
                  removeBase(base.id);
                  onOpenChange(false);
                }}
                className="min-h-10 px-2.5 sm:px-3 rounded-md text-xs font-medium text-[var(--sem-action-coral)] hover:bg-[var(--sem-action-soft)] cursor-pointer whitespace-nowrap"
              >
                <span className="sm:hidden">Verwijderen</span>
                <span className="hidden sm:inline">Base verwijderen</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <span
                data-testid="settings-footer-slot-counter"
                title={
                  isOverCapacity
                    ? 'Over capaciteit — extra slots worden afgekapt'
                    : `${totalConfiguredSlots} van ${availableWorkerSlots} worker-slots ingedeeld`
                }
                className={`font-mono-tabular text-xs font-semibold px-2.5 py-1.5 rounded-md border whitespace-nowrap ${
                  isOverCapacity
                    ? 'border-[var(--sem-action-coral)] bg-[var(--sem-action-soft)] text-[var(--sem-action-coral)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <strong
                  className={
                    isOverCapacity
                      ? 'text-[var(--sem-action-coral)]'
                      : 'text-[var(--text-primary)]'
                  }
                >
                  {totalConfiguredSlots}
                </strong>{' '}
                / {availableWorkerSlots} slots
              </span>

              <Dialog.Close asChild>
                <button
                  type="button"
                  data-testid="base-settings-done-btn"
                  className="min-h-10 px-4 sm:px-5 rounded-md font-semibold text-sm cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--sem-accent)',
                    color: 'var(--sem-accent-fg)',
                  }}
                >
                  Klaar
                </button>
              </Dialog.Close>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
