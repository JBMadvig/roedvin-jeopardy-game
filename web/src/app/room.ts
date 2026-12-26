import {
  afterNextRender,
  Component,
  computed,
  Directive,
  ElementRef,
  inject,
  OnDestroy,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormField, form, maxLength } from '@angular/forms/signals';
import QRCode from 'qrcode';
import { avatars, da, gameSocket, pb, t, tvSession } from './common';
import { Side } from './board';
import { Face } from './face';
import { WifiStatus, WifiSwitch } from './wifi-switch';
import { connectTv } from './tv-connection';
import { TvCode } from './tv-code';
import { TvConnect } from './tv-connect';
import { Playback } from './media';

interface Player {
  online?: boolean;
  id: string;
  name: string;
  avatar: number;
  score: number;
}
interface State {
  board: string;
  index: number;
  rehearsal: boolean;
  paused: boolean;
  notes?: string;
  seconds: number;
  remainingMs?: number;
  returnSeconds: number;
  returnMs?: number;
  pick?: number;
  title: string;
  phase: 'lobby' | 'board' | 'question' | 'answer' | 'finished';
  invite: boolean;
  limit: number;
  open: boolean;
  blocked: string[];
  epoch: number;
  display: string;
  screens: number;
  preview?: string;
  players: Player[];
  winner: string;
  category: string;
  points: number;
  columns: string[];
  grid: { value: number; available: boolean; used: boolean; missed: boolean }[];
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

// Keep the responsive heading size unless a whole word exceeds its column.
@Directive({
  selector: '[fitCategory]',
  host: { '(window:resize)': 'fit()' },
})
class FitCategory {
  private label = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    afterNextRender(() => {
      this.fit();
      document.fonts?.ready.then(() => this.fit());
    });
  }

  fit() {
    const label = this.label;
    label.style.fontSize = '';
    if (label.clientWidth && label.scrollWidth > label.clientWidth) {
      const size = parseFloat(getComputedStyle(label).fontSize);
      label.style.fontSize = Math.floor((size * label.clientWidth) / label.scrollWidth) + 'px';
    }
  }
}

