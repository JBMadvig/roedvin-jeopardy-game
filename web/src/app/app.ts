import { Component, effect } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { da, pb, t, user } from './common';

@Component({ selector: 'app-root', imports: [RouterOutlet, RouterLink], templateUrl: './app.html' })
export class App {
  da = da;
  t = t;
  user = user;
  guest = location.port === '8789';
  constructor() {
    effect(() => {
      document.documentElement.lang = da() ? 'da' : 'en';
      localStorage.setItem('language', document.documentElement.lang);
    });
  }
  toggle() {
    da.update((v) => !v);
  }
  logout() {
    pb.authStore.clear();
    location.assign('/');
  }
}
