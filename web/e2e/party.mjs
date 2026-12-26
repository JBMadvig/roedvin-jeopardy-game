import { openDisplay, testDisplay } from './tv.mjs';
import { testWifi, testInvite } from './wifi.mjs';
import { chromium, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
const browser = await chromium.launch({ channel: 'chrome' });
const origin = process.env.QUIZ_URL || 'http://localhost:8787';
const wifiTest = process.env.QUIZ_TEST_WIFI_KEY && origin === 'http://localhost:8788';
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
  await page.getByLabel('Host notes').fill('Also accept plantain');
  await page.getByLabel('Text', { exact: true }).fill('Which fruit is yellow?');
  await page.locator('input[type=file]').setInputFiles('public/fx/finish.wav');
  await expect(page.getByLabel('Board media')).toBeVisible();
  const inline = page.locator('.media-preview');
  const audio = inline.locator('audio');
  await expect(audio).toHaveJSProperty('controls', true);
  await expect(audio).toHaveJSProperty('paused', true);
  await audio.evaluate((el) => el.play());
  await page.waitForFunction(
    () => document.querySelector('.media-preview audio')?.currentTime > 0.25,
  );
  await audio.evaluate((el) => el.pause());
  await shot(page, 'inline-audio');
  await page.getByLabel('Start (s)').fill('0.2');
  await page.getByLabel('End (0 = full)').fill('2');
  await click(page, 'Preview');
  await page.waitForFunction(() => document.querySelector('audio')?.duration > 2);
  await click(page, 'Edit');
  await click(page, 'Answer');
  await expect(page.getByLabel('Text', { exact: true })).toHaveValue('');
  await expect(inline).toHaveCount(0);
  const picker = page.locator('input[type=file]');
  const png = await page.locator('.brand img').screenshot();
  const portrait = 'https://images.example.org/portrait.png';
  await page.route(portrait, (route) => route.fulfill({ contentType: 'image/png', body: png }));
  await page.getByLabel('Media source').selectOption('image');
  await page.getByLabel('URL', { exact: true }).fill(portrait);
  await page.getByLabel('Text', { exact: true }).fill('Sample name');
  await click(page, 'Preview');
  await page.waitForFunction(() => document.querySelector('app-face img')?.naturalWidth > 0);
  await expect(page.locator('app-face')).toContainText('Sample name');
  await click(page, 'Edit');
  await picker.setInputFiles({ name: 'bolt.png', mimeType: 'image/png', buffer: png });
  await page.waitForFunction(() => document.querySelector('.media-preview img')?.naturalWidth > 0);
  await shot(page, 'inline-image');
  // Record a tiny, silent test clip in Chrome without a binary fixture.
  const webm = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const stream = canvas.captureStream();
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const blob = new Promise((resolve) => (recorder.ondataavailable = (e) => resolve(e.data)));
    recorder.start();
    for (let frame = 0; frame < 30; frame++) {
      const color = ['gold', 'purple', 'lime'][Math.floor(frame / 10)];
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
    return Array.from(new Uint8Array(await (await blob).arrayBuffer()));
  });
  await picker.setInputFiles({
    name: 'sample.webm',
    mimeType: 'video/webm',
    buffer: Buffer.from(webm),
  });
  const video = inline.locator('video');
  await expect(video).toHaveJSProperty('controls', true);
  await video.evaluate((el) => el.play());
  await page.waitForFunction(() => document.querySelector('.media-preview video')?.currentTime > 0);
  await shot(page, 'inline-video');
  const clipAsset = await page.getByLabel('Board media').inputValue();
  await page.getByLabel('Board media').selectOption({ index: 2 });
  await expect(inline.locator('img')).toBeVisible();
  await page.getByLabel('Media source').selectOption('');
  await expect(inline).toHaveCount(0);
  await page.getByLabel('Board media').selectOption(clipAsset);
  await expect(video).toBeVisible();
  await page.getByLabel('Start (s)').fill('0.25');
  await page.getByLabel('End (0 = full)').fill('2.25');
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await page.getByLabel('Text', { exact: true }).fill('Banana');
  await click(page, 'Question');
  await expect(audio).toBeVisible();
  await click(page, 'Apply card');
  await expect(inline).toHaveCount(0);
  console.log('Inline image, video and audio previews, replacement and removal OK');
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
  await page.getByLabel('Category 2', { exact: true }).fill('Kølerkildekøbing');
  await page.locator('.tile').first().click();
  await page.getByLabel('Text', { exact: true }).fill('Last question');
  await click(page, 'Answer');
  await expect(page.getByLabel('Text', { exact: true })).toHaveValue('');
  await page.getByLabel('Text', { exact: true }).fill('Last answer');
  await click(page, 'Apply card');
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
  await page.waitForURL('**/setup/*');
  await page.getByText('Every playable question has an answer.').waitFor();
  await shot(page, 'setup');
  if (wifiTest) await testWifi(page, browser, shot);
  const deviceLink = await page.getByRole('link', { name: /Test screen/ }).getAttribute('href');
  const probe = await open(deviceLink.slice(origin.length), true);
  await probe.getByText(/Connected/).waitFor();
  await click(probe, 'Test buzz');
  await page.getByText('1 test buzz', { exact: true }).waitFor();
  await probe.waitForFunction(() => document.querySelector('audio')?.duration > 0);
  await shot(probe, 'check');
  await click(page, 'Rehearse');
  await page.waitForURL('**/host/*');
  await probe.getByText(/Check ended/).waitFor();
  const fakeTV = await openDisplay(page);
  await click(page, 'Random category');
  await expect(fakeTV.locator('.picked')).toHaveCount(1);
  await expect(page.locator('.picked')).toHaveCount(1);
  await page.keyboard.press('r');
  await expect(page.locator('.stage')).toBeVisible();
  await page.getByLabel('Jump to question').selectOption('1');
  await fakeTV.getByText('Which fruit is yellow?').waitFor();
  await expect(fakeTV.getByText(/plantain/)).toHaveCount(0);
  await page.getByText(/plantain/).waitFor();
  await page.getByRole('button', { name: /Buzz as Alex/ }).click();
  await fakeTV.getByText(/Alex buzzed first/).waitFor();
  await page.getByRole('button', { name: /Correct/ }).waitFor();
  await page.keyboard.press('c');
  await fakeTV.getByText('Banana').waitFor();
  const autoReturn = page.getByLabel('Auto-return');
  await expect(autoReturn).toHaveValue('5');
  await expect(page.getByRole('button', { name: /Continue.*5 s/ })).toBeVisible();
  await shot(page, 'answer-countdown');
  await autoReturn.selectOption('0');
  await expect(page.getByRole('button', { name: 'Continue →', exact: true })).toBeVisible();
  const tvVideo = fakeTV.locator('video');
  const progress = fakeTV.getByRole('progressbar', { name: 'Video playback' });
  await expect(progress).toHaveAttribute('aria-valuetext', '0:02 left');
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  await expect(tvVideo).toHaveJSProperty('paused', true);
  await expect(tvVideo).toHaveJSProperty('playsInline', true);
  await expect(page.locator('video')).toHaveJSProperty('muted', true);
  // Simulate a TV that defers metadata and initially disallows playback with sound.
  await tvVideo.evaluate((el) => {
    const src = el.src;
    el.removeAttribute('src');
    el.load();
    el.play = function () {
      if (!this.muted)
        return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'));
      if (!this.src) this.src = src;
      return HTMLMediaElement.prototype.play.call(this);
    };
  });
  await expect(tvVideo).toHaveJSProperty('readyState', 0);
  await click(page, 'Play');
  await fakeTV.waitForFunction(() => document.querySelector('video')?.currentTime > 0.4);
  await expect
    .poll(async () => Number(await progress.getAttribute('aria-valuenow')))
    .toBeGreaterThan(0);
  await expect(tvVideo).toHaveJSProperty('muted', true);
  await click(fakeTV, 'Unmute video');
  await expect(tvVideo).toHaveJSProperty('muted', false);
  await click(page, 'Pause');
  await expect(tvVideo).toHaveJSProperty('paused', true);
  await page.getByLabel('Seconds', { exact: true }).fill('1.25');
  await click(page, 'Seek');
  await expect(progress).toHaveAttribute('aria-valuenow', '50');
  await expect(progress).toHaveAttribute('aria-valuetext', '0:01 left');
  // A stricter TV requires an actual click even for muted playback.
  await tvVideo.evaluate((el) => {
    el.play = () => Promise.reject(new DOMException('Gesture required', 'NotAllowedError'));
  });
  await click(page, 'Replay');
  await fakeTV.getByText('Enable playback').waitFor();
  // Replay compensates for the time the command spends in transit.
  await expect(progress).toHaveAttribute('aria-valuetext', '0:02 left');
  await expect
    .poll(async () => Number(await progress.getAttribute('aria-valuenow')))
    .toBeLessThan(5);
  await tvVideo.evaluate((el) => delete el.play);
  await click(fakeTV, 'Enable playback');
  await expect(tvVideo).toHaveJSProperty('paused', false);
  await expect(tvVideo).toHaveJSProperty('muted', false);
  await expect(fakeTV.getByText('Unmute video')).toHaveCount(0);
  await expect(progress).toHaveAttribute('aria-valuetext', '0:00 left');
  await expect(progress).toHaveAttribute('aria-valuenow', '100');
  console.log('Host-controlled inline video, deferred metadata and TV playback permissions OK');
  await page.keyboard.press('n');
  await expect(fakeTV.locator('.tile')).toHaveCount(30);
  await page.getByLabel('Jump to question').selectOption('1');
  await page.getByText('Which fruit is yellow?').waitFor();
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(fakeTV.locator('.tile').nth(1)).toHaveText('×');
  await page.getByLabel('Jump to question').selectOption('1');
  await page.getByText('Which fruit is yellow?').waitFor();
  await shot(page, 'practice');
  await page.getByRole('button', { name: 'Reveal answer' }).click();
  await fakeTV.getByText('Banana').waitFor();
  await autoReturn.selectOption('1');
  await expect(fakeTV.locator('.tile')).toHaveCount(30);
  await click(page, 'Reset rehearsal');
  await expect(fakeTV.locator('.tile')).toHaveCount(30);
  await expect(page.locator('.score b')).toHaveText(['0', '0', '0']);
  await click(page, 'Back to setup');
  await fakeTV.close();
  await page.getByRole('button', { name: /Present/ }).click();
  await page.waitForURL('**/host/*');
  console.log('Registration, board, save, reload, presentation OK');
  // LIVE
  const code = page.url().split('/').pop();
  const tv = await open('/tv?v=3');
  await testDisplay(page, tv, shot);
  await click(page, 'Invite');
  await tv.getByText('Scan to join').waitFor();
  if (wifiTest) await testInvite(page, browser, tv, code, shot);
  async function player(name) {
    const phone = await open('/play/' + code, true);
    await expect(phone.getByText('24 of 24 characters left')).toBeVisible();
    await phone.getByLabel('Nickname').fill('x'.repeat(25));
    await expect(phone.getByLabel('Nickname')).toHaveValue('x'.repeat(24));
    await expect(phone.getByText('0 of 24 characters left')).toBeVisible();
    await phone.getByLabel('Nickname').fill(name);
    await expect(phone.getByText('19 of 24 characters left')).toBeVisible();
    if (name === 'Berry') await click(phone, '⚡');
    await click(phone, 'Join →');
    await phone.getByText('Waiting for the host to start.').waitFor();
    return phone;
  }
  const a = await player('Apple'),
    b = await player('Berry');
  await shot(tv, 'lobby');
  await expect(page.getByText('Online', { exact: true })).toHaveCount(2);
  await a.goto('about:blank');
  await page.getByText('Offline', { exact: true }).waitFor();
  await a.goto(origin + '/play/' + code);
  await expect(page.getByText('Online', { exact: true })).toHaveCount(2);
  await page.getByLabel('Answer timer').selectOption('10');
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
  await expect(tv.locator('.clock')).toHaveText(/\d+ s/);
  await page.keyboard.press('p');
  await tv.getByText('Game paused').waitFor();
  await b.getByText('Game paused').waitFor();
  await page.getByText('Resume game').waitFor();
  await page.keyboard.press('p');
  await a.getByText(/You’re first/).waitFor();
  await page.setViewportSize({ width: 1476, height: 699 });
  await page.getByRole('button', { name: 'DA', exact: true }).click();
  const wrong = page.getByRole('button', { name: /Forkert/ });
  await expect(wrong).toHaveCSS('white-space', 'nowrap');
  const correct = page.getByRole('button', { name: /Rigtigt/ });
  expect((await wrong.boundingBox()).height).toBe((await correct.boundingBox()).height);
  await wrong.click();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(tv.locator('.score.blocked')).toContainText('Apple');
  await expect(page.locator('.score.blocked')).toContainText('Apple');
  await expect(a.locator('.buzzer')).toBeDisabled();
  await expect(b.locator('.buzzer')).toBeEnabled();
  await expect(autoReturn).toHaveValue('5');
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
  for (const screen of [page, tv]) {
    await expect(screen.locator('.tile')).toHaveCount(30, { timeout: 8000 });
    await expect(screen.locator('.score b')).toHaveText(['250', '0']);
    await expect(screen.locator('.score strong')).toHaveText([/Berry/, /Apple/]);
    await expect(screen.locator('.heading').first()).not.toHaveClass(/complete/);
    const category = screen.locator('.heading').nth(1);
    await expect(category).toHaveClass(/complete/);
    await expect(screen.locator('.heading:nth-child(2) + .spent-line')).toBeVisible();
    await expect
      .poll(() =>
        category
          .locator('span')
          .evaluate(
            (label) =>
              label.scrollWidth <= label.clientWidth &&
              label.clientHeight <= Math.ceil(parseFloat(getComputedStyle(label).lineHeight)),
          ),
      )
      .toBe(true);
  }
  const resultTile = tv.locator('.tile').nth(1);
  await expect(resultTile).toHaveText('✓');
  await expect(tv.locator('.score.blocked')).toHaveCount(0);
  await expect(autoReturn).toHaveValue('5');
  console.log('Auto-return, manual mode, timer change and restart recovery OK');
  await page.getByText(/Undo score/).click();
  await b.getByText('0 pts').waitFor();
  await autoReturn.selectOption('0');
  await page.getByText(/Wrong/).click();
  await expect(tv.getByText('No correct answers')).toBeVisible();
  await expect(tv.locator('.stage .missed')).toContainText('Banana');
  await expect(tv.locator('.score.blocked')).toHaveCount(2);
  await page.getByText(/Continue/).click();
  await expect(resultTile).toHaveText('×');
  await page.getByText(/Undo score/).click();
  await page.getByText(/Correct/).click();
  await b.getByText('250 pts').waitFor();
  await page.getByText(/Continue/).click();
  await page.locator('.tile').first().click();
  await expect(a.locator('.buzzer')).toBeEnabled();
  await click(a, 'BUZZ!');
  await page.getByRole('button', { name: /Correct/ }).click();
  await expect(tv.getByText('Last answer')).toBeVisible();
  await expect(page.getByText('Continue →', { exact: true })).toBeVisible();
  await autoReturn.selectOption('1');
  for (const screen of [page, tv, a, b]) {
    await expect(screen.getByText(/Final scores/)).toBeVisible();
    await expect(screen.getByRole('button', { name: /Undo score/ })).toHaveCount(
      screen === page ? 1 : 0,
    );
    await expect(screen.locator('.results .box b.ml-auto')).toHaveText(['250', '50']);
  }
  await page.reload();
  await page.getByRole('button', { name: /Undo score/ }).click();
  await expect(tv.getByText('Last question')).toBeVisible();
  await expect(a.getByText('0 pts')).toBeVisible();
  await expect(page.getByRole('button', { name: /Undo score/ })).toHaveCount(0);
  await click(page, 'Unlock');
  await expect(b.locator('.buzzer')).toBeEnabled();
  await click(b, 'BUZZ!');
  await page.getByRole('button', { name: /Correct/ }).click();
  for (const screen of [page, tv, a, b]) {
    await expect(screen.locator('.results .box b.ml-auto')).toHaveText(['300', '0']);
    const first = screen.locator('.results .box').first();
    await expect(first).toContainText('Berry');
    await expect(first.locator('.avatar')).toHaveText('⚡');
    await expect(first.locator('.avatar')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  }
  console.log(
    'Category fit, completed columns, leader order, final scores and host-only final undo OK',
  );
  await shot(tv, 'results');
  await click(page, 'Back to boards');
  await expect(page.getByText(/Resume/)).toHaveCount(0);
  await click(page, 'Delete');
  const confirmDelete = page.getByRole('dialog', { name: 'Delete board?' });
  await expect(confirmDelete).toContainText('Friday Night');
  await click(confirmDelete, 'Cancel');
  await expect(page.getByRole('heading', { name: 'Friday Night' })).toBeVisible();
  await click(page, 'Delete');
  await click(confirmDelete, 'Delete');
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
