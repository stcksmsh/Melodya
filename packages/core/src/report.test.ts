import { describe, expect, it } from 'vitest';
import { Judge, MISTIMED_LIMIT_MS, reportRun } from './index';
import type { ChartNote, NoteEvent, Report } from './index';

function note(id: string, pitch: number, startMs: number): ChartNote {
  return { id, pitch, startMs, durationMs: 200, hand: 'right' };
}

function on(pitch: number, timeMs: number): NoteEvent {
  return { pitch, timeMs, kind: 'on', velocity: 80 };
}

function extra(pitch: number, timeMs: number) {
  return { grade: 'extra', pitch, timeMs };
}

/** Judges the events, advancing to each of `advances` on the way and to `endMs` last. */
function report(
  chart: readonly ChartNote[],
  events: readonly NoteEvent[],
  {
    speed = 1,
    endMs = 1_000_000,
    advances = [],
  }: { speed?: number; endMs?: number; advances?: readonly number[] } = {},
): Report {
  const judge = new Judge(chart, { speed });
  const timeOf = (step: NoteEvent | number) => (typeof step === 'number' ? step : step.timeMs);
  const judgements = [...events, ...advances, endMs]
    .sort((a, b) => timeOf(a) - timeOf(b))
    .flatMap((step) => (typeof step === 'number' ? judge.advance(step) : judge.play(step)));
  return reportRun(chart, speed, judgements);
}

describe('mistimed notes', () => {
  it.each([300, -300])('names the timing of a right note %i ms off', (errorMs) => {
    expect(report([note('a', 60, 1000)], [on(60, 1000 + errorMs)])).toEqual({
      outcomes: [{ noteId: 'a', grade: 'mistimed', errorMs }],
      extras: [],
      totals: { notes: 1, right: 1, hit: 0, extras: 0, medianErrorMs: errorMs },
    });
  });

  it.each([500, -500])('pairs a press exactly on the bound, %i ms off', (errorMs) => {
    expect(MISTIMED_LIMIT_MS).toBe(500);
    const { outcomes, extras } = report([note('a', 60, 1000)], [on(60, 1000 + errorMs)]);
    expect(outcomes).toEqual([{ noteId: 'a', grade: 'mistimed', errorMs }]);
    expect(extras).toEqual([]);
  });

  it.each([501, -501])('keeps the miss and the extra for a press %i ms off', (errorMs) => {
    expect(report([note('a', 60, 1000)], [on(60, 1000 + errorMs)])).toEqual({
      outcomes: [{ noteId: 'a', grade: 'miss' }],
      extras: [extra(60, 1000 + errorMs)],
      totals: { notes: 1, right: 0, hit: 0, extras: 1, medianErrorMs: undefined },
    });
  });

  it('pairs a press on the bound when the due time is inexact', () => {
    // 350 / 0.7 = 500.00000000000006
    const { outcomes } = report([note('a', 60, 350)], [on(60, 0)], { speed: 0.7 });
    expect(outcomes).toEqual([{ noteId: 'a', grade: 'mistimed', errorMs: -350 / 0.7 }]);
  });

  it('measures the bound and the error in real time at speed 0.5', () => {
    const chart = [note('a', 60, 1000)];
    const at = (timeMs: number) => report(chart, [on(60, timeMs)], { speed: 0.5 }).outcomes;
    expect(at(1500)).toEqual([{ noteId: 'a', grade: 'mistimed', errorMs: -500 }]);
    expect(at(2500)).toEqual([{ noteId: 'a', grade: 'mistimed', errorMs: 500 }]);
    expect(at(1499)).toEqual([{ noteId: 'a', grade: 'miss' }]);
    expect(at(2501)).toEqual([{ noteId: 'a', grade: 'miss' }]);
  });

  it('gives one press in reach of two missed notes to the closer one', () => {
    const { outcomes, extras } = report(
      [note('a', 60, 1000), note('b', 60, 1700)],
      [on(60, 1400)],
    );
    expect(outcomes).toEqual([
      { noteId: 'a', grade: 'miss' },
      { noteId: 'b', grade: 'mistimed', errorMs: -300 },
    ]);
    expect(extras).toEqual([]);
  });

  it('gives a press halfway between two missed notes to the earlier one', () => {
    // The ids sort the other way round, so only the time can decide.
    expect(report([note('z', 60, 1000), note('a', 60, 1600)], [on(60, 1300)]).outcomes).toEqual([
      { noteId: 'z', grade: 'mistimed', errorMs: 300 },
      { noteId: 'a', grade: 'miss' },
    ]);
  });

  it('gives a tie to the earlier note when rounding puts the later one nearer', () => {
    // 1200 - 1100 / 1.1 = 200.0000000000001, 1540 / 1.1 - 1200 = 200
    const chart = [note('z', 60, 1100), note('a', 60, 1540)];
    expect(report(chart, [on(60, 1200)], { speed: 1.1 }).outcomes).toEqual([
      { noteId: 'z', grade: 'mistimed', errorMs: 1200 - 1100 / 1.1 },
      { noteId: 'a', grade: 'miss' },
    ]);
  });

  it('pairs the closest first when two presses are in reach of two notes', () => {
    // Going note by note, a would take the press at 1400 and leave b the one at 1900.
    const chart = [note('a', 60, 1000), note('b', 60, 1600)];
    const { outcomes, extras } = report(chart, [on(60, 1400), on(60, 1900)]);
    expect(outcomes).toEqual([
      { noteId: 'a', grade: 'miss' },
      { noteId: 'b', grade: 'mistimed', errorMs: -200 },
    ]);
    expect(extras).toEqual([extra(60, 1900)]);
  });

  it('gives a missed note the closest of two presses and leaves the other as an extra', () => {
    const { outcomes, extras } = report([note('a', 60, 1000)], [on(60, 600), on(60, 1300)]);
    expect(outcomes).toEqual([{ noteId: 'a', grade: 'mistimed', errorMs: 300 }]);
    expect(extras).toEqual([extra(60, 600)]);
  });

  it('covers a whole unison with one press and leaves a second press as an extra', () => {
    const chart = [note('a', 60, 1000), note('b', 60, 1000), note('c', 64, 1000)];
    expect(report(chart, [on(60, 1300), on(60, 1320)])).toEqual({
      outcomes: [
        { noteId: 'a', grade: 'mistimed', errorMs: 300 },
        { noteId: 'b', grade: 'mistimed', errorMs: 300 },
        { noteId: 'c', grade: 'miss' },
      ],
      extras: [extra(60, 1320)],
      totals: { notes: 3, right: 2, hit: 0, extras: 1, medianErrorMs: 300 },
    });
  });

  it('never pairs a press of another pitch, or one near a note that was hit', () => {
    const chart = [note('a', 60, 1000), note('b', 62, 2000)];
    const { outcomes, extras } = report(chart, [on(60, 1000), on(60, 1200), on(61, 2200)]);
    expect(outcomes).toEqual([
      { noteId: 'a', grade: 'perfect', errorMs: 0 },
      { noteId: 'b', grade: 'miss' },
    ]);
    expect(extras).toEqual([extra(60, 1200), extra(61, 2200)]);
  });
});

