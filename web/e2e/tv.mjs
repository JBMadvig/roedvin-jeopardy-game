import { expect } from '@playwright/test';

const connect = (page) => page.getByRole('button', { name: 'Connect TV', exact: true });
const connected = (page) => page.getByRole('button', { name: /TV connected/ });
const digits = (tv) => tv.locator('app-tv-code .digits');

export async function openDisplay(host) {
  await connect(host).click();
  const popup = host.waitForEvent('popup');
  await host.getByRole('link', { name: /Open live board/ }).click();
  const tv = await popup;
  tv.setDefaultTimeout(5000);
  await expect(connected(host)).toBeVisible();
  return tv;
}

export async function pairDisplay(host, tv, origin, shot) {
  await expect(digits(tv).locator('b')).toHaveCount(4);
  const pin = (await digits(tv).textContent()).replace(/\s/g, '');
  expect(pin).toMatch(/^\d{4}$/);
  if (shot) {
    await tv.getByRole('button', { name: 'DA', exact: true }).click();
    await expect(tv.getByRole('heading', { name: 'Tilslut TV' })).toBeVisible();
    await shot(tv, 'tv-code');
    await tv.getByRole('button', { name: 'EN', exact: true }).click();
  }
  const dialog = host.getByRole('dialog');
  await host.locator('app-tv-connect > button').click();
  if (origin) await expect(dialog.getByText(origin + '/tv')).toBeVisible();
  if (shot) await shot(host, 'tv-dialog');
  const input = dialog.getByLabel('4-digit TV code');
  const submit = dialog.getByRole('button', { name: 'Connect', exact: true });
  if (shot) {
    await input.fill('abc');
    await expect(submit).toBeDisabled();
    await input.fill(String((Number(pin) + 1) % 10000).padStart(4, '0'));
    await submit.click();
    await expect(dialog.getByRole('alert')).toBeVisible();
  }
  await input.fill(pin);
  await submit.click();
  await expect(dialog).toBeHidden();
  await expect(connected(host)).toBeVisible();
  await expect(tv.getByText('Friday Night')).toBeVisible();
  expect(new URL(tv.url()).pathname).toBe('/tv');
  expect(new URL(tv.url()).hash).toBe('');
  await expect(tv.getByText(/Host notes|plantain/)).toHaveCount(0);
}

export async function testDisplay(host, tv, shot) {
  await pairDisplay(host, tv, undefined, shot);
  await tv.getByRole('button', { name: 'New TV code' }).click();
  await expect(digits(tv)).toBeVisible();
  expect(new URL(tv.url()).search).toBe('?v=3');
  await pairDisplay(host, tv);
  // Reuse the paired display credential over HTTP when WebSockets stop working.
  // The rest of the live game covers revocation, media commands and a service restart.
  await tv.addInitScript(() => {
    delete window.WebSocket;
  });
  await tv.reload();
  await expect(tv.getByText('Friday Night')).toBeVisible();
  await connected(host).click();
  const oldLink = await host.getByRole('link', { name: /Open live board/ }).getAttribute('href');
  await host.getByRole('button', { name: 'Disconnect', exact: true }).click();
  await expect(connect(host)).toBeVisible();
  await expect(digits(tv)).toBeVisible();
  expect(new URL(tv.url()).search).toBe('?v=3');
  const stale = await tv.context().browser().newPage({ locale: 'en-GB' });
  await stale.goto(oldLink);
  await expect(stale.getByText(/Game not found/)).toBeVisible();
  await stale.close();
  await pairDisplay(host, tv);
  console.log(
    'TV pairing, invalid code, reconnect, disconnect, old link revocation and re-pair OK',
  );
}
