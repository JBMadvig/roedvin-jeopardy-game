import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { form, FormField, maxLength, pattern } from '@angular/forms/signals';
import { t } from './common';

@Component({
  imports: [FormField],
  selector: 'app-tv-connect',
  styleUrl: './tv-connect.css',
  templateUrl: './tv-connect.html',
})
export class TvConnect {
  t = t;
  screens = input.required<number>();
  liveLink = input.required<string>();
  address = input.required<string>();
  local = input.required<boolean>();
  pair = output<string>();
  disconnect = output<void>();
  dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  pin = signal('');
  field = form(this.pin, (path) => {
    maxLength(path, 4);
    pattern(path, /^[0-9]{4}$/);
  });
  pending = signal(false);
  error = signal<'invalid' | 'limited' | ''>('');

  open() {
    this.pin.set('');
    this.error.set('');
    this.dialog().nativeElement.showModal();
  }
  submit() {
    if (this.pending() || !this.pin() || this.field().invalid()) return;
    this.error.set('');
    this.pending.set(true);
    this.pair.emit(this.pin());
  }
  result(value: 'paired' | 'invalid' | 'limited') {
    this.pending.set(false);
    this.pin.set('');
    if (value === 'paired') this.dialog().nativeElement.close();
    else this.error.set(value);
  }
}
