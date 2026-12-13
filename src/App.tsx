import React, { useEffect } from 'react';
import { Sparkles, UploadCloud, Compass, FlaskConical, ShieldCheck } from 'lucide-react';
import { useAppStore } from './store/useAppStore';
import { useDerivedCompanionData } from './hooks/useDerivedData';
import { useFolderSync } from './hooks/useSaveParser';
import { ALL_SPECIES } from './data/registry';
import { AppShell } from './components/layout/AppShell';
import { BaseCommandView } from './components/bases/BaseCommandView';
import { BreedingWorkspaceView } from './components/breeding/BreedingWorkspaceView';
import { EggsView } from './components/eggs/EggsView';
import { TraitVaultView } from './components/palbox/TraitVaultView';
import { SaveSyncView } from './components/upload/SaveSyncView';
import { FeedbackHubView } from './components/feedback/FeedbackHubView';
import { FeedbackComposerModal } from './components/feedback/FeedbackComposerModal';
import { PalforgeLogo } from './components/common/PalforgeLogo';
import { PalAvatar } from './components/common/PalAvatar';

const SHOWCASE_PALS = [
  'Anubis',
  'Umihebi_Fire',
  'ThunderDragonMan',
  'BlackMetalDragon',
  'CowPal',
  'SheepBall',
];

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
          ownedPals={filteredPals}
          effectiveGoalProfile={effectiveUpgradeGoalProfile}
          hasAnyBaseRainbowTrait={hasAnyBaseRainbowTrait}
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
      <div className="flex flex-col items-center gap-3">
        <PalforgeLogo variant="hero" />

        <div
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-mono-tabular text-xs font-semibold border"
          style={{
            backgroundColor: 'var(--sem-optimal-soft)',
            borderColor: 'var(--sem-optimal-border)',
            color: 'var(--sem-optimal)',
          }}
        >
          <ShieldCheck className="h-3.5 w-3.5" /> 100% Client-Side · Palworld v1.0.5 Data ({ALL_SPECIES.length} Pals)
        </div>
      </div>

      <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight">
        Optimaliseer al je Bases &amp; Breeding-upgrades vanuit je eigen save
      </h1>
      <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-xl mx-auto leading-relaxed">
        Upload je <code className="font-mono-tabular px-1.5 py-0.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">Level.sav</code> (Singleplayer of Dedicated Server), of start direct met onze realistische endgame demo-server om alle features live te ervaren.
      </p>

      {/* Iconic Pal Showcase Strip */}
      <div className="flex items-center justify-center gap-2 pt-1 flex-wrap" aria-hidden="true">
        {SHOWCASE_PALS.map((id) => (
          <PalAvatar key={id} speciesId={id} size="md" />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          data-testid="hero-demo-btn"
          onClick={() => void onLoadDemo()}
          className="min-h-12 px-6 rounded-lg font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
          style={{ backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }}
        >
          <Sparkles className="h-4 w-4" /> Start met Endgame Demo-Save
        </button>

        <button
          type="button"
          data-testid="hero-upload-btn"
          onClick={onGoUpload}
          className="min-h-12 px-6 rounded-lg border border-[var(--sem-paldium-border)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-paldium)] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
        >
          <UploadCloud className="h-4 w-4" style={{ color: 'var(--sem-paldium)' }} /> Eigen Level.sav / .zip uploaden
        </button>
      </div>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1.5">
        <Compass className="h-5 w-5 text-[var(--sem-paldium)]" />
        <div className="font-display font-semibold text-sm">Multi-Base Allocator</div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Verdeel je beste Pals conflict-vrij over al je bases met exacte Palbox-coördinaten en eerlijke Roster Fit.
        </p>
      </div>
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1.5">
        <FlaskConical className="h-5 w-5 text-[var(--sem-optimal)]" />
        <div className="font-display font-semibold text-sm">Easy Upgrade + Surgery</div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Scheidt directe 20-sec Surgery Table fixes van schone 1- &amp; 2-staps breeding-paden uit je eigen Palbox.
        </p>
      </div>
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1.5">
        <ShieldCheck className="h-5 w-5 text-[var(--sem-gold)]" />
        <div className="font-display font-semibold text-sm">Trait Donor Radar</div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Beschermt zeldzame Rainbow trait-dragers tegen per ongeluk condensen en toont veilige ★4 fodder.
        </p>
      </div>
    </div>
  </div>
);

export default App;
