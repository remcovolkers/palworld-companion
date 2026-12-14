import React, { useEffect } from 'react';
import { Sparkles, UploadCloud, Compass, FlaskConical, ShieldCheck } from 'lucide-react';
import { useAppStore } from './store/useAppStore';
import { useDerivedCompanionData } from './hooks/useDerivedData';
import { useFolderSync } from './hooks/useSaveParser';
import { AppShell } from './components/layout/AppShell';
import { BaseCommandView } from './components/bases/BaseCommandView';
import { BreedingWorkspaceView } from './components/breeding/BreedingWorkspaceView';
import { EggsView } from './components/eggs/EggsView';
import { TraitVaultView } from './components/palbox/TraitVaultView';
import { SaveSyncView } from './components/upload/SaveSyncView';
import { FeedbackHubView } from './components/feedback/FeedbackHubView';
import { FeedbackComposerModal } from './components/feedback/FeedbackComposerModal';
import { PalforgeLogo } from './components/common/PalforgeLogo';

export const App: React.FC = () => {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const theme = useAppStore((s) => s.theme);
  const hydrateSnapshotFromIdb = useAppStore((s) => s.hydrateSnapshotFromIdb);
  const snapshotHydrated = useAppStore((s) => s.snapshotHydrated);
  const loadDemoSave = useAppStore((s) => s.loadDemoSave);
  const appliedSwapIds = useAppStore((s) => s.appliedSwapIds);
  const { refreshLinkedFolder } = useFolderSync(true);

  useEffect(() => {
    document.documentElement.classList.remove('dark', 'light');
    document.documentElement.classList.add(theme);
  }, [theme]);

  useEffect(() => {
    void hydrateSnapshotFromIdb();
  }, [hydrateSnapshotFromIdb]);

  const {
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
  } = useDerivedCompanionData();

  const pendingTotalSwaps = optimization
    ? optimization.bases.reduce(
        (sum, b) => sum + b.swaps.filter((sw) => !appliedSwapIds.includes(sw.id)).length,
        0,
      )
    : 0;

  const isOnboarding = !snapshot && activeTab !== 'save_sync' && activeTab !== 'feedback';

  return (
    <AppShell
      totalSwaps={pendingTotalSwaps}
      totalUpgrades={upgrades.length}
      totalEggs={snapshot?.eggOverview?.bredTotal ?? 0}
      totalPals={filteredPals.length}
      isOnboarding={isOnboarding}
      onRefreshFolder={() => void refreshLinkedFolder()}
    >
      {!snapshotHydrated ? (
        <div className="py-20 text-center font-mono-tabular text-sm text-[var(--text-secondary)]">
          Snapshot laden...
        </div>
      ) : activeTab === 'feedback' ? (
        <FeedbackHubView />
      ) : !snapshot && activeTab !== 'save_sync' ? (
        <EmptyOnboardingState
          onLoadDemo={async () => {
            await loadDemoSave();
            setActiveTab('bases');
          }}
          onGoUpload={() => setActiveTab('save_sync')}
        />
      ) : activeTab === 'bases' && optimization ? (
        <BaseCommandView
          optimization={optimization}
          sameSpeciesUpgrades={sameSpeciesUpgrades}
          ownedPals={filteredPals}
          ranchOverview={snapshot?.ranchOverview}
          onRefreshFolder={() => void refreshLinkedFolder()}
        />
      ) : activeTab === 'upgrade_lab' ? (
        <BreedingWorkspaceView
          upgrades={upgrades}
          ownedPals={breedingEligiblePals}
          allOwnedPals={filteredPals}
          effectiveGoalProfile={effectiveUpgradeGoalProfile}
          hasAnyBaseRainbowTrait={hasAnyBaseRainbowTrait}
          optimization={optimization}
          eggsBySpecies={snapshot?.eggsBySpecies}
          ranchOverview={snapshot?.ranchOverview}
          onRefreshFolder={() => void refreshLinkedFolder()}
        />
      ) : activeTab === 'eggs' ? (
        <EggsView
          eggOverview={snapshot?.eggOverview}
          onRefreshFolder={() => void refreshLinkedFolder()}
        />
      ) : activeTab === 'palbox' ? (
        <TraitVaultView
          pals={filteredPals}
          assignedPalIds={optimization?.assignedPalIds ?? {}}
          traitDonorMap={traitDonorMap}
          safeFodderBySpecies={safeFodderBySpecies}
          eggsBySpecies={snapshot?.eggsBySpecies}
        />
      ) : (
        <SaveSyncView />
      )}
      <FeedbackComposerModal />
    </AppShell>
  );
};

interface EmptyOnboardingStateProps {
  onLoadDemo: () => Promise<void>;
  onGoUpload: () => void;
}

const EmptyOnboardingState: React.FC<EmptyOnboardingStateProps> = ({
  onLoadDemo,
  onGoUpload,
}) => (
  <div
    data-testid="empty-onboarding"
    className="max-w-3xl mx-auto py-8 sm:py-12 space-y-6"
  >
    <div className="palworld-hero-surface rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 sm:p-10 text-center space-y-5">
      <div className="flex justify-center">
        <PalforgeLogo variant="hero" />
      </div>

      <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
        Optimaliseer je Bases &amp; Breeding vanuit je eigen save
      </h1>
      <p className="text-sm text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed">
        100% lokaal in je browser — laad je{' '}
        <code className="font-mono-tabular px-1.5 py-0.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
          Level.sav
        </code>{' '}
        of World-map, of bekijk eerst de demo.
      </p>

      {/* Single Primary CTA + Calm Secondary Demo Option */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
        <button
          type="button"
          data-testid="hero-upload-btn"
          onClick={onGoUpload}
          className="w-full sm:w-auto min-h-12 px-6 rounded-lg font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          style={{ backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }}
        >
          <UploadCloud className="h-4 w-4" /> Eigen Level.sav / .zip uploaden
        </button>

        <button
          type="button"
          data-testid="hero-demo-btn"
          onClick={() => void onLoadDemo()}
          className="w-full sm:w-auto min-h-12 px-5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] text-[var(--text-primary)] font-medium text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Sparkles className="h-4 w-4 text-[var(--text-secondary)]" /> Probeer Endgame Demo
        </button>
      </div>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1">
        <div className="flex items-center gap-2 font-display font-semibold text-sm">
          <Compass className="h-4 w-4 text-[var(--sem-paldium)] shrink-0" />
          <span>Multi-Base Allocator</span>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Conflict-vrije worker-verdeling met exacte Palbox-coördinaten.
        </p>
      </div>
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1">
        <div className="flex items-center gap-2 font-display font-semibold text-sm">
          <FlaskConical className="h-4 w-4 text-[var(--sem-optimal)] shrink-0" />
          <span>Breeding &amp; Surgery</span>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Scheidt 20-sec Surgery fixes van 1- &amp; 2-staps fokroutes en actieve pennen.
        </p>
      </div>
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1">
        <div className="flex items-center gap-2 font-display font-semibold text-sm">
          <ShieldCheck className="h-4 w-4 text-[var(--sem-gold)] shrink-0" />
          <span>Trait Donor Radar</span>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Beschermt zeldzame Rainbow-dragers en toont veilige ★4 fodder.
        </p>
      </div>
    </div>
  </div>
);

export default App;
