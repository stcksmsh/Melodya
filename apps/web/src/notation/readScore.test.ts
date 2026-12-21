import { Judge } from '@melodya/core';
import type { NoteEvent } from '@melodya/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { VerovioToolkit } from 'verovio/esm';
import createVerovioModule from 'verovio/wasm';
import { odeToJoy } from '../songs';
import { loadScore } from './loadScore';
import { readScore } from './readScore';
import type { Score } from './readScore';

let createToolkit: () => VerovioToolkit;

beforeAll(async () => {
  const verovio = await createVerovioModule();
  createToolkit = () => new VerovioToolkit(verovio);
});

const read = (musicXml: string) => readScore(createToolkit(), musicXml);

/** Everything about the chart but the ids: pitch, hand, start, duration. */
const played = ({ chart }: Score) =>
  chart.map(({ pitch, hand, startMs, durationMs }) => [pitch, hand, startMs, durationMs]);

const TYPES = { 1: 'eighth', 2: 'quarter', 4: 'half', 8: 'whole' };

interface NoteOptions {
  voice?: number;
  staff?: number;
  chord?: boolean;
  grace?: '<grace/>' | '<grace slash="yes"/>';
  tied?: ('start' | 'stop')[];
}

/** A note such as 'C4' with a length in eighths. */
function note(name: string, eighths: keyof typeof TYPES, options: NoteOptions = {}): string {
  const { voice = 1, staff = 1, chord, grace, tied = [] } = options;
  return `<note>${grace ?? ''}${chord ? '<chord/>' : ''}
    <pitch><step>${name[0]}</step><octave>${name[1]}</octave></pitch>
    ${grace ? '' : `<duration>${eighths}</duration>`}
    ${tied.map((type) => `<tie type="${type}"/>`).join('')}
    <voice>${voice}</voice><type>${TYPES[eighths]}</type><staff>${staff}</staff>
    <notations>${tied.map((type) => `<tied type="${type}"/>`).join('')}</notations></note>`;
}

const rest = (eighths: keyof typeof TYPES) =>
  `<note><rest/><duration>${eighths}</duration><voice>1</voice><type>${TYPES[eighths]}</type></note>`;

const tempo = (bpm: number) =>
  `<direction><direction-type><metronome><beat-unit>quarter</beat-unit>
    <per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`;

const backup = '<backup><duration>8</duration></backup>';
const repeatEnd = '<barline location="right"><repeat direction="backward"/></barline>';

/** A piano score in 4/4 from the content of its measures. */
function score(measures: string[], staves = 1): string {
  const attributes = `<attributes><divisions>2</divisions>
    <time><beats>4</beats><beat-type>4</beat-type></time><staves>${staves}</staves></attributes>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
    <score-partwise version="4.0">
    <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
    <part id="P1">${measures
      .map((content, i) => `<measure number="${i + 1}">${i ? '' : attributes}${content}</measure>`)
      .join('')}</part></score-partwise>`;
}

/** The class of the SVG element with this id. */
const svgClass = (svg: string, id: string) =>
  svg.match(new RegExp(`<g id="${id}" class="([^" ]*)`))?.[1];

function expectEveryNoteDrawn({ svg, chart, svgNoteIds }: Score) {
  expect([...svgNoteIds.keys()]).toEqual(chart.map(({ id }) => id));
  for (const id of svgNoteIds.values()) expect(svgClass(svg, id)).toBe('note');
}

