/**
 * Melodya core: score model, timeline, matching and scoring.
 *
 * This package is pure and deterministic: no DOM, no clocks, no randomness.
 * The same code grades a run in the browser and re-scores its replay on the server.
 */

import { assertPitch } from './pitch';

export { DEFAULT_WINDOWS, Judge } from './judge';
export type {
  ChartNote,
  Extra,
  Grade,
  Hit,
  Judgement,
  Miss,
  RunSettings,
  Summary,
  TimingWindows,
} from './judge';
export { MISTIMED_LIMIT_MS, reportRun } from './report';
export type { Mistimed, NoteOutcome, Report, ReportTotals, Unplayed } from './report';

/** A note played by the user, from any input (MIDI, keyboard, touch, microphone). */
export interface NoteEvent {
  /** MIDI note number, 0 to 127. Middle C is 60. */
  readonly pitch: number;
  /** Milliseconds since the run started. */
  readonly timeMs: number;
  /** 'on' when the note starts, 'off' when it is released. */
  readonly kind: 'on' | 'off';
  /** Key velocity, 1 to 127. Absent for inputs that cannot measure it. */
  readonly velocity?: number;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

/** Scientific pitch name of a MIDI note number, e.g. 60 -> "C4". */
export function noteName(pitch: number): string {
  assertPitch(pitch);
  return `${NOTE_NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
}
