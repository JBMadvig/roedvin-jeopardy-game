import { signal } from '@angular/core';
import PocketBase, { BaseAuthStore } from 'pocketbase';

// Some TV browsers deny storage even when the page itself is accessible.
function storage(name: 'localStorage' | 'sessionStorage') {
  try {
    const store = window[name];
    store.getItem('language');
    return store;
  } catch {
    return undefined;
  }
}
const preferences = storage('localStorage');
export const tvSession = storage('sessionStorage');
export const pb = new PocketBase(location.origin, preferences ? undefined : new BaseAuthStore());
pb.autoCancellation(false);
export const user = signal(pb.authStore.isValid ? pb.authStore.record?.id : undefined);
pb.authStore.onChange((_, account) => user.set(account?.id));
export const da = signal((preferences?.getItem('language') || navigator.language).startsWith('da'));
export function saveLanguage(language: string) {
  try {
    preferences?.setItem('language', language);
  } catch {
    // Keep the selected language in memory when the browser quota is zero.
  }
}
export function t(english: string, danish: string) {
  return da() ? danish : english;
}
export const avatars = ['🍒', '🦊', '🐸', '🪩', '🥑', '⚡', '🐙', '🍉'];

export function gameSocket() {
  return new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/game/socket',
  );
}

export async function rooms(path = '', rehearsal = false) {
  const response = await fetch((rehearsal ? '/game/rehearsals' : '/game/rooms') + path, {
    method: path ? 'POST' : 'GET',
    headers: { Authorization: pb.authStore.token },
  });
  if (response.status === 401) {
    pb.authStore.clear();
    location.assign('/login');
  }
  if (!response.ok)
    throw new Error(
      t(
        'Add a question and check the point values.',
        'Tilføj et spørgsmål og tjek pointværdierne.',
      ),
    );
  return response.json();
}
export async function present(id: string, rehearsal = false) {
  const { code } = await rooms('/' + id, rehearsal);
  location.assign('/host/' + code);
}