describe('Ode to Joy', () => {
  let song: Score;
  beforeAll(() => {
    song = read(odeToJoy.musicXml);
  });

  it('gives the written notes for the first four bars', () => {
    const rightHand = [
      [64, 0, 600], [64, 600, 600], [65, 1200, 600], [67, 1800, 600],
      [67, 2400, 600], [65, 3000, 600], [64, 3600, 600], [62, 4200, 600],
      [60, 4800, 600], [60, 5400, 600], [62, 6000, 600], [64, 6600, 600],
      [64, 7200, 900], [62, 8100, 300], [62, 8400, 1200],
    ];
    const leftHand = [
      [48, 0, 1200], [55, 1200, 1200],
      [52, 2400, 1200], [55, 3600, 1200],
      [48, 4800, 1200], [55, 6000, 1200],
      [48, 7200, 1200], [55, 7200, 1200], [47, 8400, 1200], [55, 8400, 1200],
    ];
    const firstBars = (hand: string) =>
      song.chart
        .filter((n) => n.hand === hand && n.startMs < 9600)
        .map((n) => [n.pitch, n.startMs, n.durationMs]);
    expect(firstBars('right')).toEqual(rightHand);
    expect(firstBars('left')).toEqual(leftHand);
  });

  it('has 62 notes for the right hand and 41 for the left, over 16 bars', () => {
    expect(song.chart.filter(({ hand }) => hand === 'right')).toHaveLength(62);
    expect(song.chart.filter(({ hand }) => hand === 'left')).toHaveLength(41);
    expect(Math.max(...song.chart.map((n) => n.startMs + n.durationMs))).toBe(16 * 2400);
  });

  it('draws every chart note', () => {
    expectEveryNoteDrawn(song);
    expect(new Set(song.svgNoteIds.values()).size).toBe(103);
  });

  it('counts every note in time when it is played perfectly', () => {
    const events = song.chart
      .flatMap(({ pitch, startMs, durationMs }): NoteEvent[] => [
        { pitch, timeMs: startMs, kind: 'on', velocity: 80 },
        { pitch, timeMs: startMs + durationMs, kind: 'off' },
      ])
      .sort((a, b) => a.timeMs - b.timeMs || (a.kind === 'off' ? -1 : 1));
    const judge = new Judge(song.chart);
    for (const event of events) judge.play(event);
    judge.advance(1_000_000);
    expect(judge.summary()).toEqual({
      perfect: 103,
      good: 0,
      ok: 0,
      miss: 0,
      extras: 0,
      inTime: 1,
    });
  });

  it('reads the same in separate engines, and twice in one', async () => {
    const toolkit = createToolkit();
    expect(readScore(toolkit, odeToJoy.musicXml)).toEqual(song);
    expect(readScore(toolkit, odeToJoy.musicXml)).toEqual(song);
    expect(await loadScore(odeToJoy.musicXml)).toEqual(song);
  });
});

