import type { Heard } from '../shared/Kory';
import { createSignal, onCleanup } from 'solid-js';
import { t } from '../shared/language';
import type { Texts } from '../shared/texts/es';
import { detectPitch, volume } from './pitch';

const FRAME_MS = 40;
const WINDOW = 2048;
/** With the call filters off, an iPhone hands over a voice some 17 dB too quiet: held notes measured -50 dB. */
const IPHONE_GAIN = 7;
/** Keeps out the song playing on the TV, which would score by itself. */
const MIN_VOLUME = 0.012;
const QUIETEST_DB = -60;
const LOUDEST_DB = -12;
/** A working microphone always picks up some noise. */
const DEAD_MS = 2000;
/** Bridges the breaths between words. */
const NOTE_HOLD_MS = 1200;

/** Session storage: the room where the microphone was open, to notice a reload mid-song. */
const OPEN_KEY = 'karaoke.microphone-open';

type FilterName = keyof Texts['microphoneTest']['filterNames'];
/** What the browser really opened, which may differ from what was asked. */
type Input = { label: string; sampleRate: number; filters: FilterName[] };
type Frame = { time: number; pitch: number | null; volume: number };
type Capture = { input: Input; voice: MediaStream; stop(): void };

/** `level` goes from 0 to 1. `pitch` is a MIDI note, or null when the sound is not a note that can score. */
const NOTHING: Heard = { level: 0, pitch: null };

/** In decibels, because a voice held away from the phone barely moves a linear scale. */
const loudness = (volume: number) =>
  Math.min(1, Math.max(0, (20 * Math.log10(volume) - QUIETEST_DB) / (LOUDEST_DB - QUIETEST_DB)));
export const decibels = (level: number) => Math.round(QUIETEST_DB + level * (LOUDEST_DB - QUIETEST_DB));
/** Below this level no note is looked for. */
export const NOTE_LEVEL = loudness(MIN_VOLUME);

/** Must be called from a tap. */
async function startCapture(measuring: () => boolean, onFrame: (frame: Frame) => void): Promise<Capture> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(t().microphone.needsHttps);
  }
  const context = new AudioContext();
  const stream = await navigator.mediaDevices
    // Call filters erase long notes, which here are the song
    .getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
    .catch((error: DOMException) => {
      void context.close();
      throw new Error(
        error.name === 'NotAllowedError'
          ? t().microphone.notAllowed
          : t().microphone.failed,
      );
    });
  await context.resume();

  const analyser = context.createAnalyser();
  analyser.fftSize = WINDOW;
  const gain = context.createGain();
  gain.gain.value = /iPhone/.test(navigator.userAgent) ? IPHONE_GAIN : 1;
  context.createMediaStreamSource(stream).connect(gain).connect(analyser);
  // Enough volume to score is still far below the music: -33 dB on an iPhone. This brings any voice to about -13 dB.
  const leveler = context.createDynamicsCompressor();
  leveler.threshold.value = -40;
  leveler.knee.value = 10;
  leveler.ratio.value = 12;
  const boost = context.createGain();
  boost.gain.value = 2.5;
  const output = context.createMediaStreamDestination();
  gain.connect(leveler).connect(boost).connect(output);
  const samples = new Float32Array(WINDOW);
  const halfWindow = (WINDOW / context.sampleRate) * 500;

  const timer = setInterval(() => {
    // iOS suspends audio on a call or when switching apps
    if (context.state !== 'running') return void context.resume();
    analyser.getFloatTimeDomainData(samples);
    const loud = volume(samples);
    onFrame({
      time: performance.now() - halfWindow,
      pitch: loud >= MIN_VOLUME || measuring() ? detectPitch(samples, context.sampleRate) : null,
      volume: loud,
    });
  }, FRAME_MS);

  let screenLock: WakeLockSentinel | undefined;
  const keepScreenOn = () => {
    if (document.visibilityState !== 'visible') return;
    navigator.wakeLock?.request('screen').then((lock) => (screenLock = lock), () => {});
  };
  keepScreenOn();
  document.addEventListener('visibilitychange', keepScreenOn);

  const [track] = stream.getAudioTracks();
  const { echoCancellation, noiseSuppression, autoGainControl } = track.getSettings();
  const active = { echo: echoCancellation, noise: noiseSuppression, volume: autoGainControl };
  const filters = (Object.keys(active) as FilterName[]).filter((name) => active[name]);

  return {
    voice: output.stream,
    input: { label: track.label, sampleRate: context.sampleRate, filters },
    stop() {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', keepScreenOn);
      void screenLock?.release();
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
    },
  };
}

/** This phone's microphone. `send` receives the note with the phone's own time. While `measuring`, the TV is what it must hear. */
export function createMicrophone(measuring: () => boolean, send: (frame: Frame) => void) {
  const [open, setOpen] = createSignal(false);
  const [opening, setOpening] = createSignal(false);
  const [heard, setHeard] = createSignal(NOTHING);
  const [singing, setSinging] = createSignal(false);
  const [dead, setDead] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [input, setInput] = createSignal<Input | null>(null);
  // Browsers require a tap to reopen it after a reload
  const [interrupted, setInterrupted] = createSignal(sessionStorage.getItem(OPEN_KEY) === location.hash);
  let capture: Capture | undefined;
  let watchdog: number | undefined;
  let cancelled = false;

  const close = () => {
    cancelled = true;
    capture?.stop();
    capture = undefined;
    clearInterval(watchdog);
    setOpen(false);
    setHeard(NOTHING);
    setSinging(false);
    setDead(false);
    setInput(null);
    setInterrupted(false);
    sessionStorage.removeItem(OPEN_KEY);
  };
  const toggle = async () => {
    // A second tap during the permission prompt would open another capture that nothing could close
    if (opening()) return;
    if (open()) return close();
    setError(null);
    setOpening(true);
    cancelled = false;
    let soundAt = performance.now();
    let noteAt = -Infinity;
    try {
      const started = await startCapture(measuring, (frame) => {
        const now = performance.now();
        if (frame.volume > 0) soundAt = now;
        if (frame.pitch !== null) noteAt = now;
        setHeard({ level: loudness(frame.volume), pitch: frame.pitch });
        setSinging(now - noteAt < NOTE_HOLD_MS);
        send(frame);
      });
      // Closed during the permission prompt
      if (cancelled) return started.stop();
      capture = started;
      // Apart from the frames, which stop when iOS suspends the audio
      watchdog = window.setInterval(() => setDead(performance.now() - soundAt > DEAD_MS), 500);
      setInput(capture.input);
      setOpen(true);
      setInterrupted(false);
      sessionStorage.setItem(OPEN_KEY, location.hash);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setOpening(false);
    }
  };
  onCleanup(close);
  return { open, opening, heard, singing, dead, error, input, interrupted, toggle, close, voice: () => capture?.voice };
}
