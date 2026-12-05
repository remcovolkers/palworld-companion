import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Plus, Trash2, X, Sliders, RotateCcw } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { ALL_PASSIVES, WORK_TYPE_LABELS } from '../../data/registry';
import { DEFAULT_ROLE_PROFILES } from '../../data/baseTemplates';
import { WorkIcon } from '../common/PalworldIcons';
import type { BaseConfig, BaseRoleType, BaseTemplateKey, WorkType } from '../../types/palworld';

const SELECTABLE_ROLES: Array<{ role: BaseRoleType; label: string }> = [
  { role: 'mining', label: 'Mining · Ore & Coal' },
  { role: 'handiwork', label: 'Handiwork · Production' },
  { role: 'kindling', label: 'Kindling · Smelting / Cooking' },
  { role: 'transporting', label: 'Transporting · Logistics' },
  { role: 'planting', label: 'Planting · Crops' },
  { role: 'watering', label: 'Watering · Mill & Crops' },
  { role: 'gathering', label: 'Gathering · Harvest' },
  { role: 'lumbering', label: 'Lumbering · Wood' },
  { role: 'generating_electricity', label: 'Electricity · Oil & Power' },
  { role: 'cooling', label: 'Cooling · Fridge / Crusher' },
  { role: 'medicine_production', label: 'Medicine · Crafting' },
  { role: 'farming', label: 'Ranching · General' },
  { role: 'aura_support', label: 'SAN / Crop Aura Support' },
];

const CURATED_BASE_TRAITS = ALL_PASSIVES.filter(
  (p) =>
    p.tier !== 'negative' &&
    (p.workSpeedBonus > 0 ||
      p.moveSpeedBonus > 0 ||
      p.sanDrainReduction > 0 ||
      p.hungerReduction > 0 ||
      p.breedingSpeedBonus > 0 ||
      p.isNocturnal),
);

interface AddBaseTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const AddBaseTemplateModal: React.FC<AddBaseTemplateModalProps> = ({ open, onOpenChange }) => {
  const addBaseFromTemplate = useAppStore((s) => s.addBaseFromTemplate);

