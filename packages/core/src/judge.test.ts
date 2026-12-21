import { describe, expect, it } from 'vitest';
import { DEFAULT_WINDOWS, Judge } from './index';
import type { ChartNote, Judgement, NoteEvent, RunSettings, Summary } from './index';

function note(id: string, pitch: number, startMs: number, extra: Partial<ChartNote> = {}): ChartNote {
  return { id, pitch, startMs, durationMs: 200, hand: 'right', ...extra };
}

function on(pitch: number, timeMs: number): NoteEvent {
  return { pitch, timeMs, kind: 'on', velocity: 80 };
}

function off(pitch: number, timeMs: number): NoteEvent {
  return { pitch, timeMs, kind: 'off' };
}

/** Plays the events, advancing to each of `advances` on the way, then runs time out. */
function run(
  chart: readonly ChartNote[],
  events: readonly NoteEvent[],
  { advances = [], ...settings }: RunSettings & { advances?: readonly number[] } = {},
): { judgements: Judgement[]; summary: Summary } {
  const judge = new Judge(chart, settings);
  const steps = [...events, ...advances].sort((a, b) => timeOf(a) - timeOf(b));
  const judgements = steps.flatMap((step) =>
    typeof step === 'number' ? judge.advance(step) : judge.play(step),
  );
  judgements.push(...judge.advance(1_000_000));
  return { judgements, summary: judge.summary() };
}

function timeOf(step: NoteEvent | number): number {
  return typeof step === 'number' ? step : step.timeMs;
}

/** The grade of the first chart note judged, past any extra press before it. */
function noteGrade(judgements: readonly Judgement[]): string | undefined {
  return judgements.find(({ grade }) => grade !== 'extra')?.grade;
}

describe('grades', () => {
  it.each([
    [0, 'perfect'],
    [50, 'perfect'],
    [51, 'good'],
    [100, 'good'],
    [101, 'ok'],
    [150, 'ok'],
  ])('grades an error of %i ms as %s, early and late', (error, grade) => {
    const chart = [note('a', 60, 1000)];
    expect(new Judge(chart).play(on(60, 1000 + error))).toEqual([
      { noteId: 'a', grade, errorMs: error },
    ]);
    expect(new Judge(chart).play(on(60, 1000 - error))).toEqual([
      { noteId: 'a', grade, errorMs: 0 - error },
    ]);
  });

  it.each([849, 1151])('gives a miss and an extra for a press at %i, 1 ms past ok', (timeMs) => {
    const { judgements, summary } = run([note('a', 60, 1000)], [on(60, timeMs)]);
    const miss = { noteId: 'a', grade: 'miss' };
    const extra = { grade: 'extra', pitch: 60, timeMs };
    // The early press comes before the note's last chance, the late one after it.
    expect(judgements).toEqual(timeMs < 1000 ? [extra, miss] : [miss, extra]);
    expect(summary).toMatchObject({ miss: 1, extras: 1 });
  });

  it('exports the default windows and lets a run override them', () => {
    expect(DEFAULT_WINDOWS).toEqual({ perfect: 50, good: 100, ok: 150 });
    const windows = { perfect: 10, good: 20, ok: 30 };
    const grade = (timeMs: number) =>
      run([note('a', 60, 1000)], [on(60, timeMs)], { windows }).judgements[0]?.grade;
    expect([1010, 1011, 1020, 1021, 1030, 1031].map(grade)).toEqual([
      'perfect',
      'good',
      'good',
      'ok',
      'ok',
      'miss',
    ]);
  });

  it('matches an early press before time 0', () => {
    expect(new Judge([note('a', 60, 0)]).play(on(60, -40))).toEqual([
      { noteId: 'a', grade: 'perfect', errorMs: -40 },
    ]);
  });
});

