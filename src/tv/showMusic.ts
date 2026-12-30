import type { Mood } from '../game/verdict';
import asleep from './music/asleep.mp3';
import dizzy from './music/dizzy.mp3';
import happy from './music/happy.mp3';
import roll from './music/roll.mp3';
import star from './music/star.mp3';
import wink from './music/wink.mp3';

type Piece = 'roll' | Mood;

/** `tools/show-music` composes them. */
const URLS: Record<Piece, string> = { roll, star, happy, wink, dizzy, asleep };

/** Kept compressed: decoded, they would take 17 MB of the TV's memory. */
const downloads: Partial<Record<Piece, Promise<ArrayBuffer | undefined>>> = {};

/** Call it before the song ends, so the drum roll starts with the results. */
export function downloadMusic() {
  for (const piece of Object.keys(URLS) as Piece[]) {
    downloads[piece] ??= fetch(URLS[piece])
      .then((response) => response.arrayBuffer())
      .catch(() => (downloads[piece] = undefined));
  }
}

/** A drum roll and then the music for that mood. Returns a function that cuts it short. */
export function playShow(rollMs: number, mood: Mood) {
  if (!('AudioContext' in window)) return () => {};
  const context = new AudioContext();
  const play = async (piece: Piece, at: number) => {
    const file = await downloads[piece];
    if (!file || context.state === 'closed') return;
    const source = context.createBufferSource();
    // Decoding empties the file it receives
    source.buffer = await context.decodeAudioData(file.slice(0));
    source.connect(context.destination);
    source.start(at);
  };
  const start = context.currentTime;
  play('roll', start);
  play(mood, start + rollMs / 1000);
  return () => void context.close();
}
