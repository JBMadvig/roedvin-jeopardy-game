import { Component, computed, input } from '@angular/core';
import { t } from './common';

@Component({
  selector: 'app-tv-code',
  styleUrl: './tv-code.css',
  templateUrl: './tv-code.html',
})
export class TvCode {
  t = t;
  pin = input.required<string>();
  digits = computed(() => this.pin().split(''));
}
