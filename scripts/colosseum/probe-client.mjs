/**
 * How many cards can the PaKer client actually render on this machine?
 *
 *   npm run dev:web                                # in another terminal
 *   node scripts/colosseum/probe-client.mjs        # GPU (default)
 *   PROBE_SOFTWARE=1 node scripts/colosseum/probe-client.mjs   # SwiftShader
 *
 * Seeds a throw-away browser profile with a save containing N cards laid flat in
 * a sparse grid — a pose that is guaranteed stable, so the measurement isolates
 * rendering plus the cost the app pays per card. Loads it through the real 读档
 * UI and samples `requestAnimationFrame` deltas while the camera orbits.
 *
 * This answers "how big can the colosseum be", not "does the colosseum stand".
 */

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const APP = process.env.PAKER_URL ?? 'http://127.0.0.1:5173/';
const LIBRARY_KEY = 'paker_build_save_library_v2';
const COUNTS = (process.env.PROBE_COUNTS ?? '500,1000,2000,3000,4000')
  .split(',')
  .map(value => Number(value.trim()))
  .filter(Boolean);
const SETTLE_MS = Number(process.env.PROBE_SETTLE_MS ?? 2500);
const SAMPLE_MS = Number(process.env.PROBE_SAMPLE_MS ?? 5000);
const SOFTWARE = process.env.PROBE_SOFTWARE === '1';

const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** Flat cards on a 1.9 m grid so nothing touches and every body sleeps. */
const gridSave = count => {
  const columns = Math.ceil(Math.sqrt(count));
  const centre = (index, axis) => (axis === 0 ? index % columns : Math.floor(index / columns));
  const offset = value => Number((value * 1.9).toFixed(4));
  const cards = Array.from({ length: count }, (_, index) => {
    const suit = SUITS[index % 4];
    return {
      id: `probe_${String(index + 1).padStart(5, '0')}`,
      position: [
        offset(centre(index, 0) - (columns - 1) / 2),
        0.01,
        offset(centre(index, 1) - (columns - 1) / 2),
      ],
      rotation: [0, 0, 0],
      suit,
      rank: RANKS[index % 13],
      color: suit === 'hearts' || suit === 'diamonds' ? 'red' : 'black',
      locked: false,
    };
  });
  return {
    schemaVersion: 2,
    kind: 'paker-build',
    id: `probe-capacity-${count}`,
    name: `容量测试 ${count}`,
    source: 'manual',
    savedAt: new Date().toISOString(),
    cardSize: 'BRIDGE',
    currentPresetId: 'flat_landscape',
    isFreezeMode: false,
    cards,
  };
};

const main = async () => {
  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    console.error('[probe] playwright is not installed');
    process.exitCode = 1;
    return;
  }

  const args = [
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--ignore-gpu-blocklist',
    '--enable-gpu-rasterization',
  ];
  if (SOFTWARE) {
    args.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader');
  } else {
    args.push('--use-gl=angle', '--use-angle=d3d11');
  }

  const browser = await chromium.launch({ headless: true, args });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    page.setDefaultTimeout(30000);
    await page.goto(APP, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /自由搭建/ }).waitFor({ state: 'visible', timeout: 60000 });

    const renderer = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
    });
    console.log(`renderer: ${renderer}\n`);

    console.log('  cards   fps(median)   fps(p05)   frame(ms)');
    for (const count of COUNTS) {
      const save = gridSave(count);
      await page.evaluate(([key, value]) => {
        localStorage.setItem(key, JSON.stringify([value]));
        localStorage.removeItem(`${key}_backup`);
      }, [LIBRARY_KEY, save]);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /自由搭建/ }).click();
      await page.waitForTimeout(1200);
      await page.getByRole('button', { name: '读档', exact: true }).click();
      await page.waitForTimeout(400);
      const row = page.locator('.save-library-item').filter({ hasText: save.name }).first();
      await row.waitFor({ state: 'visible' });
      await row.getByRole('button', { name: '读取', exact: true }).click();
      await page.waitForTimeout(SETTLE_MS);

      const box = await page.locator('canvas').first().boundingBox();
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      await page.mouse.move(cx, cy);

      const sampling = page.evaluate(async ms => {
        const frames = [];
        let last = performance.now();
        const started = performance.now();
        await new Promise(done => {
          const tick = () => {
            const now = performance.now();
            frames.push(now - last);
            last = now;
            if (now - started < ms) requestAnimationFrame(tick);
            else done();
          };
          requestAnimationFrame(tick);
        });
        const sorted = frames.slice(1).sort((a, b) => a - b);
        const at = q => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;
        return { frames: sorted.length + 1, median: at(0.5), p05: at(0.05) };
      }, SAMPLE_MS);

      // Orbit slowly for the whole sample window: the camera moves, so nothing
      // can be saved by a static view, but the bodies stay asleep.
      await page.mouse.down({ button: 'right' });
      const spinner = (async () => {
        for (let step = 0; step < 60; step += 1) {
          await page.mouse.move(cx + Math.sin(step / 5) * 70, cy, { steps: 2 });
          await page.waitForTimeout(90);
        }
      })();
      await spinner;
      await page.mouse.up({ button: 'right' });

      const result = await sampling;
      const fps = ms => (ms > 0 ? 1000 / ms : 0);
      console.log(
        `  ${String(count).padStart(5)}   ${fps(result.median).toFixed(1).padStart(10)}   ` +
        `${fps(result.p05).toFixed(1).padStart(7)}   ${result.median.toFixed(1).padStart(8)}`,
      );
    }
  } finally {
    await browser.close();
  }
};

main().catch(error => {
  console.error('[probe] failed:', error);
  process.exitCode = 1;
});