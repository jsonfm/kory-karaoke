import type { VideoTime } from './singing';

const START_TIMEOUT_MS = 8000;

const BLOCKED = /^[\d.]+$/.test(location.hostname)
  ? 'YouTube bloquea este video porque la página se abrió con una IP. Ábrela con localhost o desde la web publicada.'
  : 'Este video no existe o su dueño no permite usarlo fuera de YouTube.';

/** The browser's own player failed. A lighter video may still work. */
export const PLAYER_FAILED = 5;

const ERRORS: Record<number, string> = {
  2: 'El enlace del video no es válido.',
  [PLAYER_FAILED]: 'El navegador de la TV no pudo reproducir este video.',
  100: 'El video ya no existe o es privado.',
  101: BLOCKED,
  150: BLOCKED,
  153: 'YouTube no reconoció el origen de la página (error 153).',
};

const RESOLUTIONS: Record<string, string> = {
  tiny: '144p', small: '240p', medium: '360p', large: '480p', hd720: '720p', hd1080: '1080p', hd1440: '1440p', hd2160: '2160p',
};

function loadApi(): Promise<typeof YT> {
  return new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    (window as unknown as { onYouTubeIframeAPIReady(): void }).onYouTubeIframeAPIReady = () => resolve(window.YT);
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => reject(new Error('No se pudo cargar YouTube. Revisa el internet de la TV.'));
    document.head.appendChild(script);
  });
}

export type VideoPlayer = {
  load(videoId: string, startSeconds: number): void;
  play(): void;
  /** Some TV browsers only count a press inside YouTube's frame. This sends the next one there and tries to play. */
  retryWithPress(): void;
  pause(): void;
  stop(): void;
  seekTo(time: number): void;
  /** From 0 to 100. */
  setVolume(volume: number): void;
  videoTime(): VideoTime;
  quality(): string;
  /** Second of the video up to which it is downloaded. */
  loadedUntil(): number;
  position(): { playing: boolean; time: number; duration: number };
};

export async function createVideoPlayer(
  element: HTMLElement,
  events: { onError(message: string, code?: number): void; onBlocked(): void; onStalled(): void; onPlaying(video: { title: string; author: string }): void; onEnded(): void; onChange(): void },
): Promise<VideoPlayer> {
  const api = await loadApi();
  let startTimer: number | undefined;

  const player = await new Promise<YT.Player>((resolve) => {
    const created: YT.Player = new api.Player(element, {
      width: '100%',
      height: '100%',
      playerVars: {
        controls: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        playsinline: 1,
        rel: 0,
        origin: location.origin,
      },
      events: {
        onReady: () => resolve(created),
        onStateChange: ({ data }) => {
          if (data === api.PlayerState.ENDED) return events.onEnded();
          events.onChange();
          if (data !== api.PlayerState.PLAYING) return;
          clearTimeout(startTimer);
          created.getIframe().blur();
          // Undocumented: turns off automatic captions, which would cover the lyrics
          (created as unknown as { unloadModule?(name: string): void }).unloadModule?.('captions');
          events.onPlaying(created.getVideoData());
        },
        onAutoplayBlocked: () => {
          clearTimeout(startTimer);
          events.onBlocked();
        },
        onError: ({ data }) => {
          clearTimeout(startTimer);
          events.onError(ERRORS[data] ?? `YouTube devolvió el error ${data}.`, data);
        },
      },
    });
  });

  return {
    load(videoId, startSeconds) {
      clearTimeout(startTimer);
      startTimer = window.setTimeout(events.onStalled, START_TIMEOUT_MS);
      player.loadVideoById(videoId, startSeconds);
    },
    play: () => player.playVideo(),
    retryWithPress() {
      if (document.activeElement === document.body) player.getIframe().focus();
      player.playVideo();
    },
    pause: () => player.pauseVideo(),
    stop() {
      clearTimeout(startTimer);
      player.stopVideo();
      player.getIframe().blur();
    },
    setVolume: (volume) => player.setVolume(volume),
    seekTo: (time) => player.seekTo(Math.max(0, time), true),
    videoTime: () => ({
      time: player.getCurrentTime() || 0,
      advancing: player.getPlayerState() === api.PlayerState.PLAYING,
    }),
    quality: () => RESOLUTIONS[player.getPlaybackQuality()] ?? '',
    loadedUntil: () => (player.getVideoLoadedFraction() || 0) * (player.getDuration() || 0),
    position: () => ({
      playing: [api.PlayerState.PLAYING, api.PlayerState.BUFFERING].includes(player.getPlayerState()),
      time: player.getCurrentTime() || 0,
      duration: player.getDuration() || 0,
    }),
  };
}
