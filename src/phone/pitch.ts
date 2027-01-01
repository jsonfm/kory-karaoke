const LOWEST_HZ = 75;
const HIGHEST_HZ = 1100;
const MIN_CLARITY = 0.6;
/** Accept the first peak almost as high as the tallest: avoids dropping an octave. */
const PEAK_RATIO = 0.88;

export function volume(samples: Float32Array) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

/**
 * Pitch of the voice as a MIDI note, or null for silence and noise.
 * McLeod method: normalized autocorrelation and the first clear peak. Written from scratch, with no code from aubio.
 */
export function detectPitch(input: Float32Array, inputRate: number): number | null {
  // Half the sample rate is precise enough for a voice and costs four times less, unless the microphone is already slow, like some Bluetooth ones
  const step = inputRate < 32000 ? 1 : 2;
  const size = Math.floor(input.length / step);
  const samples = new Float32Array(size);
  for (let i = 0; i < size; i++) samples[i] = (input[step * i] + input[step * i + step - 1]) / 2;
  const rate = inputRate / step;

  const maxLag = Math.min(size >> 1, Math.ceil(rate / LOWEST_HZ));
  const minLag = Math.floor(rate / HIGHEST_HZ);
  const similarity = new Float32Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) {
    let product = 0;
    let energy = 0;
    for (let i = 0; i + lag < size; i++) {
      product += samples[i] * samples[i + lag];
      energy += samples[i] * samples[i] + samples[i + lag] * samples[i + lag];
    }
    similarity[lag] = energy ? (2 * product) / energy : 0;
  }

  let lag = 1;
  while (lag < maxLag && similarity[lag] > 0) lag++;
  const peaks: number[] = [];
  for (lag = Math.max(lag, minLag); lag < maxLag; lag++) {
    if (similarity[lag] > similarity[lag - 1] && similarity[lag] >= similarity[lag + 1]) peaks.push(lag);
  }
  const best = Math.max(0, ...peaks.map((peak) => similarity[peak]));
  if (best < MIN_CLARITY) return null;
  const peak = peaks.find((candidate) => similarity[candidate] >= best * PEAK_RATIO)!;

  const [before, at, after] = [similarity[peak - 1], similarity[peak], similarity[peak + 1]];
  const curve = before - 2 * at + after;
  const period = peak + (curve ? (before - after) / (2 * curve) : 0);
  return 69 + 12 * Math.log2(rate / period / 440);
}
