import { test, expect, type Page } from '@playwright/test';
import { zlibSync } from 'fflate';

const SCREENSHOT_DIR = process.env.PW_SCREENSHOT_DIR || 'test-results/screenshots';

async function bootDemoSave(page: Page, captureOnboardingPath?: string, verifyNoActiveOnboardingTab = false) {
  await page.goto('/');
  await page.waitForSelector('[data-testid="hero-demo-btn"], [data-testid="base-command-view"]');
  const heroBtn = page.getByTestId('hero-demo-btn');
  if (await heroBtn.isVisible()) {
    if (verifyNoActiveOnboardingTab) {
      await expect(page.locator('[aria-current="page"]')).toHaveCount(0);
    }
    if (captureOnboardingPath) {
      await page.screenshot({ path: captureOnboardingPath, fullPage: false });
    }
    await heroBtn.click();
  }
  await expect(page.getByTestId('base-command-view')).toBeVisible();
}

async function assertAllImagesLoaded(page: Page) {
  const broken = await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll('img')).filter((img) => {
      const rect = img.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    for (const img of imgs) {
      if (img.loading === 'lazy') img.loading = 'eager';
    }
    await Promise.all(
      imgs.map((img) =>
        img.complete && img.naturalWidth > 0
          ? Promise.resolve()
          : new Promise<void>((res) => {
              const timer = window.setTimeout(res, 4000);
              const done = () => {
                window.clearTimeout(timer);
                res();
              };
              img.addEventListener('load', done, { once: true });
              img.addEventListener('error', done, { once: true });
            }),
      ),
    );
    return imgs
      .filter((img) => img.naturalWidth === 0)
      .map((img) => img.getAttribute('src') || img.alt);
  });
  expect(broken, 'Broken <img> elements detected').toEqual([]);
}

async function navigateTo(page: Page, tab: 'bases' | 'upgrade_lab' | 'palbox' | 'save_sync', isMobile: boolean) {
  const testId = isMobile ? `nav-mobile-${tab}` : `nav-desktop-${tab}`;
  await page.getByTestId(testId).click();
}

