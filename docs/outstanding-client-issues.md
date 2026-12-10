# Outstanding client issues

Known problems in `@openstax/cutie-client` that haven't been fixed yet.

## Match interaction defaults max-associations to no limit

**Issue:** `qti-match-interaction` without a `max-associations` attribute is rendered with no
limit on the number of associations. The QTI v3 default is 1: the information model says
"Default = "1"", and the ASI XSD declares `max-associations` with `default="1"`. Only an explicit
`max-associations="0"` means no limit.

**Impact:** an item that leaves out `max-associations` accepts more associations in cutie than
in a conformant delivery system. Items written against cutie may depend on the wrong default and
break elsewhere.

**Possible direction:** default `max-associations` to 1 in `matchInteractionHandler.ts`, and fall
back to that default for a value that isn't a number (it currently gives `NaN`). Before changing
it, check the existing samples and example items for match interactions without the attribute and
add an explicit value where they rely on no limit.

## Interactions natively disable their controls while a submission is pending

**Issue:** in the `'disabled'` interaction state (a submission is in flight), interactions set
the native `disabled` attribute on their controls. A focused control that becomes disabled loses
focus, which moves to the page body, so a keyboard or screen reader user loses their place in
the item while the request is pending.

**Impact:** after every submission, keyboard and screen reader users have to find their way back
to where they were. Assistive technology also gets no message about why the controls stopped
responding.

**Current state:**
- `interactionState` is the only way a host tells the client what the learner can do.
- `'disabled'` is documented as the in-flight state ("nothing for now, as while a submission is
  pending"). The example app sets it while a (mocked) submission runs.
- Previews mount `'readonly'`.
- `'disabled'` now leaves nothing focusable for every interaction.
- `'readonly'` keeps controls focusable, with `aria-disabled` and edits refused, so a finished
  attempt or preview can be reviewed from the keyboard.

**Open questions:**
- Some callers expect a disabled interaction to be really disabled, with nothing focusable (a
  preview list of exercises, for example). That need doesn't have to share a state with an
  in-flight submission. In flight, keeping focus in place and saying why the controls stopped
  responding ("Submitting…") matters more.
- One option discussed is a separate state for in-flight submissions. In it, controls would stay
  focusable with `aria-disabled`, the same convention `'readonly'` uses, and `'disabled'` would
  mean "not interactive". That would change the public `InteractionState` API and the example
  app. Nothing has been decided.
- Whatever convention is chosen should apply to every interaction alike. The tabular match
  interaction already uses `aria-disabled` with a reason for cells the association rules exclude,
  while the interaction is enabled.

## Generated names and ids aren't unique across mounted items

**Issue:** handlers build radio group names and element ids from the response identifier and
choice identifiers alone, such as `choice-${responseIdentifier}` for a single-choice
interaction's radios and `cutie-choice-${responseIdentifier}-${choiceId}` for each choice's input and the text that names it (`choiceInteraction.ts`), `match-${responseIdentifier}-${sourceId}` for a
tabular match row (`tabularPresentation.ts`), and ids like `cutie-match-label-…` and
`evaluation-…` referenced by `aria-labelledby` and `aria-describedby`. Nearly every item uses
`RESPONSE`, so two items mounted in the same document produce the same names and ids.

**Impact:** radios with the same name and form owner are one native radio group, so choosing an
option in one item unchecks the other item's option without its handler knowing; the displayed
and collected responses disagree. Duplicate ids make assistive technology announce another
item's labels and descriptions. The client currently works only with one item per document.

**Possible direction:** give each mount a unique prefix, created by `mountItem` and carried on
`TransformContext`, and build every generated name and id from it, rather than fixing one
interaction at a time. Add a spec that mounts two items with the same identifiers side by side.

## Tables don't declare cutie-content containers

**Issue:** tables and table cells hold content in a space of their own size, but they don't
declare the `cutie-content` query container (`CONTENT_CONTAINER` in `styles/breakpoints.ts`).
Components that size themselves with container queries (stacked choices, gap-match banks, tab
containers) measure the nearest item or layout column instead of the cell.

**Impact:** in a narrow cell inside a wide item, a component can pick a wider layout than the
cell holds, and the table stretches to fit it.

**Possible direction:** find a way for tables to declare `cutie-content`, since they are content
containers with a specific size. Naive inline-size containment on an auto-width cell collapses
it, because containment ignores the content's width. It likely needs fixed table layout, an
intrinsic size, or a container on an inner wrapper that the table sizes.

## Match column banks read only the sources' match-group

**Issue:** `planColumnBanks` (`matchInteraction/columnsPresentation.ts`) gives each target column
its own word bank when every source's `match-group` names exactly one target. It ignores the
targets' own `match-group`, while placement (`MatchAssociations.groupsAllow`, using the shared
`matchGroupsAllow`) checks both sides.

**Impact:** the banks can disagree with where sources can actually go. Content restricted from
the target side (each column lists its sources, the sources list nothing) gets one shared bank
instead of a bank per column. A source that names column A, when column A's `match-group` leaves
it out, sits in A's bank but can't be placed anywhere. Placement itself is always correct.

**Possible direction:** work out each source's allowed targets with `matchGroupsAllow` (both
sides), bank a source under a column when exactly one target allows it, and keep falling back to
one shared bank when that doesn't partition the sources, as gap match's `planWordBanks` does.

## A picked-up placement has no ARIA state

**Issue:** picking up a choice from a gap-match gap (or a source from a match slot) only adds a
class (`cutie-gap--selected`, `cutie-match-slot--selected`) and announces it once
(`selectChoice` in both controllers). The gap or slot, a `role="button"`, carries no state saying
it is picked up. A choice held from a word bank is marked with `aria-selected`.

**Impact:** a screen reader user who moves away and comes back can't tell which gap or slot is
holding the picked-up choice (WCAG 2.2 SC 4.1.2).

**Possible direction:** add "picked up" to the gap's or slot's description while it is the
selection's source, in both interactions. `aria-pressed` would also work but makes every filled
gap a toggle button.

## Returning a placed choice needs a keyboard or a drag

**Issue:** a choice placed in a gap-match gap or match slot goes back to its word bank by
Backspace/Delete, by dragging, or by clicking the word bank's background while it is picked up.
The background isn't a named, focusable control, and a filled gap's hint ("Press Enter to pick
up, or Backspace to remove.") names a hardware key.

**Impact:** touch screen reader users (iOS VoiceOver, TalkBack) have no announced way to empty
a gap or slot. Keyboard users can (WCAG 2.1.1 is met).

**Possible direction:** needs a design call, for both interactions. One option: activating the
picked-up choice's own option in its bank (or the bank) returns it.
