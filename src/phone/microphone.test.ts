import { expect, test, vi } from 'vitest';
import { createMicrophone } from './microphone';

test('closing during the permission prompt turns the microphone off once it is allowed', async () => {
  const node = { connect: (next: unknown) => next, gain: {}, threshold: {}, knee: {}, ratio: {} };
  const create = () => node;
  vi.stubGlobal('AudioContext', class {
    createAnalyser = create;
    createGain = create;
    createDynamicsCompressor = create;
    createMediaStreamSource = create;
    createMediaStreamDestination = create;
    async resume() {}
    async close() {}
  });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('location', { hash: '#room' });
  vi.stubGlobal('document', { visibilityState: 'hidden', addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem() {}, removeItem() {} });
  const track = { stop: vi.fn(), getSettings: () => ({}) };
  let allow!: (stream: unknown) => void;
  vi.stubGlobal('navigator', { userAgent: '', mediaDevices: { getUserMedia: () => new Promise((resolve) => (allow = resolve)) } });

  const microphone = createMicrophone(() => false, () => {});
  const opening = microphone.toggle();
  microphone.close();
  allow({ getTracks: () => [track], getAudioTracks: () => [track] });
  await opening;

  expect(track.stop).toHaveBeenCalled();
  expect(microphone.open()).toBe(false);
  expect(microphone.error()).toBeNull();
});