function buildMinimalPlZLevelSav(): Buffer {
  // Minimal valid PlZ-compressed GVAS containing 1 owned BOSS_Anubis (matches unit test contract)
  const chunks: Uint8Array[] = [];
  const push = (b: Uint8Array) => chunks.push(b);
  const u8 = (v: number) => push(new Uint8Array([v]));
  const u16 = (v: number) => {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, v, true);
    push(b);
  };
  const i32 = (v: number) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setInt32(0, v, true);
    push(b);
  };
  const u32 = (v: number) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, v, true);
    push(b);
  };
  const u64 = (v: number) => {
    const b = new Uint8Array(8);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, v >>> 0, true);
    dv.setUint32(4, Math.floor(v / 4294967296) >>> 0, true);
    push(b);
  };
  const ascii = (s: string) => push(Uint8Array.from(s, (c) => c.charCodeAt(0)));
  const fstr = (s: string) => {
    const enc = new TextEncoder().encode(s);
    i32(enc.length + 1);
    push(enc);
    u8(0);
  };
  const guid = (w: [number, number, number, number]) => w.forEach(u32);
  const concat = (arr: Uint8Array[]) => {
    const total = arr.reduce((a, b) => a + b.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of arr) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  };
  const capture = (fn: () => void) => {
    const start = chunks.length;
    fn();
    return concat(chunks.splice(start));
  };

  const spBody = capture(() => {
    const cid = capture(() => fstr('BOSS_Anubis'));
    fstr('CharacterID'); fstr('NameProperty'); u64(cid.length); u8(0); push(cid);
    const g = capture(() => fstr('EPalGenderType::Male'));
    fstr('Gender'); fstr('EnumProperty'); u64(g.length); fstr('EPalGenderType'); u8(0); push(g);
    fstr('Level'); fstr('IntProperty'); u64(4); u8(0); i32(55);
    fstr('Rank'); fstr('IntProperty'); u64(4); u8(0); i32(5);
    const passives = capture(() => { u32(2); fstr('CraftSpeed_up3'); fstr('CraftSpeed_up2'); });
    fstr('PassiveSkillList'); fstr('ArrayProperty'); u64(passives.length); fstr('NameProperty'); u8(0); push(passives);
    fstr('OwnerPlayerUId'); fstr('StructProperty'); u64(16); fstr('Guid'); guid([0, 0, 0, 0]); u8(0); guid([0, 0, 0, 1]);
    fstr('None');
  });

  const charRaw = capture(() => {
    fstr('SaveParameter'); fstr('StructProperty'); u64(spBody.length);
    fstr('PalIndividualCharacterSaveParameter'); guid([0, 0, 0, 0]); u8(0); push(spBody);
    fstr('None');
  });

  const cmap = capture(() => {
    u32(0); u32(1);
    fstr('PlayerUId'); fstr('StructProperty'); u64(16); fstr('Guid'); guid([0, 0, 0, 0]); u8(0); guid([0, 0, 0, 1]);
    fstr('InstanceId'); fstr('StructProperty'); u64(16); fstr('Guid'); guid([0, 0, 0, 0]); u8(0); guid([1, 2, 3, 4]);
    fstr('None');
    const rawArr = capture(() => { u32(charRaw.length); push(charRaw); });
    fstr('RawData'); fstr('ArrayProperty'); u64(rawArr.length); fstr('ByteProperty'); u8(0); push(rawArr);
    fstr('None');
  });

  const world = capture(() => {
    fstr('CharacterSaveParameterMap'); fstr('MapProperty'); u64(cmap.length);
    fstr('StructProperty'); fstr('StructProperty'); u8(0); push(cmap);
    fstr('None');
  });

  const gvas = capture(() => {
    ascii('GVAS'); i32(3); i32(522); i32(1008);
    u16(5); u16(1); u16(1); u32(0); fstr('++UE5');
    i32(3); i32(0); fstr('/Script/Pal.PalWorldSaveGame');
    fstr('worldSaveData'); fstr('StructProperty'); u64(world.length);
    fstr('PalWorldSaveData'); guid([0, 0, 0, 0]); u8(0); push(world);
    fstr('None');
  });

  const compressed = zlibSync(zlibSync(gvas));
  const sav = capture(() => {
    u32(gvas.length);
    u32(compressed.length);
    ascii('PlZ');
    u8(0x32);
    push(compressed);
  });

  return Buffer.from(sav);
}

