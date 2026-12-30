import { createSignal, onCleanup } from 'solid-js';
import { detectPitch, volume } from './pitch';

const FRAME_MS = 40;
const WINDOW = 2048;

/** Session storage: the room where the microphone was open, to notice a reload mid-song. */
const OPEN_KEY = 'karaoke.microphone-open';

type Capture = { stop(): void };

/** Must be called from a tap. The voice never leaves the phone: only the note is handed over. */
async function startCapture(onFrame: (frame: { time: number; pitch: number | null; volume: number }) => void): Promise<Capture> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('El micrófono necesita una página segura (https). Escanea de nuevo el QR de la pantalla.');
  }
  const context = new AudioContext();
  const stream = await navigator.mediaDevices
    // Call filters erase long notes, which here are the song
    .getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
    .catch((error: DOMException) => {
      void context.close();
      throw new Error(
        error.name === 'NotAllowedError'
          ? 'No hay permiso para el micrófono. Actívalo en los ajustes del navegador.'
          : 'No se pudo abrir el micrófono. Cierra otras apps que lo estén usando.',
      );
    });
  await context.resume();

  const analyser = context.createAnalyser();
  analyser.fftSize = WINDOW;
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(WINDOW);
  const halfWindow = (WINDOW / context.sampleRate) * 500;

  const timer = setInterval(() => {
    // iOS suspends audio on a call or when switching apps
    if (context.state !== 'running') return void context.resume();
    analyser.getFloatTimeDomainData(samples);
    onFrame({
      time: performance.now() - halfWindow,
      pitch: detectPitch(samples, context.sampleRate),
      volume: volume(samples),
    });
  }, FRAME_MS);

  let screenLock: WakeLockSentinel | undefined;
  const keepScreenOn = () => {
    if (document.visibilityState !== 'visible') return;
    navigator.wakeLock?.request('screen').then((lock) => (screenLock = lock), () => {});
  };
  keepScreenOn();
  document.addEventListener('visibilitychange', keepScreenOn);

  return {
    stop() {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', keepScreenOn);
      void screenLock?.release();
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
    },
  };
}

/** This phone's microphone. `send` receives the note with the phone's own time. */
export function createMicrophone(send: (frame: { time: number; pitch: number | null }) => void) {
  const [open, setOpen] = createSignal(false);
  const [level, setLevel] = createSignal(0);
  const [error, setError] = createSignal<string | null>(null);
  // Browsers require a tap to reopen it after a reload
  const [interrupted, setInterrupted] = createSignal(sessionStorage.getItem(OPEN_KEY) === location.hash);
  let capture: Capture | undefined;
  let opening = false;

  const close = () => {
    capture?.stop();
    capture = undefined;
    setOpen(false);
    setLevel(0);
    setInterrupted(false);
    sessionStorage.removeItem(OPEN_KEY);
  };
  const toggle = async () => {
    // A second tap during the permission prompt would open another capture that nothing could close
    if (opening) return;
    if (open()) return close();
    setError(null);
    opening = true;
    try {
      capture = await startCapture((frame) => {
        setLevel(Math.min(1, frame.volume * 6));
        send(frame);
      });
      setOpen(true);
      setInterrupted(false);
      sessionStorage.setItem(OPEN_KEY, location.hash);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      opening = false;
    }
  };
  onCleanup(close);
  return { open, level, error, interrupted, toggle, close };
}
