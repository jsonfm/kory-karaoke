/** Moves the sung pitch to the note's octave: low and high voices count the same. */
export function nearestOctave(pitch: number, target: number) {
  return pitch - 12 * Math.round((pitch - target) / 12);
}
