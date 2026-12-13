import React from 'react';
import { Compass, Egg, FlaskConical } from 'lucide-react';
import { useAppStore, type BreedingSubTab } from '../../store/useAppStore';
import { EasyUpgradeLabView } from './EasyUpgradeLabView';
import { BreedingExplorerView } from './BreedingExplorerView';
import { ActivePensView } from './ActivePensView';
import type {
  EasyUpgradeOpportunity,
  EggsBySpeciesMap,
  ParsedPal,
  RanchOverview,
  UpgradeGoalProfile,
} from '../../types/palworld';

interface BreedingWorkspaceViewProps {
  upgrades: EasyUpgradeOpportunity[];
  ownedPals: ParsedPal[];
  effectiveGoalProfile: UpgradeGoalProfile;
  hasAnyBaseRainbowTrait: boolean;
  eggsBySpecies?: EggsBySpeciesMap;
  ranchOverview?: RanchOverview;
  onRefreshFolder?: () => void;
}

export const BreedingWorkspaceView: React.FC<BreedingWorkspaceViewProps> = ({
  upgrades,
  ownedPals,
  effectiveGoalProfile,
  hasAnyBaseRainbowTrait,
  eggsBySpecies,
  ranchOverview,
  onRefreshFolder,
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
    { id: 'easy_upgrade', label: 'Easy Upgrade', shortLabel: 'Upgrades', icon: FlaskConical, badge: upgrades.length },
    { id: 'explorer', label: 'Breeding Explorer', shortLabel: 'Explorer', icon: Compass },
    { id: 'active_pens', label: 'Actieve Pennen', shortLabel: 'Pennen', icon: Egg, badge: activePens.length },
  ];

  return (
    <div className="space-y-5" data-testid="breeding-workspace-view">
      {/* Unified Breeding Sub-Tab Switcher */}
      <div
        role="tablist"
        aria-label="Breeding onderdelen"
        data-testid="breeding-subtabs"
        className="grid grid-cols-3 sm:inline-flex gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 w-full sm:w-auto"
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
              className={`min-h-11 px-2 sm:px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[var(--sem-accent)] text-[var(--sem-accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span
                  className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none"
                  style={
                    active
                      ? { backgroundColor: 'rgba(0,0,0,0.2)', color: 'inherit' }
                      : {
                          backgroundColor:
                            tab.id === 'active_pens'
                              ? 'var(--sem-gold-soft)'
                              : 'var(--sem-optimal-soft)',
                          color:
                            tab.id === 'active_pens' ? 'var(--sem-gold)' : 'var(--sem-optimal)',
                        }
                  }
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {breedingSubTab === 'easy_upgrade' ? (
        <EasyUpgradeLabView
          upgrades={upgrades}
          ownedPals={ownedPals}
          effectiveGoalProfile={effectiveGoalProfile}
          hasAnyBaseRainbowTrait={hasAnyBaseRainbowTrait}
        />
      ) : breedingSubTab === 'explorer' ? (
        <BreedingExplorerView
          ownedPals={ownedPals}
          eggsBySpecies={eggsBySpecies}
          ranchOverview={ranchOverview}
        />
      ) : (
        <ActivePensView
          ownedPals={ownedPals}
          eggsBySpecies={eggsBySpecies}
          onRefreshFolder={onRefreshFolder}
        />
      )}
    </div>
  );
};