describe('matching', () => {
  it('judges the notes of a chord independently, in any order of arrival', () => {
    const chart = [note('c', 60, 1000), note('e', 64, 1000), note('g', 67, 1000)];
    const { judgements, summary } = run(chart, [on(67, 990), on(60, 1060), on(64, 1120)]);
    expect(judgements).toEqual([
      { noteId: 'g', grade: 'perfect', errorMs: -10 },
      { noteId: 'c', grade: 'good', errorMs: 60 },
      { noteId: 'e', grade: 'ok', errorMs: 120 },
    ]);
    expect(summary.extras).toBe(0);
  });

  it('gives each press of a repeated pitch the nearest unjudged note', () => {
    const chart = [note('first', 60, 1000), note('second', 60, 1100)];
    expect(run(chart, [on(60, 1060), on(60, 1070)]).judgements).toEqual([
      { noteId: 'second', grade: 'perfect', errorMs: -40 },
      { noteId: 'first', grade: 'good', errorMs: 70 },
    ]);
  });

  it('gives a press halfway between two notes to the earlier one', () => {
    // The ids sort the other way round, so only the time can decide.
    const chart = [note('z', 60, 1000), note('a', 60, 1100)];
    expect(new Judge(chart).play(on(60, 1050))).toEqual([
      { noteId: 'z', grade: 'perfect', errorMs: 50 },
    ]);
  });

  it('plays the same note in both hands with one press', () => {
    const chart = [note('l', 60, 1000, { hand: 'left', durationMs: 900 }), note('r', 60, 1000)];
    const { judgements, summary } = run(chart, [on(60, 1010)]);
    expect(judgements).toEqual([
      { noteId: 'l', grade: 'perfect', errorMs: 10 },
      { noteId: 'r', grade: 'perfect', errorMs: 10 },
    ]);
    expect(summary).toEqual({ perfect: 2, good: 0, ok: 0, miss: 0, extras: 0, inTime: 1 });
  });

  it('plays a unison of three with one press and leaves the rest of the chord', () => {
    const chart = [note('a', 60, 1000), note('b', 64, 1000), note('c', 60, 1000), note('d', 60, 1000)];
    const judge = new Judge(chart);
    expect(judge.play(on(60, 920))).toEqual([
      { noteId: 'a', grade: 'good', errorMs: -80 },
      { noteId: 'c', grade: 'good', errorMs: -80 },
      { noteId: 'd', grade: 'good', errorMs: -80 },
    ]);
    expect(judge.play(on(64, 1000))).toEqual([{ noteId: 'b', grade: 'perfect', errorMs: 0 }]);
    expect(judge.summary()).toMatchObject({ perfect: 1, good: 3, miss: 0, extras: 0 });
    expect(run(chart, [on(60, 1000), on(64, 1000)]).summary).toMatchObject({
      perfect: 4,
      extras: 0,
      inTime: 1,
    });
  });

  it('counts a second press after a unison as extra unless another note is in reach', () => {
    const unison = [note('a', 60, 1000), note('b', 60, 1000)];
    const events = [on(60, 1000), on(60, 1010)];
    expect(run(unison, events).summary).toMatchObject({ perfect: 2, miss: 0, extras: 1 });
    const { judgements, summary } = run([...unison, note('c', 60, 1100)], events);
    expect(judgements[2]).toEqual({ noteId: 'c', grade: 'good', errorMs: -90 });
    expect(summary).toMatchObject({ perfect: 2, good: 1, miss: 0, extras: 0 });
  });

  it('needs a press each for notes of one pitch 1 ms apart', () => {
    const chart = [note('a', 60, 1000), note('b', 60, 1001)];
    expect(run(chart, [on(60, 1000)]).judgements).toEqual([
      { noteId: 'a', grade: 'perfect', errorMs: 0 },
      { noteId: 'b', grade: 'miss' },
    ]);
    expect(run(chart, [on(60, 1000), on(60, 1001)]).summary).toMatchObject({
      perfect: 2,
      extras: 0,
      inTime: 1,
    });
  });

  it('counts a press as extra when its pitch is wrong or its note is already judged', () => {
    const { judgements, summary } = run(
      [note('a', 60, 1000)],
      [on(61, 1000), on(60, 1000), on(60, 1010)],
    );
    expect(judgements).toEqual([
      { grade: 'extra', pitch: 61, timeMs: 1000 },
      { noteId: 'a', grade: 'perfect', errorMs: 0 },
      { grade: 'extra', pitch: 60, timeMs: 1010 },
    ]);
    expect(summary).toMatchObject({ perfect: 1, miss: 0, extras: 2 });
  });

  it('only advances time on an off event', () => {
    const judge = new Judge([note('a', 60, 1000), note('b', 60, 2000)]);
    expect(judge.play(off(60, 1000))).toEqual([]);
    expect(judge.play(off(60, 1151))).toEqual([{ noteId: 'a', grade: 'miss' }]);
    expect(judge.summary()).toMatchObject({ miss: 1, extras: 0 });
  });

  it('treats an unsorted chart like a sorted one and leaves it unchanged', () => {
    const sorted = [note('a', 60, 0), note('b', 60, 100), note('c', 60, 100), note('d', 62, 500)];
    const unsorted = [...sorted].reverse();
    const before = unsorted.map((n) => ({ ...n }));
    const events = [on(60, 90), on(60, 95), on(62, 480)];
    expect(run(unsorted, events)).toEqual(run(sorted, events));
    expect(unsorted).toEqual(before);
  });
});

