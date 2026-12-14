import { resolveSpecies } from '../data/registry';
import type {
  FeedbackCategory,
  FeedbackContextSnapshot,
  FeedbackItem,
  FeedbackPage,
  FeedbackStatus,
  SaveSnapshot,
} from '../types/palworld';
import type { ActiveTab, BaseSubTab, BreedingSubTab, ThemeMode } from '../store/useAppStore';

export const FEEDBACK_PAGES: readonly FeedbackPage[] = [
  'Base Command → Bases & Werkers',
  'Base Command → Ranch & Inkomen',
  'Base Command → Mounts',
  'Breeding → Easy Upgrade',
  'Breeding → Breeding Explorer',
  'Breeding → Actieve Pennen',
  'Eieren Overzicht',
  'Trait Vault & Palbox',
  'Save & Sync',
  'Algemeen / Hele app',
] as const;

export const FEEDBACK_CATEGORIES: readonly FeedbackCategory[] = [
  'Bug',
  'Idee',
  'Verbetering',
  'UI / Design',
] as const;

const GITHUB_REPO = 'remcovolkers/palworld-companion';

export function mapAppStateToFeedbackPage(
  activeTab: ActiveTab,
  baseSubTab: BaseSubTab,
  breedingSubTab: BreedingSubTab,
): FeedbackPage {
  if (activeTab === 'bases') {
    if (baseSubTab === 'ranch') return 'Base Command → Ranch & Inkomen';
    if (baseSubTab === 'mounts') return 'Base Command → Mounts';
    return 'Base Command → Bases & Werkers';
  }
  if (activeTab === 'upgrade_lab') {
    if (breedingSubTab === 'explorer') return 'Breeding → Breeding Explorer';
    if (breedingSubTab === 'active_pens') return 'Breeding → Actieve Pennen';
    return 'Breeding → Easy Upgrade';
  }
  if (activeTab === 'eggs') return 'Eieren Overzicht';
  if (activeTab === 'palbox') return 'Trait Vault & Palbox';
  if (activeTab === 'save_sync') return 'Save & Sync';
  return 'Algemeen / Hele app';
}

export function buildFeedbackContextSnapshot(params: {
  activeTab: ActiveTab;
  baseSubTab: BaseSubTab;
  breedingSubTab: BreedingSubTab;
  selectedBaseName?: string;
  explorerTargetSpeciesId?: string | null;
  snapshot: SaveSnapshot | null;
  activeWorldName?: string | null;
  nightMode247: boolean;
  surgeryEnabled: boolean;
  theme: ThemeMode;
}): FeedbackContextSnapshot {
  const screen = mapAppStateToFeedbackPage(
    params.activeTab,
    params.baseSubTab,
    params.breedingSubTab,
  );
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
  const deviceLabel = vw < 768 ? 'Mobiel' : vw < 1360 ? 'Laptop' : 'Desktop';

  const activeSpeciesName =
    params.activeTab === 'upgrade_lab' &&
    params.breedingSubTab === 'explorer' &&
    params.explorerTargetSpeciesId
      ? resolveSpecies(params.explorerTargetSpeciesId).name
      : undefined;

  const saveSource = params.snapshot
    ? params.snapshot.sourceType === 'demo'
      ? 'Demo-save'
      : params.activeWorldName
        ? `${params.activeWorldName} (${params.snapshot.fileName})`
        : params.snapshot.fileName
    : 'Geen save geladen';

  return {
    screen,
    selectedBaseName: params.activeTab === 'bases' ? params.selectedBaseName : undefined,
    activeSpeciesName,
    totalPals: params.snapshot?.pals.length ?? 0,
    totalBases: params.snapshot?.bases.length ?? 0,
    totalEggs: params.snapshot?.eggOverview?.bredTotal ?? 0,
    nightMode247: params.nightMode247,
    surgeryEnabled: params.surgeryEnabled,
    theme: params.theme,
    viewport: `${deviceLabel} ${vw}×${vh}`,
    saveSource,
  };
}

