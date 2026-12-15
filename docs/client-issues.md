# cutie-client issues

Known problems in `@openstax/cutie-client` that haven't been fixed yet. Fixed
issues are removed.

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

The client's own references follow authored ids too: a tab button's `aria-controls` points at
its section's authored id (`tabContainerHandler.ts`), and an interaction labelled by its table
headers points its `aria-labelledby` at a header's authored id (`contextLabels/tableHeaders.ts`).
Those generated references then resolve to another item's element the same way.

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

## A gap match counts the gap a choice was picked up from as available

**Issue:** while a choice picked up from a gap is held, that gap is highlighted as a drop target
and counted in "N gaps available", though the announcement says "Move it to another gap"
(`gapMatchInteraction/controller.ts`, `canPlaceInGap`). Match leaves its source slot out.

**Impact:** the count is one too high. With `max-associations="1"` and two gaps, a learner hears
"2 gaps available" when one gap can take the choice.

**Possible direction:** leave the source gap out of the highlight and the count, as match does,
keeping it a tab stop (activating it cancels). How a gap that is both selected and a drop target
should look is a visual-design call (`docs/visual-design.md`).

## Gap match keeps its own copy of the association rules

**Issue:** gap match checks max-associations, match-max, match-group and the pairs an edit frees
in its own controller (`canPlaceInGap`, `isChoiceExhausted`), while match keeps them in
`MatchAssociations` (`matchInteraction/associations.ts`). The copies already differ: gap match's
placement check ignores the choice's match-max (it's checked only when a bank choice is picked up
or dragged), where `MatchAssociations.blocker` checks both sides on every add.

**Impact:** each rule fix has to be made twice, and the two interactions can enforce the same QTI
attribute differently (as with moves at max-associations, fixed in one first).

**Possible direction:** move `MatchAssociations`' rule core into a shared, interaction-agnostic
association model, with gap match using it and treating gaps as capacity-1 targets. Needs a
design pass.

## Drags out of the page aren't verified in every browser

**Issue:** `startOwnDrag` (`utils/dragDrop.ts`) clears the browser's string drag data and sets only
`application/x-cutie-drag`. Trusted drags in Chrome insert nothing into text fields or editable
areas. Real-mouse drops in Firefox and Safari, drops on the address bar or outside the window, and
modifier-key drags aren't checked yet. `clearData()` removes string items only, so a drag started
on an `<img>` inside a choice still carries the image as a file.

**Impact:** dropping such a drag on the desktop or another app may still produce a file. No
current item puts images in gap match or match choices.

**Possible direction:** check the remaining browsers by hand. If the file item matters, handle it
once in `startOwnDrag` (for example, making inner images non-draggable) rather than in each
interaction.

## xml:lang isn't mapped to HTML lang

**Issue:** QTI 3 content elements can carry `xml:lang`, but no client handler
turns it into the HTML `lang` attribute. `FeedbackBlockHandler`
(`feedback/feedbackBlock.ts`) copies only `identifier`, `outcome-identifier`
and `data-feedback-type`, and the other `qti-*` handlers drop it too. The HTML
passthrough (`htmlPassthrough.ts`) copies it as a plain `xml:lang` attribute,
which HTML ignores. Only the tab container reads `lang`, and only the HTML
attribute.

**Impact:** assistive technology doesn't get the content's language, so a
screen reader reads a French passage or feedback with the page's voice and
pronunciation.

**Possible direction:** map `xml:lang` to `lang` in one shared step that every
handler's output goes through, rather than in each handler.

## The client splits directedPairs on any JS whitespace

**Issue:** `parseDirectedPair` (`cutie-client` `handlers/evaluation`) splits on
`\s+`, which also matches non-XML whitespace such as no-break space,
U+2000-200A and U+3000. Core's `canonicalValue` passes non-pairs through
unchanged, so a hand-authored correct value like `A`, a no-break space, then
`G1` reaches the client, which shows it as a key pair core never awards.

**Impact:** only hand-edited XML with unusual whitespace.

**Possible direction:** the client splits on XML whitespace and requires
exactly two tokens, as core's `splitDirectedPair` does.

## Extended-text entries show one field for a multiple or ordered response

**Issue:** `qti-extended-text-interaction` can be bound to a multiple or ordered
response, where each string is its own value. All three entries, plain text,
rich text and formula (`handlers/extendedText/plainText.ts`, `richText.ts`,
`formula.ts`), render one field whatever the cardinality, and submit a
container with that one value. Of several default values, only the first is
shown and submitted. `max-strings` is ignored.

**Impact:**
- With `min-strings` of 2 or more, the item can't be submitted: core rejects
  the single string (`min-strings`).
- With a lower `min-strings` it can be submitted, but a key that needs more than
  one value can't be fully answered. This includes a formula response with
  several values.

A single response with `min-strings` above 1 is an invalid item (QTI 3
Information Model §5.48.7). No sample or example item has any of these.

**Possible direction:** render several fields, up to `max-strings`, in all three
entries, and submit each field's text as its own value.

## Record-bound text-entry and extended text aren't supported

**Issue:** `qti-text-entry-interaction` and `qti-extended-text-interaction` can be
bound to a record response (QTI 3 Information Model §2.4.2.2, §2.4.2.3). The
client submits the typed text as a string, which isn't a record.

**Impact:** such an item can't be submitted: core rejects the string (`shape`).
No sample or example item has one.

**Possible direction:** build the record §2.4.2.2 describes in the client.

## Interactions allow more selections than a single response holds

**Issue:** when `max-choices` or `max-associations` is 0 or above 1, the choice,
match and gap-match interactions let the learner make several selections or
associations even if the response is single. That is an invalid item (QTI 3
Information Model §5.30.2, §5.89.2, §5.57.3).

**Impact:** several values are submitted (`toDeclaredShape` in
`handlers/responseUtils.ts`), and core rejects them (`shape`), so the learner
sees a failed submission.

**Possible direction:** cap the selections at 1 for a single response.
