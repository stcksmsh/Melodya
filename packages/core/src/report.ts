import { dueNotes, TOLERANCE_MS } from './judge';
import type { ChartNote, DueNote, Extra, Hit, Judgement, Miss } from './judge';

/** Farthest a press can be from a missed note and still be that note, inclusive, in real ms. */
export const MISTIMED_LIMIT_MS = 500;

/** A chart note played with the right key, but outside the timing windows. */
export interface Mistimed {
  readonly noteId: string;
  readonly grade: 'mistimed';
  /** Signed timing error in real milliseconds, negative when early. */
  readonly errorMs: number;
}

/** A chart note never judged, because the run stopped before its last chance. */
export interface Unplayed {
  readonly noteId: string;
  readonly grade: 'unplayed';
}

export type NoteOutcome = Hit | Mistimed | Miss | Unplayed;

export interface ReportTotals {
  /** Chart notes that were judged; unplayed ones are left out. */
  readonly notes: number;
  /** Notes played with the right key: hit or mistimed. */
  readonly right: number;
  /** Notes played in time. */
  readonly hit: number;
  /** Presses that belong to no note. */
  readonly extras: number;
  /** Median signed error of the right notes. Undefined when there is none. */
  readonly medianErrorMs: number | undefined;
}

export interface Report {
  /** One per chart note, in due order. */
  readonly outcomes: readonly NoteOutcome[];
  /** The presses that belong to no note, in the order they were played. */
  readonly extras: readonly Extra[];
  readonly totals: ReportTotals;
}

/**
 * Reports a run from every judgement its `Judge` returned, in order.
 * The chart and the speed must be the ones the judge was given.
 */
export function reportRun(
  chart: readonly ChartNote[],
  speed: number,
  judgements: readonly Judgement[],
): Report {
  const notes = dueNotes(chart, speed);
  const judged = new Map<string, Hit | Miss>();
  const presses: Extra[] = [];
  for (const judgement of judgements) {
    if (judgement.grade === 'extra') presses.push(judgement);
    else judged.set(judgement.noteId, judgement);
  }
  const missed = notes.filter(({ id }) => judged.get(id)?.grade === 'miss');
  const pressOf = pairMissed(missed, presses);

  const outcomes = notes.map(({ id, dueMs }): NoteOutcome => {
    const press = pressOf.get(id);
    if (press) return { noteId: id, grade: 'mistimed', errorMs: press.timeMs - dueMs };
    return judged.get(id) ?? { noteId: id, grade: 'unplayed' };
  });
  const used = new Set(pressOf.values());
  const extras = presses.filter((press) => !used.has(press));
  const errors = outcomes.flatMap((outcome) => ('errorMs' in outcome ? [outcome.errorMs] : []));
  return {
    outcomes,
    extras,
    totals: {
      notes: judged.size,
      right: errors.length,
      hit: judged.size - missed.length,
      extras: extras.length,
      medianErrorMs: median(errors),
    },
  };
}

/** Finds the press that was meant for each missed note, by note id. Notes come in due order. */
function pairMissed(missed: readonly DueNote[], presses: readonly Extra[]): Map<string, Extra> {
  const pairs = missed
    .flatMap((note) =>
      presses
        .filter(({ pitch }) => pitch === note.pitch)
        .map((press) => ({ note, press, distanceMs: Math.abs(press.timeMs - note.dueMs) })),
    )
    .filter(({ distanceMs }) => distanceMs <= MISTIMED_LIMIT_MS + TOLERANCE_MS)
    .map((pair, order) => ({ ...pair, order }))
    .sort((a, b) => a.distanceMs - b.distanceMs);
  // Distances that differ only by rounding become equal, so that the earlier note wins the tie.
  let tieMs = -Infinity;
  for (const pair of pairs) {
    if (pair.distanceMs - tieMs > TOLERANCE_MS) tieMs = pair.distanceMs;
    pair.distanceMs = tieMs;
  }
  pairs.sort((a, b) => a.distanceMs - b.distanceMs || a.order - b.order);

  const pressOf = new Map<string, Extra>();
  const dueOf = new Map<Extra, number>();
  for (const { note, press } of pairs) {
    // A press already used still plays the other notes in unison with the one that took it.
    const dueMs = dueOf.get(press) ?? note.dueMs;
    if (pressOf.has(note.id) || Math.abs(note.dueMs - dueMs) > TOLERANCE_MS) continue;
    pressOf.set(note.id, press);
    dueOf.set(press, dueMs);
  }
  return pressOf;
}

function median(values: readonly number[]): number | undefined {
  const sorted = [...values].sort((a, b) => a - b);
  const upper = sorted[Math.floor(sorted.length / 2)];
  const lower = sorted[Math.floor((sorted.length - 1) / 2)];
  return lower === undefined || upper === undefined ? undefined : (lower + upper) / 2;
}