export function formatStatusLabel(status: FeedbackStatus): string {
  if (status === 'in_progress') return 'Bezig';
  if (status === 'done') return 'Afgerond';
  return 'Open';
}

export function formatContextSummary(ctx?: FeedbackContextSnapshot): string {
  if (!ctx) return '';
  const parts: string[] = [];
  if (ctx.selectedBaseName) parts.push(`Base: ${ctx.selectedBaseName}`);
  if (ctx.activeSpeciesName) parts.push(`Pal: ${ctx.activeSpeciesName}`);
  parts.push(`${ctx.totalPals} Pals · ${ctx.totalBases} Bases · ${ctx.totalEggs} Eieren`);
  parts.push(`24/7 ${ctx.nightMode247 ? 'ON' : 'OFF'}`);
  parts.push(`Surgery ${ctx.surgeryEnabled ? 'ON' : 'OFF'}`);
  parts.push(ctx.theme === 'dark' ? 'Dark' : 'Light');
  parts.push(ctx.viewport);
  return parts.join(' | ');
}

export function formatFeedbackDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function formatFeedbackItemPrompt(item: FeedbackItem): string {
  const lines = [
    `### [${item.category}] ${item.page} — ${item.title}`,
    `Status: ${formatStatusLabel(item.status)} | Datum: ${formatFeedbackDate(item.createdAt)}`,
  ];
  if (item.context) {
    lines.push(`Context: ${formatContextSummary(item.context)} (${item.context.saveSource})`);
  }
  if (item.description.trim()) {
    lines.push('', item.description.trim());
  }
  if (item.screenshotDataUrl) {
    lines.push(
      '',
      `Screenshot: bijgevoegd in Feedback Hub (${item.screenshotName ?? 'screenshot.jpg'}${
        item.screenshotSizeKb ? `, ${item.screenshotSizeKb} KB` : ''
      } — download/plak eventueel mee in de chat).`,
    );
  }
  return lines.join('\n');
}

/**
 * Smart selection for bulk "Copy to prompt": on the "Alle" tab, automatically skips
 * completed ("done") items as long as there are still open/in-progress items in the filter.
 */
export function selectPromptTargetItems(
  filteredItems: FeedbackItem[],
  statusFilter: 'all' | FeedbackStatus,
): FeedbackItem[] {
  if (statusFilter !== 'all') return filteredItems;
  const active = filteredItems.filter((i) => i.status !== 'done');
  return active.length > 0 ? active : filteredItems;
}

export function buildSingleFeedbackPrompt(item: FeedbackItem): string {
  return `Kun je het volgende feedback-item uit PALFORGE (palworld-companion) oppakken?\n\n${formatFeedbackItemPrompt(item)}`;
}

export function buildBulkFeedbackPrompt(items: FeedbackItem[]): string {
  if (items.length === 0) return '';
  const header =
    items.length === 1
      ? 'Kun je het volgende feedback-item uit PALFORGE (palworld-companion) oppakken en oplossen?'
      : `Kun je de volgende ${items.length} feedback-items uit PALFORGE (palworld-companion) oppakken en oplossen?`;
  return `${header}\n\n${items
    .map((item, idx) => `${idx + 1}. ${formatFeedbackItemPrompt(item)}`)
    .join('\n\n---\n\n')}`;
}

export function buildGitHubIssueUrl(item: FeedbackItem): string {
  const title = `[${item.category}] (${item.page}) ${item.title}`;
  const bodyLines = [
    `**Pagina:** ${item.page}`,
    `**Categorie:** ${item.category}`,
    ...(item.context ? [`**Context:** ${formatContextSummary(item.context)}`] : []),
    '',
    item.description.trim() || '_Geen extra toelichting opgegeven._',
  ];
  const params = new URLSearchParams({
    labels: 'feedback',
    title,
    body: bodyLines.join('\n'),
  });
  return `https://github.com/${GITHUB_REPO}/issues/new?${params.toString()}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback to textarea copy below
  }
  try {
    if (typeof document === 'undefined') return false;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
