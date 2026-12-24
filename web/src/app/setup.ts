import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import QRCode from 'qrcode';
import { gameSocket, pb, present, t } from './common';
import { exportBoard } from './board-files';
import { WifiStatus, WifiSwitch } from './wifi-switch';

interface Issue {
  index: number;
  side: 'question' | 'answer';
  kind: 'answer' | 'question' | 'external' | 'missing' | 'unavailable';
  category: string;
  points: number;
}
interface Report {
  title: string;
  editable: boolean;
  backup: boolean;
  questions: number;
  answers: number;
  empty: number;
  missing: number;
  unavailable: number;
  external: number;
  issues: Issue[];
}

@Component({
  selector: 'app-setup',
  imports: [RouterLink, WifiSwitch],
  styleUrl: './setup.css',
  templateUrl: './setup.html',
})
export class Setup implements OnDestroy {
  t = t;
  id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  report = signal<Report | null>(null);
  origin = signal(location.origin);
  wifi = signal<WifiStatus | undefined>(undefined);
  local = computed(
    () =>
      this.origin() === location.origin &&
      ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname),
  );
  link = signal('');
  qr = signal('');
  devices = signal(0);
  pulses = signal(0);
  error = signal('');
  disconnected = signal(false);
  busy = signal(false);
  socket?: WebSocket;
  constructor() {
    this.connect();
  }
  share(enabled: boolean) {
    this.socket?.send(JSON.stringify({ type: 'wifi', enabled }));
  }
  connect() {
    let key = '';
    this.disconnected.set(false);
    this.report.set(null);
    this.devices.set(0);
    this.pulses.set(0);
    this.qr.set('');
    this.error.set('');
    const ws = (this.socket = gameSocket());
    ws.onopen = () =>
      ws.send(JSON.stringify({ role: 'setup', board: this.id, token: pb.authStore.token }));
    ws.onmessage = async (e) => {
      const data = JSON.parse(e.data);
      if (data.error) {
        this.error.set(
          t(
            'Unable to check this board. Check access and sign in again.',
            'Kan ikke tjekke spillet. Tjek din adgang og log ind igen.',
          ),
        );
        ws.close();
      } else if (data.report || data.network) {
        if (data.report) {
          this.report.set(data.report);
          key = data.key;
        }
        this.wifi.set(data.wifi);
        this.origin.set(data.origin || location.origin);
        const link = this.origin() + '/check#' + key;
        this.link.set(link);
        this.qr.set('');
        if (!this.local()) {
          const qr = await QRCode.toDataURL(link, { width: 280, margin: 4 });
          if (this.socket === ws && this.link() === link) this.qr.set(qr);
        }
      } else {
        this.devices.set(data.devices);
        this.pulses.set(data.pulses);
      }
    };
    ws.onclose = () => this.disconnected.set(true);
  }
  describe(issue: Issue) {
    switch (issue.kind) {
      case 'missing':
        return t('Missing file', 'Mangler fil');
      case 'question':
        return t('Missing question', 'Mangler spørgsmål');
      case 'answer':
        return t('Missing answer', 'Mangler svar');
      case 'unavailable':
        return t('Upload unavailable', 'Upload ikke tilgængelig');
      case 'external':
        return t('Needs internet', 'Kræver internet');
    }
  }
  async run(action: 'zip' | 'rehearse' | 'present') {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (action === 'zip') {
        await exportBoard(this.id, 'zip');
        this.busy.set(false);
      } else await present(this.id, action === 'rehearse');
    } catch (e) {
      this.error.set((e as Error).message);
      this.busy.set(false);
    }
  }
  ngOnDestroy() {
    this.socket?.close();
  }
}
