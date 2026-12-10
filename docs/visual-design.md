<!-- spell-checker: ignore hottext -->
# Visual design: cues and patterns

The design rules for `@openstax/cutie-client`'s interface: the visual cues every interaction uses,
what each one means, and how they carry through answering, submitting and reviewing a finished
attempt. Follow these rules when changing an interaction's styles, or when adding a new
interaction. Every interaction uses the same small set of cues, so a learner who has seen one item
can read any other.

Exact sizes and colors live in the styles; this document describes what each cue is and how heavy
it looks. The answer key marks are drawn by
`packages/cutie-client/src/transformer/handlers/evaluation/` (`correctAnswerDisplay.ts` for the
marks, `itemVerdict.ts` for the verdict). Each interaction's own styles draw its controls.

## The cues

Each cue means one thing and is never borrowed for something else. Every cue is carried by a real
control or real text first, with the visual decoration on top, so it reaches assistive technology
and survives high contrast mode.

| Cue | Means | Carried by |
|---|---|---|
| **Selected** | "You chose this" | An accessible control holding the state (checked, pressed, the value), which may be visually hidden, plus a bold blue decoration: a border on boxes, an underline on passage text. |
| **Neutral** | "You can choose this" | A thin grey edge. |
| **Grade** | "How your answer compares with the key, in its own place" | The item verdict's icon and words on something the learner chose: ✓ `Correct` (green icon), ◐ `Partially correct` (blue icon), ✕ `Incorrect` (red icon). The words are in the icon's color. |
| **Correct answer** | "This is in the answer key" | Green text, `Correct answer`, on the option, cell, phrase or value in the key that the learner didn't give. |
| **Drop target** | "You can drop here" | A dashed blue edge, only while a choice is being placed. |
| **Item verdict** | Whether the item as a whole was right | One panel at the top of the item: Correct, Incorrect or Partially correct. |

### Grades compare with the key, not the score

A grade says how one answer compares with the answer key in its own place (an option, a gap, a
match slot, a blank). cutie-core works it out from the declared key alone, the correct response and
the scoring map, and never from response processing:

- **Correct:** in the correct response, or worth as much as the best correct value there.
- **Partially correct:** worth something, but less than the best correct value.
- **Incorrect:** worth the least anything could get in that place, or nothing (0 or less).

Without a scoring map, an answer is correct or incorrect. Where core can't read the key with
confidence, it sends no grade, and the answer shows only its selected look.

Grades are not the item's score. An item that gates or offsets its score can be Incorrect while
some of its answers are graded Correct, and the grades show why. The item verdict is the only
statement on the item's score. An item whose scoring disagrees with its key will look inconsistent:
that's the author's to fix.

Only what the learner chose is graded. A missed answer is never judged: it shows `Correct answer`.

### Grades on inline values

Text entry, drop-downs, gaps and passage phrases sit inline in a sentence. There the grade's icon
stands alone, and its words are read but not drawn. Each blank's box leads with the icon:

- A correct value: `[✓ 1776]`
- A partially correct or incorrect value: `[✕ Boston | Correct answer: Philadelphia]` (◐ for
  partial)
- A value core didn't grade: `[Boston | Correct answer: Philadelphia]`
- An empty blank: `[Correct answer: thirteen]`

Option boxes, match slots and table cells have room for the words, so they show the icon and the
words.

## Rules that apply everywhere

- **The selected look never changes after submitting.** A learner recognizes their answer because it
  looks exactly as it did when they chose it. Submitting may add marks and dim untouched
  distractors; it doesn't restyle what the learner chose.
- **Blue means selected or drop target, nothing else.** Neutral controls and options have grey
  edges. Don't make an unselected thing blue, or the selected one can't stand out. The one
  exception is the partially correct grade's icon, which is the item verdict's own.
- **Inline controls are not choices.** A text entry, a drop-down and a gap are one control type: a
  thin grey box with a focus ring and no bold selected decoration, filled or empty. Filling one
  doesn't change its edge.
- **Labels are words.** Color is never the only signal. An icon appears only with a grade, beside
  its words (drawn, or read in running text), never on or in place of a native control.
- **Nothing is dashed once answers are shown.** Dashes mean only "you can drop here". (Dashed edges
  for missed answers or wrong picks were tried and dropped: wrong and missed then differed only by
  blue vs grey.)
- **No fills, tints or bars carry meaning.** A fill may decorate, but never be the only thing that
  says something: high contrast mode drops backgrounds.
