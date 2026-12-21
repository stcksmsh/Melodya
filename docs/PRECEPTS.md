# UI precepts

**Draft: awaiting the owner's edit.** Nothing here is settled until the owner has gone through it.

<!-- Keep it under 60 lines. IDs are stable: a slice brief cites them ("P1, P3") and a reviewer
     names them per finding. Never renumber; retire an ID by striking it through. -->

The first player has a MIDI keyboard, barely reads sheet music, and sits an arm's length or more from
a laptop or larger screen with both hands busy. Sheet music is the first view, falling notes with an
on-screen keyboard the second, then both together; these rules hold in every view. A "run" is one
pass from the first note to the last.

## Invariants (never traded)

- I1 Text stays readable at 200% text size, with no clipping, truncation or overlap.
- I2 In every window from 768 x 600 px up, nothing covers a note, a mark or the music coming next. Only a note's own mark may touch it. Panels, messages and rewards take their own space.
- I3 Text has at least 4.5:1 contrast with its background. Notes, marks, the cursor and control outlines have at least 3:1. Both hold in both themes.
- I4 Colour never carries a meaning alone. Every state of a note also differs in shape or position.
- I5 The view and the settings change what is shown, never the result.
- I6 When the system asks for reduced motion, nothing glides, bounces or flashes.

## Priorities (ranked; the higher one wins a conflict)

- P1 Reading the notes to come over feedback on the notes just played.
- P2 An unbroken run over explaining or correcting a mistake.
- P3 The exact result over encouragement or tidiness.
- P4 Size that reads from the piano bench over showing more at once.
- P5 One obvious next action over having every option in view.

## Anti-goals (what this UI deliberately does not try to be)

- Not a slot machine: streaks, combos and celebrations each have a switch, and none of them covers the notes, praises an empty or poor run, or nags.
- Not a teacher: it says what was played and when, and offers one next step, without scolding.
- Not a dashboard: one number during a run unless the player switches on more, and two that lead the result.
- Not a score editor: the music is there to be played, never changed.
- Not a phone app: laptops and larger screens come first, and smaller windows get no design of their own yet.

## Worked conflicts

- P1 vs P3: a number that changes with every note pulls the eye off the music, but the player wants to know how it is going.
  -> P1 decides where it goes: one percentage in the header, away from the notes, that changes without colour or movement. Focus mode takes it away.
- P1 vs P3: the cursor enters the next line of music, and the marks on the finished one could stay up for study.
  -> P1 wins because the player is already reading ahead; the finished line is replaced by unread music, and its marks come back in the result.
- P2 vs P5: the player misses four notes in a row, and "try it slower" would be the obvious next action.
  -> P2 wins because a prompt mid-run ends the run it is trying to help; the cursor keeps its pace, the notes get their crosses, and advice waits for the end.
- P3 vs P4: a fumbled chord makes four extra presses in a tenth of a second, and one mark would read better than four.
  -> P3 wins because a merged mark hides what the hand did; each press keeps its own mark, moved sideways until none touch.
- P3 vs P5: a run ends with 41% of its notes in time, and showing only "Play again" would be kinder and simpler.
  -> P3 wins: both numbers are set exactly as 95% would be, and there is no celebration even with the switch on. The next action is still the only filled button.
- P1 vs I2: at 768 x 600, chords with many ledger lines make two lines of music too tall to fit, and overlapping them would keep both in view.
  -> I2 holds: one whole line stays clear of everything, and the next shows as far down as the window reaches.
