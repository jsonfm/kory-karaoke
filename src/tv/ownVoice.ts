import type { VoiceFrame } from './calibration';
import { MIN_VOLUME } from '../shared/protocol';

// The distances in decibels come from simulated rooms with three phones, not from real ones
/** Voice frames in the rests of a song: two seconds to know how loud a phone hears the music, and ten to follow a change of volume. */
const MUSIC_FRAMES = 50;
const RECENT_FRAMES = 250;
const VOICE_OVER_MUSIC = 7;
/** If a phone's loudest notes are closer than this to the limit, it learned someone talking in the rests and not the music. */
const LIMIT_UNDER_LOUDEST = 8;
const LOUDEST_SHARE = 0.1;
/** A voice reaches the other phones at least this much quieter than its own. */
const LEAK_UNDER_SINGER = 8;
/** Phones send a frame every 40 ms, and not at the same time. */
const SAME_MOMENT_MS = 100;
/** iOS can send pure silence, which has no decibels. */
const SILENCE = -80;

const decibels = (volume: number) => Math.max(SILENCE, 20 * Math.log10(volume));

type Phone = {
  /** How loud it hears the music in the rests. */
  music: number;
  restFrames: number;
  /** How many frames outside the rests had each loudness, from 0 dB down. */
  loudness: number[];
  noteFrames: number;
  last?: { time: number; pitch: number | null; overMusic: number };
};

/**
 * Tells each singer's voice from the TV and from the other singers, which their phone hears too.
 * Nobody has to measure anything: all the phones hear the same music in the rests of the song, and that shows how sensitive each one is.
 */
export function createOwnVoice() {
  const phones = new Map<string, Phone>();

  const loudest = ({ loudness, noteFrames }: Phone) => {
    let level = 0;
    for (let louder = loudness[0] ?? 0; louder < noteFrames * LOUDEST_SHARE; louder += loudness[level] ?? 0) level++;
    return -level;
  };

  return {
    /** The note of this phone's singer, or null when it hears something else. `isRest` is whether the song asks nobody to sing. */
    hear(phoneId: string, { time, pitch, volume }: VoiceFrame, isRest: boolean) {
      const phone = phones.get(phoneId) ?? { music: 0, restFrames: 0, loudness: [], noteFrames: 0 };
      phones.set(phoneId, phone);
      const level = decibels(volume);
      if (isRest) {
        phone.restFrames++;
        phone.music += (level - phone.music) / Math.min(phone.restFrames, RECENT_FRAMES);
      } else {
        phone.noteFrames++;
        const step = Math.max(0, Math.round(-level));
        phone.loudness[step] = (phone.loudness[step] ?? 0) + 1;
      }

      if (phone.restFrames < MUSIC_FRAMES) return volume >= MIN_VOLUME ? pitch : null;
      const overMusic = level - phone.music;
      phone.last = { time, pitch, overMusic };
      const limit = Math.min(phone.music + VOICE_OVER_MUSIC, Math.max(decibels(MIN_VOLUME), loudest(phone) - LIMIT_UNDER_LOUDEST));
      if (pitch === null || level < limit) return null;
      const isLeak = [...phones.values()].some(
        ({ last }) =>
          last !== undefined && last.pitch !== null &&
          Math.abs(time - last.time) < SAME_MOMENT_MS &&
          Math.abs(pitch - last.pitch) < 1 &&
          overMusic < last.overMusic - LEAK_UNDER_SINGER,
      );
      return isLeak ? null : pitch;
    },

    /** Another song, or the same one at another volume. */
    forget: () => phones.clear(),
  };
}
