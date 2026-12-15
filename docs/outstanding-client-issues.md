<!-- spell-checker: ignore hottext rearrangeable -->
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

## The client and core each keep a copy of the match-group rule

**Issue:** the client decides which pairings to offer with `matchGroupsAllow`
(`transformer/handlers/matchGroup.ts`), and cutie-core rejects submitted pairs with its own
`allowsPairing` (`packages/cutie-core/src/lib/interactionHelpers/pairings.ts`). The two agree
today, and each has a comment pointing to the other.

**Impact:** if they drift, the client can offer a pairing that the server rejects on submission.

**Possible direction:** share one implementation between the packages, or test both against the
same cases.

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

## Invalid count attributes are read differently in different places

**Issue:** count attributes that aren't a non-negative integer are read
differently depending on where they're read:

- cutie-core's `readCountLimit` and the client's `parseCount`
  (`handlers/countAttributes.ts`) fall back to the QTI 3 default for a missing,
  negative or non-numeric value. Match and gap match read their association
  counts this way on both sides.
- The client's choice and hottext (`choiceInteraction.ts`,
  `hottextInteraction.ts`) show `createInvalidAttributeError` for a non-numeric
  `max-choices`, and hottext also for a non-numeric `min-choices`; choice reads
  a non-numeric `min-choices` as 0. Both take a negative `max-choices` as no
  limit, where core reads it as 1.
- cutie-core reads `match-max` with `usesOf`
  (`interactionHelpers/pairings.ts`), which keeps a negative value, so the
  choice can't be used at all. The client's `parseCount` reads it as 1.
- The editor's `readSavedCount` (`cutie-editor` `utils/countLimits.ts`) reads
  a saved count with `Number()`, so `1e2` is 100, and skips values that aren't
  a whole number ≥ 0, which it uses to check min against max.

Decimals are cut down to an integer everywhere.

**Impact:** the same schema-invalid attribute renders differently between
interactions, and in two cases the client lets a learner build a response that
core rejects on submission: a negative `max-choices`, or a negative
`match-max`. The editor's min/max check can also pass a pair that core reads
differently (`max-choices="1e2"` is 100 in the editor but 1 in core).

**Possible direction:** read every count attribute with one rule. Move choice
and hottext onto `parseCount`, base `usesOf` on `readCountLimit` (keeping 0 as
no limit), and decide whether invalid values fall back quietly or show an
error everywhere. Base the editor's `readSavedCount` on the same rule. It only
skips unreadable values (their own field flags them), so it needs the parse
step, not a fallback.

## Score settings flag invalid text by color only

**Issue:** `NumberSetting` in the editor's `ResponseProcessingPanel.tsx`
(`cutie-editor` `components/`) marks invalid text with `aria-invalid` and a red
border, but shows no text message. It's also a text input, so it has no
spinbutton role. This is an editor problem; it's logged here because there is
no editor issues file yet.

**Impact:** an author who can't see the red border isn't told why the value
won't save (WCAG 3.3.1), and the field doesn't step with the arrow keys.

**Possible direction:** give it the same live error text as the editor's count
fields (`PropertyField` with `type="count"`), and consider a native
`type="number"` input like theirs.


## Renaming or deleting a choice leaves its correct value and mapping entries behind

**Issue:** the editor's simple choice panel (`cutie-editor`
`elements/simpleChoice/PropertiesPanel.tsx`) rewrites only the choice's own
identifier when it's renamed, and deleting a choice doesn't touch the response
declaration either. The interaction's correct response and mapping keep the old
identifier. The choice panel now lists such values as "X (no matching choice)"
so they can be unchecked, but nothing cleans them up. This is an editor
problem; it's logged here because there is no editor issues file yet.

**Impact:** after a rename, the item's correct answer and mapping point at a
choice that doesn't exist, so a learner can't get full credit until the author
fixes it by hand.

**Possible direction:** when a choice is renamed, rewrite its identifier in the
correct response and map entries. When one is deleted, decide with the user
whether to remove its values or keep them flagged, given the never-lose-data
rule. The cleanup must write the declaration through `withChoiceCardinality`
(`interactions/choice/cardinality.ts`), so cardinality stays in step with the
correct values.


## The editor can lower a max below a hidden min

**Issue:** the editor shows some max counts without their min:

- Match and gap match panels show Max Associations but not Min Associations.
- Associable choice and gap text panels show Match Max but not Match Min.

QTI 3 requires `min-associations` to be no more than the limit of
`max-associations` (Info Model §5.57.2, §5.89.3), and `match-min` no more than
the limit of `match-max` (§5.131.7, §5.58.6, §5.56.6). Samples set both:
`standard/match.ts` and `standard/gap-match.ts` set `min-associations`, and
`nclex/bowtie.ts` sets `match-min`. This is an editor problem; it's logged
here because there is no editor issues file yet.

**Impact:** an author who lowers the max saves an item no response can
satisfy, with no warning.

**Possible direction:**

- Show the min fields and flag them with `minAboveMaxError`
  (`cutie-editor` `utils/countLimits.ts`), with maxDefault 1 for
  `max-associations`; `match-max` is required.
- When editors for these interactions are added, use the same helper:
  hottext, hotspot (max default 1), select point (max default 0), position
  object (§5.107.2: `min-choices`, if set, must also be ≥ 1; max default 1,
  §5.107.3), associate, graphic associate (§5.59.1) and graphic gap match
  (§5.60.1).
- Graphic order (§5.61.1, §5.61.2) follows the order interaction's rule
  instead.


