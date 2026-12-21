import type { NoteEvent } from './index';
import { assertPitch } from './pitch';

/** A note the player is asked to play. Times are at the score's written tempo. */
export interface ChartNote {
  /** Unique within the chart; the notation engine's note id. */
  readonly id: string;
  /** MIDI note number, 0 to 127. */
  readonly pitch: number;
  readonly startMs: number;
  readonly durationMs: number;
  readonly hand: 'left' | 'right';
}

export type Grade = 'perfect' | 'good' | 'ok' | 'miss';

/** Largest timing error for each grade, inclusive, in real milliseconds at any speed. */
export interface TimingWindows {
  readonly perfect: number;
  readonly good: number;
  readonly ok: number;
}

export const DEFAULT_WINDOWS: TimingWindows = Object.freeze({ perfect: 50, good: 100, ok: 150 });

/**
 * Slack for comparing times. Dividing by the speed rounds the due time, which could
 * otherwise push a press that is exactly on an inclusive bound just outside it.
 */
export const TOLERANCE_MS = 1e-6;

export interface RunSettings {
  /** Playback speed: 1 (the default) is the written tempo, 0.5 is half speed. */
  readonly speed?: number;
  /** Defaults to DEFAULT_WINDOWS. */
  readonly windows?: TimingWindows;
}

/** A chart note played within the windows. */
export interface Hit {
  readonly noteId: string;
  readonly grade: Exclude<Grade, 'miss'>;
  /** Signed timing error in real milliseconds, negative when early. */
  readonly errorMs: number;
}

/** A chart note whose last chance passed. */
export interface Miss {
  readonly noteId: string;
  readonly grade: 'miss';
}

/** A press that matched no chart note. */
export interface Extra {
  readonly grade: 'extra';
  readonly pitch: number;
  /** Real milliseconds since the run started. */
  readonly timeMs: number;
}

export type Judgement = Hit | Miss | Extra;

/** Number of notes per grade, plus the totals for the run so far. */
export interface Summary extends Readonly<Record<Grade, number>> {
  /** Presses that matched no chart note. */
  readonly extras: number;
  /** Share of the notes judged so far that were hit, 0 to 1. Undefined while none is judged. */
  readonly inTime: number | undefined;
}

export interface DueNote {
  readonly id: string;
  readonly pitch: number;
  /** Real milliseconds since the run started. */
  readonly dueMs: number;
}

/**
 * Grades one run against a chart as events arrive.
 *
 * Times are real milliseconds since the run started and must never go backwards.
 * `play` and `advance` return the judgements that call produced, in order.
 */
export class Judge {
  /** Unjudged notes in due order. */
  #pending: DueNote[];
  /** The run's windows, each widened by the tolerance so that every comparison agrees. */
  readonly #limits: TimingWindows;
  readonly #counts: Record<Grade, number> = { perfect: 0, good: 0, ok: 0, miss: 0 };
  #extras = 0;
  // Presses before time 0 are valid, so the run has no earliest time.
  #nowMs = -Infinity;

