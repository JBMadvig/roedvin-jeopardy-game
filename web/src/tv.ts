// The TV entry loads the same room and media controls without lazy imports.
import 'abortcontroller-polyfill/dist/abortcontroller-polyfill-only';
import 'core-js/modules/es.array.flat';
import 'core-js/modules/es.array.flat-map';
import 'core-js/modules/es.promise.finally';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { App } from './app/app';
import { Room } from './app/room';

bootstrapApplication(App, {
  providers: [
    provideRouter([
      { path: 'tv', data: { role: 'live' }, component: Room },
      // Return to the regular app when the user follows a home link.
      {
        path: '',
        pathMatch: 'full',
        component: App,
        canActivate: [
          () => {
            location.assign('/');
            return false;
          },
        ],
      },
    ]),
  ],
}).catch((error) => console.error(error));