- **Required markers and constraint hints stay after submitting**, muted and in place ("Select at
  least 2"), because they explain the learner's choices.
- **Nothing moves before submitting to make room for labels.** The finished state reflows only where
  a label is added.
- **No forced-colors-only styles.** Edges, underlines, weight, italics and words carry every cue, so the
  normal styles work in high contrast mode as they are. Mapping a style forced colors would drop to
  its system color (muted text to `GrayText`) keeps the normal style, so it isn't one.

## Per interaction

### Choice (single and multiple)

- A chosen option keeps its bold blue border, whatever its grade.
- A chosen option shows its grade (`✓ Correct`, `◐ Partially correct`, `✕ Incorrect`) at the
  bottom-right of its box, after the option text and any explanation. In the markup it comes first
  in the option content, so screen readers hear it before the option text.
- A missed correct option keeps its neutral grey border and shows `Correct answer` in green in the
  same place.
- Untouched distractors (not chosen, not in the key) get a lighter grey border, so the options that
  matter stand out.

### Text entry, drop-down and gap match

- Finished, each blank becomes one outlined box: the grade's icon, the learner's value, and, unless
  the value is correct, a slim divider and the key's value after the green label (see "Grades on
  inline values"). All three types look identical: a thin grey box, no blue and no drop-down arrow.
- The box moves to the next line as a unit when it doesn't fit, and its text wraps inside it.
- While answering, a gap is the same thin grey box as a text entry. Picking up a word turns every
  gap that can take it into a dashed drop target.
- **Word bank:** words follow the choice convention: a neutral grey border, and a bold blue border on
  the picked-up word, which stays until it's placed or another is picked. Used words are faded.
  Once finished, the bank is plain grey.
- With separate word banks, a bank's label sits over it, like a match column's label. Gaps show
  no placeholder.

### Match (columns)

- Bank options follow the word bank convention: a neutral grey border, and a bold blue border on
  the picked-up option.
- With a bank per column, the column's label sits over its bank, and each empty slot shows it in
  muted italic text as a placeholder.
- Placed answers keep their bold blue border, and show their grade at the bottom inside it, like a
  chosen option.
- Each answer a column is missing follows as a slot-sized box with a neutral grey border and
  `Correct answer`, like a missed choice.

### Match table (matrix)

- Checked inputs keep their normal look. A checked cell shows its grade under its input; a key cell
  the learner didn't check shows `Correct answer`. No cell fills.

### Hottext (highlight passages)

- Each selectable phrase keeps its underline: dotted, or a bold blue underline when chosen.
- After each phrase the learner chose, its grade's icon, small and raised; after each phrase in the
  key they missed, a small raised green `Correct answer`. The icon judges what was chosen and the
  words name the key, so the two stay apart. No outlines or boxes around text.

### Extended text and formula

- The learner's response stays in its own box. The key follows below in a thin grey box, led by
  `Correct answer:`.

## States

`InteractionState` (`packages/cutie-client/src/transformer/types.ts`):

- `'enabled'`: answering.
- `'disabled'`: really disabled, with nothing focusable (a pending submission, or a host that needs
  a non-interactive item). No marks and no markup changes beyond the disabled look.
- `'readonly'`: a finished attempt or a preview. Controls stay focusable for review, with
  `aria-disabled` and edits refused. Only this state draws marks.

## Screen readers

- Screen readers hear the same words that are shown. A mark describes the control it marks
  (`aria-describedby`); it is never part of the control's name.
- A control's accessible name is the same before and after submitting.
  - Inline controls (text entry, drop-down, gap) are named by their sentence, with a hidden "blank"
    where the control sits. The learner's answer is the value, never part of the name.
    Descriptions come in this order: hint, mark, then "Blank n of m.".
  - A choice input is named by its prefix plus the whole choice content.
- The item verdict and feedback are announced when they appear.

## Adding or changing an interaction

- Use the shared marks in `correctAnswerDisplay.ts` and the shared `CORRECT_ANSWER_TEXT` and
  `GRADE_TEXT`; don't write new label text or a new mark style. Read grades from core's stamps
  (`gradeOf`); never judge a value in the client.
- Decide which existing pattern the interaction is closest to (an option box, an inline control, a
  passage phrase, a free response) and follow that section above.
- Carry every cue in a real control or real text first, then decorate it.
- Check the in-progress and finished looks side by side: the learner's choices should look the same
  in both.
- Check high contrast mode and dark mode, and that nothing depends on color or a fill.
