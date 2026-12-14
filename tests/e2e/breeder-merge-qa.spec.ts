import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import path from 'node:path';

const MOBILE_SHOTS = path.join('e2e', 'screenshots', 'mobile');
const DESKTOP_SHOTS = path.join('e2e', 'screenshots', 'desktop');

function ensureDirs() {
  fs.mkdirSync(MOBILE_SHOTS, { recursive: true });
  fs.mkdirSync(DESKTOP_SHOTS, { recursive: true });
}

async function bootDemo(page: Page) {
  await page.goto('/');
  await page.waitForSelector('[data-testid="hero-demo-btn"], [data-testid="base-command-view"]');
  const heroBtn = page.getByTestId('hero-demo-btn');
  if (await heroBtn.isVisible()) {
    await heroBtn.click();
  }
  await expect(page.getByTestId('base-command-view')).toBeVisible();
}

async function assertNoOverflowAndScroll(page: Page, label: string) {
  const topOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(topOverflow, `Horizontal overflow at top (${label})`).toBeLessThanOrEqual(1);

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(120);
  const bottomOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(bottomOverflow, `Horizontal overflow after scroll (${label})`).toBeLessThanOrEqual(1);

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(80);
}

async function assertAxeClean(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  if (severe.length > 0) {
    const summary = severe
      .map(
        (v) =>
          `${v.id} (${v.impact}): ${v.help} -> ${v.nodes
            .slice(0, 3)
            .map((n) => n.target.join(' '))
            .join(' | ')}`,
      )
      .join('\n');
    expect(severe, `WCAG 2.1 AA violations on ${label}:\n${summary}`).toEqual([]);
  }
}

async function navTo(
  page: Page,
  tab: 'bases' | 'upgrade_lab' | 'eggs' | 'palbox' | 'save_sync',
  isMobile: boolean,
) {
  await page.getByTestId(isMobile ? `nav-mobile-${tab}` : `nav-desktop-${tab}`).click();
}