describe('misses', () => {
  it('appear from advance alone, once the ok window has passed', () => {
    const judge = new Judge([note('a', 60, 1000), note('b', 62, 1100)]);
    expect(judge.advance(1150)).toEqual([]);
    expect(judge.advance(1151)).toEqual([{ noteId: 'a', grade: 'miss' }]);
    expect(judge.summary().miss).toBe(1);
    expect(judge.advance(1251)).toEqual([{ noteId: 'b', grade: 'miss' }]);
    expect(judge.advance(5000)).toEqual([]);
  });

  it('count every note of an unplayed unison', () => {
    const { judgements, summary } = run([note('a', 60, 1000), note('b', 60, 1000)], []);
    expect(judgements).toEqual([
      { noteId: 'a', grade: 'miss' },
      { noteId: 'b', grade: 'miss' },
    ]);
    expect(summary).toMatchObject({ miss: 2, extras: 0, inTime: 0 });
  });

  it('still allows a press after advancing to the last moment of the window', () => {
    const judge = new Judge([note('a', 60, 1000)]);
    judge.advance(1150);
    expect(judge.play(on(60, 1150))).toEqual([{ noteId: 'a', grade: 'ok', errorMs: 150 }]);
  });
});

describe('speed', () => {
  const chart = [note('a', 60, 1000)];

  it('makes a note at 1000 ms due at 2000 ms at half speed', () => {
    expect(new Judge(chart, { speed: 0.5 }).play(on(60, 2000))).toEqual([
      { noteId: 'a', grade: 'perfect', errorMs: 0 },
    ]);
  });

  it.each([
    [50, 'perfect'],
    [51, 'good'],
    [100, 'good'],
    [101, 'ok'],
    [150, 'ok'],
    [151, 'miss'],
  ])('keeps the windows in real time at half speed: %i ms is %s', (error, grade) => {
    for (const timeMs of [2000 - error, 2000 + error]) {
      expect(noteGrade(run(chart, [on(60, timeMs)], { speed: 0.5 }).judgements)).toBe(grade);
    }
  });

  it('misses a note 151 ms after it is due at half speed', () => {
    const judge = new Judge(chart, { speed: 0.5 });
    expect(judge.advance(2150)).toEqual([]);
    expect(judge.advance(2151)).toEqual([{ noteId: 'a', grade: 'miss' }]);
  });
});