/** One of each outcome when it ends at 6000 ms, with two extras left over. */
const MIXED_CHART = [
  note('perfect', 60, 0),
  note('good', 62, 1000),
  note('late', 64, 2000),
  note('miss', 65, 3000),
  note('early', 67, 4000),
  note('ok', 69, 5000),
  note('unplayed', 71, 9000),
];
const MIXED_EVENTS = [
  on(60, 20),
  on(61, 500),
  on(62, 920),
  on(64, 2300),
  on(67, 3600),
  on(69, 5120),
  on(69, 5130),
];

describe('report', () => {
  it('matches the hand-computed values for a mixed run', () => {
    expect(report(MIXED_CHART, MIXED_EVENTS, { endMs: 6000 })).toEqual({
      outcomes: [
        { noteId: 'perfect', grade: 'perfect', errorMs: 20 },
        { noteId: 'good', grade: 'good', errorMs: -80 },
        { noteId: 'late', grade: 'mistimed', errorMs: 300 },
        { noteId: 'miss', grade: 'miss' },
        { noteId: 'early', grade: 'mistimed', errorMs: -400 },
        { noteId: 'ok', grade: 'ok', errorMs: 120 },
        { noteId: 'unplayed', grade: 'unplayed' },
      ],
      extras: [extra(61, 500), extra(69, 5130)],
      // The errors in order: -400, -80, 20, 120, 300.
      totals: { notes: 6, right: 5, hit: 3, extras: 2, medianErrorMs: 20 },
    });
  });

  it('takes the mean of the middle two for an even number of errors', () => {
    const chart = [note('a', 60, 1000), note('b', 62, 2000), note('c', 64, 3000), note('d', 65, 4000)];
    const events = [on(60, 1300), on(62, 1990), on(64, 3040), on(65, 3900)];
    // The errors in order: -100, -10, 40, 300.
    expect(report(chart, events).totals.medianErrorMs).toBe(15);
  });

  it('reports the notes a stopped run never judged as unplayed, outside every total', () => {
    const chart = [note('a', 60, 1000), note('b', 62, 2000), note('c', 64, 3000)];
    // The press for b is too early to match, and b is not missed yet when the run stops.
    expect(report(chart, [on(60, 1000), on(62, 1700)], { endMs: 1800 })).toEqual({
      outcomes: [
        { noteId: 'a', grade: 'perfect', errorMs: 0 },
        { noteId: 'b', grade: 'unplayed' },
        { noteId: 'c', grade: 'unplayed' },
      ],
      extras: [extra(62, 1700)],
      totals: { notes: 1, right: 1, hit: 1, extras: 1, medianErrorMs: 0 },
    });
  });

  const zero = { notes: 0, right: 0, hit: 0, extras: 0, medianErrorMs: undefined };

  it('gives zero totals for an empty chart, and still lists its extras', () => {
    expect(reportRun([], 1, [])).toStrictEqual({ outcomes: [], extras: [], totals: zero });
    expect(report([], [on(60, 0)])).toStrictEqual({
      outcomes: [],
      extras: [extra(60, 0)],
      totals: { ...zero, extras: 1 },
    });
  });

  it('gives zero totals and unplayed notes when there are no results', () => {
    expect(reportRun([note('a', 60, 1000)], 1, [])).toStrictEqual({
      outcomes: [{ noteId: 'a', grade: 'unplayed' }],
      extras: [],
      totals: zero,
    });
  });

  it('is the same for a replay with extra advances between the events', () => {
    const advances = Array.from({ length: 600 }, (_, i) => i * 10);
    const plain = report(MIXED_CHART, MIXED_EVENTS, { endMs: 6000 });
    expect(report(MIXED_CHART, MIXED_EVENTS, { endMs: 6000, advances })).toEqual(plain);
  });

  it('is the same for an unsorted chart', () => {
    const plain = report(MIXED_CHART, MIXED_EVENTS, { endMs: 6000 });
    expect(report([...MIXED_CHART].reverse(), MIXED_EVENTS, { endMs: 6000 })).toEqual(plain);
  });

  it.each([0, -1, NaN, Infinity])('rejects speed %d', (speed) => {
    expect(() => reportRun([], speed, [])).toThrow(RangeError);
  });
});
