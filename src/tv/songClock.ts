const SNAP_MS = 300;
const CORRECTION = 0.12;

/**
 * YouTube reports time in jumps. This clock runs smoothly between reports and corrects itself little by little.
 * `now` comes from performance.now() on the TV, and everything is in milliseconds.
 */
export function createSongClock() {
  let song = 0;
  let since = 0;
  let advancing = false;
  let reported = -1;

  const at = (now: number) => (advancing ? song + (now - since) : song);

  return {
    at,
    update(now: number, time: number, isAdvancing: boolean) {
      song = at(now);
      since = now;
      advancing = isAdvancing;
      if (time === reported) return;
      reported = time;
      const error = time - song;
      song += Math.abs(error) > SNAP_MS ? error : error * CORRECTION;
    },
  };
}