## The editor allows Min Choices above the number of choices

**Issue:** with Max Choices 0 (no limit) or a large Max Choices, the editor's
choice panel lets Min Choices be set above the number of simple choices (for
example Min 4 with 3 choices). QTI 3 doesn't state this rule for choice
interactions, but no learner can reach that count. This is an editor problem;
it's logged here because there is no editor issues file yet.

**Impact:** an author can save an item no learner can complete, with no
warning.

**Possible direction:** warn on Min Choices when it's above the number of
choices, through `PropertyField`'s `error` prop. Decide whether removing a
choice should re-check it.


## Adding a choice from a gap image adds a text choice

**Issue:** the gap image properties panel's "Add choice" button
(`cutie-editor` `interactions/gapMatch/PropertiesPanel.tsx`,
`GapImgPropertiesPanel`) inserts a `qti-gap-text`, the same as the gap text
panel. Whether it should insert a `qti-gap-img` instead hasn't been decided.
This is an editor problem; it's logged here because there is no editor
issues file yet.

**Impact:** an author working in an image choice bank who presses Add gets a
text choice they then have to delete or convert.

**Possible direction:** decide what Add should create from an image choice.
If it should be an image, insert a `qti-gap-img` with an empty or default
object, and let the author pick the image in the panel.


## Choice properties panels duplicate their action bar

**Issue:** the move, delete and add buttons, their `disabled` and
`aria-disabled` rules and their styles are copied across
`SimpleChoicePropertiesPanel`, `SimpleAssociableChoicePropertiesPanel`,
`GapTextPropertiesPanel` and `GapImgPropertiesPanel` (`cutie-editor`), under
three CSS class prefixes (`choice-action-btn`, `match-choice-action-btn`,
`gap-text-action-btn`). The gap text and gap image panels also each carry
their own copy of the position, move, delete, add and attribute-change code.
The rule for which gap-match types are choices lives in four places:
`isGapChoice` in `interactions/gapMatch/PropertiesPanel.tsx`, `CHOICE_TYPES`
and the literal list in `getChoiceIdentifiers` in
`interactions/gapMatch/matchGroups.ts`, and a literal type check in
`interactions/gapMatch/insertion.ts`. (The tag-name check in
`serialization.ts` is about XML parsing and isn't counted.) This is an editor
problem; it's logged here because there is no editor issues file yet.

**Impact:** a fix to one panel has to be repeated in the others, and the
copies drift (the move-down bug was in all four).

**Possible direction:** a shared choice-actions component in
`components/properties/` that owns the buttons, the `aria-disabled` behavior
and the styles, leaving only the type-specific fields in each panel. Export
one gap-choice predicate from `interactions/gapMatch/config.ts` and use it in
all four places.


## Moving a choice isn't announced

**Issue:** after "Move up" or "Move down" (or left/right) in a choice
properties panel (`cutie-editor`), nothing tells assistive technology where
the choice ended up. Focus stays on the button and the reorder happens in the
canvas. The WAI-ARIA APG rearrangeable listbox example
(https://www.w3.org/WAI/ARIA/apg/patterns/listbox/examples/listbox-rearrangeable/)
confirms completed moves through a live region; WCAG 2.2 SC 4.1.3 doesn't
require one here because no status message is shown. This is an editor
problem; it's logged here because there is no editor issues file yet.

**Impact:** a screen reader user who moves a choice gets no confirmation of
its new position.

**Possible direction:** a visually hidden `role="status"` region in the
shared action bar announcing "Moved to position N of M", possibly with
visible "Choice N of M" text. If that visible text is added, SC 4.1.3 then
applies to it (`role="status"`).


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

## Some editor property controls have no accessible name

**Issue:** some editor controls (`cutie-editor`) have no programmatic name
(WCAG 1.3.1, 4.1.2):

- The gap match correct-pairing selects (`interactions/gapMatch/PropertiesPanel.tsx`):
  the visible "Gap {id} =" `<label>` has no `htmlFor`, and the select has no
  `id` or `aria-label`.
- The Points input in each mapping row (`components/properties/MapEntryList.tsx`).
  In gap match and match it sits next to selects labelled "Mapping N …".
- The response control in each mapping row of the choice, inline choice, text
  entry and extended text panels (their `responseDisplay` callbacks in
  `interactions/*/PropertiesPanel.tsx`): a bare `<select>` or `<input>`.

This is an editor problem; it's logged here because there is no editor issues
file yet.

**Impact:** screen reader users hear an unnamed select or field.

**Possible direction:** wrap each gap select in its label, so the name matches
the visible text (WCAG 2.5.3). (If `htmlFor` is used instead, take the `id`
from `useId()`, since author-chosen gap ids can collide.) Give the Points input
an aria-label of "Mapping N points", and the response controls "Mapping N
response". A cleaner route: `MapEntryList` passes a row label base to
`responseDisplay`.

## setCorrectPairValues is duplicated in two panels

**Issue:** `setCorrectPairValues` is copied verbatim in
`interactions/gapMatch/PropertiesPanel.tsx` and
`interactions/match/PropertiesPanel.tsx` (`cutie-editor`). This is an editor
problem; it's logged here because there is no editor issues file yet.

**Impact:** a fix to one copy has to be repeated in the other.

**Possible direction:** make `cardinality` optional on `setCorrectValues`
(`utils/responseDeclaration.ts`), leaving it unchanged when omitted. Have both
panels call it, and delete `setCorrectPairValues`.