describe('notation', () => {
  it('makes one note of a tie, with the id of its first note', () => {
    const result = read(
      score([
        tempo(60) + note('C4', 4) + note('D4', 4, { tied: ['start'] }),
        note('D4', 8, { tied: ['stop', 'start'] }),
        note('D4', 4, { tied: ['stop'] }) + note('D4', 4),
      ]),
    );
    expect(played(result)).toEqual([
      [60, 'right', 0, 2000],
      [62, 'right', 2000, 8000],
      [62, 'right', 10000, 2000],
    ]);
    const drawn = [...result.svg.matchAll(/<g id="([^"]*)" class="note"/g)].map(([, id]) => id);
    expect(result.chart.map(({ id }) => id)).toEqual([drawn[0], drawn[1], drawn[4]]);
  });

  it('ties only the tied notes of a chord', () => {
    const result = read(
      score([
        tempo(60) +
          note('C4', 8, { tied: ['start'] }) +
          note('E4', 8, { chord: true }),
        note('C4', 8, { tied: ['stop'] }) + note('E4', 8, { chord: true }),
      ]),
    );
    expect(played(result)).toEqual([
      [60, 'right', 0, 8000],
      [64, 'right', 0, 4000],
      [64, 'right', 4000, 4000],
    ]);
  });

  it('gives each note of a chord its own id', () => {
    const result = read(
      score([note('C4', 8) + note('E4', 8, { chord: true }) + note('G4', 8, { chord: true })]),
    );
    expect(played(result)).toEqual([
      [60, 'right', 0, 2000],
      [64, 'right', 0, 2000],
      [67, 'right', 0, 2000],
    ]);
    expect(new Set(result.svgNoteIds.values()).size).toBe(3);
    expectEveryNoteDrawn(result);
  });

  it('leaves rests out', () => {
    const result = read(score([note('C4', 2) + rest(2) + note('E4', 4)]));
    expect(played(result)).toEqual([
      [60, 'right', 0, 500],
      [64, 'right', 1000, 1000],
    ]);
  });

  it.each(['<grace/>', '<grace slash="yes"/>'] as const)(
    'draws grace notes (%s) without charting them or moving the notes around them',
    (grace) => {
      const result = read(
        score([
          note('D4', 1, { grace }) + note('C4', 4) +
            note('F4', 1, { grace }) + note('A4', 1, { grace, chord: true }) + note('G4', 4),
        ]),
      );
      expect(played(result)).toEqual([
        [60, 'right', 0, 1000],
        [67, 'right', 1000, 1000],
      ]);
      expect(result.svg.match(/class="note"/g)).toHaveLength(5);
      expectEveryNoteDrawn(result);
    },
  );

  it('gives the upper staff to the right hand and the lower to the left', () => {
    const result = read(
      score([note('C4', 8) + backup + note('E4', 8, { voice: 2, staff: 2 })], 2),
    );
    expect(played(result)).toEqual([
      [60, 'right', 0, 2000],
      [64, 'left', 0, 2000],
    ]);
  });

  it('takes the hand of a note that changes staff from the staff it is written on', () => {
    const result = read(
      score(
        [
          note('C5', 2) +
            note('F3', 2, { staff: 2 }) +
            note('A3', 2, { staff: 2 }) + note('C4', 2, { staff: 2, chord: true }) +
            note('D5', 2) +
            backup + note('C3', 8, { voice: 2, staff: 2 }),
        ],
        2,
      ),
    );
    const hands = Object.fromEntries(result.chart.map(({ pitch, hand }) => [pitch, hand]));
    expect(hands).toEqual({ 72: 'right', 53: 'left', 57: 'left', 60: 'left', 74: 'right', 48: 'left' });
  });

  it('follows a tempo change', () => {
    const result = read(
      score([tempo(60) + note('C4', 4) + note('D4', 4), tempo(120) + note('E4', 4) + note('F4', 4)]),
    );
    expect(played(result)).toEqual([
      [60, 'right', 0, 2000],
      [62, 'right', 2000, 2000],
      [64, 'right', 4000, 1000],
      [65, 'right', 5000, 1000],
    ]);
  });

  it('plays at 120 quarter notes a minute when the score has no tempo', () => {
    expect(played(read(score([note('C4', 2) + rest(2) + rest(4)])))).toEqual([
      [60, 'right', 0, 500],
    ]);
  });

  it('charts every pass of a repeat, drawn as the same notes', () => {
    const result = read(
      score([
        tempo(60) + note('C4', 4) + note('D4', 4, { tied: ['start'] }),
        note('D4', 8, { tied: ['stop'] }) + repeatEnd,
        note('E4', 8),
      ]),
    );
    expect(played(result)).toEqual([
      [60, 'right', 0, 2000],
      [62, 'right', 2000, 6000],
      [60, 'right', 8000, 2000],
      [62, 'right', 10000, 6000],
      [64, 'right', 16000, 4000],
    ]);
    expect(new Set(result.chart.map(({ id }) => id)).size).toBe(5);
    const drawn = result.chart.map(({ id }) => result.svgNoteIds.get(id));
    expect(drawn.slice(2, 4)).toEqual(drawn.slice(0, 2));
    expectEveryNoteDrawn(result);
  });

  it('takes the right ending on each pass', () => {
    const ending = (number: number, content: string, end = '') =>
      `<barline location="left"><ending number="${number}" type="start"/></barline>${content}
       <barline location="right"><ending number="${number}" type="stop"/>${end}</barline>`;
    const result = read(
      score([
        note('C4', 8, { tied: ['start'] }),
        ending(1, note('C4', 8, { tied: ['stop'] }), '<repeat direction="backward"/>'),
        ending(2, note('E4', 8)),
      ]),
    );
    expect(played(result)).toEqual([
      [60, 'right', 0, 4000],
      [60, 'right', 4000, 2000],
      [64, 'right', 6000, 2000],
    ]);
  });
});

describe('scores that cannot be played', () => {
  const valid = score([note('C4', 8), note('D4', 8)]);

  it.each([
    ['plain text', 'hello'],
    ['an empty file', ''],
    ['another XML document', '<html><body/></html>'],
    ['another music format', 'X:1\nK:C\nCDEF|'],
    ['a file that is cut off', valid.slice(0, -60)],
    ['a file with a tag missing', valid.replace('</measure>', '')],
  ])('rejects %s', (_, text) => {
    expect(() => read(text)).toThrow('This is not a MusicXML score');
  });

  it.each([
    ['only rests', score([rest(8)])],
    ['only grace notes', score([note('C4', 1, { grace: '<grace/>' }) + rest(8)])],
    ['no measures', score([])],
  ])('rejects a score with %s', (_, text) => {
    expect(() => read(text)).toThrow('This score has no notes to play.');
  });

  it('rejects a score with three staves', () => {
    expect(() => read(score([note('C4', 8)], 3))).toThrow(
      'This score has 3 staves; at most two are supported.',
    );
  });
});
