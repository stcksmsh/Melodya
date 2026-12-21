# Design

**Draft: awaiting the owner's edit.** Nothing here is settled until the owner has gone through it.

<!-- Tokens are the only source of these values: code uses the token, never a raw literal.
     A slice brief points here ("tokens: docs/DESIGN.md"); the reviewer checks diffs against it. -->

The page is a quiet grey-green, the music stands out from it, and strong colour is kept for played
notes and the cursor. The rules behind these values are in [PRECEPTS.md](PRECEPTS.md).

Sheet music is the first view. Falling notes with an on-screen keyboard come second, then both
together. All views share the tokens, the note states and the result; how a state is drawn on a
falling note is settled when that view is built.

## Tokens

```yaml
color:
  light:                      # default when the system states no preference
    bg: "#e6ebea"             # page, around the score and panels
    surface: "#fcfdfc"        # the music and every panel
    text: "#1b2423"           # also the engraving: staves, stems, notes not yet played
    text-muted: "#52605e"
    border: "#74827f"         # control outlines
    accent: "#0b6477"         # filled button, link, focus ring
    on-accent: "#ffffff"      # text on accent
    danger: "#b01e18"         # error text, never a note
    note-right: "#00804f"
    note-mistimed: "#bb7a00"
    note-missed: "#b01e18"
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
    note-right: "#45d19a"
    note-mistimed: "#f2c14e"
    note-missed: "#ff6257"
    extra: "#e889dc"
    cursor: "#3fb6cf"
type:                         # size / line height
  family: "system-ui, sans-serif"
  body: "1.125rem/1.625rem"
  small: "1rem/1.5rem"        # the smallest text anywhere
  h1: "2rem/2.5rem"           # also the live number
  h2: "1.5rem/2rem"
  glance: "3.5rem/4rem"       # the two numbers that lead the result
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
  m: "8px"                    # music surface, panels
  full: "999px"               # switches in the settings
size:
  control: "48px"             # smallest width and height of anything pressed
  control-primary: "64px"     # height of the filled button
  outline: "2px"              # control outline
  focus-ring: "3px"           # accent, 2px clear of the control
  header: "4.5rem"            # height during a run, one row at the default text size
  staff-min: "3rem"           # smallest height of a five-line staff; grows with the text size
  cursor: "3px"
mark:                         # in staff spaces (ss), a quarter of the staff height, so marks scale
  dot: "0.35ss"               # diameter
  stroke: "0.2ss"             # cross and ticks
  tick: "0.8ss"               # height
  tick-place: "1ss"           # width kept free for one or two ticks
  extra: "1ss"                # width and height of the diamond
  gap: "0.2ss"                # least space between two marks
  name: "1ss"                 # capital height of a note name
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
| `note-right` on `surface` | 3.0 | 4.9 | 8.3 |
| `note-mistimed` on `surface` | 3.0 | 3.5 | 9.6 |
| `note-missed` on `surface` | 3.0 | 6.8 | 5.5 |
| `extra` on `surface` | 3.0 | 5.1 | 6.9 |
| `cursor` on `surface` | 3.0 | 3.7 | 6.7 |
| `border` on `surface` | 3.0 | 3.9 | 4.0 |
| `border` on `bg` | 3.0 | 3.3 | 4.5 |

Note, extra and cursor colours are drawn on `surface` only and never colour text. A mark cut into a
notehead shows `surface` through it, so it has the same ratio as the notehead.

### Note states

Marks sit at the note. A mark inside the notehead says whether the note was played, and ticks beside
it say which way the timing was off. A green notehead counted as in time, and any other colour did not.
On the music, red means missed and nothing else.

| State | Notehead colour | Mark | Shown |
| --- | --- | --- | --- |
| Not yet played | `text` | None: the notehead as engraved | From the start |
| In time | `note-right` | Dot in the middle of the notehead | Live |
| In time, a little early | `note-right` | The dot, and one slanted tick to the left | Live |
| In time, a little late | `note-right` | The dot, and one slanted tick to the right | Live |
| Missed | `note-missed` | Cross through the notehead | Live |
| Mistimed | `note-mistimed` | The dot, and two slanted ticks, left if early and right if late | After the run |
| Extra | `extra`, no notehead | Empty diamond at the height of the pressed key | Live |

- The dot and cross are cut out of a filled notehead, and drawn in the note's colour inside a hollow one. Neither reaches outside it, so chords stay legible.
- Only the notehead of a played or missed note changes colour. Stems, beams, accidentals and tied continuations stay in `text`, as do grace notes, which are not graded.
- In time is every note the judge accepts, up to 150 ms either way. Its `perfect` and `good`, up to 100 ms, get no tick. Its `ok`, from 100 to 150 ms, gets one: a hint about timing, not a penalty. The page never shows those three names.
- Mistimed is a right key pressed too far off for the judge to accept, up to 500 ms either way. During the run it shows as a missed note and an extra. Afterwards the two are joined, and the cross and the diamond give way to the dot and ticks. It then counts as a right note but not as in time, and no longer as a miss or an extra.
- A repeated passage uses the same printed notes, so its marks are cleared before the next pass. The result shows the marks of the last pass and counts every pass.
- Marks appear at once, without animation or sound.

**Places beside a note.** They are kept free when the page is laid out, so nothing moves during a run.

- Going outwards on the left: notehead, accidental, tick place, note name. On the right: notehead with its stem, flag and dot, then tick place.
- In a chord, a tick or name starts outside everything the chord has engraved at that height. For two notes a step apart, those of the lower note go one place further out.
- Note names are a setting. A name is the letter and any accidental in force, in `text-muted`, level with its notehead. Turning names on lays the page out again, so it waits for the end of a run.

**Extras.**

- Staff: on each staff take the notes nearest in time to the press, and use the staff where one of them is closest in pitch. On a tie, use the upper staff.
- Height: a white key sits at its own line or space. A black key is always drawn as a sharp: the line or space of the white key below it, with a small sharp sign on the left. No sign means a white key, whatever the key signature.
- Limit: a press further than two ledger lines outside its staff is drawn at the second ledger line. Every staff has at least three staff spaces of its own above and below it, so an extra never reaches the next system.
- Sideways: it starts where the cursor was at the press and moves to the nearest place in the same system that is clear of noteheads, stems, accidentals, names, tick places and other extras.

### Pages

- The page shows at least two whole systems wherever they fit. Next means next in playing order, so a repeat brings its first system back.
- When the cursor leaves a system, unread music takes that system's place at once, well before the player reaches the end of the last one in view. The system being played does not move.
- If two do not fit, which can happen at 768 x 600 px, show one whole system and as much of the next as the window has room for below it. The next then moves up as the cursor enters it. This is the only time the music being played moves.

### Numbers

- Live: notes in time, ticked or not, out of the notes passed so far, as a whole percentage. A note has passed once it is played or missed. Before the first one the number is "–". Extras do not change it.
- Result: "Right notes" and "Notes in time", each out of the notes passed. Right notes are the notes in time plus the mistimed ones. Notes in time is the last live number.
- Under them: the number of extras, and whether the player rushed, dragged or neither. That comes from the median signed timing error over the right notes, mistimed ones included: early is rushed, late is dragged, and close to zero is neither.
- A run with no right notes says so plainly, with no word on rushing or dragging.

### Settings

Each is a separate switch, remembered on the device. Rewards come after the play screen; their rules
are here so that it leaves room for them.

| Setting | Default | What it does |
| --- | --- | --- |
| Focus mode | Off | Hides the live number, every mark, extras included, and every reward until the run ends |
| Note names | Off | Shows a name beside every notehead |
| Weekly streak | On | Counts practice days in the week; a missed day costs nothing and sends no reminder |
| Combo | Off | Counts notes in time in a row, in the header |
| Celebration | On | After the run only: short, about something specific the player did, never after an empty or poor run |

### Reduced motion

With `prefers-reduced-motion`, the cursor steps from note to note instead of gliding, and a
celebration is a still picture. Everything else already changes without movement.

## Components

<!-- One line each: name, where it lives, when to use it. A new screen reuses these before adding one. -->

None of these exist yet. The play screen needs them; each path is filled in when the component lands.

- Sheet music view: planned; systems on `surface`, following Pages. Draws the cursor and the marks it is given, and judges nothing.
- Cursor: planned; a vertical line in `cursor`, behind the notes, the full height of the system. Moves steadily with the music.
- Note mark: planned; the states above, each with a text name for screen readers.
- Header: planned; one row with the title, input status, live number and "Stop". When text size makes it wrap, the title goes first.
- Live number: planned; in the header with the label "In time". Never changes colour or moves.
- Input status: planned; one line in the header. Shows the keyboard's name when one is connected and "No keyboard" when none is, and in both cases that the computer's keys can be used. The input layer cannot report any of this yet: the play-screen slice adds it.
- Button: planned; filled (`accent`, at most one on a screen) for the next action, outlined (`border`) for everything else, such as "Stop".
- Switch: planned; for focus mode and note names.
- Result panel: planned; the two numbers in `glance`, the extras, rushed or dragged, a small key to the marks, then one next action. That is "Play again" until practice tools can offer something more exact. Takes the header's place above the music, which stays on screen with every mark and scrolls freely.

## Golden screens

<!-- 2-3 screens that show the rules done right. Captures of these are the reference a reviewer
     compares new work against. -->

No captures exist yet. Each is added once the owner has accepted the screen.

1. Mid-run: planned, no capture yet; two systems in view, notes in time with and without ticks, a missed note, one extra, and the live number in the header.
2. Focus mode: planned, no capture yet; the same moment with only the music, the cursor, the title, the input status and "Stop".
3. Result: planned, no capture yet; two numbers readable from the bench, a mistimed note beside a missed one, one filled button.