describe('bounds that floating point cannot hit exactly', () => {
  // Each due time or error is off by a rounding step, e.g. 1100 / 1.1 = 999.9999999999999.
  it.each([
    { speed: 1.1, startMs: 1100, bound: 1150, past: 1151, grade: 'ok', worse: 'miss' },
    { speed: 1.1, startMs: 110, bound: 150, past: 151, grade: 'perfect', worse: 'good' },
    { speed: 1.1, startMs: 110, bound: 200, past: 201, grade: 'good', worse: 'ok' },
    { speed: 0.7, startMs: 350, bound: 350, past: 349, grade: 'ok', worse: 'miss' },
    { speed: 0.7, startMs: 350, bound: 450, past: 449, grade: 'perfect', worse: 'good' },
    {
      speed: 1,
      startMs: 16333.333333333334,
      bound: 16333.333333333334 + 150,
      past: 16333.333333333334 + 151,
      grade: 'ok',
      worse: 'miss',
    },
  ])(
    'grades $startMs at speed $speed as $grade on the bound and $worse 1 ms past it',
    ({ speed, startMs, bound, past, grade, worse }) => {
      const chart = [note('a', 60, startMs)];
      const at = (timeMs: number) => run(chart, [on(60, timeMs)], { speed });
      expect(at(bound).judgements).toEqual([
        { noteId: 'a', grade, errorMs: bound - startMs / speed },
      ]);
      expect(at(bound).summary.extras).toBe(0);
      expect(noteGrade(at(past).judgements)).toBe(worse);
    },
  );

  it('does not miss a note on an advance to the ok bound, only 1 ms later', () => {
    const judge = new Judge([note('a', 60, 1100)], { speed: 1.1 });
    expect(judge.advance(1150)).toEqual([]);
    expect(judge.advance(1151)).toEqual([{ noteId: 'a', grade: 'miss' }]);
  });

  it('gives a tie to the earlier note when rounding puts the later one nearer', () => {
    const chart = [note('z', 60, 170), note('a', 60, 270)];
    expect(new Judge(chart, { speed: 1.1 }).play(on(60, 200))).toEqual([
      { noteId: 'z', grade: 'perfect', errorMs: 200 - 170 / 1.1 },
    ]);
  });

  it.each([
    ['the same start', 1100],
    ['starts a rounding step apart', 1100.0000000000002],
  ])('judges a unison with an inexact due time as one: %s', (_, startMs) => {
    const chart = [note('a', 60, 1100), note('b', 60, startMs)];
    const { judgements, summary } = run(chart, [on(60, 1150)], { speed: 1.1 });
    const errorMs = 1150 - 1100 / 1.1;
    expect(judgements).toEqual([
      { noteId: 'a', grade: 'ok', errorMs },
      { noteId: 'b', grade: 'ok', errorMs },
    ]);
    expect(summary).toMatchObject({ ok: 2, miss: 0, extras: 0 });
  });
});

/** One of each outcome: perfect, good, ok, miss and extra. */
const MIXED_CHART = [note('a', 60, 0), note('b', 62, 500), note('c', 64, 1000), note('d', 65, 1500)];
const MIXED_EVENTS = [on(60, -20), off(60, 180), on(62, 580), on(70, 700), on(64, 1140), off(64, 1900)];

describe('replay', () => {
  it('gives the same result on a second run', () => {
    expect(run(MIXED_CHART, MIXED_EVENTS)).toEqual(run(MIXED_CHART, MIXED_EVENTS));
  });

  it('gives the same result with extra advances between the events', () => {
    const chart = [...MIXED_CHART, note('e', 72, 100), note('f', 71, 100), note('g', 60, 1600)];
    const events = [...MIXED_EVENTS, on(60, 1910)];
    const advances = Array.from({ length: 250 }, (_, i) => i * 10 - 100);
    const plain = run(chart, events);
    expect(plain.judgements).toHaveLength(chart.length + plain.summary.extras);
    expect(run(chart, events, { advances })).toEqual(plain);
  });
});

