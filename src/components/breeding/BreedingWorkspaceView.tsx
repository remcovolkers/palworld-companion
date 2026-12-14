import React from 'react';
import { Compass, Egg, FlaskConical } from 'lucide-react';
import { useAppStore, type BreedingSubTab } from '../../store/useAppStore';
import { HelpSectionButton } from '../common/CalmPrimitives';
import { EasyUpgradeLabView } from './EasyUpgradeLabView';
import { BreedingExplorerView } from './BreedingExplorerView';
import { ActivePensView } from './ActivePensView';
import type {
  EasyUpgradeOpportunity,
  EggsBySpeciesMap,
  GlobalOptimizationResult,
  ParsedPal,
  RanchOverview,
  UpgradeGoalProfile,
} from '../../types/palworld';

interface BreedingWorkspaceViewProps {
  upgrades: EasyUpgradeOpportunity[];
  ownedPals: ParsedPal[];
  allOwnedPals?: ParsedPal[];
  effectiveGoalProfile: UpgradeGoalProfile;
  hasAnyBaseRainbowTrait: boolean;
  optimization?: GlobalOptimizationResult | null;
  eggsBySpecies?: EggsBySpeciesMap;
  ranchOverview?: RanchOverview;
  onRefreshFolder?: () => void;
}

export const BreedingWorkspaceView: React.FC<BreedingWorkspaceViewProps> = ({
  upgrades,
  ownedPals,
  allOwnedPals,
  effectiveGoalProfile,
  hasAnyBaseRainbowTrait,
  optimization,
  eggsBySpecies,
  ranchOverview,
}) => {
  const breedingSubTab = useAppStore((s) => s.breedingSubTab);
  const setBreedingSubTab = useAppStore((s) => s.setBreedingSubTab);
  const activePens = useAppStore((s) => s.activePens);

  const tabs: Array<{
    id: BreedingSubTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: 'easy_upgrade',
      label: 'Easy Upgrade',
      shortLabel: 'Upgrades',
      icon: FlaskConical,
      badge: upgrades.length,
    },
    { id: 'explorer', label: 'Breeding Explorer', shortLabel: 'Explorer', icon: Compass },
    {
      id: 'active_pens',
      label: 'Actieve Pennen',
      shortLabel: 'Pennen',
      icon: Egg,
      badge: activePens.length,
    },
  ];

  return (
    <div className="space-y-4" data-testid="breeding-workspace-view">
      {/* Unified Single Top Bar: Neutral Sub-Tabs + Contextual Help */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Breeding onderdelen"
          data-testid="breeding-subtabs"
          className="grid grid-cols-3 sm:inline-flex gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 flex-1 sm:flex-initial"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = breedingSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`breeding-subtab-${tab.id}`}
                onClick={() => setBreedingSubTab(tab.id)}
                className={`min-h-11 sm:min-h-10 px-2 sm:px-3.5 rounded-lg border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] shadow-xs'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="font-mono-tabular text-[11px] font-semibold text-[var(--text-muted)]">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <HelpSectionButton
          section="easy_upgrade"
          label="Uitleg over Easy Upgrade, Breeding Explorer en Actieve Pennen"
        />
      </div>

      {breedingSubTab === 'easy_upgrade' ? (
        <EasyUpgradeLabView
          upgrades={upgrades}
          ownedPals={ownedPals}
          effectiveGoalProfile={effectiveGoalProfile}
          hasAnyBaseRainbowTrait={hasAnyBaseRainbowTrait}
          optimization={optimization}
        />
      ) : breedingSubTab === 'explorer' ? (
        <BreedingExplorerView
          ownedPals={ownedPals}
          eggsBySpecies={eggsBySpecies}
          ranchOverview={ranchOverview}
        />
      ) : (
        <ActivePensView ownedPals={allOwnedPals ?? ownedPals} eggsBySpecies={eggsBySpecies} />
      )}
    </div>
  );
};
