import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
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

async function assertNoHorizontalOverflow(page: Page, context: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `Horizontal overflow detected (${context})`).toBeLessThanOrEqual(1);
}

async function navigateTo(page: Page, tab: 'bases' | 'upgrade_lab' | 'palbox' | 'save_sync', isMobile: boolean) {
  const testId = isMobile ? `nav-mobile-${tab}` : `nav-desktop-${tab}`;
  await page.getByTestId(testId).click();
}

async function openBaseManageAction(page: Page, actionTestId: 'open-base-settings' | 'open-add-base-modal') {
  await page.getByTestId('base-manage-menu-trigger').click();
  await page.getByTestId(actionTestId).click();
}

async function selectUpgradeGoalProfile(page: Page, profile: 'achievable' | 'endgame') {
  await page.getByTestId('mobile-lab-filters-toggle').click();
  const btn = page.getByTestId(`goal-profile-${profile}`);
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
}

async function setGlobalSurgery(page: Page, desired: boolean) {
  await page.getByTestId('world-rules-trigger').click();
  const toggle = page.getByTestId('toggle-surgery-global');
  const current = (await toggle.getAttribute('aria-pressed')) === 'true';
  if (current !== desired) {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-pressed', desired ? 'true' : 'false');
  await page.keyboard.press('Escape');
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

    // Add a 4th Base via Beheren menu -> Template Modal
    await openBaseManageAction(page, 'open-add-base-modal');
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

    // Verify Goal Profile toggle (Haalbaar Nu <-> Endgame BiS) via Filters & Opties popover
    await selectUpgradeGoalProfile(page, 'achievable');
    await selectUpgradeGoalProfile(page, 'endgame');

    // Toggle Surgery Table OFF via unified global Wereldregels popover and verify UI recalculates cleanly
    await setGlobalSurgery(page, false);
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

    // Multi-World Save Switcher: Demo Save + uploaded Level.sav now coexist as 2 independent worlds!
    await expect(page.getByTestId('world-switcher-section')).toBeVisible();
    await expect(page.getByTestId('world-switcher-section')).toContainText('Mijn Werelden (2)');
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-3b-multi-world-save-sync.png`,
      fullPage: false,
    });

    // Switch back to Endgame Demo via selector -> 79 Pals restored immediately
    await page.getByTestId('select-world-world-demo').click();
    await expect(page.getByTestId('save-sync-view')).toContainText('79');

    // Verify quick world switcher inside the Hamburger menu also lists both worlds
    await page.getByTestId('hamburger-menu-trigger').click();
    await expect(page.getByTestId('menu-world-switcher')).toBeVisible();
    await expect(page.getByTestId('menu-switch-world-world-demo')).toBeVisible();
    await page.keyboard.press('Escape');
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
      // Inline mobile queue banner stays cleanly above the fold (no bottom floating overlay!)
      const queueBarBox = await page.getByTestId('mobile-queue-trigger').boundingBox();
      expect(queueBarBox).not.toBeNull();
      expect(queueBarBox!.y + queueBarBox!.height).toBeLessThan(420);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(150);
      const lastCardBox = await page.locator('[data-testid^="worker-card-slot-"]').last().boundingBox();
      const navBox = await mobileNav.boundingBox();
      expect(lastCardBox).not.toBeNull();
      expect(navBox).not.toBeNull();
      expect(lastCardBox!.y + lastCardBox!.height).toBeLessThanOrEqual(navBox!.y + 2);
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

  test('7. Truly Empty Custom Base, Base-Wide Traits, Eigen Food Productie & Honest Empty State (Desktop + Mobile)', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await bootDemoSave(page);

    // 1. Open Beheren -> "Base Template toevoegen" -> click "Lege / Custom Base" -> BaseSettingsModal opens automatically with 0 roles
    await openBaseManageAction(page, 'open-add-base-modal');
    await expect(page.getByTestId('add-base-modal')).toBeVisible();
    await page.getByTestId('template-option-custom').click();

    const settingsModal = page.getByTestId('base-settings-modal');
    await expect(settingsModal).toBeVisible();
    await expect(settingsModal.getByTestId('settings-empty-roles')).toBeVisible();
    await expect(settingsModal.locator('[data-testid^="settings-role-row-"]')).toHaveCount(0);

    // Verify sticky footer slot counter + "Klaar" button are completely inside viewport (critical on 390x844 mobile)
    const footerSlotCounter = settingsModal.getByTestId('settings-footer-slot-counter');
    await expect(footerSlotCounter).toBeVisible();
    await expect(footerSlotCounter).toContainText('0 / 15 slots');
    const doneBtn = settingsModal.getByTestId('base-settings-done-btn');
    await expect(doneBtn).toBeVisible();
    const doneBox = await doneBtn.boundingBox();
    const vpHeight = page.viewportSize()!.height;
    expect(doneBox).not.toBeNull();
    expect(doneBox!.y + doneBox!.height).toBeLessThanOrEqual(vpHeight);
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:custom-modal-empty`);

    // P1-2: 16 custom trait chips start compactly collapsed behind 1-line disclosure toggle
    const customTraitsToggle = settingsModal.getByTestId('toggle-custom-base-traits');
    await expect(customTraitsToggle).toBeVisible();
    await expect(customTraitsToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(settingsModal.getByTestId('custom-base-traits-grid')).toHaveCount(0);

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-5a-custom-base-modal-empty.png`,
      fullPage: false,
    });

    // 2. Select "Lage SAN / Chill" preset, verify custom trait disclosure toggle opens & persists custom combos,
    //    then click "Eigen food productie" (idempotent!) + "+ Cooling" and watch live footer slot counter update
    await settingsModal.getByTestId('trait-preset-chill_san').click();
    await expect(settingsModal.getByTestId('trait-preset-chill_san')).toHaveAttribute('aria-pressed', 'true');
    await expect(customTraitsToggle).toContainText('(4/4)');

    // Expand custom traits grid and uncheck Diet Lover to create a 3/4 custom non-preset combo
    await customTraitsToggle.click();
    await expect(customTraitsToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(settingsModal.getByTestId('custom-base-traits-grid')).toBeVisible();
    await settingsModal.getByTestId('base-trait-chip-PAL_FullStomach_Down_2').click();
    await expect(customTraitsToggle).toContainText('(3/4)');
    await expect(customTraitsToggle).toContainText('Eigen');

    const foodModuleBtn = settingsModal.getByTestId('module-btn-self_food');
    await foodModuleBtn.click();
    await expect(foodModuleBtn).toContainText('Actief');
    await expect(settingsModal.locator('[data-testid^="settings-role-row-"]')).toHaveCount(4);
    await expect(footerSlotCounter).toContainText('4 / 15 slots');

    // Clicking a second time must be idempotent (still 4 roles, zero duplicates)
    await foodModuleBtn.click();
    await expect(settingsModal.locator('[data-testid^="settings-role-row-"]')).toHaveCount(4);

    // Add 1 Cooling slot via 1-click role chip -> 5 roles total, zero Mining
    await settingsModal.getByTestId('quick-role-btn-cooling').click();
    await expect(settingsModal.locator('[data-testid^="settings-role-row-"]')).toHaveCount(5);
    await expect(settingsModal.getByTestId('settings-role-row-mining')).toHaveCount(0);
    await expect(footerSlotCounter).toContainText('5 / 15 slots');

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-5b-custom-base-configured.png`,
      fullPage: false,
    });

    await doneBtn.click();
    await expect(settingsModal).toHaveCount(0);

    // 3. Verify Base Command shows 5 configured slots and no Mining
    await expect(page.getByTestId('base-command-view')).toContainText('Alle rollen (5)');
    await expect(page.getByTestId('empty-base-state')).toHaveCount(0);

    // 4. Reopen Base & Traits -> custom non-preset combo auto-expands the custom traits grid!
    //    Then test "Rollen leegmaken" -> verify honest empty-base state (badge "Leeg", chosen traits visible, 0px overflow)
    await openBaseManageAction(page, 'open-base-settings');
    await expect(settingsModal).toBeVisible();
    await expect(settingsModal.getByTestId('toggle-custom-base-traits')).toHaveAttribute('aria-expanded', 'true');
    await expect(settingsModal.getByTestId('custom-base-traits-grid')).toBeVisible();
    await settingsModal.getByTestId('clear-base-roles-btn').click();
    await expect(settingsModal.getByTestId('settings-empty-roles')).toBeVisible();
    await expect(footerSlotCounter).toContainText('0 / 15 slots');
    await settingsModal.getByTestId('base-settings-done-btn').click();

    const emptyState = page.getByTestId('empty-base-state');
    await expect(emptyState).toBeVisible();
    await expect(emptyState).toContainText('Workaholic');
    await expect(page.getByTestId('base-priority-strip')).toContainText('Leeg');
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:empty-base-view`);

    if (isMobile) {
      // Scrolling to bottom on mobile keeps empty-state CTA buttons clear of the bottom nav bar
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(120);
      const ranchBtnBox = await page.getByTestId('empty-base-add-ranch-btn').boundingBox();
      const navBox = await page.getByTestId('mobile-bottom-nav').boundingBox();
      expect(ranchBtnBox).not.toBeNull();
      expect(navBox).not.toBeNull();
      expect(ranchBtnBox!.y + ranchBtnBox!.height).toBeLessThanOrEqual(navBox!.y + 2);
      await page.evaluate(() => window.scrollTo(0, 0));
    } else {
      // P2-6: right-hand Live Action Queue empty button renders cleanly without duplicate solid amber CTA
      await expect(page.getByTestId('queue-empty-configure-btn')).toBeVisible();
    }

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-5c-empty-base-view.png`,
      fullPage: false,
    });

    // 5. 1-click "+ Eigen food productie" right from empty-base onboarding card restores 4 food slots
    await page.getByTestId('empty-base-add-food-btn').click();
    await expect(emptyState).toHaveCount(0);
    await expect(page.getByTestId('base-command-view')).toContainText('Alle rollen (4)');

    // 6. Verify mobile queue trigger never overflows on empty/populated state
    if (isMobile) {
      await assertNoHorizontalOverflow(page, 'mobile:custom-food-active');
    }

    expect(consoleErrors).toEqual([]);
  });

  test('8. Active-First WorkerSlotCard — Current Pal on top, Vervang door with reason, Pin current & Swap flip (Desktop + Mobile)', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await bootDemoSave(page);
    await assertAllImagesLoaded(page);

    // Mining Outpost is selected by default in Demo Save and has pending replace swaps
    const firstReplaceCard = page
      .locator('[data-testid^="worker-card-slot-"]')
      .filter({ has: page.getByTestId('swap-replace-panel') })
      .first();
    await expect(firstReplaceCard).toBeVisible();

    const replacePanel = firstReplaceCard.getByTestId('swap-replace-panel');
    await expect(replacePanel).toContainText('Vervang door');
    // P2-5: uniform status label on save-linked active worker cards (no inconsistent 'Nu actief')
    await expect(firstReplaceCard).toContainText('Actief op base');
    await expect(page.getByTestId('base-command-view')).not.toContainText('Nu actief');
    // Must not show conflicting Easy Upgrade CTA while a replace swap is pending
    await expect(firstReplaceCard.locator('[data-testid^="upgrade-btn-"]')).toHaveCount(0);
    // P2-3: daytime-only worker (Anubis) shows dedicated right-aligned 'Overdag' indicator without duplicate '· Alleen overdag' metric suffix
    const daytimeCard = page
      .locator('[data-testid^="worker-card-slot-"]')
      .filter({ has: page.getByTestId('uptime-indicator-daytime') })
      .first();
    await expect(daytimeCard).toBeVisible();
    await expect(daytimeCard).toContainText('Overdag');
    await expect(daytimeCard).not.toContainText('· Alleen overdag');
    // State 3 (deploy_empty): SAN Aura empty slot shows honest "Leeg base-slot" + "Plaats" panel and zero Pin button
    const deployEmptyCard = page
      .locator('[data-testid^="worker-card-slot-"]')
      .filter({ has: page.getByTestId('swap-deploy-panel') })
      .first();
    await expect(deployEmptyCard).toContainText('Leeg base-slot');
    await expect(deployEmptyCard.getByTestId('swap-deploy-panel')).toContainText('Plaats');
    await expect(deployEmptyCard.locator('[data-testid^="pin-pal-"]')).toHaveCount(0);
    // Cross-base replacement coord ('Main Production Base · S.12') lives cleanly in Live Action Queue (no duplicate block on worker card!)
    if (!isMobile) {
      await expect(page.getByTestId('live-action-queue')).toContainText('Main Production Base · S.12');
    }
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:active-first-dark`);

    // Scroll first replace card nicely into view for clean visual inspection screenshots
    await firstReplaceCard.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-6a-active-first-cards-dark.png`,
      fullPage: false,
    });

    // On Desktop, also capture Light Mode screenshot of Active-First swap cards for UX contrast verification
    if (!isMobile) {
      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-light').click();
      await page.keyboard.press('Escape');
      await firstReplaceCard.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/desktop-6b-active-first-cards-light.png`,
        fullPage: false,
      });
      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-dark').click();
      await page.keyboard.press('Escape');
    }

    // P1-1: Clicking Pin (Lock) on a replace card has clear Dutch aria-label, keeps current Pal and dismisses swap!
    const pinBtn = firstReplaceCard.locator('[data-testid^="pin-pal-"]');
    await expect(pinBtn).toHaveAttribute('aria-label', /Houd .+ vast op dit slot \(niet vervangen\)/);
    const pinnedTestId = await pinBtn.getAttribute('data-testid');
    await pinBtn.click();
    const pinnedBtnLocator = page.getByTestId(pinnedTestId!);
    await expect(pinnedBtnLocator).toHaveAttribute('aria-pressed', 'true');
    const pinnedCard = page
      .locator('[data-testid^="worker-card-slot-"]')
      .filter({ has: pinnedBtnLocator });
    await expect(pinnedCard.getByTestId('swap-replace-panel')).toHaveCount(0);

    // Unpin restores the swap cleanly
    await pinnedBtnLocator.click();
    await expect(pinnedBtnLocator).toHaveAttribute('aria-pressed', 'false');

    // Applying a swap in Live Action Queue flips the card to "Swap uitgevoerd ✓"
    if (isMobile) {
      await page.getByTestId('mobile-queue-trigger').click();
    }
    const queueRoot = isMobile ? page.getByTestId('mobile-queue-drawer') : page.getByTestId('live-action-queue');
    const firstSwapCard = queueRoot.locator('[data-testid^="swap-card-"]').first();
    await expect(firstSwapCard).toBeVisible();
    await firstSwapCard.click();
    await queueRoot.getByTestId('apply-selected-swaps').click();
    if (isMobile) {
      await page.keyboard.press('Escape');
    }

    await expect(page.getByTestId('base-command-view')).toContainText(/Swap uitgevoerd ✓|Geplaatst ✓/);
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:active-first-after-apply`);
    expect(consoleErrors).toEqual([]);
  });

  test('9. Quota-Free Active Base Workers (Vrij beheer) & Partial-Quota Remaining Pals (Desktop + Mobile)', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await bootDemoSave(page);

    // Clear all fixed roles on the save-linked Mining Outpost -> must show ALL active base Pals under Vrij beheer!
    await openBaseManageAction(page, 'open-base-settings');
    const settingsModal = page.getByTestId('base-settings-modal');
    await expect(settingsModal).toBeVisible();
    await settingsModal.getByTestId('clear-base-roles-btn').click();
    await settingsModal.getByTestId('base-settings-done-btn').click();
    await expect(settingsModal).toHaveCount(0);

    // Must NOT show empty-base-state; MUST show free-manage-banner + free-workers-section with active Pals
    await expect(page.getByTestId('empty-base-state')).toHaveCount(0);
    await expect(page.getByTestId('free-manage-banner')).toBeVisible();
    const freeSection = page.getByTestId('free-workers-section');
    await expect(freeSection).toBeVisible();
    const initialFreeCards = freeSection.locator('[data-testid^="free-worker-card-"]');
    const freeCount = await initialFreeCards.count();
    expect(freeCount).toBeGreaterThanOrEqual(8);

    // Base Priority Card shows "Vrij · N actief" badge (never "Leeg") & no OS lock emoji in subtitle
    await expect(page.getByTestId('base-priority-strip')).toContainText(`Vrij · ${freeCount} actief`);
    await expect(freeSection).not.toContainText('🔒');

    if (!isMobile) {
      await expect(page.getByTestId('queue-free-manage-state')).toBeVisible();
      await expect(page.getByTestId('queue-free-manage-state')).toContainText(`Vrij beheer actief (${freeCount} Pals)`);
    } else {
      const mobileBar = page.getByTestId('mobile-queue-trigger');
      await expect(mobileBar).toContainText(`Vrij · ${freeCount} actief`);
      // P1-1: verify mobile floating bar text fits with 0px truncation/ellipsis!
      const barClipped = await page.getByTestId('mobile-free-bar-label').evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      expect(barClipped, 'Mobile free-manage bar label truncated/clipped on 390px').toBe(false);
    }

    // P1-2 / P2-3: verify visible 24/7 / Overdag indicators stay right-aligned on FreeWorkerCards on BOTH Desktop & Mobile
    const uptimeMisaligned = await freeSection.evaluate((sec) => {
      const cards = Array.from(sec.querySelectorAll('[data-testid^="free-worker-card-"]'));
      const bad: string[] = [];
      for (const card of cards) {
        const candidates = Array.from(
          card.querySelectorAll('[data-testid="uptime-indicator-247"], [data-testid="uptime-indicator-daytime"]'),
        );
        const visibleInd = candidates.find((el) => el.getBoundingClientRect().width > 0);
        if (!visibleInd) continue;
        const cRect = card.getBoundingClientRect();
        const iRect = visibleInd.getBoundingClientRect();
        // Visible indicator must stay cleanly right-aligned within 28px of card right edge
        if (cRect.right - iRect.right > 28) {
          bad.push(`${card.getAttribute('data-testid')}: gap=${Math.round(cRect.right - iRect.right)}px`);
        }
      }
      return bad;
    });
    expect(uptimeMisaligned, 'FreeWorkerCard uptime indicator wrapped left').toEqual([]);

    await assertAllImagesLoaded(page);
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:free-manage-view`);

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-7a-free-base-active-workers.png`,
      fullPage: false,
    });

    // Lock-protect first free Pal -> stays visible with "Blijft hier" & aria-pressed="true"
    const firstProtectBtn = initialFreeCards.first().locator('[data-testid^="protect-free-pal-"]');
    await firstProtectBtn.click();
    await expect(firstProtectBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(initialFreeCards.first()).toContainText('Blijft hier');
    expect(await freeSection.locator('[data-testid^="free-worker-card-"]').count()).toBe(freeCount);

    // Add partial quota (+ Eigen food productie = 4 slots) -> remaining active Pals stay visible under "Vrij actief"
    await page.getByTestId('free-banner-add-food-btn').click();
    await expect(page.getByTestId('free-manage-banner')).toHaveCount(0);
    await expect(page.getByTestId('role-filter-free')).toBeVisible();
    await expect(page.getByTestId('free-workers-section')).toContainText('Overige actieve Pals · Zonder vast quota');
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:partial-quota-view`);

    // Filter to only "Vrij actief" and capture screenshot
    await page.getByTestId('role-filter-free').click();
    await page.getByTestId('free-workers-section').scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-7b-partial-quota-free-workers.png`,
      fullPage: false,
    });

    expect(consoleErrors).toEqual([]);
  });

  test('10. Clickable Per-Pal Skill Requirements in Vrij Beheer -> Targeted VERVANG DOOR Swaps, Multi-Skill AND & Live Queue (Desktop + Mobile)', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await bootDemoSave(page);

    // Clear roles on Mining Outpost -> Vrij beheer with 14 active Pals
    await openBaseManageAction(page, 'open-base-settings');
    const settingsModal = page.getByTestId('base-settings-modal');
    await expect(settingsModal).toBeVisible();
    await settingsModal.getByTestId('clear-base-roles-btn').click();
    await settingsModal.getByTestId('base-settings-done-btn').click();
    await expect(settingsModal).toHaveCount(0);

    // Pick Tombat's FreeWorkerCard (has Mining + Gathering + Transporting)
    const tombatCardInitial = page
      .locator('[data-testid^="free-worker-card-"]')
      .filter({ hasText: 'Tombat' })
      .first();
    await expect(tombatCardInitial).toBeVisible();
    const tombatCardTestId = await tombatCardInitial.getAttribute('data-testid');
    const tombatCard = page.getByTestId(tombatCardTestId!);
    await tombatCard.scrollIntoViewIfNeeded();

    // 1. Click "Mining" skill chip -> marks Mining required & triggers targeted VERVANG DOOR swap + Live Action Queue
    const miningChip = tombatCard.locator('[data-testid$="-mining"]');
    await expect(miningChip).toHaveAttribute('aria-pressed', 'false');
    await miningChip.click();
    await expect(miningChip).toHaveAttribute('aria-pressed', 'true');

    const swapPanel = tombatCard.getByTestId('free-swap-replace-panel');
    await expect(swapPanel).toBeVisible();
    await expect(swapPanel).toContainText('Vervang door');
    await expect(swapPanel).toContainText('Astegon');
    await expect(tombatCard.locator('[data-testid^="free-upgrade-btn-"]')).toHaveCount(0);

    // Priority strip & queue reflect the targeted free swap
    await expect(page.getByTestId('base-priority-strip')).toContainText('Vrij · 1 swap');
    if (isMobile) {
      await expect(page.getByTestId('mobile-free-bar-label')).toContainText('Vrij · 1 Swap Ready');
    } else {
      await expect(page.getByTestId('live-action-queue')).toContainText('Gerichte swaps');
      await expect(page.getByTestId('live-action-queue').locator('[data-testid^="swap-card-"]')).toHaveCount(1);
    }

    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:free-req-swap`);

    // P1-2: × Wis button has visible bordered button silhouette & comfortable touch target (>=36px on mobile)
    const tombatClearBtn = tombatCard.locator('[data-testid^="clear-req-"]');
    await expect(tombatClearBtn).toBeVisible();
    await expect(tombatClearBtn).toContainText('Wis');
    const clearBox = await tombatClearBtn.boundingBox();
    expect(clearBox).not.toBeNull();
    if (isMobile) {
      expect(clearBox!.height).toBeGreaterThanOrEqual(35);
      // P2-3: on 390px mobile, skill chips get full card width so Mining & Gathering sit side-by-side on row 1!
      const mBox = await miningChip.boundingBox();
      const gBox = await tombatCard.locator('[data-testid$="-gathering"]').boundingBox();
      expect(mBox).not.toBeNull();
      expect(gBox).not.toBeNull();
      expect(Math.abs(mBox!.y - gBox!.y)).toBeLessThan(6);
    }

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-8a-free-skill-req-swap.png`,
      fullPage: false,
    });

    // P2-4: Light Mode WCAG AA (>=4.5:1) contrast verification + screenshot on Desktop
    if (!isMobile) {
      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-light').click();
      await page.keyboard.press('Escape');
      await tombatCard.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/desktop-8b-free-skill-req-swap-light.png`,
        fullPage: false,
      });

      const lightContrasts = await page.evaluate((cardTid) => {
        function parseRgba(str: string): [number, number, number, number] {
          const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
          if (!m) return [255, 255, 255, 1];
          return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
        }
        function composite(fg: [number, number, number, number], bg: [number, number, number]): [number, number, number] {
          const a = fg[3];
          return [
            Math.round(fg[0] * a + bg[0] * (1 - a)),
            Math.round(fg[1] * a + bg[1] * (1 - a)),
            Math.round(fg[2] * a + bg[2] * (1 - a)),
          ];
        }
        function effectiveBg(el: Element): [number, number, number] {
          const layers: Array<[number, number, number, number]> = [];
          let cur: Element | null = el;
          while (cur) {
            const bg = parseRgba(getComputedStyle(cur).backgroundColor);
            if (bg[3] > 0) layers.push(bg);
            if (bg[3] >= 0.999) break;
            cur = cur.parentElement;
          }
          let rgb: [number, number, number] = [255, 255, 255];
          for (let i = layers.length - 1; i >= 0; i--) {
            rgb = composite(layers[i]!, rgb);
          }
          return rgb;
        }
        function lum(rgb: [number, number, number]): number {
          return [0.2126, 0.7152, 0.0722].reduce((s, w, i) => {
            const v = rgb[i]! / 255;
            return s + w * (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
          }, 0);
        }
        function ratio(el: Element | null): number {
          if (!el) return 0;
          const fgRaw = parseRgba(getComputedStyle(el).color);
          const bg = effectiveBg(el);
          const fg = composite(fgRaw, bg);
          const l1 = lum(fg);
          const l2 = lum(bg);
          return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
        }
        const card = document.querySelector(`[data-testid="${cardTid}"]`);
        const selectedChip = card?.querySelector('[data-testid$="-mining"]') ?? null;
        const clearBtn = card?.querySelector('[data-testid^="clear-req-"]') ?? null;
        const claimedPill = document.querySelector('[data-testid="claimed-by-base-pill"]');
        return {
          selectedChip: ratio(selectedChip),
          clearBtn: ratio(clearBtn),
          claimedPill: ratio(claimedPill),
        };
      }, tombatCardTestId!);

      expect(lightContrasts.selectedChip, 'Selected ✓ chip Light contrast < 4.5:1').toBeGreaterThanOrEqual(4.5);
      expect(lightContrasts.clearBtn, '× Wis button Light contrast < 4.5:1').toBeGreaterThanOrEqual(4.5);
      expect(lightContrasts.claimedPill, 'Gevraagd op pill Light contrast < 4.5:1').toBeGreaterThanOrEqual(4.5);

      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-dark').click();
      await page.keyboard.press('Escape');
    }

    // 2. Click a 2nd skill ("Gathering") -> strict multi-skill AND drops Astegon (no Gathering!)
    const gatheringChip = tombatCard.locator('[data-testid$="-gathering"]');
    await gatheringChip.click();
    await expect(gatheringChip).toHaveAttribute('aria-pressed', 'true');
    await expect(tombatCard.getByTestId('free-swap-replace-panel')).not.toContainText('Astegon');

    // Unclick Gathering -> Astegon Mining swap returns; click Lock ("Blijft hier") -> dismisses swap
    await gatheringChip.click();
    await expect(tombatCard.getByTestId('free-swap-replace-panel')).toContainText('Astegon');
    const protectBtn = tombatCard.locator('[data-testid^="protect-free-pal-"]');
    await protectBtn.click();
    await expect(tombatCard.getByTestId('free-swap-replace-panel')).toHaveCount(0);
    await expect(tombatCard).toContainText('Blijft hier');

    // Unlock -> swap returns -> apply via Live Action Queue -> flips card to "Swap uitgevoerd ✓"
    await protectBtn.click();
    await expect(tombatCard.getByTestId('free-swap-replace-panel')).toBeVisible();
    if (isMobile) {
      await page.getByTestId('mobile-queue-trigger').click();
    }
    const queueRoot = isMobile ? page.getByTestId('mobile-queue-drawer') : page.getByTestId('live-action-queue');
    await queueRoot.locator('[data-testid^="swap-card-"]').first().click();
    await queueRoot.getByTestId('apply-selected-swaps').click();
    if (isMobile) {
      await page.keyboard.press('Escape');
    }
    await expect(tombatCard).toContainText('Swap uitgevoerd ✓');

    // 3. Test "Wis" on another free worker clears selected requirements cleanly
    const blazamutCard = page
      .locator('[data-testid^="free-worker-card-"]')
      .filter({ hasText: 'Blazamut' })
      .first();
    await blazamutCard.locator('[data-testid$="-kindling"]').click();
    const clearBtn = blazamutCard.locator('[data-testid^="clear-req-"]');
    await expect(clearBtn).toBeVisible();
    await clearBtn.click();
    await expect(clearBtn).toHaveCount(0);

    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:free-req-after-apply`);
    expect(consoleErrors).toEqual([]);
  });

  test('11. Easy Upgrade Haalbaar Nu Reachability (Surgery OFF) & Visible Work Suitabilities + Passives (Desktop + Mobile)', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await bootDemoSave(page);

    // Navigate to Easy Upgrade Lab
    await navigateTo(page, 'upgrade_lab', isMobile);
    const labView = page.getByTestId('easy-upgrade-lab-view');
    await expect(labView).toBeVisible();

    // Switch to "Haalbaar Nu" + "Betere soort" + "Pal Surgery Table: UIT"
    await selectUpgradeGoalProfile(page, 'achievable');
    await page.getByTestId('upgrade-mode-better').click();
    await expect(page.getByTestId('upgrade-mode-better')).toHaveAttribute('aria-selected', 'true');
    await setGlobalSurgery(page, false);

    // Filter summary button shows active profile + base cleanly without duplicate "Surgery UIT"
    const mobileFiltersBtn = page.getByTestId('mobile-lab-filters-toggle');
    await expect(mobileFiltersBtn).toBeVisible();
    await expect(mobileFiltersBtn).toContainText('Alle bases (');
    await expect(mobileFiltersBtn).not.toContainText('Surgery UIT');

    // Left-hand ROI list MUST show 100% executable routes only (ZERO Trait ontbreekt / Geen fokroute!)
    const roiList = page.getByTestId('upgrade-roi-list');
    await expect(roiList).toBeVisible();
    const rows = roiList.locator('[data-testid^="upgrade-row-"]');
    const rowCount = await rows.count();
    expect(rowCount).toBeGreaterThan(0);

    await expect(roiList).not.toContainText('Trait ontbreekt');
    await expect(roiList).not.toContainText('Geen fokroute');
    // Every visible card in Haalbaar Nu with Surgery OFF must be a real 1-Step or 2-Step Breed route
    for (let i = 0; i < Math.min(rowCount, 6); i++) {
      await expect(rows.nth(i)).toContainText(/1-Step Breed|2-Step Breed/);
    }

    // At least one species-upgrade row shows visible Work Suitability jump (e.g. "Mining Lv X → Lv Y")
    const jumpCardBadge = roiList.getByTestId('card-suitability-jump').first();
    await expect(jumpCardBadge).toBeVisible();
    await expect(jumpCardBadge).toContainText(/Lv \d+ → Lv \d+/);

    await assertAllImagesLoaded(page);
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:easy-upgrade-haalbaar-list`);

    // Select a row with a clear Work Suitability jump so Inspector shows the Lv X -> Lv Y badge
    const rowWithJump = rows.filter({ has: page.getByTestId('card-suitability-jump') }).first();
    if (isMobile) {
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/mobile-9a-easy-upgrade-list.png`,
        fullPage: false,
      });
      await rowWithJump.click();
    } else {
      await rowWithJump.click();
    }

    const inspector = isMobile
      ? page.getByTestId('mobile-upgrade-inspector')
      : page.getByTestId('easy-upgrade-inspector');
    await expect(inspector).toBeVisible();

    // Both HUIDIGE WORKER and DOEL BUILD display Werkskills AND Passives (never false "24/7 Ready" or Surgery Finish copy when Surgery OFF)
    const curSuit = inspector.getByTestId('inspector-current-suitabilities');
    const tgtSuit = inspector.getByTestId('inspector-target-suitabilities');
    await expect(curSuit).toBeVisible();
    await expect(curSuit).toContainText('Werkskills');
    await expect(curSuit).toContainText(/Lv \d+/);
    await expect(tgtSuit).toBeVisible();
    await expect(tgtSuit).toContainText('Werkskills');
    await expect(tgtSuit).toContainText(/Lv \d+ → Lv \d+/);

    await expect(inspector.getByTestId('inspector-current-worker')).toContainText('Passives');
    await expect(inspector.getByTestId('inspector-target-build')).toContainText('Doel Passives');
    await expect(inspector.getByTestId('inspector-target-build')).not.toContainText('24/7 Ready');
    await expect(inspector).not.toContainText('schoon voor Surgery Finish');
    await expect(inspector).not.toContainText('Pal Reverser');

    // P0 Data-Honesty E2E Assert: every passive in DOEL PASSIVES & "Zoek nakomeling met:" MUST exist on the shown parents
    // (never claim "Vampiric" when parents only carry "Nocturnal"!)
    const traitProvenance = await inspector.evaluate((root) => {
      const normalize = (t: string) => t.replace(/^[◆▲▼•\s]+/, '').trim();
      const parentPills = Array.from(
        root.querySelectorAll('[data-testid="breeding-parent-card"] span'),
      )
        .map((el) => normalize(el.textContent ?? ''))
        .filter(Boolean);
      const goalEl = root.querySelector('[data-testid="breeding-step-goal-1"]');
      const goalPills = goalEl
        ? Array.from(goalEl.querySelectorAll('span'))
            .map((el) => normalize(el.textContent ?? ''))
            .filter((t) => t && !t.startsWith('Zoek nakomeling'))
        : [];
      const targetPassivesEl = root.querySelector('[data-testid="inspector-target-passives"]');
      const targetText = targetPassivesEl?.textContent ?? '';
      const parentText = Array.from(root.querySelectorAll('[data-testid="breeding-parent-card"]'))
        .map((el) => el.textContent ?? '')
        .join(' ');
      return {
        parentHasVampiric: parentText.includes('Vampiric'),
        targetHasVampiric: targetText.includes('Vampiric'),
        goalHasVampiric: (goalEl?.textContent ?? '').includes('Vampiric'),
        missingGoalTraits: goalPills.filter(
          (g) => !g.includes('(') && !parentPills.some((p) => p === g),
        ),
      };
    });
    if (!traitProvenance.parentHasVampiric) {
      expect(traitProvenance.targetHasVampiric, 'DOEL PASSIVES falsely claimed Vampiric without Vampiric parent').toBe(false);
      expect(traitProvenance.goalHasVampiric, 'Step 1 goal falsely claimed Vampiric without Vampiric parent').toBe(false);
    }
    expect(traitProvenance.missingGoalTraits, 'Step 1 target traits missing from parents').toEqual([]);

    // P1 Mobile Above-the-Fold Assert: compact mobile Inspector header keeps Step 1 visible inside 844px viewport
    if (isMobile) {
      const step1Box = await inspector.getByTestId('breeding-step-1').boundingBox();
      expect(step1Box).not.toBeNull();
      expect(step1Box!.y, 'Step 1 pushed below mobile 844px fold').toBeLessThan(760);
    }

    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:easy-upgrade-inspector-dark`);

    if (isMobile) {
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/mobile-9b-easy-upgrade-inspector.png`,
        fullPage: false,
      });
      await page.getByTestId('close-mobile-inspector').click();
      await expect(inspector).toHaveCount(0);
    } else {
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/desktop-9a-easy-upgrade-haalbaar-dark.png`,
        fullPage: false,
      });

      // Verify Light Mode visual clarity & WCAG AA (>= 4.5:1) contrast on suitability jump badge
      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-light').click();
      await page.keyboard.press('Escape');
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/desktop-9b-easy-upgrade-haalbaar-light.png`,
        fullPage: false,
      });

      const jumpContrast = await page.evaluate(() => {
        function parseRgba(str: string): [number, number, number, number] {
          const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
          if (!m) return [255, 255, 255, 1];
          return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
        }
        function composite(fg: [number, number, number, number], bg: [number, number, number]): [number, number, number] {
          const a = fg[3];
          return [
            Math.round(fg[0] * a + bg[0] * (1 - a)),
            Math.round(fg[1] * a + bg[1] * (1 - a)),
            Math.round(fg[2] * a + bg[2] * (1 - a)),
          ];
        }
        function effectiveBg(el: Element): [number, number, number] {
          const layers: Array<[number, number, number, number]> = [];
          let cur: Element | null = el;
          while (cur) {
            const bg = parseRgba(getComputedStyle(cur).backgroundColor);
            if (bg[3] > 0) layers.push(bg);
            if (bg[3] >= 0.999) break;
            cur = cur.parentElement;
          }
          let rgb: [number, number, number] = [255, 255, 255];
          for (let i = layers.length - 1; i >= 0; i--) {
            rgb = composite(layers[i]!, rgb);
          }
          return rgb;
        }
        function lum(rgb: [number, number, number]): number {
          return [0.2126, 0.7152, 0.0722].reduce((s, w, i) => {
            const v = rgb[i]! / 255;
            return s + w * (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
          }, 0);
        }
        function ratio(el: Element | null): number {
          if (!el) return 0;
          const fgRaw = parseRgba(getComputedStyle(el).color);
          const bg = effectiveBg(el);
          const fg = composite(fgRaw, bg);
          const l1 = lum(fg);
          const l2 = lum(bg);
          return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
        }
        const jumpEl = document.querySelector('[data-testid^="target-suit-jump-"]');
        const cardJump = document.querySelector('[data-testid="card-suitability-jump"]');
        return { inspectorJump: ratio(jumpEl), cardJump: ratio(cardJump) };
      });
      expect(jumpContrast.inspectorJump, 'Inspector suitability jump Light contrast < 4.5:1').toBeGreaterThanOrEqual(4.5);
      expect(jumpContrast.cardJump, 'List card suitability jump Light contrast < 4.5:1').toBeGreaterThanOrEqual(4.5);

      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-dark').click();
      await page.keyboard.press('Escape');
    }

    // Switch cleanly to Endgame BiS and verify zero overflow / zero console errors
    await selectUpgradeGoalProfile(page, 'endgame');
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:easy-upgrade-endgame`);
    expect(consoleErrors).toEqual([]);
  });

  test('12. Comfortable Catch Zones Modal, Presets & Direct Catch / Catch+Breed Upgrade Routes (Desktop + Mobile)', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await bootDemoSave(page);
    await navigateTo(page, 'upgrade_lab', isMobile);
    await expect(page.getByTestId('easy-upgrade-lab-view')).toBeVisible();

    await selectUpgradeGoalProfile(page, 'achievable');
    await page.getByTestId('upgrade-mode-better').click();

    // 1. Open Catch Zones selector modal (starts opt-in at 0 zones)
    const openBtn = page.getByTestId('open-catch-zones-btn');
    await expect(openBtn).toBeVisible();
    await expect(openBtn).toHaveAttribute('aria-pressed', 'false');
    await openBtn.click();

    const modal = page.getByTestId('catch-zone-modal');
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId('catch-zone-summary')).toContainText('0 zones actief');

    // Sticky "Klaar" button must sit cleanly inside viewport (critical on 390x844 mobile)
    const doneBtn = modal.getByTestId('catch-zones-done-btn');
    await expect(doneBtn).toBeVisible();
    const doneBox = await doneBtn.boundingBox();
    expect(doneBox).not.toBeNull();
    expect(doneBox!.y + doneBox!.height).toBeLessThanOrEqual(page.viewportSize()!.height + 2);

    // 2. Click "Tot Lv 35" preset -> live counter updates, zone cards activate, AND visual highlight flips INSTANTLY (P0!)
    await modal.getByTestId('zone-preset-up_to_35').click();
    await expect(modal.getByTestId('zone-preset-up_to_35')).toHaveAttribute('aria-pressed', 'true');
    await expect(modal.getByTestId('zone-preset-none')).toHaveAttribute('aria-pressed', 'false');
    await expect(modal.getByTestId('catch-zone-summary')).toContainText('vangbare soorten');
    await expect(modal.getByTestId('catch-zone-card-windswept_hills')).toHaveAttribute('aria-pressed', 'true');

    // P0 computed-style assert: active preset MUST immediately have Paldium highlight while "Geen" has neutral surface bg (no transition ghost!)
    const presetVisuals = await modal.evaluate((m) => {
      const noneBtn = m.querySelector('[data-testid="zone-preset-none"]') as HTMLElement | null;
      const lv35Btn = m.querySelector('[data-testid="zone-preset-up_to_35"]') as HTMLElement | null;
      const allBtn = m.querySelector('[data-testid="zone-preset-all"]') as HTMLElement | null;
      const noneRect = noneBtn?.getBoundingClientRect();
      const allRect = allBtn?.getBoundingClientRect();
      return {
        noneBg: noneBtn ? getComputedStyle(noneBtn).backgroundColor : '',
        lv35Bg: lv35Btn ? getComputedStyle(lv35Btn).backgroundColor : '',
        noneBorder: noneBtn ? getComputedStyle(noneBtn).borderColor : '',
        lv35Border: lv35Btn ? getComputedStyle(lv35Btn).borderColor : '',
        singleRowDiffY: noneRect && allRect ? Math.abs(noneRect.y - allRect.y) : 99,
      };
    });
    expect(presetVisuals.lv35Bg, 'Tot Lv 35 preset should not stay neutral surface bg').not.toBe(presetVisuals.noneBg);
    expect(presetVisuals.lv35Border, 'Tot Lv 35 border should immediately show Paldium highlight').not.toBe(presetVisuals.noneBorder);
    // P2: all 5 presets fit on 1 clean horizontal row on both Desktop and 390px Mobile
    expect(presetVisuals.singleRowDiffY, 'Preset bar wrapped onto 2 rows').toBeLessThan(6);

    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:catch-zone-modal`);

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${testInfo.project.name}-10a-catch-zone-modal.png`,
      fullPage: false,
    });

    // 3. Click "Alle zones" preset -> close modal -> Vangzones (15) badge active
    await modal.getByTestId('zone-preset-all').click();
    await doneBtn.click();
    await expect(modal).toHaveCount(0);
    await expect(openBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(openBtn).toContainText('Vangzones (15)');

    // 4. Verify Direct Vangen or Vang 1 Ouder + Breed route appears in ROI list and Inspector
    const roiList = page.getByTestId('upgrade-roi-list');
    const catchRow = roiList
      .locator('[data-testid^="upgrade-row-"]')
      .filter({ hasText: /Direct Vangen|Vang 1/ })
      .first();
    await expect(catchRow).toBeVisible();
    await catchRow.click();

    const inspector = isMobile
      ? page.getByTestId('mobile-upgrade-inspector')
      : page.getByTestId('easy-upgrade-inspector');
    await expect(inspector).toBeVisible();

    const hasDirectCallout = (await inspector.getByTestId('direct-catch-callout').count()) > 0;
    const hasWildParent = (await inspector.getByTestId('wild-catch-parent-card').count()) > 0;
    expect(hasDirectCallout || hasWildParent, 'Inspector must show Direct Catch callout or Wild Catch parent card').toBe(true);
    // P1: Wild Catch parent card ALWAYS shows explicit Vang ♀ / Vang ♂ when owned parent gender is known (even with Surgery ON!)
    if (hasWildParent) {
      await expect(inspector.getByTestId('wild-catch-needed-gender')).toBeVisible();
      await expect(inspector.getByTestId('wild-catch-needed-gender')).toContainText(/Vang [♂♀]/);
    }

    await assertAllImagesLoaded(page);
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:catch-route-dark`);

    if (isMobile) {
      // P1: Mobile compact header keeps full slot label unclipped AND Step 1 visible above the 844px fold
      const locEl = inspector.getByTestId('mobile-inspector-location');
      await expect(locEl).toBeVisible();
      const locClipped = await locEl.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      expect(locClipped, 'Mobile inspector slot label was truncated').toBe(false);
      if (hasWildParent) {
        const step1Box = await inspector.getByTestId('breeding-step-1').boundingBox();
        expect(step1Box).not.toBeNull();
        expect(step1Box!.y, 'Mobile inspector Step 1 pushed below 844px fold').toBeLessThan(760);
      }

      await page.screenshot({
        path: `${SCREENSHOT_DIR}/mobile-10b-catch-route-inspector.png`,
        fullPage: false,
      });
      await page.getByTestId('close-mobile-inspector').click();
    } else {
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/desktop-10b-catch-route-dark.png`,
        fullPage: false,
      });

      // Light Mode screenshots + WCAG AA contrast check on catch badges, Vang ♀/♂ & CatchZoneSelectorModal!
      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-light').click();
      await page.keyboard.press('Escape');
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/desktop-10c-catch-route-light.png`,
        fullPage: false,
      });

      const paldiumContrast = await page.evaluate(() => {
        function parseRgba(str: string): [number, number, number, number] {
          const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
          if (!m) return [255, 255, 255, 1];
          return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
        }
        function composite(fg: [number, number, number, number], bg: [number, number, number]): [number, number, number] {
          const a = fg[3];
          return [
            Math.round(fg[0] * a + bg[0] * (1 - a)),
            Math.round(fg[1] * a + bg[1] * (1 - a)),
            Math.round(fg[2] * a + bg[2] * (1 - a)),
          ];
        }
        function effectiveBg(el: Element): [number, number, number] {
          const layers: Array<[number, number, number, number]> = [];
          let cur: Element | null = el;
          while (cur) {
            const bg = parseRgba(getComputedStyle(cur).backgroundColor);
            if (bg[3] > 0) layers.push(bg);
            if (bg[3] >= 0.999) break;
            cur = cur.parentElement;
          }
          let rgb: [number, number, number] = [255, 255, 255];
          for (let i = layers.length - 1; i >= 0; i--) {
            rgb = composite(layers[i]!, rgb);
          }
          return rgb;
        }
        function lum(rgb: [number, number, number]): number {
          return [0.2126, 0.7152, 0.0722].reduce((s, w, i) => {
            const v = rgb[i]! / 255;
            return s + w * (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
          }, 0);
        }
        function ratio(el: Element | null): number {
          if (!el) return 0;
          const fgRaw = parseRgba(getComputedStyle(el).color);
          const bg = effectiveBg(el);
          const fg = composite(fgRaw, bg);
          const l1 = lum(fg);
          const l2 = lum(bg);
          return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
        }
        return {
          zonesBtn: ratio(document.querySelector('[data-testid="open-catch-zones-btn"]')),
          catchBadge: ratio(document.querySelector('[data-testid="route-badge-catch"]')),
          genderBadge: ratio(document.querySelector('[data-testid="wild-catch-needed-gender"]')),
        };
      });
      expect(paldiumContrast.zonesBtn, 'Vangzones active button Light contrast < 4.5:1').toBeGreaterThanOrEqual(4.5);
      expect(paldiumContrast.catchBadge, 'Catch route Paldium badge Light contrast < 4.5:1').toBeGreaterThanOrEqual(4.5);
      if (hasWildParent) {
        expect(paldiumContrast.genderBadge, 'Vang ♀/♂ Light contrast < 4.5:1').toBeGreaterThanOrEqual(4.5);
      }

      // Open CatchZoneSelectorModal in Light Mode & verify active preset contrast + capture screenshot
      await openBtn.click();
      await expect(page.getByTestId('catch-zone-modal')).toBeVisible();
      await page.getByTestId('zone-preset-up_to_35').click();
      const modalLightContrast = await page.evaluate(() => {
        function parseRgba(str: string): [number, number, number, number] {
          const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
          if (!m) return [255, 255, 255, 1];
          return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
        }
        function composite(fg: [number, number, number, number], bg: [number, number, number]): [number, number, number] {
          const a = fg[3];
          return [
            Math.round(fg[0] * a + bg[0] * (1 - a)),
            Math.round(fg[1] * a + bg[1] * (1 - a)),
            Math.round(fg[2] * a + bg[2] * (1 - a)),
          ];
        }
        function effectiveBg(el: Element): [number, number, number] {
          const layers: Array<[number, number, number, number]> = [];
          let cur: Element | null = el;
          while (cur) {
            const bg = parseRgba(getComputedStyle(cur).backgroundColor);
            if (bg[3] > 0) layers.push(bg);
            if (bg[3] >= 0.999) break;
            cur = cur.parentElement;
          }
          let rgb: [number, number, number] = [255, 255, 255];
          for (let i = layers.length - 1; i >= 0; i--) {
            rgb = composite(layers[i]!, rgb);
          }
          return rgb;
        }
        function lum(rgb: [number, number, number]): number {
          return [0.2126, 0.7152, 0.0722].reduce((s, w, i) => {
            const v = rgb[i]! / 255;
            return s + w * (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
          }, 0);
        }
        function ratio(el: Element | null): number {
          if (!el) return 0;
          const fgRaw = parseRgba(getComputedStyle(el).color);
          const bg = effectiveBg(el);
          const fg = composite(fgRaw, bg);
          const l1 = lum(fg);
          const l2 = lum(bg);
          return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
        }
        return {
          activePreset: ratio(document.querySelector('[data-testid="zone-preset-up_to_35"]')),
          newCount: ratio(document.querySelector('[data-testid="catch-zone-card-windswept_hills"] .font-semibold.text-\\[var\\(--sem-optimal\\)\\]')),
        };
      });
      expect(modalLightContrast.activePreset, 'Active preset Light contrast < 4.5:1').toBeGreaterThanOrEqual(4.5);
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/desktop-10d-catch-zone-modal-light.png`,
        fullPage: false,
      });
      await page.getByTestId('catch-zones-done-btn').click();

      await page.getByTestId('hamburger-menu-trigger').click();
      await page.getByTestId('theme-option-dark').click();
      await page.keyboard.press('Escape');
    }

    // 5. Reset back to 0 zones cleanly
    await openBtn.click();
    await page.getByTestId('zone-preset-none').click();
    await page.getByTestId('catch-zones-done-btn').click();
    await expect(openBtn).toHaveAttribute('aria-pressed', 'false');
    expect(consoleErrors).toEqual([]);
  });

  test('13. Zelf Instellen (Why is this Pal here?), "Blijft hier" Direct Upgrades & Ranch Upgrade CTA (Desktop + Mobile + WCAG)', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const shotBucket = isMobile ? 'mobile' : 'desktop';
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await bootDemoSave(page);

    // 1. Convert ALL template bases to "Zelf instellen" (Vrij beheer) via Beheren ▾
    await openBaseManageAction(page, 'convert-all-bases-free');
    await expect(page.getByTestId('free-manage-banner')).toBeVisible();
    await expect(page.getByTestId('free-configured-progress')).toContainText('Ingesteld: 0/');
    await expect(page.getByTestId('filter-missing-reason')).toBeVisible();

    // 2. Verify Easy Upgrade does NOT fabricate speculative breed upgrades when 0 reasons are chosen
    await navigateTo(page, 'upgrade_lab', isMobile);
    await expect(page.getByTestId('upgrade-empty-state')).toBeVisible();
    await expect(page.getByTestId('upgrade-empty-state')).toContainText('Geef eerst per Pal aan waarom hij in je base staat');
    await page.getByTestId('empty-go-base-command').click();
    await expect(page.getByTestId('base-command-view')).toBeVisible();

    // 3. Switch to Farm, Breed & Ranch base (contains Mozzarina, Chikipi, Beegarde)
    const farmCard = page.locator('[data-testid^="base-card-"]').filter({ hasText: 'Farm, Breed & Ranch' }).first();
    await farmCard.click();
    await expect(page.getByTestId('free-manage-banner')).toBeVisible();

    // Verify Ranch-drop labels appear directly on farming chips & Breeding chip is available
    const mozzCard = page.locator('[data-testid^="free-worker-card-"]').filter({ hasText: 'Mozzarina' }).first();
    await expect(mozzCard).toBeVisible();
    await expect(mozzCard).toContainText('Waarom staat deze Pal hier?');
    await expect(mozzCard.locator('[data-testid$="-farming"]')).toContainText('Ranch · Milk');
    await expect(mozzCard.locator('[data-testid$="-breeding_pen"]')).toContainText('Breeding');

    const beeCard = page.locator('[data-testid^="free-worker-card-"]').filter({ hasText: 'Beegarde' }).first();
    await expect(beeCard).toBeVisible();
    await expect(beeCard.locator('[data-testid$="-farming"]')).toContainText('Ranch · Honey');

    // 4. Mark Beegarde as "Blijft hier" -> MUST stay visible AND surface direct same-species Palbox upgrade ("Betere kopie Beegarde")!
    await beeCard.locator('[data-testid^="protect-free-pal-"]').click();
    await expect(beeCard).toContainText('Blijft hier');
    await expect(page.getByTestId('free-configured-progress')).toContainText('Ingesteld: 1/');
    await expect(beeCard.getByTestId('free-swap-replace-panel')).toContainText('Betere kopie');
    await expect(beeCard.getByTestId('free-swap-replace-panel')).toContainText('Beegarde');

    // Mark Mozzarina as "Blijft hier" + explicit Ranch · Milk -> no stronger Palbox copy, so shows "Directe upgrade" CTA!
    await mozzCard.locator('[data-testid^="protect-free-pal-"]').click();
    await mozzCard.locator('[data-testid$="-farming"]').click();
    await expect(mozzCard.locator('[data-testid$="-farming"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(mozzCard.locator('[data-testid^="free-upgrade-btn-"]')).toContainText('Directe upgrade');
    await expect(page.getByTestId('free-configured-progress')).toContainText('Ingesteld: 2/');

    // Verify "Zonder reden" filter hides the 2 configured Pals and shows only unconfigured ones
    const totalFreeCards = await page.locator('[data-testid^="free-worker-card-"]').count();
    await page.getByTestId('filter-missing-reason').click();
    await expect(page.getByTestId('filter-missing-reason')).toHaveAttribute('aria-pressed', 'true');
    const filteredCount = await page.locator('[data-testid^="free-worker-card-"]').count();
    expect(filteredCount).toBe(totalFreeCards - 2);
    // Turn filter back off so Beegarde & Mozzarina are visible for screenshot & WCAG audit
    await page.getByTestId('filter-missing-reason').click();

    // Check Live Action Queue -> Swaps shows "Blijft hier · Betere kopie" badge AND Upgrades shows Beegarde ("Ranch (Honey)")
    if (isMobile) {
      await page.getByTestId('mobile-queue-trigger').click();
    }
    const queueRoot = isMobile ? page.getByTestId('mobile-queue-drawer') : page.getByTestId('live-action-queue');
    await expect(queueRoot.getByTestId('swap-same-species-badge')).toBeVisible();
    await queueRoot.getByTestId('queue-tab-upgrades').click();
    await expect(queueRoot).toContainText('Beegarde');
    await expect(queueRoot).toContainText('Ranch (Honey)');
    if (isMobile) {
      await page.keyboard.press('Escape');
    }

    await assertAllImagesLoaded(page);
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:custom-base-stay-upgrades`);

    // Axe WCAG 2.1 AA check on Zelf instellen + Blijft hier view
    const axeFree = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const seriousFree = axeFree.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    expect(seriousFree, `WCAG violations on Zelf instellen view: ${JSON.stringify(seriousFree, null, 2)}`).toEqual([]);

    await page.screenshot({
      path: `e2e/screenshots/${shotBucket}/16-custom-base-stay-upgrades.png`,
      fullPage: false,
    });

    // 5. Verify BaseSettingsModal shows Base-modus & Optionele Templates switcher cleanly
    await openBaseManageAction(page, 'open-base-settings');
    const settingsModal = page.getByTestId('base-settings-modal');
    await expect(settingsModal.getByTestId('base-mode-section')).toBeVisible();
    await expect(settingsModal.getByTestId('base-mode-custom')).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({
      path: `e2e/screenshots/${shotBucket}/17-base-mode-settings-modal.png`,
      fullPage: false,
    });
    await settingsModal.getByTestId('base-settings-done-btn').click();

    // 6. Verify Ranch & Inkomen active Pal "Upgrade" button opens Easy Upgrade directly on Huidige soort
    await page.getByTestId('base-subtab-ranch').click();
    await expect(page.getByTestId('ranch-income-view')).toBeVisible();
    const firstRanchUpgradeBtn = page.locator('[data-testid^="ranch-active-upgrade-"]').first();
    await expect(firstRanchUpgradeBtn).toBeVisible();
    await firstRanchUpgradeBtn.click();
    await expect(page.getByTestId('easy-upgrade-lab-view')).toBeVisible();
    await expect(page.getByTestId('upgrade-mode-same')).toHaveAttribute('aria-selected', 'true');
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:ranch-to-easy-upgrade`);

    expect(consoleErrors).toEqual([]);
  });

  test('14. Excluded Nickname Prefixes (EXP), Optional Breeding Toggle, Auto-Suggestions & Trait Vault Filter (Desktop + Mobile + WCAG)', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const shotBucket = isMobile ? 'mobile' : 'desktop';
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await bootDemoSave(page);

    // Import a lightweight .palcomp.json with 3 EXP-prefixed expedition Pals so auto-detection & exclusion run on real UI data
    await navigateTo(page, 'save_sync', isMobile);
    const expPortable = {
      format: 'palforge-snapshot',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      snapshot: {
        version: 1,
        sourceType: 'json_import',
        fileName: 'exp-test.palcomp.json',
        worldName: 'Expedition Test',
        importedAt: new Date().toISOString(),
        isDedicatedServer: false,
        players: [{ playerUid: 'p1', playerName: 'Tester', palCount: 4 }],
        guilds: [],
        bases: [
          {
            baseId: 'b-exp',
            name: 'Base 1',
            workerInstanceIds: ['w-base-1'],
            detectedBreedingPens: 0,
            baseCampLevel: 15,
          },
        ],
        pals: [
          {
            instanceId: 'w-base-1',
            speciesId: 'DrillGame',
            gender: 'Male',
            level: 30,
            isAlpha: false,
            isLucky: false,
            condenseRank: 0,
            workSpeedSoulRank: 0,
            passives: [],
            appliedBooks: {},
            ownerPlayerUid: 'p1',
            location: { type: 'base', baseId: 'b-exp', baseName: 'Base 1', slot: 1, label: 'Base 1 · S.01' },
          },
          {
            instanceId: 'exp-1',
            speciesId: 'BlackMetalDragon',
            nickname: 'EXP Astegon',
            gender: 'Male',
            level: 55,
            isAlpha: true,
            isLucky: false,
            condenseRank: 4,
            workSpeedSoulRank: 10,
            passives: ['CraftSpeed_up3', 'CraftSpeed_up2'],
            appliedBooks: {},
            ownerPlayerUid: 'p1',
            location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
          },
          {
            instanceId: 'exp-2',
            speciesId: 'ThunderDragonMan',
            nickname: '[EXP] Orserk',
            gender: 'Female',
            level: 55,
            isAlpha: false,
            isLucky: false,
            condenseRank: 4,
            workSpeedSoulRank: 0,
            passives: ['CraftSpeed_up2'],
            appliedBooks: {},
            ownerPlayerUid: 'p1',
            location: { type: 'palbox', page: 1, slot: 2, label: 'P.1 · S.02' },
          },
          {
            instanceId: 'exp-3',
            speciesId: 'Anubis',
            nickname: 'EXP03',
            gender: 'Male',
            level: 50,
            isAlpha: false,
            isLucky: false,
            condenseRank: 3,
            workSpeedSoulRank: 0,
            passives: [],
            appliedBooks: {},
            ownerPlayerUid: 'p1',
            location: { type: 'palbox', page: 1, slot: 3, label: 'P.1 · S.03' },
          },
        ],
        warnings: [],
      },
      config: {},
    };

    await page.getByTestId('save-file-input').setInputFiles({
      name: 'exp-test.palcomp.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(expPortable), 'utf-8'),
    });
    await expect(page.getByTestId('sync-prefix-suggest-exp')).toBeVisible();

    // 1. Open Wereldregels popover -> expand compact Naam-prefixes uitsluiten -> click 1-click "+ EXP (3)"
    await page.getByTestId('world-rules-trigger').click();
    const rulesPopover = page.getByTestId('world-rules-popover');
    await expect(rulesPopover).toBeVisible();
    await rulesPopover.getByTestId('rules-prefix-toggle').click();
    await expect(rulesPopover.getByTestId('rules-prefix-suggest-exp')).toContainText('EXP');
    await expect(rulesPopover.getByTestId('rules-prefix-suggest-exp')).toContainText('(3)');
    // Breeding toggle is hidden while 0 prefixes are active (progressive disclosure!)
    await expect(rulesPopover.getByTestId('rules-prefix-breeding-toggle')).toHaveCount(0);

    await rulesPopover.getByTestId('rules-prefix-suggest-exp').click();
    await expect(rulesPopover.getByTestId('rules-prefix-chip-exp')).toBeVisible();
    await expect(rulesPopover.getByTestId('rules-prefix-count')).toContainText('3 Pals');
    await expect(rulesPopover.getByTestId('rules-prefix-breeding-toggle')).toBeVisible();
    await rulesPopover.getByTestId('rules-prefix-breeding-toggle').check();

    // WCAG 2.1 AA + overflow check + fresh screenshot of Wereldregels popover with EXP active
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:rules-excluded-prefixes`);
    const axeRules = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(axeRules.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);

    await page.screenshot({
      path: `e2e/screenshots/${shotBucket}/18-rules-excluded-prefixes.png`,
      fullPage: false,
    });
    await page.keyboard.press('Escape');

    // 2. Base Command -> Digtoise requires Mining -> EXP Astegon MUST NOT be recommended as swap!
    await navigateTo(page, 'bases', isMobile);
    const digCard = page.locator('[data-testid^="free-worker-card-"]').filter({ hasText: 'Digtoise' }).first();
    await expect(digCard).toBeVisible();
    await digCard.locator('[data-testid$="-mining"]').click();
    await expect(digCard.getByTestId('free-swap-replace-panel')).toHaveCount(0);

    // 3. Trait Vault -> conditional "Uitgesloten (3)" pill appears & drawer shows prefix status
    await navigateTo(page, 'palbox', isMobile);
    const excludedPill = page.getByTestId('vault-filter-excluded');
    await expect(excludedPill).toBeVisible();
    await expect(excludedPill).toContainText('Uitgesloten (3)');
    await excludedPill.click();
    await expect(page.getByTestId('pal-excluded-badge-exp-1')).toContainText('EXP');
    await page.getByTestId('pal-excluded-badge-exp-1').click();
    await expect(page.getByTestId('pal-detail-drawer')).toBeVisible();
    await expect(page.getByTestId('drawer-excluded-prefix-badge')).toContainText('Uitgesloten (EXP · ook Breeding)');
    await assertNoHorizontalOverflow(page, `${testInfo.project.name}:vault-excluded-filter`);
    await page.keyboard.press('Escape');

    // 4. Removing EXP prefix restores EXP Astegon as Mining swap cleanly
    await page.getByTestId('world-rules-trigger').click();
    await page.getByTestId('rules-prefix-chip-exp').click();
    await expect(page.getByTestId('rules-prefix-chip-exp')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await navigateTo(page, 'bases', isMobile);
    await expect(digCard.getByTestId('free-swap-replace-panel')).toContainText('Astegon');

    expect(consoleErrors).toEqual([]);
  });
});