describe('summary', () => {
  it('matches the hand-computed values for a mixed run', () => {
    // 3 hits / 4 notes; the extra does not count.
    expect(run(MIXED_CHART, MIXED_EVENTS).summary).toEqual({
      perfect: 1,
      good: 1,
      ok: 1,
      miss: 1,
      extras: 1,
      inTime: 0.75,
    });
  });

  it('takes the share in time over the notes judged so far, not the whole chart', () => {
    const judge = new Judge(MIXED_CHART);
    expect(judge.summary().inTime).toBeUndefined();
    judge.play(on(60, 0));
    expect(judge.summary().inTime).toBe(1);
    judge.play(on(70, 100));
    expect(judge.summary()).toMatchObject({ extras: 1, inTime: 1 });
    judge.advance(651);
    expect(judge.summary()).toMatchObject({ perfect: 1, miss: 1, inTime: 0.5 });
  });

  it('has no share in time for an empty chart, with or without extras', () => {
    const none = { perfect: 0, good: 0, ok: 0, miss: 0, inTime: undefined };
    expect(run([], []).summary).toStrictEqual({ ...none, extras: 0 });
    expect(run([], [on(60, 0), on(62, 0)]).summary).toStrictEqual({ ...none, extras: 2 });
  });
});

describe('invalid input', () => {
  const chart = [note('a', 60, 1000)];

  it.each<[string, ChartNote[]]>([
    ['a duplicate id', [note('a', 60, 0), note('a', 62, 500)]],
    ['a pitch below 0', [note('a', -1, 0)]],
    ['a pitch above 127', [note('a', 128, 0)]],
    ['a fractional pitch', [note('a', 60.5, 0)]],
    ['a negative start', [note('a', 60, -1)]],
    ['a NaN start', [note('a', 60, NaN)]],
    ['an infinite start', [note('a', 60, Infinity)]],
    ['a negative duration', [note('a', 60, 0, { durationMs: -1 })]],
    ['a NaN duration', [note('a', 60, 0, { durationMs: NaN })]],
    ['an infinite duration', [note('a', 60, 0, { durationMs: Infinity })]],
  ])('rejects a chart with %s', (_, invalid) => {
    expect(() => new Judge(invalid)).toThrow(RangeError);
  });

  it.each([0, -1, NaN, Infinity])('rejects speed %d', (speed) => {
    expect(() => new Judge(chart, { speed })).toThrow(RangeError);
  });

  it.each([
    ['negative', { perfect: -1, good: 100, ok: 150 }],
    ['perfect above good', { perfect: 101, good: 100, ok: 150 }],
    ['good above ok', { perfect: 50, good: 151, ok: 150 }],
    ['NaN perfect', { perfect: NaN, good: 100, ok: 150 }],
    ['NaN good', { perfect: 50, good: NaN, ok: 150 }],
    ['NaN ok', { perfect: 50, good: 100, ok: NaN }],
    ['infinite ok', { perfect: 50, good: 100, ok: Infinity }],
  ])('rejects windows: %s', (_, windows) => {
    expect(() => new Judge(chart, { windows })).toThrow(RangeError);
  });

  it.each([
    ['a pitch below 0', on(-1, 0)],
    ['a pitch above 127', on(128, 0)],
    ['a fractional pitch', on(60.5, 0)],
    ['an invalid pitch on an off event', off(128, 0)],
    ['a NaN time', on(60, NaN)],
    ['an infinite time', on(60, Infinity)],
    ['a time of -Infinity', on(60, -Infinity)],
  ])('rejects an event with %s', (_, event) => {
    expect(() => new Judge(chart).play(event)).toThrow(RangeError);
  });

  it.each([NaN, Infinity, -Infinity])('rejects an advance to %d', (timeMs) => {
    expect(() => new Judge(chart).advance(timeMs)).toThrow(RangeError);
  });

  it('rejects time going backwards, but not standing still', () => {
    const judge = new Judge(chart);
    judge.play(on(70, 500));
    judge.advance(500);
    expect(() => judge.advance(499)).toThrow(RangeError);
    expect(() => judge.play(on(60, 499))).toThrow(RangeError);
    expect(() => judge.play(off(60, 499))).toThrow(RangeError);
  });

  it('leaves the run unchanged when it rejects an event', () => {
    const judge = new Judge(chart);
    expect(() => judge.play(on(128, 5000))).toThrow(RangeError);
    expect(judge.play(on(60, 1000))).toEqual([{ noteId: 'a', grade: 'perfect', errorMs: 0 }]);
  });
});
