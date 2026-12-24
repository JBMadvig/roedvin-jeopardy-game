import { Component, input } from '@angular/core';
import { Side, fontFamily } from './board';
import { Media, Playback } from './media';

@Component({ selector: 'app-face', imports: [Media], templateUrl: './face.html' })
export class Face {
  family = fontFamily;
  side = input.required<Side>();
  font = input('sans');
  size = input(48);
  live = input('');
  playback = input<Playback>();
  muted = input(false);
}