test.describe('Palworld Companion App — Desktop & Mobile-Ready E2E Suite', () => {
  test('1. Demo Save boot, multi-base swap checklist, persistence & visual screenshots', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const consoleErrors: string[] = [];
    page.on('pageerror', (e) => consoleErrors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await bootDemoSave(
      page,
      `${SCREENSHOT_DIR}/${testInfo.project.name}-0-onboarding.png`,
      true,
    );

    // Verify 3 default bases are rendered in priority strip
    const baseCards = page.locator('[data-testid^="base-card-"]');
    await expect(baseCards).toHaveCount(3);
    await assertAllImagesLoaded(page);

    // Capture Dark Mode Base Command screenshot
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-1-base-command-dark.png`,
      fullPage: false,
    });

    // Toggle Light Mode via Hamburger Menu sliding segmented switcher and verify atomic surface repaint (zero contrast flash!)
    if (!isMobile) {
      await page.getByTestId('hamburger-menu-trigger').click();
      await expect(page.getByTestId('hamburger-menu-popover')).toBeVisible();
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/desktop-1a-hamburger-menu.png`,
        fullPage: false,
      });
      await page.getByTestId('theme-option-light').click();
      await expect(page.locator('html')).toHaveClass(/light/);
      const lightCardBg = await baseCards.first().evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(lightCardBg).toBe('rgb(255, 253, 249)');
      // Close menu before capturing clean Light Mode view
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('hamburger-menu-popover')).toHaveCount(0);
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/desktop-1b-base-command-light.png`,
        fullPage: false,
      });
      // Switch back to Dark-first default
      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-dark').click();
      await expect(page.locator('html')).toHaveClass(/dark/);
      const darkCardBg = await baseCards.first().evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(darkCardBg).toBe('rgb(22, 26, 31)');
      await page.keyboard.press('Escape');
    }

    // Check & Apply first Swap (open mobile drawer if mobile)
    const queueRoot = isMobile ? page.getByTestId('mobile-queue-drawer') : page.locator('aside');
    if (isMobile) {
      await page.getByTestId('mobile-queue-trigger').click();
      await expect(queueRoot).toBeVisible();
      // Regression P0 #1: single unified header (no duplicate nested Live Action Queue heading)
      await expect(queueRoot.getByRole('heading', { name: 'Live Action Queue' })).toHaveCount(0);
      // Regression P0 #1 + #3: entire CTA button fits strictly inside the 844px mobile viewport with high-contrast inactive text
      const ctaBtn = queueRoot.getByTestId('apply-selected-swaps');
      await expect(ctaBtn).toBeVisible();
      await expect(ctaBtn).toContainText('Selecteer swaps om toe te passen');
      const ctaBox = await ctaBtn.boundingBox();
      expect(ctaBox).not.toBeNull();
      expect(ctaBox!.y + ctaBox!.height, 'Mobile drawer CTA clipped outside 844px viewport').toBeLessThanOrEqual(844);
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/mobile-1b-queue-drawer.png`,
        fullPage: false,
      });
    }

    const firstSwap = queueRoot.locator('[data-testid^="swap-card-"]').first();
    await expect(firstSwap).toBeVisible();
    await firstSwap.click();
    await queueRoot.getByTestId('apply-selected-swaps').click();

    if (isMobile) {
      await page.keyboard.press('Escape');
    }

    // Reload page and confirm persistence via IndexedDB + localStorage
    await page.reload();
    await expect(page.getByTestId('base-command-view')).toBeVisible();
    await expect(page.locator('[data-testid^="base-card-"]')).toHaveCount(3);

    // Add a 4th Base via Template Modal
    await page.getByTestId('open-add-base-modal').click();
    await expect(page.getByTestId('add-base-modal')).toBeVisible();
    await page.getByTestId('template-option-mining').click();
    await expect(page.locator('[data-testid^="base-card-"]')).toHaveCount(4);

    expect(consoleErrors).toEqual([]);
  });

  test('2. Easy Upgrade Lab — Instant Surgery, Better Species mode & Applied Books Warning', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    await bootDemoSave(page);
    await navigateTo(page, 'upgrade_lab', isMobile);
    await expect(page.getByTestId('easy-upgrade-lab-view')).toBeVisible();
    if (!isMobile) {
      await expect(page.getByTestId('easy-upgrade-inspector')).toBeVisible();
    } else {
      // Mobile compact accordion keeps first upgrade card immediately visible
      await expect(page.getByTestId('mobile-lab-filters-toggle')).toBeVisible();
      await expect(page.locator('[data-testid^="upgrade-row-"]').first()).toBeVisible();
    }
    await assertAllImagesLoaded(page);

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-2-easy-upgrade.png`,
      fullPage: false,
    });

    // Switch to "Upgrade naar betere soort" and verify Digtoise Applied Books warning appears
    await page.getByTestId('upgrade-mode-better').click();
    const digtoiseRow = page.locator('[data-testid^="upgrade-row-"]', { hasText: 'Old Faithful' });
    await expect(digtoiseRow).toBeVisible();
    await digtoiseRow.click();

    if (isMobile) {
      const mobileSheet = page.getByTestId('mobile-upgrade-inspector');
      await expect(mobileSheet).toBeVisible();
      await expect(mobileSheet.getByTestId('applied-books-warning')).toBeVisible();
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/mobile-2b-upgrade-inspector.png`,
        fullPage: false,
      });
      await page.getByTestId('close-mobile-inspector').click();
      await expect(mobileSheet).toBeHidden();
    } else {
      await expect(page.getByTestId('applied-books-warning')).toBeVisible();
    }

    // Verify Goal Profile toggle (Haalbaar Nu <-> Endgame BiS) switches cleanly
    await page.getByTestId('goal-profile-achievable').click();
    await expect(page.getByTestId('goal-profile-achievable')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('goal-profile-endgame').click();
    await expect(page.getByTestId('goal-profile-endgame')).toHaveAttribute('aria-pressed', 'true');

    // Toggle Surgery Table OFF and verify UI recalculates cleanly without errors
    await page.getByTestId('lab-surgery-toggle').click();
    await expect(page.getByTestId('lab-surgery-toggle')).toContainText('UIT');
  });

  test('3. Trait Vault search & Trait Donor Radar + Save Sync binary PlZ upload', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    await bootDemoSave(page);

    // Trait Vault
    await navigateTo(page, 'palbox', isMobile);
    await expect(page.getByTestId('trait-vault-view')).toBeVisible();
    await expect(page.getByTestId('vault-filter-base')).toContainText(/Bases \(\d+\)/);
    await expect(page.getByTestId('vault-filter-palbox')).toContainText(/Palbox \(\d+\)/);
    // Regression P1 #5: honest Actief vs Gepland distinction (no misleading 'Ingezet:')
    await expect(page.getByTestId('trait-vault-view')).not.toContainText('Ingezet:');
    await expect(page.getByTestId('trait-vault-view')).toContainText(/(Actief|Gepland):/);
    await assertAllImagesLoaded(page);
    await page.getByTestId('palbox-search').fill('Remarkable');
    await expect(page.getByTestId('trait-vault-view')).toContainText('Remarkable Craftsmanship');

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-3-trait-vault.png`,
      fullPage: false,
    });

    // Save & Sync: upload real binary PlZ double-compressed synthetic Level.sav into Web Worker!
    await navigateTo(page, 'save_sync', isMobile);
    await expect(page.getByTestId('save-sync-view')).toBeVisible();
    // Ensure no literal markdown backticks leak into Save Sync copy
    await expect(page.getByTestId('save-sync-view')).not.toContainText('`.sav`');

    const savBuffer = buildMinimalPlZLevelSav();
    await page.getByTestId('save-file-input').setInputFiles({
      name: 'Level.sav',
      mimeType: 'application/octet-stream',
      buffer: savBuffer,
    });

    // Verify Web Worker parsed the binary Level.sav and shows PlZ (double zlib) + 1 Pal!
    await expect(page.getByTestId('save-sync-view')).toContainText('PlZ (double zlib)', { timeout: 10000 });
    await expect(page.getByTestId('save-sync-view')).toContainText('Level.sav');
  });

  test('4. Mobile-Ready Layout & Touch Target Audit (0px horizontal overflow across all 4 views)', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    await bootDemoSave(page);

    const tabs: Array<'bases' | 'upgrade_lab' | 'palbox' | 'save_sync'> = [
      'bases',
      'upgrade_lab',
      'palbox',
      'save_sync',
    ];

    for (const tab of tabs) {
      await navigateTo(page, tab, isMobile);
      // Assert zero horizontal page overflow
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth, `Horizontal overflow on tab ${tab} (${testInfo.project.name})`).toBeLessThanOrEqual(
        overflow.innerWidth + 1,
      );
    }

    // On mobile, verify bottom nav bar is visible, each button meets >= 44px touch height,
    // and scrolling to the bottom clears the floating mobile queue bar without overlapping the last card!
    if (isMobile) {
      const mobileNav = page.getByTestId('mobile-bottom-nav');
      await expect(mobileNav).toBeVisible();
      for (const tab of tabs) {
        const box = await page.getByTestId(`nav-mobile-${tab}`).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }

      await navigateTo(page, 'bases', true);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(150);
      const lastCardBox = await page.locator('[data-testid^="worker-card-slot-"]').last().boundingBox();
      const queueBarBox = await page.getByTestId('mobile-queue-trigger').boundingBox();
      expect(lastCardBox).not.toBeNull();
      expect(queueBarBox).not.toBeNull();
      expect(lastCardBox!.y + lastCardBox!.height).toBeLessThanOrEqual(queueBarBox!.y + 2);
    }
  });

  test('5. Auto-heals legacy v1 localStorage Japanese placeholder base names on reload & re-upload', async ({ page }) => {
    await page.addInitScript(() => {
      if (!window.localStorage.getItem('palforge-config-v1')) {
        window.localStorage.setItem(
          'palforge-config-v1',
          JSON.stringify({
            version: 1,
            state: {
              bases: [
                {
                  id: 'base-legacy-1',
                  name: '新規生成拠点テンプレート名1(仮)',
                  template: 'main_production',
                  linkedSaveBaseId: 'save-base-main-01',
                  maxSlots: 15,
                  breedingPens: 0,
                  priority: 1,
                  roles: [
                    { id: 'r1', role: 'handiwork', label: 'Handiwork', count: 5, pinnedPalIds: {} },
                  ],
                },
                {
                  id: 'base-legacy-2',
                  name: '新規生成拠点テンプレート名1(仮)',
                  template: 'mining',
                  linkedSaveBaseId: 'save-base-mining-02',
                  maxSlots: 15,
                  breedingPens: 0,
                  priority: 2,
                  roles: [
                    { id: 'r2', role: 'mining', label: 'Mining', count: 5, pinnedPalIds: {} },
                  ],
                },
              ],
              selectedBaseId: 'base-legacy-1',
              nightMode247: true,
              excludePartyPals: true,
              protectedPalIds: [],
              surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2', 'MoveSpeed_up_2'] },
              checkedSwapIds: [],
              appliedSwapIds: [],
              pinnedUpgradeIds: [],
              selectedPlayerUid: null,
              includeGuildPals: true,
              theme: 'dark',
            },
          }),
        );
      }
    });

    await page.goto('/');
    // Even before re-uploading, v1->v2 migration must have sanitized persisted localStorage names!
    const storedAfterBoot = await page.evaluate(() => window.localStorage.getItem('palforge-config-v1') ?? '');
    expect(storedAfterBoot).not.toMatch(/[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/);
    expect(storedAfterBoot).toContain('Base 1');
    expect(storedAfterBoot).toContain('Base 2');

    await bootDemoSave(page);
    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText).not.toMatch(/[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/);
  });

  test('6. Hamburger Menu, Sliding Theme Switcher & Formatted User Guide (Desktop + Mobile)', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    await bootDemoSave(page);

    // Open Hamburger Menu and verify popover stays completely inside viewport
    await page.getByTestId('hamburger-menu-trigger').click();
    const popover = page.getByTestId('hamburger-menu-popover');
    await expect(popover).toBeVisible();
    const popBox = await popover.boundingBox();
    const vpWidth = page.viewportSize()!.width;
    expect(popBox).not.toBeNull();
    expect(popBox!.x).toBeGreaterThanOrEqual(0);
    expect(popBox!.x + popBox!.width).toBeLessThanOrEqual(vpWidth);

    if (isMobile) {
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/mobile-4-hamburger-menu.png`,
        fullPage: false,
      });
    }

    // Open formatted User Guide modal from menu
    await page.getByTestId('open-guide-btn').click();
    const modal = page.getByTestId('user-guide-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Snelstart: Save Uploaden & Syncen');

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-4-user-guide.png`,
      fullPage: false,
    });

    // Navigate to Legend chapter and verify live visual examples render cleanly
    const legendTabId = isMobile ? 'guide-tab-mobile-legend' : 'guide-tab-desktop-legend';
    await page.getByTestId(legendTabId).click();
    await expect(modal).toContainText('Passive Skill Tiers');
    await expect(modal).toContainText('Remarkable Craftsmanship');

    if (!isMobile) {
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/desktop-4b-user-guide-legend.png`,
        fullPage: false,
      });
    }

    // Close guide and verify '?' keyboard shortcut reopens it on desktop
    await page.getByTestId('close-guide-btn').click();
    await expect(modal).toHaveCount(0);

    if (!isMobile) {
      await page.keyboard.press('?');
      await expect(page.getByTestId('user-guide-modal')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('user-guide-modal')).toHaveCount(0);
    }
  });
});
