import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormField, form } from '@angular/forms/signals';
import QRCode from 'qrcode';
import { avatars, da, pb, t } from './common';
import { Side } from './board';
import { Face } from './face';
import { Playback } from './media';

interface Player {
  id: string;
  name: string;
  avatar: number;
  score: number;
}
interface State {
  title: string;
  phase: 'lobby' | 'board' | 'question' | 'answer' | 'finished';
  invite: boolean;
  limit: number;
  open: boolean;
  blocked: string[];
  epoch: number;
  display: string;
  players: Player[];
  winner: string;
  category: string;
  points: number;
  columns: string[];
  grid: { value: number; available: boolean; used: boolean }[];
  face?: Side;
  answer?: Side;
  font: string;
  size: number;
  play: Playback;
  now: number;
  canUndo: boolean;
}
const messages: Record<string, [string, string]> = {
  login: ['Log in again to host.', 'Log ind igen for at være vært.'],
  full: ['The game is full.', 'Spillet er fyldt.'],
  taken: ['Nickname already taken.', 'Navnet er allerede taget.'],
  removed: ['You were removed from the game.', 'Du blev fjernet fra spillet.'],
  closed: ['Invitations are closed.', 'Lukket for tilmelding.'],
  missing: [
    'Game not found. Check the link or code.',
    'Spillet findes ikke. Tjek linket eller koden.',
  ],
  invalid: ['Check your input and try again.', 'Tjek dine oplysninger og prøv igen.'],
};