  constructor(chart: readonly ChartNote[], settings: RunSettings = {}) {
    const { speed = 1, windows = DEFAULT_WINDOWS } = settings;
    assertWindows(windows);
    this.#limits = {
      perfect: windows.perfect + TOLERANCE_MS,
      good: windows.good + TOLERANCE_MS,
      ok: windows.ok + TOLERANCE_MS,
    };
    this.#pending = dueNotes(chart, speed);
  }

  /** Advances to the event's time, then grades it if it starts a note. */
  play(event: NoteEvent): Judgement[] {
    assertPitch(event.pitch);
    const judgements = this.advance(event.timeMs);
    if (event.kind === 'on') {
      const hits = this.#match(event);
      judgements.push(...hits);
      if (hits.length === 0) {
        this.#extras++;
        judgements.push({ grade: 'extra', pitch: event.pitch, timeMs: event.timeMs });
      }
    }
    return judgements;
  }

  /** Moves time forward, missing every note whose last chance has passed. */
  advance(timeMs: number): Judgement[] {
    if (!Number.isFinite(timeMs) || timeMs < this.#nowMs) {
      throw new RangeError(`Time must be finite and not before ${this.#nowMs}, got ${timeMs}`);
    }
    this.#nowMs = timeMs;
    const firstAlive = this.#pending.findIndex((note) => timeMs - note.dueMs <= this.#limits.ok);
    const missed = this.#pending.splice(0, firstAlive === -1 ? this.#pending.length : firstAlive);
    this.#counts.miss += missed.length;
    return missed.map((note) => ({ noteId: note.id, grade: 'miss' }));
  }

  summary(): Summary {
    const { perfect, good, ok, miss } = this.#counts;
    const hits = perfect + good + ok;
    const judged = hits + miss;
    return {
      ...this.#counts,
      extras: this.#extras,
      inTime: judged === 0 ? undefined : hits / judged,
    };
  }

  /**
   * Takes the nearest pending note of the event's pitch, the earlier one on a tie, and every
   * note in unison with it: a piano has one key for them, so one press plays them all.
   */
  #match({ pitch, timeMs }: NoteEvent): Hit[] {
    let nearest: DueNote | undefined;
    let errorMs = Infinity;
    for (const note of this.#pending) {
      const error = timeMs - note.dueMs;
      if (error < -this.#limits.ok) break;
      if (note.pitch === pitch && Math.abs(error) < Math.abs(errorMs) - TOLERANCE_MS) {
        nearest = note;
        errorMs = error;
      }
    }
    if (!nearest) return [];
    const { dueMs } = nearest;
    const unison = this.#pending.filter(
      (note) => note.pitch === pitch && Math.abs(note.dueMs - dueMs) <= TOLERANCE_MS,
    );
    this.#pending = this.#pending.filter((note) => !unison.includes(note));
    const grade = this.#gradeOf(Math.abs(errorMs));
    this.#counts[grade] += unison.length;
    return unison.map(({ id }) => ({ noteId: id, grade, errorMs }));
  }

  /** Grade for an absolute error already known to be within the `ok` window. */
  #gradeOf(distanceMs: number): Hit['grade'] {
    if (distanceMs <= this.#limits.perfect) return 'perfect';
    return distanceMs <= this.#limits.good ? 'good' : 'ok';
  }
}

/** The chart's notes with the times they are due at this speed, in due order. */
export function dueNotes(chart: readonly ChartNote[], speed: number): DueNote[] {
  if (!Number.isFinite(speed) || speed <= 0) {
    throw new RangeError(`Speed must be finite and above 0, got ${speed}`);
  }
  assertChart(chart);
  // The id breaks ties so that the order of the input never changes the result.
  return [...chart]
    .sort((a, b) => a.startMs - b.startMs || (a.id < b.id ? -1 : 1))
    .map(({ id, pitch, startMs }) => ({ id, pitch, dueMs: startMs / speed }));
}

function assertWindows({ perfect, good, ok }: TimingWindows): void {
  // Written so that NaN fails too.
  if (!(perfect >= 0 && perfect <= good && good <= ok && ok < Infinity)) {
    throw new RangeError(
      `Windows must be finite with 0 <= perfect <= good <= ok, got ${perfect}, ${good}, ${ok}`,
    );
  }
}

function assertChart(chart: readonly ChartNote[]): void {
  const ids = new Set<string>();
  for (const { id, pitch, startMs, durationMs } of chart) {
    if (ids.has(id)) throw new RangeError(`Duplicate chart note id "${id}"`);
    ids.add(id);
    assertPitch(pitch);
    for (const ms of [startMs, durationMs]) {
      if (!Number.isFinite(ms) || ms < 0) {
        throw new RangeError(`Chart note "${id}" has an invalid start or duration: ${ms}`);
      }
    }
  }
}