test.describe('Breeder Merge QA — Eggs, Ranch & Inkomen, Mounts, Explorer, Active Pens, Vault IVs & A11y', () => {
  test.beforeAll(() => {
    ensureDirs();
  });

  test('Full interactive walkthrough, WCAG 2.1 AA axe-core, touch targets & fresh visual screenshots', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const shotDir = isMobile ? MOBILE_SHOTS : DESKTOP_SHOTS;
    const consoleErrors: string[] = [];
    page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console.error: ${msg.text()}`);
    });

    await bootDemo(page);

    // Verify 5-tab navigation & mobile touch target height >= 44px
    if (isMobile) {
      const mobileNavButtons = page.locator('[data-testid="mobile-bottom-nav"] button');
      await expect(mobileNavButtons).toHaveCount(5);
      for (let i = 0; i < 5; i++) {
        const box = await mobileNavButtons.nth(i).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.height, `Mobile nav tab #${i} height < 44px`).toBeGreaterThanOrEqual(44);
        expect(box!.width, `Mobile nav tab #${i} width < 44px`).toBeGreaterThanOrEqual(44);
      }
    } else {
      await expect(page.locator('[data-testid="desktop-nav"] button')).toHaveCount(5);
    }

    // 1. Base Command -> Wereldregels popover + contextual help + Ranch & Inkomen sub-tab
    await page.getByTestId('world-rules-trigger').click();
    await expect(page.getByTestId('world-rules-popover')).toBeVisible();
    await expect(page.getByTestId('toggle-night-247')).toBeVisible();
    await expect(page.getByTestId('toggle-surgery-global')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('world-rules-popover')).toHaveCount(0);

    await page.getByTestId('base-subtab-ranch').click();
    await expect(page.getByTestId('ranch-income-view')).toBeVisible();
    await expect(page.getByTestId('ranch-kpi-essential')).toBeVisible();
    await assertNoOverflowAndScroll(page, `${testInfo.project.name} ranch-income`);
    await assertAxeClean(page, `${testInfo.project.name} ranch-income`);
    await page.screenshot({ path: path.join(shotDir, '01-ranch-income-dark.png'), fullPage: false });

    // Interactive filter + search on Ranch & Inkomen
    await page.getByTestId('ranch-filter-inactive').click();
    await page.getByTestId('ranch-search-input').fill('Milk');
    await page.getByTestId('ranch-filter-all').click();
    await expect(page.getByTestId('ranch-card-milk')).toBeVisible();
    await page.getByRole('button', { name: 'Zoektekst wissen' }).click();

    // 2. Base Command -> Mounts sub-tab
    await page.getByTestId('base-subtab-mounts').click();
    await expect(page.getByTestId('mounts-view')).toBeVisible();
    await expect(page.getByTestId('mounts-flying-section')).toBeVisible();
    await expect(page.getByTestId('mounts-swimming-section')).toBeVisible();
    await assertNoOverflowAndScroll(page, `${testInfo.project.name} mounts`);
    await assertAxeClean(page, `${testInfo.project.name} mounts`);
    await page.screenshot({ path: path.join(shotDir, '02-mounts-dark.png'), fullPage: false });

    // 3. Eieren 5th Main Tab (Spoiler-Free!)
    await navTo(page, 'eggs', isMobile);
    await expect(page.getByTestId('eggs-view')).toBeVisible();
    await expect(page.getByTestId('eggs-kpi-bred-total')).toContainText('38');
    await expect(page.getByTestId('wild-eggs-card')).toBeVisible();
    await assertNoOverflowAndScroll(page, `${testInfo.project.name} eggs-pal`);
    await assertAxeClean(page, `${testInfo.project.name} eggs-pal`);
    await page.screenshot({ path: path.join(shotDir, '03-eggs-dark.png'), fullPage: false });

    // Toggle "Per Plek / Kist" + filter
    await page.getByTestId('eggs-group-place').click();
    await assertNoOverflowAndScroll(page, `${testInfo.project.name} eggs-place`);
    await page.getByTestId('eggs-group-pal').click();

    // 4. Breeding Workspace -> Breeding Explorer (all 3 modes) + Pin to Active Pen
    await navTo(page, 'upgrade_lab', isMobile);
    await expect(page.getByTestId('breeding-workspace-view')).toBeVisible();
    await page.getByTestId('breeding-subtab-explorer').click();
    await expect(page.getByTestId('breeding-explorer-view')).toBeVisible();
    await assertNoOverflowAndScroll(page, `${testInfo.project.name} explorer-target`);
    await assertAxeClean(page, `${testInfo.project.name} explorer-target`);
    await page.screenshot({ path: path.join(shotDir, '04-breeding-explorer-dark.png'), fullPage: false });

    // Switch to Pal A + Pal B mode and click "Zet in Pen"
    await page.getByTestId('explorer-mode-pair').click();
    await expect(page.getByTestId('explorer-pair-pin-btn')).toBeVisible();
    await page.getByTestId('explorer-pair-pin-btn').click();

    // 5. Active Pens View (auto-opened after pinning!) — open progressive-disclosure goal editor to pick 20 (2★)
    await expect(page.getByTestId('active-pens-view')).toBeVisible();
    await expect(page.getByTestId('active-pen-detail')).toBeVisible();
    await page.getByTestId('pen-goal-toggle').click();
    await page.getByTestId('pen-goal-preset-20').click();
    await page.getByTestId('pen-goal-toggle').click();
    await expect(page.getByTestId('active-pens-total-cakes')).toContainText('20 Cakes');
    await assertNoOverflowAndScroll(page, `${testInfo.project.name} active-pens`);
    await assertAxeClean(page, `${testInfo.project.name} active-pens`);
    await page.screenshot({ path: path.join(shotDir, '05-active-pens-dark.png'), fullPage: false });

    // 6. Trait Vault (Calm 3-layer cards + Pal-Detail Drawer + Sort by IV)
    await navTo(page, 'palbox', isMobile);
    await expect(page.getByTestId('trait-vault-view')).toBeVisible();
    await expect(page.locator('[data-testid^="pal-iv-badge-"]').first()).toBeVisible();
    await page.getByTestId('vault-sort-select').selectOption('iv_desc');
    await assertNoOverflowAndScroll(page, `${testInfo.project.name} trait-vault`);
    await assertAxeClean(page, `${testInfo.project.name} trait-vault`);
    await page.screenshot({ path: path.join(shotDir, '06-trait-vault-ivs-dark.png'), fullPage: false });
    await page.getByRole('button', { name: /Bekijk details van/i }).first().click();
    await expect(page.getByTestId('pal-detail-drawer')).toBeVisible();
    await assertAxeClean(page, `${testInfo.project.name} trait-vault-drawer`);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pal-detail-drawer')).toHaveCount(0);

    // 7. Save & Sync (1-Click Folder Sync Panel)
    await navTo(page, 'save_sync', isMobile);
    await expect(page.getByTestId('save-sync-view')).toBeVisible();
    await expect(page.getByTestId('folder-sync-panel')).toBeVisible();
    await assertNoOverflowAndScroll(page, `${testInfo.project.name} save-sync`);
    await assertAxeClean(page, `${testInfo.project.name} save-sync`);
    await page.screenshot({ path: path.join(shotDir, '07-save-sync-dark.png'), fullPage: false });

    // 8. Desktop Light Mode WCAG 2.1 AA + Laptop 1280x768 check + User Guide Eieren chapter
    if (!isMobile) {
      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-light').click();
      await page.keyboard.press('Escape');

      // Check Eggs & Ranch in Light Mode (WCAG 2.1 AA contrast!)
      await navTo(page, 'eggs', false);
      await assertAxeClean(page, 'desktop eggs-light');
      await page.screenshot({ path: path.join(shotDir, '08-eggs-light.png'), fullPage: false });

      await navTo(page, 'bases', false);
      await page.getByTestId('base-subtab-ranch').click();
      await assertAxeClean(page, 'desktop ranch-light');
      await page.screenshot({ path: path.join(shotDir, '09-ranch-light.png'), fullPage: false });

      // Laptop 1280x768 header/nav check (no wrapping/overflow)
      await page.setViewportSize({ width: 1280, height: 768 });
      await assertNoOverflowAndScroll(page, 'laptop-1280x768 ranch');
      await page.screenshot({ path: path.join(shotDir, '10-laptop-1280x768-light.png'), fullPage: false });

      // Open Handleiding ('?') and check new Eieren chapter + Escape closes cleanly
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.keyboard.press('?');
      await expect(page.getByTestId('user-guide-modal')).toBeVisible();
      await page.getByTestId('guide-tab-desktop-eggs').click();
      await expect(page.getByText('100% Spoiler-vrij beleid')).toBeVisible();
      await assertAxeClean(page, 'desktop guide-eggs-light');
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('user-guide-modal')).toHaveCount(0);

      // Restore dark mode
      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-dark').click();
      await page.keyboard.press('Escape');
    }

    expect(consoleErrors, `Unexpected JS/console errors: ${consoleErrors.join('\n')}`).toEqual([]);
  });

  test('Feedback Hub, Quick Composer, 1-click Auto-Screenshot, Copy-to-Prompt, WCAG 2.1 AA & 1280x768 header', async ({
    page,
    context,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const shotDir = isMobile ? MOBILE_SHOTS : DESKTOP_SHOTS;
    const consoleErrors: string[] = [];
    page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console.error: ${msg.text()}`);
    });

    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
    await bootDemo(page);

    // Navigate to Ranch & Inkomen so automatic screen + context detection can be verified
    await page.getByTestId('base-subtab-ranch').click();
    await expect(page.getByTestId('ranch-income-view')).toBeVisible();

    // Open Quick Feedback Composer ('F' shortcut on desktop, Hamburger Menu -> Feedback geven on mobile)
    if (isMobile) {
      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('quick-feedback-trigger').click();
    } else {
      await page.keyboard.press('f');
    }
    await expect(page.getByTestId('feedback-composer-modal')).toBeVisible();

    // Verify automatic screen detection & PALFORGE context snapshot checkbox
    await expect(page.getByTestId('feedback-page-select')).toHaveValue(
      'Base Command → Ranch & Inkomen',
    );
    await expect(page.getByTestId('feedback-include-context-checkbox')).toBeChecked();

    // Fill title, description & category
    await page.getByTestId('feedback-cat-Verbetering').click();
    await page
      .getByTestId('feedback-title-input')
      .fill('Sorteer Ranch-items op laagste voorraad');
    await page
      .getByTestId('feedback-desc-input')
      .fill('Handig om direct te zien welk Cake-ingrediënt bijna op is.');

    // Trigger 1-click Auto-Screenshot of the underlying PALFORGE viewport
    await page.getByTestId('feedback-auto-screenshot-btn').click();
    const shotPreview = page.getByTestId('feedback-screenshot-preview');
    await expect(shotPreview).toBeVisible({ timeout: 15_000 });
    const imgNaturalWidth = await shotPreview
      .locator('img')
      .evaluate((img: HTMLImageElement) => img.naturalWidth);
    expect(imgNaturalWidth, 'Auto-screenshot image must decode with width > 0').toBeGreaterThan(0);

    await assertAxeClean(page, `${testInfo.project.name} feedback-composer-dark`);
    await page.screenshot({
      path: path.join(
        shotDir,
        isMobile ? '08-feedback-composer-dark.png' : '12-feedback-composer-dark.png',
      ),
      fullPage: false,
    });

    // Save item to Feedback Hub
    await page.getByTestId('feedback-submit-btn').click();
    await expect(page.getByTestId('feedback-composer-modal')).toHaveCount(0);

    // Open Feedback Hub via Hamburger Menu & verify live open-count badge
    await page.getByTestId('hamburger-menu-trigger').click();
    await expect(page.getByTestId('open-feedback-hub-btn')).toContainText('1 open');
    await page.getByTestId('open-feedback-hub-btn').click();

    await expect(page.getByTestId('feedback-hub-view')).toBeVisible();
    await expect(page.getByText('Sorteer Ranch-items op laagste voorraad')).toBeVisible();
    await assertNoOverflowAndScroll(page, `${testInfo.project.name} feedback-hub-dark`);
    await assertAxeClean(page, `${testInfo.project.name} feedback-hub-dark`);
    await page.screenshot({
      path: path.join(
        shotDir,
        isMobile ? '09-feedback-hub-dark.png' : '13-feedback-hub-dark.png',
      ),
      fullPage: false,
    });

    // Open screenshot Lightbox and close with Escape
    await page.locator('[data-testid^="feedback-thumb-"]').first().click();
    await expect(page.getByTestId('feedback-lightbox-modal')).toBeVisible();
    await assertAxeClean(page, `${testInfo.project.name} feedback-lightbox`);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('feedback-lightbox-modal')).toHaveCount(0);

    // Copy bulk prompt & test post-copy "Markeer als Bezig" quick action
    await page.getByTestId('hub-copy-bulk-prompt-btn').click();
    await expect(page.getByTestId('hub-mark-copied-in-progress-bar')).toBeVisible();
    await page.getByTestId('hub-mark-copied-in-progress-btn').click();
    await expect(page.getByTestId('hub-mark-copied-in-progress-bar')).toHaveCount(0);

    // Cycle status from Bezig -> Afgerond and verify done-card WCAG 2.1 AA contrast
    await page.locator('[data-testid^="feedback-cycle-"]').first().click();
    await expect(page.getByText('100% afgerond')).toBeVisible();
    await assertAxeClean(page, `${testInfo.project.name} feedback-hub-done-item`);

    if (!isMobile) {
      // Verify '/' shortcut focuses Feedback Hub search input
      await page.keyboard.press('/');
      await expect(page.getByTestId('hub-search-input')).toBeFocused();
      await page.keyboard.press('Escape');

      // Switch to Light Mode & verify WCAG 2.1 AA contrast on Feedback Hub
      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-light').click();
      await page.keyboard.press('Escape');
      await assertNoOverflowAndScroll(page, 'desktop feedback-hub-light');
      await assertAxeClean(page, 'desktop feedback-hub-light');
      await page.screenshot({
        path: path.join(shotDir, '14-feedback-hub-light.png'),
        fullPage: false,
      });

      // Verify 1280x768 laptop header fits cleanly with the new quick-feedback button
      await navTo(page, 'bases', false);
      await page.setViewportSize({ width: 1280, height: 768 });
      await assertNoOverflowAndScroll(page, 'laptop-1280x768 feedback-header');
      await page.screenshot({
        path: path.join(shotDir, '15-laptop-1280x768-feedback-header.png'),
        fullPage: false,
      });

      // Restore dark mode & 1440x900
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-dark').click();
      await page.keyboard.press('Escape');
    }

    expect(consoleErrors, `Unexpected JS/console errors: ${consoleErrors.join('\n')}`).toEqual([]);
  });
});
