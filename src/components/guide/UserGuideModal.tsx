import React, { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  BookOpen,
  Compass,
  Egg,
  FlaskConical,
  LayoutGrid,
  Sparkles,
  UploadCloud,
  Wrench,
  X,
  CheckCircle2,
  Lightbulb,
} from 'lucide-react';
import {
  ROLE_MECHANICS_SUMMARY,
  USER_GUIDE_SECTIONS,
  type GuideSectionId,
} from '../../data/userGuide';
import { PalSphereMark } from '../common/PalforgeLogo';
import { CoordPill, TraitPill } from '../common/TraitPill';
import { ElementBadge, WorkIcon } from '../common/PalworldIcons';
import { PalAvatar } from '../common/PalAvatar';
import type { PalElement, WorkType } from '../../types/palworld';
import { WORK_TYPE_LABELS } from '../../data/registry';

interface UserGuideModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSection?: GuideSectionId;
}

const SECTION_ICONS: Record<GuideSectionId, React.ComponentType<{ className?: string }>> = {
  quickstart: UploadCloud,
  base_command: Compass,
  global_rules: Wrench,
  easy_upgrade: FlaskConical,
  eggs: Egg,
  trait_vault: LayoutGrid,
  legend: Sparkles,
};

const ALL_WORK_TYPES: WorkType[] = [
  'kindling',
  'watering',
  'planting',
  'generating_electricity',
  'handiwork',
  'gathering',
  'lumbering',
  'mining',
  'medicine_production',
  'cooling',
  'transporting',
  'farming',
];

const ALL_ELEMENTS: PalElement[] = [
  'Neutral',
  'Fire',
  'Water',
  'Grass',
  'Electric',
  'Ice',
  'Ground',
  'Dark',
  'Dragon',
];

