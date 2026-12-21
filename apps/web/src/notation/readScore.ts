import type { ChartNote } from '@melodya/core';
import type { VerovioToolkit } from 'verovio/esm';

/** A score drawn as SVG, and the notes of the same score to play. */
export interface Score {
  /** One <svg> element per page, each as wide as its container. */
  readonly svg: string;
  /** In playing order, with a repeated section once per pass. */
  readonly chart: readonly ChartNote[];
  /** Chart note id to the id of the SVG element that draws it; the passes of a repeat share one. */
  readonly svgNoteIds: ReadonlyMap<string, string>;
}

const NOT_MUSICXML =
  'This is not a MusicXML score: expected a complete, well-formed <score-partwise> document.';

/** Grace notes and grace chords in the engine's MEI output. */
const MEI_GRACE = /<(note|chord)\b[^>]*\sgrace="[^>]*?(?:\/>|>[\s\S]*?<\/\1>)/g;

/**
 * Engraves a MusicXML score and reads its chart, with note ids that depend only on the input.
 * Throws an Error with a readable message when the input is not a score that can be played.
 *
 * Verovio applies a tempo change inside a measure from the start of that measure.
 */
export function readScore(toolkit: VerovioToolkit, musicXml: string): Score {
  if (!isPartwiseDocument(musicXml)) throw new Error(NOT_MUSICXML);
  toolkit.setOptions({
    inputFrom: 'musicxml',
    // Seeds the generated ids from the input, so a replay finds the same notes on every load.
    xmlIdChecksum: true,
    adjustPageHeight: true,
    pageHeight: 60000,
    header: 'none',
    footer: 'none',
    svgViewBox: true,
  });
  if (!toolkit.loadData(musicXml)) throw new Error(NOT_MUSICXML);

  const mei = toolkit.getMEI();
  const { staffCount, lowerStaffNotes, ties } = readMei(mei);
  if (staffCount > 2) {
    throw new Error(`This score has ${staffCount} staves; at most two are supported.`);
  }
  const svg = Array.from({ length: toolkit.getPageCount() }, (_, page) =>
    toolkit.renderToSVG(page + 1),
  ).join('');

  // Verovio takes time for grace notes from the notes around them. They are not in the chart,
  // so the times come from the same score, with the same ids, without them.
  toolkit.setOptions({ inputFrom: 'mei' });
  if (!toolkit.loadData(mei.replace(MEI_GRACE, ''))) {
    throw new Error('The notation engine could not read the timing of this score.');
  }
  toolkit.renderToMIDI();

  type Playing = { -readonly [K in keyof ChartNote]: ChartNote[K] };
  const chart: Playing[] = [];
  const svgNoteIds = new Map<string, string>();
  const playing = new Map<string, Playing>();
  for (const { tstamp, off = [], on = [] } of toolkit.renderToTimemap()) {
    // The timemap lists every note under a tie, so a note that ends here is carried over to the
    // note it is tied to. A tie that a repeat jumps away from has no such note: it just ends.
    const carried = new Map<string, Playing>();
    for (const id of off) {
      const note = playing.get(id);
      if (!note) continue;
      note.durationMs = tstamp - note.startMs;
      const tiedTo = ties.get(toolkit.getNotatedIdForElement(id));
      if (tiedTo) carried.set(tiedTo, note);
    }
    for (const id of on) {
      const svgId = toolkit.getNotatedIdForElement(id);
      let note = carried.get(svgId);
      if (!note) {
        const { pitch } = toolkit.getMIDIValuesForElement(svgId);
        const hand = lowerStaffNotes.has(svgId) ? 'left' : 'right';
        note = { id, pitch, startMs: tstamp, durationMs: 0, hand };
        chart.push(note);
        svgNoteIds.set(id, svgId);
      }
      playing.set(id, note);
    }
  }
  if (chart.length === 0) throw new Error('This score has no notes to play.');
  return { svg, chart, svgNoteIds };
}

/**
 * Whether the text is XML with balanced tags under a <score-partwise> root. Verovio does not
 * check: it reads a damaged file up to the damage, and anything else as an empty score.
 */
function isPartwiseDocument(text: string): boolean {
  const markup = text.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  const open: string[] = [];
  let root: string | undefined;
  for (const [, close, name, selfClosed] of markup.matchAll(
    /<(\/?)([\w:][\w:.-]*)(?:"[^"]*"|'[^']*'|[^'"<>])*?(\/?)>/g,
  )) {
    if (close) {
      if (open.pop() !== name) return false;
    } else {
      root ??= name;
      if (!selfClosed && name) open.push(name);
    }
  }
  return root === 'score-partwise' && open.length === 0;
}

/** What the timemap leaves out: the staves, the notes written on the lower one, and the ties. */
function readMei(mei: string) {
  const staves = new Set(Array.from(mei.matchAll(/<staffDef\b[^>]*\sn="(\d+)"/g), ([, n]) => n));
  const lowerStaffNotes = new Set<string>();
  const ties = new Map<string, string>();
  let staff: string | undefined;
  let chordStaff: string | undefined;
  for (const [, tag, attributes = ''] of mei.matchAll(
    /<(staff|chord|\/chord|note|tie)\b([^>]*)>/g,
  )) {
    const attribute = (name: string) =>
      attributes.match(new RegExp(`\\s${name}="#?([^"]*)"`))?.[1];
    if (tag === 'staff') {
      staff = attribute('n');
    } else if (tag === 'chord' || tag === '/chord') {
      chordStaff = attribute('staff');
    } else if (tag === 'note') {
      // A note that changes staff stays in its voice's staff element and names the other one.
      const id = attribute('xml:id');
      if (id && (attribute('staff') ?? chordStaff ?? staff) === '2') lowerStaffNotes.add(id);
    } else {
      const start = attribute('startid');
      const end = attribute('endid');
      if (start && end) ties.set(start, end);
    }
  }
  return { staffCount: staves.size, lowerStaffNotes, ties };
}