@Component({
  selector: 'app-room',
  imports: [RouterLink, FormField, FitCategory, Face, WifiSwitch, TvCode, TvConnect],
  templateUrl: './room.html',
  host: { '(window:keydown)': 'shortcut($event)' },
})
export class Room implements OnDestroy {
  t = t;
  da = da;
  avatars = avatars;
  route = inject(ActivatedRoute).snapshot;
  role = this.route.data['role'];
  code = this.route.paramMap.get('code') || '';
  pairingPage = this.route.routeConfig?.path === 'tv';
  tvPin = signal('');
  tvDialog = viewChild(TvConnect);
  host = this.role === 'host';
  display = this.role === 'live';
  player = this.role === 'play';
  wifi = signal<WifiStatus | undefined>(undefined);
  origin = signal(location.origin);
  joinLink = computed(() => this.origin() + '/play/' + this.code);
  local = ['localhost', '127.0.0.1'].includes(location.hostname);
  key = 'quiz-' + this.code;
  secret = this.route.fragment || '';
  liveLink = computed(() => location.origin + '/live/' + this.code + '#' + this.g()?.display);
  qr = signal('');
  id = signal('');
  g = signal<State | undefined>(undefined);
  winner = computed(() => this.g()?.players.find((p) => p.id === this.g()?.winner));
  me = computed(() => this.g()?.players.find((p) => p.id === this.id()));
  ready = computed(
    () => !!this.g()?.open && !this.g()?.blocked.includes(this.id()) && this.connected(),
  );
  scores = computed(() => [...(this.g()?.players || [])].sort((a, b) => b.score - a.score));
  openColumns = computed(() => {
    const game = this.g();
    const open = new Set<number>();
    game?.grid?.forEach((card, i) => {
      if (card.available && !card.used) open.add(i % game.columns.length);
    });
    return open;
  });
  keys = signal(false);
  countdown = signal<number | null>(null);
  tick?: ReturnType<typeof setInterval>;
  input = signal({ timer: '0', returnTimer: '5', name: '', avatar: 0, limit: 32, seek: 0 });
  readonly nameLimit = 24;
  f = form(this.input, (path) => maxLength(path.name, this.nameLimit));
  error = signal('');
  connected = signal(false);
  joining = signal(false);
  sound = signal(true);
  privateAnswer = signal(false);
  socket?: WebSocket;
  private stopTv?: () => void;
  tvHttp = signal(false);
  retry?: ReturnType<typeof setTimeout>;
  stopped = false;
  constructor() {
    if (this.pairingPage) {
      const session = tvSession?.getItem('quiz-tv');
      if (session && /^\d{6}#[a-f0-9-]{36}$/.test(session)) {
        [this.code, this.secret] = session.split('#');
      }
    }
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
    const receive = (raw: string) => {
      const data = JSON.parse(raw);
      const { state, event, error, id, key, origin, wifi, network } = data;
      if (data.tvResult) {
        this.tvDialog()?.result(data.tvResult);
        return;
      }
      if (data.tvPin) {
        this.tvPin.set(data.tvPin);
        return;
      }
      if (data.paired) {
        this.code = data.paired.code;
        this.secret = data.paired.token;
        try {
          tvSession?.setItem('quiz-tv', this.code + '#' + this.secret);
        } catch {
          // The current socket still works. A refresh will require a new pairing.
        }
        this.tvPin.set('');
        return;
      }
      if (data.tvDisconnected || (this.pairingPage && this.secret && error === 'missing')) {
        this.newTvCode();
        return;
      }
      this.joining.set(false);
      if (error) {
        this.error.set(t(...(messages[error] || messages['invalid'])));
        if (!this.connected() || error === 'removed' || error === 'missing') {
          if (this.player) localStorage.removeItem(this.key);
          this.g.set(undefined);
          this.connected.set(false);
          this.stopTv?.();
          if (this.socket) {
            this.socket.onclose = null;
            this.socket.close();
          }
        }
        return;
      }
      if (id) {
        this.id.set(id);
        localStorage.setItem(this.key, key);
      }
      if ((state || network) && !this.player) {
        this.wifi.set(wifi);
        if (!this.g() || this.origin() !== (origin || location.origin)) {
          this.origin.set(origin || location.origin);
          this.local = !origin && ['localhost', '127.0.0.1'].includes(location.hostname);
          this.qr.set('');
          const link = this.joinLink();
          QRCode.toDataURL(link, { margin: 4, width: 320 }).then((url) => {
            if (link === this.joinLink()) this.qr.set(url);
          });
        }
      }
      if (state) this.receive(state, event);
    };
    const disconnected = () => {
      this.tvPin.set('');
      this.joining.set(false);
      this.connected.set(false);
      if (!this.stopped) this.retry = setTimeout(() => this.connect(), 1200);
    };
    if (this.pairingPage) {
      this.tvHttp.set(false);
      const hello = this.secret
        ? { role: 'display', code: this.code, token: this.secret }
        : { role: 'tv' };
      this.stopTv = connectTv(
        JSON.stringify(hello),
        receive,
        () => this.tvHttp.set(true),
        disconnected,
      );
      return;
    }
    const ws = (this.socket = gameSocket());
    ws.onmessage = (event) => receive(event.data);
    ws.onclose = disconnected;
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
  }
  receive(state: State, event: string) {
    const prev = this.g();
    if (!prev) this.f.limit().value.set(state.limit);
    const changed = prev?.phase !== state.phase || prev?.index !== state.index;
    if (changed || state.paused) this.privateAnswer.set(false);
    if (this.host) {
      this.f.timer().value.set(String(state.seconds));
      this.f.returnTimer().value.set(String(state.returnSeconds));
    }
    clearInterval(this.tick);
    const ms = state.phase === 'answer' ? state.returnMs : state.remainingMs;
    this.countdown.set(ms === undefined ? null : Math.ceil(ms / 1000));
    if (ms && !state.paused && !state.invite) {
      const end = Date.now() + ms;
      this.tick = setInterval(() => {
        const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        this.countdown.set(left);
        if (!left) clearInterval(this.tick);
      }, 150);
    }
    if (state.play) {
      // Translate server timestamps to this screen's clock, including after reconnects.
      state.play.at += Date.now() - state.now;
      if (changed) this.f.seek().value.set(state.play.position);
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
  shortcut(e: KeyboardEvent) {
    const game = this.g();
    if (
      !this.host ||
      !game ||
      !this.connected() ||
      game.invite ||
      e.repeat ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.isComposing ||
      e.defaultPrevented ||
      (e.target instanceof HTMLElement &&
        (e.target.isContentEditable || e.target.closest('input,textarea,select,dialog')))
    )
      return;
    const key = e.key.toLowerCase();
    if (key === 'u' && game.canUndo && !game.paused) this.send('undo');
    else if (game.phase === 'finished') return;
    else if (key === 'p' && game.phase !== 'lobby') this.send('pause', { paused: !game.paused });
    else if (game.paused) return;
    else if (key === 'n' && game.phase === 'answer') this.send('continue');
    else if (key === 'r' && game.phase === 'board' && this.openColumns().size) this.send('random');
    else if (key === 'm' && game.face?.kind && game.face.kind !== 'image')
      this.control(!game.play.playing);
    else if (game.phase === 'question') {
      if (key === 'c' && game.winner) this.send('correct');
      else if (key === 'w' && game.winner) this.send('wrong');
      else if (key === 'b') this.send('gate', { open: !game.open });
      else if (key === 'a') this.send('reveal');
      else if (key === 's') this.send('skip');
      else return;
    } else return;
    e.preventDefault();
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
  newTvCode() {
    this.stopped = true;
    tvSession?.removeItem('quiz-tv');
    location.replace('/tv' + location.search);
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
    clearInterval(this.tick);
    clearTimeout(this.retry);
    this.stopTv?.();
    this.socket?.close();
  }
}
