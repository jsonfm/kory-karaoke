import type { Mood } from '../game/verdict';
import asleep from './music/asleep.mp3';
import dizzy from './music/dizzy.mp3';
import happy from './music/happy.mp3';
import roll from './music/roll.mp3';
import star from './music/star.mp3';
import waiting from './music/waiting.mp3';
import wink from './music/wink.mp3';

/** The length of waiting.mp3 without its margin, which repeats the start. */
const LOOP_SECONDS = 48;
/** Inside that margin, so the jump back is not heard. */
const LOOP_START = 0.2;
const FADE_SECONDS = 0.4;

type Piece = 'roll' | Mood | 'waiting';

/** `tools/show-music` composes them. */
const URLS: Record<Piece, string> = { roll, star, happy, wink, dizzy, asleep, waiting };

/** Kept compressed: decoded, they would take 27 MB of the TV's memory. */
const downloads: Partial<Record<Piece, Promise<ArrayBuffer | undefined>>> = {};

/** Call it before the song ends, so the drum roll starts with the results. */
export function downloadMusic() {
  for (const piece of Object.keys(URLS) as Piece[]) {
    downloads[piece] ??= fetch(URLS[piece])
      .then((response) => response.arrayBuffer())
      .catch(() => (downloads[piece] = undefined));
  }
}

/** A drum roll, the music for that mood, and a quiet loop until someone picks what comes next. */
export function playShow(rollMs: number, mood: Mood) {
  if (!('AudioContext' in window)) return;
  const context = new AudioContext();
  const volume = context.createGain();
  volume.connect(context.destination);

  /** Returns when it ends. */
  const play = async (piece: Piece, at: number) => {
    const file = await downloads[piece];
    if (!file || context.state === 'closed') return at;
    const source = context.createBufferSource();
    // Decoding empties the file it receives
    source.buffer = await context.decodeAudioData(file.slice(0));
    source.loop = piece === 'waiting';
    source.loopStart = LOOP_START;
    source.loopEnd = LOOP_START + LOOP_SECONDS;
    source.connect(volume);
    source.start(at);
    return at + source.buffer.duration;
  };
  const start = context.currentTime;
  play('roll', start);
  play(mood, start + rollMs / 1000).then((end) => play('waiting', end));
  return {
    pause: (on: boolean) => void (on ? context.suspend() : context.resume()),
    stop() {
      volume.gain.setTargetAtTime(0, context.currentTime, FADE_SECONDS / 4);
      setTimeout(() => context.close(), FADE_SECONDS * 1000);
    },
  };
}
