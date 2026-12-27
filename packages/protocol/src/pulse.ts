/** This often each end of a connection says that it is there, in ms. */
const PULSE_MS = 15_000;

/**
 * How long until it is time for that. It goes by the clock, so that all computers do it at the same moment: a phone's
 * radio stays up for some ten seconds after each word, and so is up for all of them at once.
 */
export function untilPulse(): number {
  const left = PULSE_MS - (Date.now() % PULSE_MS);
  // A timer may be a little early: then it was for this one.
  return left < 1000 ? left + PULSE_MS : left;
}
