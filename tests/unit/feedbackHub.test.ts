import { describe, expect, it } from 'vitest';
import {
  buildBulkFeedbackPrompt,
  buildFeedbackContextSnapshot,
  buildGitHubIssueUrl,
  buildSingleFeedbackPrompt,
  mapAppStateToFeedbackPage,
  selectPromptTargetItems,
} from '../../src/engines/feedbackPrompts';
import { createDemoSaveSnapshot } from '../../src/data/demoSave';
import { useAppStore } from '../../src/store/useAppStore';
import type { FeedbackItem } from '../../src/types/palworld';

describe('Feedback Hub & Copy-to-Prompt Engine', () => {
  it('maps every PALFORGE tab & sub-tab to its exact FeedbackPage label', () => {
    expect(mapAppStateToFeedbackPage('bases', 'bases', 'easy_upgrade')).toBe('Base Command → Bases & Werkers');
    expect(mapAppStateToFeedbackPage('bases', 'ranch', 'easy_upgrade')).toBe('Base Command → Ranch & Inkomen');
    expect(mapAppStateToFeedbackPage('bases', 'mounts', 'easy_upgrade')).toBe('Base Command → Mounts');
    expect(mapAppStateToFeedbackPage('upgrade_lab', 'bases', 'easy_upgrade')).toBe('Breeding → Easy Upgrade');
    expect(mapAppStateToFeedbackPage('upgrade_lab', 'bases', 'explorer')).toBe('Breeding → Breeding Explorer');
    expect(mapAppStateToFeedbackPage('upgrade_lab', 'bases', 'active_pens')).toBe('Breeding → Actieve Pennen');
    expect(mapAppStateToFeedbackPage('eggs', 'bases', 'easy_upgrade')).toBe('Eieren Overzicht');
    expect(mapAppStateToFeedbackPage('palbox', 'bases', 'easy_upgrade')).toBe('Trait Vault & Palbox');
    expect(mapAppStateToFeedbackPage('save_sync', 'bases', 'easy_upgrade')).toBe('Save & Sync');
    expect(mapAppStateToFeedbackPage('feedback', 'bases', 'easy_upgrade')).toBe('Algemeen / Hele app');
  });

  it('captures rich PALFORGE context and formats clean single + bulk prompts skipping done items on Alle tab', () => {
    const demo = createDemoSaveSnapshot();
    const ctx = buildFeedbackContextSnapshot({
      activeTab: 'upgrade_lab',
      baseSubTab: 'bases',
      breedingSubTab: 'explorer',
      explorerTargetSpeciesId: 'Anubis',
      snapshot: demo,
      nightMode247: true,
      surgeryEnabled: true,
      theme: 'dark',
    });

    expect(ctx.screen).toBe('Breeding → Breeding Explorer');
    expect(ctx.activeSpeciesName).toBe('Anubis');
    expect(ctx.totalPals).toBe(demo.pals.length);
    expect(ctx.totalEggs).toBe(38);

    const openItem: FeedbackItem = {
      id: 'fb-1',
      createdAt: '2026-12-08T15:30:00.000Z',
      page: 'Breeding → Breeding Explorer',
      category: 'Verbetering',
      title: 'Filter op 24/7 Dark ouders',
      description: 'Zou handig zijn om direct op Dark ouders te kunnen filteren.',
      status: 'open',
      context: ctx,
      screenshotDataUrl: 'data:image/jpeg;base64,abc',
      screenshotName: 'explorer.jpg',
      screenshotSizeKb: 92,
    };

    const doneItem: FeedbackItem = {
      id: 'fb-2',
      createdAt: '2026-12-08T15:00:00.000Z',
      page: 'Eieren Overzicht',
      category: 'Bug',
      title: 'Oude opgeloste bug',
      description: '',
      status: 'done',
    };

    // Smart bulk selection skips done items on 'all' tab when open/in_progress items exist
    const selectedOnAll = selectPromptTargetItems([openItem, doneItem], 'all');
    expect(selectedOnAll.map((i) => i.id)).toEqual(['fb-1']);

    // When explicitly filtering on 'done', returns done items
    const selectedOnDone = selectPromptTargetItems([doneItem], 'done');
    expect(selectedOnDone.map((i) => i.id)).toEqual(['fb-2']);

    const singlePrompt = buildSingleFeedbackPrompt(openItem);
    expect(singlePrompt).toContain('[Verbetering] Breeding → Breeding Explorer — Filter op 24/7 Dark ouders');
    expect(singlePrompt).toContain('Pal: Anubis');
    expect(singlePrompt).toContain('24/7 ON');
    expect(singlePrompt).toContain('explorer.jpg, 92 KB');

    const bulkPrompt = buildBulkFeedbackPrompt([openItem, { ...doneItem, status: 'in_progress' }]);
    expect(bulkPrompt).toContain('volgende 2 feedback-items');
    expect(bulkPrompt).toContain('1. ### [Verbetering]');
    expect(bulkPrompt).toContain('2. ### [Bug]');

    const ghUrl = buildGitHubIssueUrl(openItem);
    expect(ghUrl).toContain('https://github.com/remcovolkers/palworld-companion/issues/new');
    expect(ghUrl).toContain('labels=feedback');
  });

  it('supports store CRUD, status cycling, and batch mark-as-in-progress cleanly', () => {
    const store = useAppStore.getState();
    store.openFeedbackComposer('Eieren Overzicht');
    const created = useAppStore.getState().addFeedbackItem({
      page: 'Eieren Overzicht',
      category: 'Idee',
      title: 'Sorteer kisten op aantal eieren',
      description: 'Meeste eieren bovenaan',
      includeContext: true,
    });
    expect(created.status).toBe('open');
    expect(created.context).toBeDefined();

    useAppStore.getState().markFeedbackItemsInProgress([created.id]);
    expect(useAppStore.getState().feedbackItems.find((x) => x.id === created.id)?.status).toBe('in_progress');

    useAppStore.getState().cycleFeedbackStatus(created.id);
    expect(useAppStore.getState().feedbackItems.find((x) => x.id === created.id)?.status).toBe('done');

    useAppStore.getState().clearDoneFeedbackItems();
    expect(useAppStore.getState().feedbackItems.find((x) => x.id === created.id)).toBeUndefined();
  });
});
