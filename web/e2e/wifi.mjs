import { pairDisplay } from './tv.mjs';
import { expect } from '@playwright/test';
import { run } from '../../wifi/helper.mjs';
import QRCode from 'qrcode';

const origin = 'http://127.0.0.1:8789';
const loopback = { ip: '127.0.0.1', prefix: 8, network: 'test' };
function startHelper(network) {
  return run({
    key: process.env.QUIZ_TEST_WIFI_KEY,
    gamePort: 8788,
    guestPort: 18788,
    network,
  });
}

// Exercise the real relay and guest routes without ever binding a LAN interface.
export async function testWifi(page, browser, shot) {
  const button = page.getByRole('switch', { name: 'Share over Wi-Fi' });
  await expect(button).toBeDisabled();
  let active = null;
  const stop = startHelper(() => active);
  const phone = await browser.newPage({ locale: 'en-GB', viewport: { width: 390, height: 844 } });
  const qr = page.locator('.pair img');
  try {
    await expect(button).toBeEnabled();
    await button.click();
    await expect(page.getByText(/Connect your Mac/)).toBeVisible();
    await expect(qr).toHaveCount(0);
    active = loopback;
    await button.click();
    await expect(button).toBeChecked();
    const link = await page.getByRole('link', { name: /Test screen/ }).getAttribute('href');
    expect(link.startsWith(origin + '/check#')).toBe(true);
    const { size, data } = QRCode.create(link).modules;
    const matches = await qr.evaluate(
      async (img, { size, bits }) => {
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = img.naturalWidth;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const center = (n) => Math.floor(((n + 4.5) * canvas.width) / (size + 8));
        return bits.every(
          (bit, i) =>
            (ctx.getImageData(center(i % size), center(Math.floor(i / size)), 1, 1).data[0] ===
              0) ===
            Boolean(bit),
        );
      },
      { size, bits: Array.from(data) },
    );
    expect(matches).toBe(true);
    await shot(page, 'wifi');
    await phone.goto(link);
    await expect(phone.getByText(/Connected/)).toBeVisible();
    await expect(page.getByText(/1 connected/)).toBeVisible();
    for (const path of [
      '/login',
      '/api/collections/boards/records',
      '/game/rooms',
      '/host/123456',
    ]) {
      expect((await phone.request.get(origin + path)).status()).toBe(404);
    }
    const result = await phone.evaluate(
      () =>
        new Promise((resolve) => {
          const socket = new WebSocket('ws://' + location.host + '/game/socket');
          socket.onclose = () => resolve('disconnected');
          socket.onopen = () => socket.send(JSON.stringify({ role: 'host' }));
          socket.onmessage = (event) => {
            resolve(JSON.parse(event.data).error);
            socket.close();
          };
        }),
    );
    expect(result).toBe('closed');
    active = { ...loopback, network: 'different' };
    await expect(page.getByText(/Sharing stopped/)).toBeVisible({ timeout: 8000 });
    await expect(phone.getByText(/Check ended/)).toBeVisible();
    await expect(qr).toHaveCount(0);
    await button.click();
    await expect(button).toBeChecked();
    await button.click();
    await expect(button).toBeEnabled();
    await expect(button).not.toBeChecked();
    await expect(qr).toHaveCount(0);
    console.log('Wi-Fi toggle, guest isolation, QR, network change and shutdown OK');
  } finally {
    stop();
    await phone.close();
  }
  await expect(button).toBeDisabled();
}

export async function testInvite(page, browser, tv, code, shot) {
  const button = page.getByRole('switch', { name: 'Share over Wi-Fi' });
  const stop = startHelper(() => loopback);
  const guest = await browser.newPage({ locale: 'en-GB' });
  try {
    await button.click();
    await expect(button).toBeChecked();
    const join = origin + '/play/' + code;
    await expect(tv.getByText(join)).toBeVisible();
    // Exercise the real guest allowlist with missing TV APIs and denied storage.
    await guest.addInitScript(() => {
      if (location.pathname !== '/tv') return;
      // Model a TV that can load HTML but refuses WebSocket connections.
      delete window.WebSocket;
      delete window.AbortController;
      delete window.AbortSignal;
      delete Array.prototype.flat;
      delete Array.prototype.flatMap;
      delete Promise.prototype.finally;
      delete Object.hasOwn;
      delete window.queueMicrotask;
      delete window.globalThis;
      for (const key of ['localStorage', 'sessionStorage']) {
        Object.defineProperty(window, key, {
          get() {
            throw new DOMException('Storage denied', 'SecurityError');
          },
        });
      }
    });
    const response = await guest.goto(origin + '/tv?v=3');
    expect(response.headers()['content-security-policy']).toContain(
      "connect-src 'self' ws://127.0.0.1:8789/game/socket;",
    );
    for (const role of ['host', 'helper', 'player']) {
      const denied = await guest.request.post(origin + '/game/tv', { data: { role } });
      expect(denied.status()).toBe(400);
    }
    expect(response.headers()['cache-control']).toBe('no-store');
    await expect(guest).toHaveTitle('Rødvin Quiz · TV');
    await expect(guest.locator('script[type=module]')).toHaveCount(0);
    await pairDisplay(page, guest, origin, shot);
    await expect(guest.locator('#tv-start')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /TV connected.*2/ })).toBeVisible();
    await expect(guest.getByText(join)).toBeVisible();
    await expect(guest.getByRole('switch')).toHaveCount(0);
    console.log('TV pairing and live invitation over HTTP without WebSocket OK');
    await guest.getByRole('button', { name: 'New TV code' }).click();
    await expect(guest.locator('app-tv-code .digits b')).toHaveCount(4);
    await expect(page.getByRole('button', { name: /TV connected.*2/ })).toHaveCount(0);
    await guest.route('**/tv-*.js', (route) => route.abort());
    await guest.reload();
    await expect(guest.locator('#tv-start')).toContainText('Starting TV');
    await expect(guest.getByRole('alert')).toContainText('Chromium', { timeout: 12000 });
    await expect(guest.getByRole('alert')).toContainText('Open live board');
    await guest.unroute('**/tv-*.js');
    console.log('TV startup, storage-free pairing and browser recovery message OK');
    await guest.goto(join);
    await expect(guest.getByLabel('Nickname')).toBeVisible();
  } finally {
    stop();
    await guest.close();
  }
  await expect(button).toBeDisabled();
  await expect(tv.getByText('http://localhost:8788/play/' + code)).toBeVisible();
  console.log('Live Wi-Fi invitation, guest TV and phone links, helper disconnect OK');
}
