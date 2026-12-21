# UI precepts

**Draft: awaiting the owner's edit.** Nothing here is settled until the owner has gone through it.

<!-- Keep it under 60 lines. IDs are stable: a slice brief cites them ("P1, P3") and a reviewer
     names them per finding. Never renumber; retire an ID by striking it through. -->

The player sits at a piano, an arm's length or more from the screen, with both hands busy.
A "run" is one pass from the first note to the last.

## Invariants (never traded)

- I1 Text stays readable at 200% text size, with no clipping, truncation or overlap.
- I2 In every window from 768 x 600 px up, nothing covers an engraved note, a grade mark or the next system. Panels and messages take their own space.
- I3 Text has at least 4.5:1 contrast with its background. Noteheads, grade marks, the cursor and control outlines have at least 3:1. Both hold in both themes.
- I4 Colour never carries a meaning alone. Every grade also has its own mark.

## Priorities (ranked; the higher one wins a conflict)

- P1 Reading the notes to come over feedback on the notes just played.
- P2 An unbroken run over explaining or correcting a mistake.
- P3 The exact result over encouragement or tidiness.
- P4 Size that reads from the piano bench over showing more at once.
- P5 One obvious next action over having every option in view.

## Anti-goals (what this UI deliberately does not try to be)

- Not a game: no streaks, combos, lives, unlocks or celebrations. Falling notes and skins may change how notes look, not this.
- Not a teacher: it says what was played and when, and does not praise, scold or prescribe.
- Not a dashboard: no running score during a run, and at most six numbers in a result (accuracy, four grades, extras).
- Not a score editor: the notation is there to be read, never changed.
- Not a phone app: laptop and tablet come first, and smaller windows get no design of their own yet.

## Worked conflicts

- P1 vs P3: the cursor moves into the next system, and the marks on the one just finished could stay up for study.
  -> P1 wins because the player is already reading ahead; the finished system is replaced by the next unread one, and every mark comes back in the result.
- P1 vs P3: the judge knows a note was 80 ms late, and could print that beside it as it is played.
  -> P1 wins because a number has to be read and a mark only noticed; the note gets its `good` colour and mark, and no text.
- P2 vs P5: the player misses four notes in a row, and "try it slower" would be the obvious next action.
  -> P2 wins because a prompt mid-run ends the run it is trying to help; the cursor keeps its pace, the notes get their crosses, and controls wait for the end.
- P3 vs P4: a fumbled chord makes four extra presses in a tenth of a second, and one mark would read better than four.
  -> P3 wins because a merged mark hides what the hand did; each press keeps its own mark, moved sideways until none touch.
- P3 vs P5: a run ends at 41%, and hiding the counts would soften it and leave only "Play again".
  -> P3 wins because the result is what the player came for; 41% is set exactly as 95% would be, with all five counts, and "Play again" is still the only filled button.
- P1 vs I2: a five-note chord needs five stacked marks, and the taller system pushes the next one off a 768 x 600 window.
  -> I2 holds, so the marks neither shrink nor overlap; the header gives way first, down to a single Stop button, which keeps the next system in view.
