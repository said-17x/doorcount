import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { WORDS } from '../docs/words.js';

const num = async (page, id) => Number(await page.locator(id).textContent());
const day = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

let outside;
let errors;
test.beforeEach(async ({ page }) => {
  outside = [];
  errors = [];
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4180\/|blob:|data:)/.test(r.url())) outside.push(r.url()); });
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => {
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test('the drawn door counts by itself, and says it is a drawing', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#mode')).toHaveText(WORDS.en.pretend);
  await expect.poll(async () => (await num(page, '#in')) + (await num(page, '#out')), { timeout: 20000 }).toBeGreaterThan(1);
  expect(await page.evaluate(() => localStorage.getItem('doorcount'))).toBeNull();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the browser refuses to send anything to another address', async ({ page }) => {
  await page.goto('/');
  const blocked = await page.evaluate(() => new Promise((done) => {
    document.addEventListener('securitypolicyviolation', (e) => done(e.effectiveDirective));
    fetch('https://example.com/').catch(() => {});
    setTimeout(() => done('nothing was blocked'), 3000);
  }));
  expect(blocked).toBe('connect-src');
  outside = [];
});

test('the camera starts, counts, and still works without internet', async ({ page, context }) => {
  test.slow();
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // from here on the page's files come through the saved copy
  await page.click('#camera');
  await expect(page.locator('#mode')).toHaveText(WORDS.en.counting, { timeout: 45000 });
  await expect(page.locator('#hours li')).not.toHaveCount(0);
  await page.check('#hide');
  await expect(page.locator('#video')).toBeHidden();
  await page.click('#stop');
  await expect(page.locator('#mode')).toHaveText(WORDS.en.pretend);
  expect(await page.evaluate(() => document.getElementById('video').srcObject)).toBeNull();

  await context.setOffline(true);
  await page.reload();
  await page.click('#camera');
  await expect(page.locator('#mode')).toHaveText(WORDS.en.counting, { timeout: 45000 });
});

test('a blocked camera is explained, and the page carries on', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
  });
  await page.goto('/');
  await page.click('#camera');
  await expect(page.locator('#mode')).toHaveText(WORDS.en.denied);
  await expect(page.locator('#camera')).toBeVisible();
});

test('a file that is not a video is explained', async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#picker', { name: 'notes.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a video') });
  await expect(page.locator('#mode')).toHaveText(WORDS.en.badFile, { timeout: 45000 });
});

test('the line moves by mouse and by keyboard, and is remembered', async ({ page }) => {
  await page.goto('/');
  const stage = await page.locator('#stage').boundingBox();
  const grip = await page.locator('#gripA').boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(stage.x + stage.width * 0.25, stage.y + stage.height * 0.5, { steps: 5 });
  await page.mouse.up();
  await page.focus('#gripB');
  await page.keyboard.press('ArrowRight');
  await page.click('#flip');
  const line = JSON.parse(await page.evaluate(() => localStorage.getItem('doorcount-line')));
  expect(line.a.x).toBeCloseTo(0.25, 1);
  expect(line.a.y).toBeCloseTo(0.5, 1);
  expect(line.b.x).toBeCloseTo(0.52, 2);
  expect(line.flip).toBe(true);
  await page.reload();
  expect(await page.locator('#gripB').evaluate((el) => el.style.left)).toBe('52%');
});

test('saved days are shown, saved as a spreadsheet, and cleared only on a second tap', async ({ page }) => {
  const hours = (n) => Array.from({ length: 24 }, (_, h) => (h === 9 ? n : 0));
  await page.addInitScript(([key, value]) => { if (!localStorage.getItem('doorcount')) localStorage.setItem('doorcount', JSON.stringify({ [key]: value })); }, [day(), { in: hours(12), out: hours(5) }]);
  await page.goto('/');
  await expect(page.getByRole('listitem', { name: '9:00, 12 came in' })).toBeVisible();
  await expect(page.locator('#week li').first()).toContainText('12');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#csv')]);
  expect(await readFile(await file.path(), 'utf8')).toBe(`date,hour,in,out\r\n${day()},09:00,12,5\r\n`);
  await page.click('#clear');
  await expect(page.locator('#clear')).toHaveText(WORDS.en.clearSure);
  await expect(page.locator('#week li').first()).toContainText('12');
  await page.click('#clear');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('doorcount'))).toBe('{}');
});

test('Portuguese is complete and remembered', async ({ page }) => {
  expect(Object.keys(WORDS.pt)).toEqual(Object.keys(WORDS.en));
  await page.goto('/');
  await page.click('[data-lang="pt"]');
  await page.reload();
  await expect(page.locator('h1')).toHaveText(WORDS.pt.title);
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt');
});
