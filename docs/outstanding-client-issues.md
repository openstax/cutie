<!-- spell-checker: ignore hottext -->
# Outstanding client issues

Known problems in `@openstax/cutie-client` that haven't been fixed yet.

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

## Authored ids aren't unique across mounted items

**Issue:** ids written in the item XML, and the attributes that point at them, are copied into
the rendered item as they are (`htmlPassthrough.ts`, and a tab container's sections). The QTI
v3 info model only requires a body element's `id` to be unique within the item, so two mounted
items, or two copies of one item, can put the same id in the document. Generated ids and names
are scoped to their mount (`transformer/idScope.ts`); authored ones aren't.

**Impact:** an authored `aria-labelledby`, `aria-describedby`, `label@for` or `td@headers` can
resolve to an element in another item, so assistive technology announces the wrong text. The
same goes for in-page links (`a@href="#…"`), image maps (`usemap`) and SVG or MathML references
(`url(#…)`, `xlink:href`).

**Possible direction:** namespace authored ids with the mount's `IdScope`, and rewrite every
attribute that refers to one: the ARIA IDREF attributes, `for`, `headers`, `href="#…"`,
`usemap`, and SVG `url(#…)` and `xlink:href`.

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

## A gap-match choice can't move to an empty gap once max-associations is reached

**Issue:** moving a placed choice to an empty gap, by picking it up and clicking
the gap or by dragging it, checks `canPlaceInGap` before it empties the gap the
choice came from (`gapMatchInteraction/controller.ts`). Once the response holds
`max-associations` pairs, the empty gap is refused, though the move wouldn't add
a pair. The match controller counts the pairs a move removes
(`MatchAssociations`), so match doesn't have this problem.

**Impact:** with `max-associations="1"`, which is also the QTI 3 default, a
learner who placed a choice in the wrong gap must remove it before placing it
again. The samples and example items set `max-associations="0"`, so they aren't
affected.

**Possible direction:** in the click and drag move paths, leave the source gap
out of the count, as `MatchAssociations` does.

## Invalid count attributes are handled two ways

**Issue:** choice and hottext show `createInvalidAttributeError` for a
`max-choices` or `min-choices` that isn't a number
(`choiceInteraction.ts`, `hottextInteraction.ts`). Match and gap match read
`max-associations`, `min-associations` and `match-max` with the shared
`parseCount` (`handlers/countAttributes.ts`), which quietly falls back to the
QTI 3 default, as cutie-core's `readCountLimit` does.

**Impact:** the same authoring mistake breaks a choice or hottext interaction
but goes unnoticed on match and gap match. The client's choice and hottext also
disagree with what core accepts on submission.

**Possible direction:** pick one policy for invalid counts and move choice and
hottext onto `parseCount`, or have `parseCount` report the error for every
interaction.

## Editor count fields save negative and decimal values

**Issue:** the editor's number `PropertyField`s (`cutie-editor`
`components/properties/PropertyField.tsx`), such as Max Associations on match
and gap match, accept any number, including negatives and decimals, and save it
as the attribute. QTI 3 types these counts as `xs:nonNegativeInteger`. This is
an editor problem; it's logged here because there is no editor issues file yet.

**Impact:** an author can save schema-invalid XML. cutie-core and the client
read such a value as the attribute's default, so the item behaves differently
from what the field shows.

**Possible direction:** have `PropertyField` reject input that isn't a
non-negative integer for count fields, for example with a `nonNegativeInteger`
mode that ignores or flags other input.

