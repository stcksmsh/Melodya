import type { NoteEvent } from '@melodya/core';

export interface InputRun {
  /** Resolves once the input is being listened to; rejects if it cannot be. */
  readonly ready: Promise<void>;
  /** Removes every listener. Safe before `ready` settles and safe to repeat. */
  stop(): void;
}

/**
 * Starts listening. `startMs` is the run's start on the `performance.now()` clock.
 * The handle is returned at once so a run can be stopped while a permission prompt is open.
 */
export type InputAdapter = (startMs: number, onNote: (event: NoteEvent) => void) => InputRun;
