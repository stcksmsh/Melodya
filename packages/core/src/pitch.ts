/** Throws RangeError unless `pitch` is a MIDI note number. */
export function assertPitch(pitch: number): void {
  if (!Number.isInteger(pitch) || pitch < 0 || pitch > 127) {
    throw new RangeError(`MIDI pitch must be an integer from 0 to 127, got ${pitch}`);
  }
}
