# Design

**Draft: awaiting the owner's edit.** Nothing here is settled until the owner has gone through it.

<!-- Tokens are the only source of these values: code uses the token, never a raw literal.
     A slice brief points here ("tokens: docs/DESIGN.md"); the reviewer checks diffs against it. -->

The page is a quiet grey-green, the score is the brightest thing on it, and strong colour is kept
for grades and the cursor. The rules behind these values are in [PRECEPTS.md](PRECEPTS.md).

## Tokens

```yaml
color:
  light:                      # default when the system states no preference
    bg: "#e6ebea"             # page, around the score and panels
    surface: "#fcfdfc"        # the score and every panel
    text: "#1b2423"           # also the engraving: staves, stems, notes not yet judged
    text-muted: "#52605e"
    border: "#74827f"         # control outlines
    accent: "#0b6477"         # filled button, link, focus ring
    on-accent: "#ffffff"      # text on accent
    danger: "#b01e18"         # errors and destructive actions, never a grade
    grade-perfect: "#00804f"
    grade-good: "#2f55d4"
    grade-ok: "#bb7a00"
    grade-miss: "#b01e18"
    extra: "#b03aa6"
    cursor: "#0090ad"
  dark:                       # the score is re-inked: light notes on a dark surface
    bg: "#111817"
    surface: "#1a2322"
    text: "#e8eeec"
    text-muted: "#a3b1ae"
    border: "#73837f"
    accent: "#6cc5d9"
    on-accent: "#0e1716"
    danger: "#ff6257"
    grade-perfect: "#45d19a"
    grade-good: "#7d9bff"
    grade-ok: "#f2c14e"
    grade-miss: "#ff6257"
    extra: "#e889dc"
    cursor: "#3fb6cf"
type:                         # size / line height
  family: "system-ui, sans-serif"
  body: "1.125rem/1.625rem"
  small: "1rem/1.5rem"        # the smallest text anywhere
  h1: "2rem/2.5rem"
  h2: "1.5rem/2rem"
  glance: "3.5rem/4rem"       # the one number meant to be read from the bench: accuracy
  weight-normal: "400"
  weight-strong: "600"        # headings, buttons, glance
  scale-max: "200%"
space:                        # use only these steps
  xs: "4px"
  s: "8px"
  m: "16px"
  l: "24px"
  xl: "40px"
radius:
  s: "4px"                    # buttons, status
  m: "8px"                    # score surface, panels
  full: "999px"               # reserved for toggles
size:
  control: "48px"             # smallest width and height of anything pressed
  control-primary: "64px"     # height of the filled button
  outline: "2px"              # control outline
  focus-ring: "3px"           # accent, 2px clear of the control
  staff-min: "48px"           # smallest height of a five-line staff on the play screen
  mark: "14px"                # grade mark, width and height
  mark-gap: "2px"             # least space between two marks
  mark-stroke: "2px"
  cursor: "3px"
```

Numbers use `font-variant-numeric: tabular-nums`, so a changing count does not move its neighbours.

### Contrast

WCAG 2 contrast ratios, computed from the hex values above and rounded to one decimal. A changed
colour needs its rows recomputed.

| Text pair | Limit | Light | Dark |
| --- | --- | --- | --- |
| `text` on `surface` | 4.5 | 15.6 | 13.7 |
| `text` on `bg` | 4.5 | 13.2 | 15.3 |
| `text-muted` on `surface` | 4.5 | 6.4 | 7.2 |
| `text-muted` on `bg` | 4.5 | 5.5 | 8.1 |
| `accent` on `surface` | 4.5 | 6.6 | 8.1 |
| `accent` on `bg` | 4.5 | 5.6 | 9.1 |
| `danger` on `surface` | 4.5 | 6.8 | 5.5 |
| `danger` on `bg` | 4.5 | 5.7 | 6.1 |
| `on-accent` on `accent` | 4.5 | 6.8 | 9.2 |

| Graphic pair | Limit | Light | Dark |
| --- | --- | --- | --- |
| `grade-perfect` on `surface` | 3.0 | 4.9 | 8.3 |
| `grade-good` on `surface` | 3.0 | 6.1 | 6.1 |
| `grade-ok` on `surface` | 3.0 | 3.5 | 9.6 |
| `grade-miss` on `surface` | 3.0 | 6.8 | 5.5 |
| `extra` on `surface` | 3.0 | 5.1 | 6.9 |
| `cursor` on `surface` | 3.0 | 3.7 | 6.7 |
| `border` on `surface` | 3.0 | 3.9 | 4.0 |
| `border` on `bg` | 3.0 | 3.3 | 4.5 |

Grade, extra and cursor colours are drawn on `surface` only, and never colour text: a grade's name
is set in `text`, next to its mark.

### Grade cues

A judged note changes the colour of its notehead and gets a mark in the grade lane. The squares
empty as the timing gets looser. The shapes stay clear of dots, dashes, rings and wedges, which
already mean something when they sit over a note.

| Result | Colour token | Mark | Where the mark goes |
| --- | --- | --- | --- |
| Perfect | `grade-perfect` | Solid square | Grade lane |
| Good | `grade-good` | Square outline, lower half filled | Grade lane |
| Ok | `grade-ok` | Empty square outline | Grade lane |
| Miss | `grade-miss` | Diagonal cross | Grade lane |
| Extra | `extra` | Empty diamond, taller than wide | On the staff, at the height of the pressed key |

- The grade lane is a strip outside everything engraved in the system: above it for the upper staff, below it for the lower one. A single staff uses the lane above.
- A mark lines up with the start of its note. A chord stacks one mark per note, in the same order as its noteheads.
- Lane height is set from the deepest chord in the system before the run starts, so nothing moves while playing. Note starts are spaced so that neighbouring marks keep `mark-gap`.
- Only the struck notehead changes colour. Stems, beams, accidentals and tied continuations stay in `text`.
- An extra sits where the cursor was at the press, moved sideways until it is clear of every notehead and every other extra.
- Colour and mark appear at once, with no animation, flash or sound.

## Components

<!-- One line each: name, where it lives, when to use it. A new screen reuses these before adding one. -->

None of these exist yet. The play screen needs them; each path is filled in when the component lands.

- Score view: planned; the engraved score on `surface`. Shows the system being played and the next one. When the cursor leaves a system, the next unread one takes its place, and the system being played never moves.
- Cursor: planned; a vertical line in `cursor`, behind the notes, the full height of the system. Moves steadily with the music, not from note to note.
- Grade mark: planned; the five marks above, each with a text name for screen readers. Used in the lanes, on the staff and beside the counts in the result, where it doubles as the legend.
- Button: planned; filled (`accent`, at most one on a screen) for the next action, such as "Play" or "Play again"; outlined (`border`) for everything else, such as "Stop".
- Input status: planned; one line in the header that names the input in use, a MIDI keyboard or the computer's own keys, or says that none is ready. Never a dialog, and never colour alone.
- Result panel: planned; accuracy in `glance`, then the five counts, each with its mark and name, then "Play again". Takes the header's place above the score, which stays on screen with every mark and scrolls freely.

## Golden screens

<!-- 2-3 screens that show the rules done right. Captures of these are the reference a reviewer
     compares new work against. -->

No captures exist yet. Each is added once the owner has accepted the screen.

1. Mid-run: planned, no capture yet; two systems visible, all four grades and an extra on the first, no numbers and no filled button.
2. Result: planned, no capture yet; accuracy readable from the bench, five counts with their marks, one filled button, the marked score below.
