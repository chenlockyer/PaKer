/**
 * Optional headless UI check for Card Siege.
 *
 *   npm run dev:web            # in one terminal
 *   npm i -D playwright && npx playwright install chromium
 *   npm run test:battle:ui
 *
 * It drives the real app: menu → setup → blueprint quick-place inside the own
 * zone → both build phases → settle check → first turn, and writes screenshots
 * to docs/screenshots.
 */

import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.PAKER_SHOTS ?? path.join(ROOT, 'docs', 'screenshots');
const APP = process.env.PAKER_URL ?? 'http://127.0.0.1:5173/';

const log = (...args) => console.log('[battle-ui]', ...args);

const main = async () => {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
    ],
  });
  try {
    await drive(browser);
  } finally {
    await browser.close();
  }
};

const drive = async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });

  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  // The 3D shell loads lazily; wait for the menu button instead of network idle.
  await page.getByRole('button', { name: /纸牌攻城/ }).waitFor({ state: 'visible', timeout: 45000 });
  await page.waitForTimeout(800);

  await page.getByRole('button', { name: /纸牌攻城/ }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, 'battle-setup.png') });
  await page.locator('.battle-setup-grid input').first().fill('3');
  await page.getByRole('button', { name: '开始对战' }).click();
  await page.waitForTimeout(2000);

  const phaseName = async () => (await page.locator('.battle-phase-name').innerText()).replace(/\s+/g, ' ').trim();
  const clock = async () => (await page.locator('.battle-clock strong').innerText()).trim();
  const verdictText = async () => {
    if (!(await page.locator('.battle-verdict').count())) return 'none';
    return (await page.locator('.battle-verdict').first().innerText()).replace(/\s+/g, ' ').trim();
  };
  const budgetText = async index =>
    (await page.locator('.battle-budget div').nth(index).innerText()).replace(/\s+/g, ' ').trim();
  const collapseText = async index =>
    (await page.locator('.battle-core').nth(index).innerText()).replace(/\s+/g, ' ').trim();

  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  const clickAt = async (fx, fy) => {
    await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy);
    await page.waitForTimeout(260);
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
    await page.waitForTimeout(500);
  };
  const parkMouse = async () => {
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.waitForTimeout(300);
  };

  // Exercise both the quick shelf and the existing studio.
  const quickPlaceBlueprint = async (cardIndex, spots, useShelf = false) => {
    if (useShelf) {
      await page.getByRole('button', { name: '蓝图建筑' }).click();
      const tile = page.locator('.blueprint-shelf button').nth(cardIndex);
      assert.ok(await tile.evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'thumbnail and label fit');
      await tile.click();
      await page.locator('.siege-guide').waitFor();
      assert.equal(await page.locator('.blueprint-tabs').count(), 0);
      await page.keyboard.press('Escape');
      await page.locator('.preset-scroll .preset-diagram').first().waitFor();
      await page.getByRole('button', { name: '蓝图建筑' }).click();
      await tile.click();
      await page.mouse.move(720, 504);
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(SHOTS, 'battle-blueprint-preview.png') });
    } else {
      await page.getByRole('button', { name: '蓝图', exact: true }).click();
      await page.waitForTimeout(600);
      await page.locator('.blueprint-tabs button').nth(1).click();
      await page.waitForTimeout(400);
      const cards = page.locator('.blueprint-library article');
      log('blueprints in the studio:', await cards.count());
      await cards.nth(cardIndex).getByRole('button', { name: '一键放置' }).click();
    }
    await page.waitForTimeout(700);
    const original = await budgetText(0);
    for (const [fx, fy] of spots) {
      await clickAt(fx, fy);
      if ((await budgetText(0)) !== original) return [fx, fy];
    }
    return null;
  };

  log('phase after start:', await phaseName(), '| clock', await clock());

  // 1. The neutral band refuses placements and says why.
  assert.equal(await clock(), '∞');
  assert.equal(await page.locator('.preset-drawer .preset-diagram').count() > 0, true);
  assert.equal(await page.locator('.tool-dock button').count(), 5);
  assert.ok(await page.locator('[data-tutorial-target="tool:PUSH"]').isDisabled());
  await page.locator('.placement-mode button').last().click();
  await page.locator('.precision-panel').waitFor();
  await page.locator('.placement-mode button').first().click();
  await page.locator('.preset-scroll').waitFor();
  await page.getByRole('button', { name: '全局' }).click();
  await page.waitForTimeout(1000);
  await clickAt(0.5, 0.5);
  log('verdict inside the neutral band:', await verdictText());

  // 2. Frame the own zone, then drop a saved blueprint inside it.
  await page.getByRole('button', { name: '己方' }).click();
  await page.waitForTimeout(900);
  const before = await budgetText(0);
  const spot = await quickPlaceBlueprint(1, [[0.5, 0.56], [0.46, 0.58], [0.54, 0.54]], true);
  log('blueprint placed at', spot, '| structure budget', before, '→', await budgetText(0));
  await page.waitForTimeout(1200);
  log('blue collapse:', await collapseText(0));
  await parkMouse();
  await page.screenshot({ path: path.join(SHOTS, 'battle-build.png') });

  const finish = page.getByRole('button', { name: '完成建造' });
  assert.ok(await finish.isEnabled(), 'blue has enough standing cards');
  await page.getByRole('button', { name: '撤销' }).click();
  assert.ok(await finish.isDisabled(), 'undo removes standing cards');
  await page.keyboard.press('Control+y');
  await page.waitForTimeout(500);
  assert.ok(await finish.isEnabled(), 'redo restores standing cards');

  // 3. Hand the build to red and place the same blueprint there.
  await page.getByRole('button', { name: '完成建造' }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: '红方准备好了' }).click();
  assert.ok(await page.getByRole('button', { name: '撤销' }).isDisabled(), 'red cannot undo blue');
  await page.keyboard.press('Control+z');
  assert.match(await phaseName(), /红方/);
  await page.getByRole('button', { name: '己方' }).click();
  await page.waitForTimeout(900);
  const redSpot = await quickPlaceBlueprint(1, [[0.5, 0.56], [0.46, 0.58], [0.54, 0.54]]);
  log('red blueprint placed at', redSpot, '| structure budget', await budgetText(0));
  await page.waitForTimeout(1000);
  log('red collapse:', await collapseText(1));

  // 4. Finish building and run the settle check.
  await page.getByRole('button', { name: '完成建造' }).click();
  await page.locator('.battle-phase-name.phase-settle').waitFor();
  const blueReady = page.getByRole('button', { name: '蓝方准备好了' });
  await blueReady.waitFor();
  await page.screenshot({ path: path.join(SHOTS, 'battle-handoff.png') });
  await page.waitForTimeout(3500);
  await blueReady.click();
  assert.match(await phaseName(), /检查战场/);
  await page.getByRole('button', { name: '跳过' }).waitFor();
  assert.equal(await page.getByRole('button', { name: '蓝图' }).count(), 0);
  log('blue collapse:', await collapseText(0), '|| red:', await collapseText(1));
  await parkMouse();
  await page.screenshot({ path: path.join(SHOTS, 'battle-turn.png') });

  assert.match(await page.locator('.battle-role-row .is-active').innerText(), /装填弹药/);
  await clickAt(0.69, 0.6);
  await page.getByRole('button', { name: '进入发射' }).click();
  await page.locator('.phase-fire').first().waitFor();
  assert.equal(await page.locator('.launch-preset-selector button').count(), 3);
  assert.ok(await page.locator('[data-tutorial-target="tool:PLACE"]').isDisabled());
  await page.waitForTimeout(1400);
  await page.screenshot({ path: path.join(SHOTS, 'battle-aim.png') });
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.645);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();
  await page.locator('.battle-phase-name.phase-resolve').waitFor();
  await page.getByRole('button', { name: '红方准备好了' }).click();
  assert.match(await phaseName(), /红方/);

  // Pass as red, then reinforce as blue. The previous shot must not trigger aim mode.
  await page.getByRole('button', { name: '跳过' }).click();
  await blueReady.click();
  await page.getByRole('button', { name: /储备牌.*加固/ }).click();
  await clickAt(0.31, 0.6);
  await page.locator('.battle-phase-name.phase-resolve').waitFor();
  assert.equal(await page.locator('.launch-preset-selector').count(), 0);
  await page.getByRole('button', { name: '红方准备好了' }).click();

  // 5. Resign to capture the result panel.
  page.on('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: '认输' }).click();
  await page.waitForTimeout(900);
  log('result:', (await page.locator('.result-card h2').innerText()).replace(/\s+/g, ' ').trim());
  await page.screenshot({ path: path.join(SHOTS, 'battle-result.png') });

  log('errors:', errors.length ? errors : 'none');
  if (errors.length) process.exitCode = 1;
};

main().catch(error => {
  console.error('[battle-ui] failed:', error);
  console.error('[battle-ui] install playwright with: npm i -D playwright && npx playwright install chromium');
  process.exitCode = 1;
});
