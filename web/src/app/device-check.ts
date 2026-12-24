import { Component, inject, OnDestroy, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { gameSocket, t } from './common';

@Component({
  selector: 'app-device-check',
  styleUrl: './device-check.css',
  templateUrl: './device-check.html',
})
export class DeviceCheck implements OnDestroy {
  t = t;
  status = signal<'connecting' | 'ready' | 'confirmed' | 'closed'>('connecting');
  socket = gameSocket();
  constructor() {
    const token = inject(ActivatedRoute).snapshot.fragment;
    this.socket.onopen = () => this.socket.send(JSON.stringify({ role: 'probe', token }));
    this.socket.onmessage = (e) => {
      const data = JSON.parse(e.data);
      this.status.set(data.error ? 'closed' : data.confirmed ? 'confirmed' : 'ready');
    };
    this.socket.onclose = () => this.status.set('closed');
  }
  pulse() {
    if (this.socket.readyState === WebSocket.OPEN)
      this.socket.send(JSON.stringify({ type: 'pulse' }));
  }
  fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  }
  ngOnDestroy() {
    this.socket.close();
  }
}