  const templates: Array<{ key: BaseTemplateKey; title: string; desc: string; pills: string[] }> = [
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
    {
      key: 'custom',
      title: 'Lege / Custom Base',
      desc: 'Begin met een lichte basis-set en stel alle rollen, slots en traits handmatig in.',
      pills: ['Volledig vrij in te richten'],
    },
  ];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px]" />
        <Dialog.Content
          data-testid="add-base-modal"
          className="fixed z-50 inset-x-0 bottom-0 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 w-full md:max-w-xl max-h-[90dvh] overflow-y-auto rounded-t-2xl md:rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 text-[var(--text-primary)] shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
            <div>
              <Dialog.Title className="font-display text-lg font-semibold">
                Base Template Toevoegen
              </Dialog.Title>
              <Dialog.Description className="text-xs text-[var(--text-secondary)]">
                Kies een 1-klik blauwdruk voor je nieuwe base (volledig aanpasbaar).
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Sluiten"
                className="min-h-10 min-w-10 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="grid grid-cols-1 gap-3 mt-4">
            {templates.map((t) => (
              <button
                key={t.key}
                type="button"
                data-testid={`template-option-${t.key}`}
                onClick={() => {
                  addBaseFromTemplate(t.key);
                  onOpenChange(false);
                }}
                className="text-left p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-accent)] transition-colors cursor-pointer"
              >
                <div className="font-display font-semibold text-sm text-[var(--text-primary)]">
                  {t.title}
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

export const BaseSettingsModal: React.FC<BaseSettingsModalProps> = ({
  base,
  open,
  onOpenChange,
  initialRoleId = null,
}) => {
  const renameBase = useAppStore((s) => s.renameBase);
  const updateBaseMaxSlots = useAppStore((s) => s.updateBaseMaxSlots);
  const updateBaseBreedingPens = useAppStore((s) => s.updateBaseBreedingPens);
  const updateRoleCount = useAppStore((s) => s.updateRoleCount);
  const updateRoleCustomTraits = useAppStore((s) => s.updateRoleCustomTraits);
  const addRoleToBase = useAppStore((s) => s.addRoleToBase);
  const removeRoleFromBase = useAppStore((s) => s.removeRoleFromBase);
  const removeBase = useAppStore((s) => s.removeBase);
  const basesCount = useAppStore((s) => s.bases.length);

  const [newRoleType, setNewRoleType] = useState<BaseRoleType>('mining');
  const [expandedRoleId, setExpandedRoleId] = useState<string | null>(initialRoleId);

  if (!base) return null;

  const totalConfiguredSlots = base.roles.reduce((s, r) => s + r.count, 0);
  const reservedBreeding = base.breedingPens * 2;
  const availableWorkerSlots = Math.max(0, base.maxSlots - reservedBreeding);

  const toggleTraitForRole = (roleId: string, roleType: BaseRoleType, currentCustom: string[] | undefined, traitId: string) => {
    const baseList = currentCustom ?? [...DEFAULT_ROLE_PROFILES[roleType].desiredTraits];
    if (baseList.includes(traitId)) {
      const next = baseList.filter((id) => id !== traitId);
      updateRoleCustomTraits(base.id, roleId, next.length > 0 ? next : undefined);
    } else if (baseList.length < 4) {
      updateRoleCustomTraits(base.id, roleId, [...baseList, traitId]);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px]" />
        <Dialog.Content
          data-testid="base-settings-modal"
          className="fixed z-50 inset-x-0 bottom-0 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 w-full md:max-w-2xl max-h-[90dvh] overflow-y-auto rounded-t-2xl md:rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 text-[var(--text-primary)] shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-[var(--sem-accent)]" />
              <Dialog.Title className="font-display text-lg font-semibold">
                Base Configureren &amp; Trait-Voorkeuren
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Sluiten"
                className="min-h-10 min-w-10 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Base Metadata Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
            <label className="block">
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
                Max Pal Slots (1–50)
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
                Breeding Pens (2 slots/pen)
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

          {/* Slot Budget Indicator */}
          <div className="mt-3 px-3 py-2 rounded-md bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
            <span>
              Worker-slots ingedeeld: <strong>{totalConfiguredSlots}</strong> / {availableWorkerSlots}
            </span>
            {reservedBreeding > 0 && (
              <span className="text-[var(--text-secondary)]">
                +{reservedBreeding} gereserveerd ({base.breedingPens} Breeding Pens)
              </span>
            )}
            {totalConfiguredSlots > availableWorkerSlots && (
              <span className="text-[var(--sem-action-coral)] font-semibold">
                Over capaciteit (extra slots worden afgekapt)
              </span>
            )}
          </div>

          {/* Role List & Per-Role Trait Customizer */}
          <div className="mt-4 space-y-2.5">
            <div className="text-xs font-mono-tabular uppercase tracking-wider text-[var(--text-muted)]">
              Rollen &amp; Gewenste Traits (klik op &quot;Traits&quot; om eigen voorkeur in te stellen)
            </div>

            {base.roles.map((r) => {
              const isExpanded = expandedRoleId === r.id;
              const activeTraits = r.customTraits ?? DEFAULT_ROLE_PROFILES[r.role].desiredTraits;

              return (
                <div
                  key={r.id}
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
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {r.customTraits ? 'Aangepaste traits actief' : 'Standaard rol-profiel'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setExpandedRoleId(isExpanded ? null : r.id)}
                        className="min-h-9 px-2.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium hover:border-[var(--sem-accent)] cursor-pointer"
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
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs text-[var(--text-secondary)]">
                          Kies max. 4 gewenste traits voor <strong>{r.label}</strong>:
                        </span>
                        {r.customTraits && (
                          <button
                            type="button"
                            onClick={() => updateRoleCustomTraits(base.id, r.id, undefined)}
                            className="text-xs inline-flex items-center gap-1 text-[var(--sem-accent)] hover:underline cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" /> Reset naar default
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {CURATED_BASE_TRAITS.map((trait) => {
                          const selected = activeTraits.includes(trait.id);
                          return (
                            <button
                              key={trait.id}
                              type="button"
                              onClick={() => toggleTraitForRole(r.id, r.role, r.customTraits, trait.id)}
                              className={`min-h-8 px-2.5 py-1 rounded text-xs border transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-[var(--sem-optimal-soft)] border-[var(--sem-optimal-border)] text-[var(--sem-optimal)] font-semibold'
                                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              {trait.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add New Role */}
          <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2">
            <select
              value={newRoleType}
              onChange={(e) => setNewRoleType(e.target.value as BaseRoleType)}
              className="flex-1 min-w-[200px] min-h-10 px-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm text-[var(--text-primary)]"
            >
              {SELECTABLE_ROLES.map((opt) => (
                <option key={opt.role} value={opt.role}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const match = SELECTABLE_ROLES.find((x) => x.role === newRoleType);
                const lbl =
                  match?.label ??
                  WORK_TYPE_LABELS[newRoleType as WorkType] ??
                  newRoleType;
                addRoleToBase(base.id, newRoleType, lbl);
              }}
              className="min-h-10 px-4 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-accent)] text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Rol toevoegen
            </button>
          </div>

          {/* Footer Delete & Done */}
          <div className="mt-5 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
            {basesCount > 1 ? (
              <button
                type="button"
                onClick={() => {
                  removeBase(base.id);
                  onOpenChange(false);
                }}
                className="min-h-10 px-3 rounded-md text-xs font-medium text-[var(--sem-action-coral)] hover:bg-[var(--sem-action-soft)] cursor-pointer"
              >
                Base verwijderen
              </button>
            ) : (
              <span />
            )}

            <Dialog.Close asChild>
              <button
                type="button"
                className="min-h-10 px-5 rounded-md font-semibold text-sm cursor-pointer"
                style={{
                  backgroundColor: 'var(--sem-accent)',
                  color: 'var(--sem-accent-fg)',
                }}
              >
                Klaar
              </button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