@Component({
  selector: 'app-room',
  imports: [RouterLink, FormField, Face],
  templateUrl: './room.html',
})
export class Room implements OnDestroy {
  t = t;
  da = da;
  avatars = avatars;
  route = inject(ActivatedRoute).snapshot;
  role = this.route.data['role'];
  code = this.route.paramMap.get('code')!;
  host = this.role === 'host';
  display = this.role === 'live';
  player = this.role === 'play';
  origin = signal(location.origin);
  joinLink = computed(() => this.origin() + '/play/' + this.code);
  local = ['localhost', '127.0.0.1'].includes(location.hostname);
  key = 'quiz-' + this.code;
  secret = this.route.fragment || '';
  liveLink = computed(() => this.origin() + '/live/' + this.code + '#' + this.g()?.display);
  qr = signal('');
  id = signal('');
  g = signal<State | undefined>(undefined);
  winner = computed(() => this.g()?.players.find((p) => p.id === this.g()?.winner));
  me = computed(() => this.g()?.players.find((p) => p.id === this.id()));
  ready = computed(
    () => !!this.g()?.open && !this.g()?.blocked.includes(this.id()) && this.connected(),
  );
  scores = computed(() => [...(this.g()?.players || [])].sort((a, b) => b.score - a.score));
  remaining = computed(() => this.g()?.grid?.filter((c) => c.available && !c.used).length);
  input = signal({ name: '', avatar: 0, limit: 32, seek: 0 });
  f = form(this.input);
  error = signal('');
  connected = signal(false);
  joining = signal(false);
  sound = signal(true);
  privateAnswer = signal(false);
  socket?: WebSocket;
  retry?: ReturnType<typeof setTimeout>;
  stopped = false;
  constructor() {
    if (!this.player || localStorage.getItem(this.key)) this.connect();
  }
  pieces = Array.from({ length: 50 }, (_, i) => i);
  rank(p: Player) {
    return this.scores().findIndex((other) => other.score === p.score) + 1;
  }
  press(event: PointerEvent) {
    if (event.isPrimary && event.button === 0 && this.ready()) this.send('buzz');
  }
  keyboardBuzz(event: MouseEvent) {
    if (event.detail === 0 && this.ready()) this.send('buzz');
  }
  language() {
    da.update((v) => !v);
  }
  connect() {
    if (this.joining()) return;
    this.error.set('');
    this.joining.set(true);
    const ws = (this.socket = new WebSocket(
      (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/game/socket',
    ));
    ws.onopen = () => {
      const token = this.host
        ? pb.authStore.token
        : this.display
          ? this.secret
          : localStorage.getItem(this.key);
      const { name, avatar } = this.input();
      ws.send(
        JSON.stringify({
          role: this.host ? 'host' : this.display ? 'display' : 'player',
          token,
          name,
          avatar,
          code: this.code,
        }),
      );
    };
    ws.onmessage = (e) => {
      const { state, event, error, id, key, origin } = JSON.parse(e.data);
      this.joining.set(false);
      if (error) {
        this.error.set(t(...(messages[error] || messages['invalid'])));
        if (!this.connected() || error === 'removed') {
          if (this.player) localStorage.removeItem(this.key);
          this.g.set(undefined);
          this.connected.set(false);
          ws.onclose = null;
          ws.close();
        }
        return;
      }
      if (id) {
        this.id.set(id);
        localStorage.setItem(this.key, key);
      }
      if (state && !this.player && (!this.g() || this.origin() !== (origin || location.origin))) {
        this.origin.set(origin || location.origin);
        this.local = !origin && ['localhost', '127.0.0.1'].includes(location.hostname);
        QRCode.toDataURL(this.joinLink(), { margin: 4, width: 320 }).then((url) =>
          this.qr.set(url),
        );
      }
      if (state) this.receive(state, event);
    };
    ws.onclose = () => {
      this.joining.set(false);
      this.connected.set(false);
      if (!this.stopped) this.retry = setTimeout(() => this.connect(), 1200);
    };
  }
  receive(state: State, event: string) {
    const prev = this.g();
    if (!prev) this.f.limit().value.set(state.limit);
    if (prev?.phase !== state.phase) this.privateAnswer.set(false);
    if (state.play) {
      // Translate server timestamps to this screen's clock, including after reconnects.
      state.play.at += Date.now() - state.now;
      if (!prev || prev.phase !== state.phase) this.f.seek().value.set(state.play.position);
    }
    this.connected.set(true);
    this.error.set('');
    this.g.set(state);
    if (this.display && this.sound() && ['buzz', 'correct', 'wrong', 'finish'].includes(event)) {
      new Audio('/fx/' + event + '.wav').play().catch(() => this.sound.set(false));
    }
  }
  send(type: string, data: object = {}) {
    if (this.socket?.readyState === WebSocket.OPEN && this.connected()) {
      this.socket.send(JSON.stringify({ type, epoch: this.g()?.epoch, ...data }));
    }
  }
  invite(open: boolean) {
    this.send('invite', { open, limit: open ? this.input().limit : this.g()?.limit });
  }
  select(index: number) {
    if (
      this.g()?.grid[index].used &&
      !confirm(
        t('Reopen this card? Previous scores stay.', 'Åbn kortet igen? Tidligere point bevares.'),
      )
    )
      return;
    this.send('select', { index });
  }
  adjust(p: Player) {
    const delta = prompt(t('Adjust points (+ or −)', 'Juster point (+ eller −)') + ' · ' + p.name);
    if (delta) this.send('adjust', { id: p.id, delta: Number(delta) });
  }
  remove(p: Player) {
    if (confirm(t('Remove ', 'Fjern ') + p.name + '?')) this.send('remove', { id: p.id });
  }
  finish() {
    if (confirm(t('End the game and show results?', 'Afslut spillet og vis resultatet?')))
      this.send('finish');
  }
  control(playing: boolean, position?: number) {
    const p = this.g()!.play;
    this.send('media', {
      playing,
      position: position ?? p.position + (p.playing ? (Date.now() - p.at) / 1000 : 0),
    });
  }
  fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  }
  async copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      prompt(t('Copy link', 'Kopiér link'), url);
    }
  }
  ngOnDestroy() {
    this.stopped = true;
    clearTimeout(this.retry);
    this.socket?.close();
  }
}
