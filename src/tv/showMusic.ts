import type { Mood } from '../game/verdict';

/** Everything is synthesized: no files for the TV to download, and no music to license. */

const LEAD_SECONDS = 0.05;
const HITS_PER_SECOND = 22;

type Note = { at: number; length: number; midi: number; volume: number; wave: OscillatorType; slideTo?: number; vibrato?: boolean };
type Hit = { at: number; volume: number };

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function createBand(context: AudioContext) {
  const out = context.createDynamicsCompressor();
  // The compressor raises everything, and the fanfare would clip
  const master = context.createGain();
  master.gain.value = 0.8;
  out.connect(master).connect(context.destination);

  const play = ({ at, length, midi, volume, wave, slideTo = midi, vibrato }: Note) => {
    const oscillator = context.createOscillator();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency(midi), at);
    oscillator.frequency.exponentialRampToValueAtTime(frequency(slideTo), at + length);
    if (vibrato) {
      const wobble = context.createOscillator();
      const depth = context.createGain();
      wobble.frequency.value = 5.5;
      depth.gain.value = frequency(midi) * 0.03;
      wobble.connect(depth).connect(oscillator.frequency);
      wobble.start(at);
      wobble.stop(at + length);
    }
    // Brass opens up as it is blown
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(500, at);
    filter.frequency.linearRampToValueAtTime(wave === 'sawtooth' ? 2600 : 12000, at + 0.05);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.015);
    gain.gain.setValueAtTime(volume, at + length * 0.6);
    gain.gain.linearRampToValueAtTime(0, at + length);
    oscillator.connect(filter).connect(gain).connect(out);
    oscillator.start(at);
    oscillator.stop(at + length);
  };

  /** Short bursts of noise in a single buffer: hundreds of audio nodes would choke a slow TV. */
  const noise = (start: number, hits: Hit[], decay: number, type: BiquadFilterType, tone: number) => {
    const rate = context.sampleRate;
    const tail = decay * 6;
    const samples = new Float32Array(Math.ceil((Math.max(...hits.map(({ at }) => at)) + tail) * rate));
    for (const { at, volume } of hits) {
      const from = Math.floor(at * rate);
      const to = Math.min(samples.length, from + Math.floor(tail * rate));
      for (let i = from; i < to; i++) samples[i] += (Math.random() * 2 - 1) * volume * Math.exp((from - i) / (decay * rate));
    }
    const buffer = context.createBuffer(1, samples.length, rate);
    buffer.getChannelData(0).set(samples);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = tone;
    source.connect(filter).connect(out);
    source.start(start);
  };

  const chord = (at: number, length: number, notes: number[]) =>
    notes.forEach((midi) => play({ at, length, midi, volume: 0.14, wave: 'sawtooth' }));
  const cymbal = (at: number, volume = 0.5) => noise(at, [{ at: 0, volume }], 0.35, 'highpass', 5000);
  const drum = (at: number, midi: number) => play({ at, length: 0.22, midi, slideTo: midi - 12, volume: 0.7, wave: 'sine' });
  const applause = (start: number, seconds: number, clapsPerSecond: number) =>
    noise(
      start,
      Array.from({ length: seconds * clapsPerSecond }, () => {
        const at = Math.random() * seconds;
        return { at, volume: 0.5 * Math.random() * Math.min(1, at * 3, (seconds - at) / 1.5) };
      }),
      0.012,
      'bandpass',
      1400,
    );

  return {
    drumRoll(start: number, seconds: number) {
      const hits = Array.from({ length: Math.floor(seconds * HITS_PER_SECOND) }, (_, i) => {
        const at = i / HITS_PER_SECOND;
        return { at, volume: (0.4 + 1.4 * (at / seconds) ** 2) * (i % 2 ? 0.75 : 1) };
      });
      noise(start, hits, 0.03, 'bandpass', 1100);
    },

    verdict: {
      star(at) {
        [0, 0.14, 0.28].forEach((delay) => chord(at + delay, 0.12, [55, 59, 62, 67]));
        chord(at + 0.44, 0.3, [57, 60, 65, 69]);
        chord(at + 0.76, 1.7, [48, 60, 64, 67, 72]);
        cymbal(at);
        cymbal(at + 0.76, 0.7);
        applause(at + 0.9, 5, 90);
      },
      happy(at) {
        chord(at, 0.16, [55, 59, 62, 67]);
        chord(at + 0.22, 1.2, [48, 60, 64, 67, 72]);
        cymbal(at + 0.22);
        applause(at + 0.5, 3, 50);
      },
      /** The drums after a bad joke. */
      wink(at) {
        drum(at, 52);
        drum(at + 0.17, 47);
        drum(at + 0.42, 40);
        cymbal(at + 0.42);
      },
      /** A sad trombone. */
      dizzy(at) {
        [58, 57, 56].forEach((midi, i) => play({ at: at + i * 0.42, length: 0.36, midi, slideTo: midi - 0.6, volume: 0.35, wave: 'sawtooth' }));
        play({ at: at + 1.26, length: 1.5, midi: 55, slideTo: 53, volume: 0.35, wave: 'sawtooth', vibrato: true });
      },
      /** Crickets. */
      asleep(at) {
        for (let chirp = 0; chirp < 5; chirp++)
          for (let pulse = 0; pulse < 4; pulse++)
            play({ at: at + 0.3 + chirp * 0.75 + pulse * 0.055, length: 0.04, midi: 108, volume: 0.22, wave: 'sine' });
      },
    } satisfies Record<Mood, (at: number) => void>,
  };
}

/** A drum roll and then the music for that mood. Returns a function that cuts it short. */
export function playShow(rollMs: number, mood: Mood) {
  if (!('AudioContext' in window)) return () => {};
  const context = new AudioContext();
  const band = createBand(context);
  const start = context.currentTime + LEAD_SECONDS;
  band.drumRoll(start, rollMs / 1000);
  band.verdict[mood](start + rollMs / 1000);
  return () => void context.close();
}
