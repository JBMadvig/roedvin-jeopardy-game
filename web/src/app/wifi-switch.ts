import { Component, input, output } from '@angular/core';
import { t } from './common';

export interface WifiStatus {
  state: 'unavailable' | 'off' | 'busy' | 'on';
  reason?: 'noWifi' | 'portBusy' | 'failed' | 'changed' | 'expired';
}

@Component({
  selector: 'app-wifi-switch',
  styleUrl: './wifi-switch.css',
  templateUrl: './wifi-switch.html',
})
export class WifiSwitch {
  t = t;
  wifi = input.required<WifiStatus>();
  compact = input(false);
  toggleWifi = output<boolean>();

  hint() {
    switch (this.wifi().reason) {
      case 'noWifi':
        return t(
          'Connect your Mac to a private Wi-Fi network and try again.',
          'Forbind din Mac til et privat wi-fi-netværk, og prøv igen.',
        );
      case 'portBusy':
        return t(
          'Port 8789 is in use. Close the other service and retry.',
          'Port 8789 er optaget. Luk den anden tjeneste, og prøv igen.',
        );
      case 'failed':
        return t('Check Docker and try again.', 'Tjek Docker, og prøv igen.');
      case 'expired':
        return t('Sharing stopped after 8 hours.', 'Deling stoppede efter 8 timer.');
      case 'changed':
        return t(
          'Sharing stopped. Check your network before restarting.',
          'Deling stoppede. Tjek netværket, før du starter igen.',
        );
      default:
        return t(
          'Only share on trusted, private Wi-Fi.',
          'Del kun på et privat wi-fi-netværk, du stoler på.',
        );
    }
  }
}
