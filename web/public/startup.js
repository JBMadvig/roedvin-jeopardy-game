// Keep this a classic script so TVs that can't parse the app can still show help.
(function () {
  if (location.pathname === '/tv') {
    document.documentElement.classList.add('tv');
    // Keep the status outside app-root. Bootstrap can clear that element
    // before routing or the first render fails.
    var help = document.getElementById('tv-start') || document.createElement('section');
    if (!help.parentNode) document.body.appendChild(help);
    var watch = new MutationObserver(function () {
      if (!document.querySelector('app-room .arena .brand')) return;
      watch.disconnect();
      clearTimeout(timeout);
      help.remove();
    });
    watch.observe(document.querySelector('app-root'), { childList: true, subtree: true });
    var da = /^da/i.test(navigator.language);
    var engine = /(?:Chrome|Chromium)\/(\d+)/.exec(navigator.userAgent);
    var platform = /Tizen[ /]([\d.]+)/i.exec(navigator.userAgent);
    var version = document.createElement('b');
    version.textContent = [platform && 'Tizen ' + platform[1], engine && 'Chromium ' + engine[1]]
      .filter(Boolean)
      .join(' · ');
    help.appendChild(version);
    var timeout = setTimeout(function () {
      help.className = 'box tv-help';
      help.setAttribute('role', 'alert');
      help.textContent = '';
      var title = document.createElement('h2');
      title.textContent = da ? 'TV-visningen starter ikke' : 'TV view hasn’t started';
      help.appendChild(title);
      var hint = document.createElement('p');
      hint.textContent = da
        ? 'Vælg Åbn storskærm på computeren og brug HDMI eller AirPlay.'
        : 'Select Open live board on the computer and use HDMI or AirPlay.';
      help.appendChild(hint);
      help.appendChild(version);
    }, 8000);
  }

  // Angular reads these before it can render the TV route.
  if (typeof globalThis === 'undefined') window.globalThis = window;
  if (!Object.hasOwn) {
    Object.defineProperty(Object, 'hasOwn', {
      value: function (object, key) {
        return Object.prototype.hasOwnProperty.call(object, key);
      },
      configurable: true,
      writable: true,
    });
  }
  if (!window.queueMicrotask) {
    window.queueMicrotask = function (callback) {
      Promise.resolve()
        .then(callback)
        .catch(function (error) {
          setTimeout(function () {
            throw error;
          });
        });
    };
  }
})();
