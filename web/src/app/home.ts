import { Component, inject, signal } from '@angular/core';
import { form, FormField, maxLength } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { pb, t, user } from './common';

@Component({ imports: [RouterLink, FormField], templateUrl: './home.html' })
export class Home {
  t = t;
  user = user;
  router = inject(Router);
  login = this.router.url === '/login';
  register = signal(false);
  busy = signal(false);
  error = signal('');
  fields = signal({ email: '', password: '', code: '' });
  f = form(this.fields, (path) => maxLength(path.code, 6));
  async enter() {
    const { email, password, code } = this.fields();
    if (!this.login) {
      if (!/^\d{6}$/.test(code)) return this.error.set(t('Enter six digits', 'Indtast seks cifre'));
      await this.router.navigate(['/play', code]);
      return;
    }
    this.busy.set(true);
    try {
      if (this.register())
        await pb.collection('users').create({ email, password, passwordConfirm: password });
      await pb.collection('users').authWithPassword(email, password);
      await this.router.navigateByUrl('/boards');
    } catch {
      this.error.set(
        this.register()
          ? t(
              'Registration failed. Check your email and use at least 8 characters.',
              'Kunne ikke oprette konto. Tjek din e-mail og brug mindst 8 tegn.',
            )
          : t(
              'Login failed. Check your email and password.',
              'Login mislykkedes. Tjek din e-mail og adgangskode.',
            ),
      );
    } finally {
      this.busy.set(false);
    }
  }
}
