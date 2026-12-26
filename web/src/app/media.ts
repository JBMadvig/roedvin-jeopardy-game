import {
  Component,
  computed,
  effect,
  ElementRef,
  input,
  OnDestroy,
  signal,
  viewChild,
} from '@angular/core';
import { pb, t } from './common';
import { Side, youtubeId } from './board';

export interface Playback {
  at: number;
  playing: boolean;
  position: number;
}
let iframeAPI: Promise<void>;
function loadYoutube() {
  return (iframeAPI ??= new Promise((resolve, reject) => {
    Object.assign(window, { onYouTubeIframeAPIReady: resolve });
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = reject;
    document.head.appendChild(script);
  }));
}

@Component({ selector: 'app-media', templateUrl: './media.html' })
export class Media implements OnDestroy {
  t = t;
  side = input.required<Side>();
  live = input('');
  playback = input<Playback>();
  muted = input(false);
  url = signal('');
  failed = signal(false);
  blocked = signal(false);
  silentVideo = signal(false);
  html = viewChild<ElementRef<HTMLMediaElement>>('html');
  frame = viewChild<ElementRef<HTMLElement>>('frame');
  yt = signal<YT.Player | undefined>(undefined);
  // Editing the clue text should not seek a playing preview back to its start.
  start = computed(() => this.side().start);
  end = computed(() => this.side().end);
  asset = computed(() => this.side().asset);
  source = computed(() => this.side().asset || this.side().url);
  youtube = computed(() => (this.side().kind === 'youtube' ? youtubeId(this.side().url) : ''));
  private position = signal(0);
  private duration = signal(0);
  progress = computed(() => {
    const { kind } = this.side();
    if (!this.playback() || this.failed() || (kind !== 'video' && kind !== 'youtube')) return null;
    const start = this.start();
    const end = Math.min(this.end() || Infinity, this.duration() || Infinity);
    if (!Number.isFinite(end) || end <= start) return null;
    const position = Math.max(start, Math.min(this.position(), end));
    const seconds = Math.ceil(end - position);
    const time = Math.floor(seconds / 60) + ':' + ('0' + (seconds % 60)).slice(-2);
    return {
      percent: ((position - start) / (end - start)) * 100,
      remaining: time + ' ' + t('left', 'tilbage'),
    };
  });
  timer = setInterval(() => this.clip(), 150);
  constructor() {
    effect((onCleanup) => {
      const source = this.source(),
        live = this.live(),
        asset = this.asset();
      this.failed.set(false);
      this.blocked.set(false);
      this.silentVideo.set(false);
      this.position.set(0);
      this.duration.set(0);
      if (!asset) {
        this.url.set(source);
        return;
      }
      if (live) {
        this.url.set('/game/media/' + live + '/' + asset);
        return;
      }
      let active = true;
      this.url.set('');
      pb.files
        .getToken()
        .then((token) => {
          if (active)
            this.url.set('/api/files/assets/' + asset + '?token=' + encodeURIComponent(token));
        })
        .catch(() => this.failed.set(true));
      onCleanup(() => (active = false));
    });
    effect((cleanup) => {
      const frame = this.frame()?.nativeElement,
        id = this.youtube();
      if (!frame || !id) return;
      let active = true,
        player: YT.Player | undefined;
      loadYoutube()
        .then(() => {
          if (!active) return;
          const mount = document.createElement('div');
          frame.textContent = '';
          frame.appendChild(mount);
          player = new YT.Player(mount, {
            videoId: id,
            width: '100%',
            height: '100%',
            playerVars: {
              origin: location.origin,
              playsinline: 1,
              controls: this.playback() ? 0 : 1,
              start: this.side().start || 0,
            },
            events: {
              onReady: ({ target }) => {
                if (active) this.yt.set(target);
              },
              onError: () => this.failed.set(true),
              onAutoplayBlocked: () => this.blocked.set(true),
            },
          });
        })
        .catch(() => this.failed.set(true));
      cleanup(() => {
        active = false;
        player?.destroy();
        this.yt.set(undefined);
      });
    });
    effect(() => {
      const media = this.html()?.nativeElement,
        yt = this.yt(),
        muted = this.muted();
      if (media) media.muted = muted || this.silentVideo();
      if (yt) muted ? yt.mute() : yt.unMute();
    });
    effect(() => this.sync());
  }
  sync() {
    const p = this.playback(),
      start = this.start(),
      media = this.html()?.nativeElement,
      yt = this.yt();
    let time = p?.position ?? start;
    if (p?.playing) time += Math.max(0, Date.now() - p.at) / 1000;
    time = Math.max(start || 0, time || 0);
    const end = this.end() || media?.duration || yt?.getDuration() || Infinity;
    const play = p?.playing && time < end;
    if (media) {
      // Some TV browsers defer even metadata until play(). Seek again on loadedmetadata.
      if (media.readyState && Math.abs(media.currentTime - time) > (media.paused ? 0.01 : 0.35))
        media.currentTime = Math.min(time, end);
      if (play && p) {
        if (media.paused) void this.playNative(media, p);
      } else if (p) {
        media.pause();
        this.blocked.set(false);
      }
    }
    if (yt && p) {
      if (Math.abs(yt.getCurrentTime() - time) > 0.4) yt.seekTo(Math.min(time, end), true);
      if (play) yt.playVideo();
      else yt.pauseVideo();
    }
  }
  private async playNative(media: HTMLMediaElement, command: Playback) {
    try {
      await media.play();
      if (this.playback() === command) this.blocked.set(false);
    } catch (error) {
      if (this.playback() !== command || this.html()?.nativeElement !== media) return;
      if (!(error instanceof DOMException) || error.name !== 'NotAllowedError') return;
      // A host click isn't a user gesture on the TV. Keep video moving if sound is blocked.
      if (media instanceof HTMLVideoElement && !media.muted && !this.muted()) {
        this.silentVideo.set(true);
        media.muted = true;
        await this.playNative(media, command);
      } else {
        this.blocked.set(true);
      }
    }
  }
  enable() {
    this.blocked.set(false);
    this.silentVideo.set(false);
    const media = this.html()?.nativeElement;
    if (media) media.muted = this.muted();
    this.sync();
  }
  clip() {
    const { start, end } = this.side();
    const el = this.html()?.nativeElement,
      yt = this.yt();
    if (el && !el.paused) {
      if (el.currentTime < start) el.currentTime = start;
      if (end && el.currentTime >= end) el.pause();
    }
    if (yt && yt.getPlayerState() === 1 && end && yt.getCurrentTime() >= end) yt.pauseVideo();
    // Sample the local player so buffering and blocked autoplay don't advance the bar.
    if (!this.playback()) return;
    if (el instanceof HTMLVideoElement) {
      this.position.set(el.currentTime);
      this.duration.set(el.duration);
    } else if (yt) {
      this.position.set(yt.getCurrentTime());
      this.duration.set(yt.getDuration());
    }
  }
  ngOnDestroy() {
    clearInterval(this.timer);
  }
}