export const UserGuideModal: React.FC<UserGuideModalProps> = ({
  open,
  onOpenChange,
  initialSection = 'quickstart',
}) => {
  const [activeSectionId, setActiveSectionId] = useState<GuideSectionId>(initialSection);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setActiveSectionId(initialSection);
    }
  }, [open, initialSection]);

  const selectSection = (id: GuideSectionId) => {
    setActiveSectionId(id);
    contentRef.current?.scrollTo({ top: 0 });
  };

  const activeSection =
    USER_GUIDE_SECTIONS.find((s) => s.id === activeSectionId) ?? USER_GUIDE_SECTIONS[0]!;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[1.5px]" />
        <Dialog.Content
          data-testid="user-guide-modal"
          className="fixed z-50 inset-x-0 bottom-0 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 w-full md:max-w-4xl max-h-[90dvh] md:h-[82dvh] flex flex-col overflow-hidden rounded-t-2xl md:rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl"
        >
          {/* Sticky Modal Header */}
          <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <PalSphereMark size={32} />
              <div className="min-w-0">
                <Dialog.Title className="font-display font-bold text-base sm:text-lg flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-[var(--sem-paldium)] shrink-0" />
                  <span className="truncate">PALFORGE Handleiding</span>
                </Dialog.Title>
                <Dialog.Description className="text-xs text-[var(--text-secondary)] truncate">
                  Alle features, wat ze precies doen en wanneer je ze gebruikt
                </Dialog.Description>
              </div>
            </div>

            <Dialog.Close asChild>
              <button
                type="button"
                data-testid="close-guide-btn"
                aria-label="Sluit handleiding"
                className="min-h-10 min-w-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Mobile Horizontal Chapter Strip (< md) */}
          <div className="md:hidden shrink-0 relative border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pr-6">
              {USER_GUIDE_SECTIONS.map((sec) => {
                const Icon = SECTION_ICONS[sec.id];
                const isAct = sec.id === activeSection.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    data-testid={`guide-tab-mobile-${sec.id}`}
                    aria-current={isAct ? 'page' : undefined}
                    onClick={() => selectSection(sec.id)}
                    className={`min-h-9 px-3 rounded-lg border text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                      isAct
                        ? 'border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium-text)] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{sec.shortTitle}</span>
                  </button>
                );
              })}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[var(--bg-canvas)] to-transparent"
            />
          </div>

          {/* Split Body: Left Desktop Chapter Nav + Right Scrollable Guide Content */}
          <div className="flex-1 min-h-0 flex overflow-hidden">
            {/* Desktop Sidebar Chapters (>= md) */}
            <aside
              aria-label="Hoofdstukken handleiding"
              className="hidden md:flex md:w-56 shrink-0 flex-col gap-1 p-3 border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-y-auto"
            >
              <div className="px-2.5 py-1.5 font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Onderwerpen
              </div>
              {USER_GUIDE_SECTIONS.map((sec, idx) => {
                const Icon = SECTION_ICONS[sec.id];
                const isAct = sec.id === activeSection.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    data-testid={`guide-tab-desktop-${sec.id}`}
                    aria-current={isAct ? 'page' : undefined}
                    onClick={() => selectSection(sec.id)}
                    className={`w-full min-h-10 px-2.5 py-2 rounded-lg border text-left text-xs font-medium flex items-center gap-2 cursor-pointer ${
                      isAct
                        ? 'border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium-text)] font-semibold'
                        : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate flex-1">{sec.shortTitle}</span>
                    <span className="font-mono-tabular text-[10px] opacity-60">{idx + 1}</span>
                  </button>
                );
              })}
            </aside>

            {/* Main Scrollable Chapter Content */}
            <div
              ref={contentRef}
              tabIndex={0}
              aria-label="Inhoud handleiding"
              className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5 focus:outline-none"
            >
              {/* Chapter Title & Intro */}
              <div className="space-y-1.5">
                <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--sem-paldium)]">
                  {activeSection.subtitle}
                </div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                  {activeSection.title}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  {activeSection.intro}
                </p>
              </div>

              {/* Feature Cards for Standard Sections */}
              {activeSection.cards.length > 0 && (
                <div className="space-y-3">
                  {activeSection.cards.map((card) => (
                    <article
                      key={card.title}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h3 className="font-display font-semibold text-sm sm:text-base text-[var(--text-primary)]">
                          {card.title}
                        </h3>
                        {card.badge && (
                          <span
                            className="font-mono-tabular text-[10px] font-semibold px-2 py-0.5 rounded-full border"
                            style={{
                              backgroundColor: 'var(--sem-paldium-soft)',
                              borderColor: 'var(--sem-paldium-border)',
                              color: 'var(--sem-paldium-text)',
                            }}
                          >
                            {card.badge}
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                        {card.whatItDoes}
                      </p>

                      {/* Highlighted "Wanneer gebruiken" callout */}
                      <div
                        className="rounded-lg border p-3 flex items-start gap-2 text-xs leading-relaxed"
                        style={{
                          backgroundColor: 'var(--sem-optimal-soft)',
                          borderColor: 'var(--sem-optimal-border)',
                        }}
                      >
                        <Lightbulb
                          className="h-4 w-4 shrink-0 mt-0.5"
                          style={{ color: 'var(--sem-optimal)' }}
                        />
                        <div className="text-[var(--text-primary)]">
                          <strong style={{ color: 'var(--sem-optimal)' }}>Wanneer gebruiken: </strong>
                          {card.whenToUse}
                        </div>
                      </div>

                      {card.tips && card.tips.length > 0 && (
                        <ul className="space-y-1 pt-0.5">
                          {card.tips.map((tip) => (
                            <li
                              key={tip}
                              className="flex items-start gap-1.5 text-xs text-[var(--text-secondary)]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[var(--sem-paldium)]" />
                              <span>{tip}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  ))}
                </div>
              )}

              {/* Live Visual Legend Section */}
              {activeSection.id === 'legend' && <LegendContent />}
            </div>
          </div>

          {/* Sticky Modal Footer */}
          <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-center justify-between gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
              Tip: druk op <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)]">?</kbd> om de handleiding direct te openen
            </span>
            <Dialog.Close asChild>
              <button
                type="button"
                className="min-h-10 px-4 rounded-lg font-semibold text-xs sm:text-sm cursor-pointer"
                style={{ backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }}
              >
                Begrepen
              </button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

const LegendContent: React.FC = () => (
  <div className="space-y-4">
    {/* 1. Passive Tiers */}
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 space-y-3">
      <h3 className="font-display font-semibold text-sm text-[var(--text-primary)]">
        Passive Skill Tiers (kleuren &amp; symbolen)
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <TraitPill passiveId="CraftSpeed_up3" />
          <span className="text-[var(--text-secondary)] text-right">Rainbow (Tier 4 · Breed-only)</span>
        </div>
        <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <TraitPill passiveId="CraftSpeed_up2" />
          <span className="text-[var(--text-secondary)] text-right">Gold (Tier 3 · Sterke bonus)</span>
        </div>
        <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <TraitPill passiveId="PAL_CorporateSlave" />
          <span className="text-[var(--text-secondary)] text-right">Silver (Tier 2 · Surgery default)</span>
        </div>
        <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <TraitPill passiveId="Nocturnal" />
          <span className="text-[var(--text-secondary)] text-right">White Base-trait (Nuttig voor base)</span>
        </div>
        <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <TraitPill passiveId="ElementResist_Aqua_1_PAL" />
          <span className="text-[var(--text-secondary)] text-right">Neutraal (Combat / Resist)</span>
        </div>
        <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <TraitPill passiveId="CraftSpeed_down2" />
          <span className="text-[var(--text-secondary)] text-right">Negatief (Nadeel / penalty)</span>
        </div>
      </div>
    </section>

    {/* 2. Avatar Badges & Coördinaten */}
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 space-y-3">
      <h3 className="font-display font-semibold text-sm text-[var(--text-primary)]">
        Pal Avatars &amp; Locatie-badges
      </h3>
      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
        <div className="flex items-center gap-2">
          <PalAvatar speciesId="Anubis" size="sm" isAlpha />
          <span><strong className="text-[var(--text-primary)]">α</strong> = Alpha / Boss Pal</span>
        </div>
        <div className="flex items-center gap-2">
          <PalAvatar speciesId="Penguin" size="sm" isLucky />
          <span><strong className="text-[var(--text-primary)]">✦</strong> = Lucky Pal</span>
        </div>
        <div className="flex items-center gap-2">
          <CoordPill label="P.4 · S.12" size="sm" />
          <span>Palbox Pagina 4, Slot 12</span>
        </div>
      </div>
    </section>

    {/* 3. Role Optimization Rules */}
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 space-y-2.5">
      <h3 className="font-display font-semibold text-sm text-[var(--text-primary)]">
        De 5 Palworld Rol-Regels waarop de optimizer scoort
      </h3>
      <div className="space-y-2">
        {ROLE_MECHANICS_SUMMARY.map((item) => (
          <div
            key={item.role}
            className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            <div className="h-7 w-7 rounded-md bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 mt-0.5">
              <WorkIcon role={item.role} size={15} />
            </div>
            <div className="text-xs leading-relaxed">
              <div className="font-semibold text-[var(--text-primary)]">{item.title}</div>
              <div className="text-[var(--text-secondary)] mt-0.5">{item.rule}</div>
            </div>
          </div>
        ))}
      </div>
    </section>

    {/* 4. Work Suitability & Element Icons Grid */}
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 space-y-3">
      <h3 className="font-display font-semibold text-sm text-[var(--text-primary)]">
        Work Suitabilities &amp; Elementen
      </h3>
      <div className="flex flex-wrap gap-1.5">
        {ALL_WORK_TYPES.map((wt) => (
          <span
            key={wt}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono-tabular text-[var(--text-primary)]"
          >
            <WorkIcon role={wt} size={13} />
            <span>{WORK_TYPE_LABELS[wt]}</span>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[var(--border-subtle)]">
        {ALL_ELEMENTS.map((el) => (
          <ElementBadge key={el} element={el} size="sm" showLabel />
        ))}
      </div>
    </section>
  </div>
);
