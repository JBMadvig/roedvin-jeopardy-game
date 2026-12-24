import { chromium, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
const browser = await chromium.launch({ channel: 'chrome' });
const origin = process.env.QUIZ_URL || 'http://localhost:8787';
const email = 'quiz-' + randomUUID() + '@example.com';
const password = randomUUID();
const errors = [];
async function open(path, mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1320, height: 840 },
    locale: 'en-GB',
  });
  page.setDefaultTimeout(4500);
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) console.log(r.status(), new URL(r.url()).pathname);
  });
  await page.goto(origin + path);
  return page;
}
const click = (p, text) => p.getByText(text, { exact: true }).first().click();
const shot = async (p, name) => {
  if (process.env.QUIZ_SHOTS)
    await p.screenshot({ path: process.env.QUIZ_SHOTS + '/' + name + '.png' });
};
const page = await open('/');
try {
  await page.waitForSelector('.ticket');
  await page.evaluate(() => document.fonts.ready);
  await shot(page, 'home');
  await page.locator('a[href="/login"]').first().click();
  await page.getByText(/New here/).click();
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByText(/Sign up/).click();
  await page
    .getByText(/New board/)
    .first()
    .click();
  await page.getByLabel('Board title').fill('Friday Night');
  await click(page, 'Create →');
  const boardId = page.url().split('/').pop();
  await page.locator('.tile').first().click();
  await page.getByLabel('Points (0 = row default)').fill('250');
  await page.locator('textarea').fill('Which fruit is yellow?');
  await page.locator('input[type=file]').setInputFiles('public/fx/finish.wav');
  await expect(page.getByLabel('Board media')).toBeVisible();
  await page.getByLabel('Start (s)').fill('0.2');
  await page.getByLabel('End (0 = full)').fill('2');
  await click(page, 'Preview');
  await page.waitForFunction(() => document.querySelector('audio')?.duration > 2);
  await click(page, 'Edit');
  await click(page, 'Answer');
  await expect(page.locator('textarea')).toHaveValue('');
  await page.locator('textarea').fill('Banana');
  await click(page, 'Apply card');
  await page.getByLabel('Category 1', { exact: true }).fill('Fruit');
  await page.getByLabel('Row points 1', { exact: true }).fill('50');
  await page.getByText('＋', { exact: true }).first().click();
  await expect(page.locator('.tile')).toHaveCount(30);
  const from = await page.locator('.tile').first().boundingBox();
  const to = await page.locator('.tile').nth(1).boundingBox();
  await page.mouse.move(from.x + 30, from.y + 30);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y + 30, { steps: 10 });
  await page.mouse.up();
  await expect(page.locator('.cdk-drag-preview')).toHaveCount(0);
  await expect(page.locator('.tile').nth(1)).toContainText('Which fruit');
  await expect(page.locator('.tile').first()).toContainText('50');
  await click(page, 'Save');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await shot(page, 'edit');
  await page.reload();
  await expect(page.locator('.tile').nth(1)).toContainText('Which fruit');
  const boardUrl = origin + '/api/collections/boards/records/' + boardId;
  expect((await page.request.get(boardUrl)).status()).toBe(404);
  const other = await open('/login');
  await other.getByText(/New here/).click();
  await other.getByLabel('E-mail').fill('other-' + email);
  await other.getByLabel('Password').fill(password);
  await other.getByText(/Sign up/).click();
  await click(other, 'Community');
  await expect(other.getByText('Friday Night')).toHaveCount(0);
  await page.getByRole('button', { name: /Settings/ }).click();
  await page.getByLabel('Public to other accounts').check();
  await click(page, 'Done');
  await click(page, 'Save');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await other.reload();
  await click(other, 'Community');
  await other.getByText('Friday Night').waitFor();
  await expect(other.getByText('Edit', { exact: true })).toHaveCount(0);
  await other.getByLabel('Switch to Danish').click();
  await other.getByText('Offentlige spil').waitFor();
  await page.getByRole('button', { name: /Settings/ }).click();
  await page.getByLabel('Public to other accounts').uncheck();
  await click(page, 'Done');
  await page.getByText(/Present/).click();
  await page.waitForURL('**/host/*');
  console.log('Registration, board, save, reload, presentation OK');
  // LIVE
  const code = page.url().split('/').pop();
  const link = page.getByText(/Live board/);
  await link.waitFor();
  const tv = await open(await link.getAttribute('href').then((url) => url.slice(origin.length)));
  await click(page, 'Invite');
  await tv.getByText('Scan to join').waitFor();
  async function player(name) {
    const phone = await open('/play/' + code, true);
    await phone.getByLabel('Nickname').fill(name);
    await click(phone, 'Join →');
    await phone.getByText('Waiting for the host to start.').waitFor();
    return phone;
  }
  const a = await player('Apple'),
    b = await player('Berry');
  await shot(tv, 'lobby');
  await page.getByText(/Start game/).click();
  await shot(tv, 'board');
  await page.locator('.tile').nth(1).click();
  await tv.getByText('Which fruit is yellow?').waitFor();
  await expect(tv.getByText('Banana')).toHaveCount(0);
  await expect(a.getByText('Which fruit is yellow?')).toHaveCount(0);
  const media = tv.locator('audio');
  await tv.waitForFunction(() => document.querySelector('audio')?.duration > 2);
  const url = await media.getAttribute('src');
  const chunk = await tv.request.get(origin + url, { headers: { Range: 'bytes=0-63' } });
  expect(chunk.status()).toBe(206);
  expect((await chunk.body()).length).toBe(64);
  const asset = url.split('/').slice(-2).join('/');
  const raw = await tv.request.get(origin + '/api/files/assets/' + asset);
  expect(raw.ok()).toBe(false);
  const spoof = await tv.request.get(origin + '/api/files/assets/' + asset, {
    headers: { XQuizBoard: boardId },
  });
  expect(spoof.ok()).toBe(false);
  await tv.getByText('Friday Night').click();
  await click(page, 'Play');
  await tv.waitForFunction(() => document.querySelector('audio')?.currentTime > 0.3);
  await click(page, 'Pause');
  await tv.waitForFunction(() => document.querySelector('audio')?.paused);
  await click(page, 'Replay');
  await tv.waitForFunction(
    () =>
      document.querySelector('audio')?.currentTime >= 2 && document.querySelector('audio')?.paused,
  );
  console.log('Protected uploads, byte ranges, playback and clip end OK');
  await shot(a, 'player');
  await shot(page, 'host');
  await shot(tv, 'question');
  await click(a, 'BUZZ!');
  await tv.getByText(/Apple buzzed first/).waitFor();
  await expect(b.locator('.buzzer')).toBeDisabled();
  await page.getByText(/Wrong/).click();
  await expect(a.locator('.buzzer')).toBeDisabled();
  await expect(b.locator('.buzzer')).toBeEnabled();
  await click(b, 'BUZZ!');
  await page.getByText(/Correct/).click();
  await tv.getByText('Banana').waitFor();
  expect((await tv.request.get(origin + url)).ok()).toBe(false);
  await b.reload();
  await b.getByText('250 pts').waitFor();
  if (process.env.QUIZ_RESTART === 'yes') {
    const { execFileSync } = await import('node:child_process');
    execFileSync('docker', ['compose', 'restart', 'game']);
    await b.getByText('250 pts').waitFor();
  }
  await page.reload();
  await page.getByText('Banana').waitFor();
  await page.getByText(/Undo score/).click();
  await b.getByText('0 pts').waitFor();
  await page.getByText(/Correct/).click();
  await b.getByText('250 pts').waitFor();
  await page.getByText(/Continue/).click();
  await page.getByText('All cards played!').waitFor();
  page.once('dialog', (d) => d.accept());
  await click(page, 'End game');
  await tv.getByText(/Final scores/).waitFor();
  await expect(tv.locator('.results .box').first()).toContainText('Berry');
  await shot(tv, 'results');
  await click(page, 'Back to boards');
  page.once('dialog', (d) => d.accept());
  await click(page, 'Delete');
  await expect(page.getByText('Friday Night')).toHaveCount(0);
  await expect(errors).toEqual([]);
  console.log('Lobby, TV privacy, first buzz, retry, scoring, reconnect and results OK');
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(0, 600));
  await shot(page, 'failure');
  throw e;
} finally {
  await browser.close();
}
