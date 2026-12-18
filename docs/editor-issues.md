<!-- spell-checker: ignore hottext rearrangeable -->
# cutie-editor issues

Known problems in `@openstax/cutie-editor` that haven't been fixed yet. Fixed
issues are removed.

Features cutie doesn't support yet aren't issues: they're listed in the
[QTI support tables](qti/README.md).

## The editor's full-credit check ignores a correct response set by template processing

**Issue:** the editor writes a mapped response's full-credit value into its
generated check as a literal (`qti-gte(qti-map-response, n)`), taken from the
authored `qti-correct-response`. An attempt's own correct response can differ:
`qti-set-correct-response` in template processing changes it.

**Impact:** in an item whose template processing sets a mapped response's
correct response, the generated score and feedback can be wrong for that
variant, and disagree with the key marks, which use the attempt's correct
response. Such items need custom response processing.

**Suggested fix:** have the classifier keep an item whose template processing
sets a correct response in custom mode, so the editor never writes the literal
for it.

## The generated check can't pass for a response with no correct response

**Issue:** the editor checks each response for full credit (`createCorrectnessCheck`
in `utils/responseProcessingGenerator.ts`). When a response has no correct response
and no full-credit value (cutie-core's `getResponseFullCredit`: none for an unmapped
response, or for a mapped gap match or match), the check compares it with the
missing correct response, which never matches. The editor writes this whenever an
author leaves out a correct answer, or turns it off.

**Impact:** under "All or nothing" the item always scores 0, even for the best
answer. Its correct feedback never shows, and its partially correct or incorrect
feedback shows for the best answer instead.

**Suggested fix:** QTI makes a correct response optional, so warn only where the
generated rules check for full credit: under "All or nothing", or when the item
has correct, partially correct or incorrect feedback for the response.

## Score settings flag invalid text by color only

**Issue:** `NumberSetting` in the editor's `ResponseProcessingPanel.tsx`
(`cutie-editor` `components/`) marks invalid text with `aria-invalid` and a red
border, but shows no text message. It's also a text input, so it has no
spinbutton role.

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
so they can be unchecked, but nothing cleans them up.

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
`nclex/bowtie.ts` sets `match-min`.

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
interactions, but no learner can reach that count.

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
`serialization.ts` is about XML parsing and isn't counted.)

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
require one here because no status message is shown.

**Impact:** a screen reader user who moves a choice gets no confirmation of
its new position.

**Possible direction:** a visually hidden `role="status"` region in the
shared action bar announcing "Moved to position N of M", possibly with
visible "Choice N of M" text. If that visible text is added, SC 4.1.3 then
applies to it (`role="status"`).

## Some editor property controls have no accessible name

**Issue:** some editor controls (`cutie-editor`) have no programmatic name
(WCAG 1.3.1, 4.1.2), because their visible `<label>` has no `htmlFor` and
doesn't wrap them:

- The gap match correct-pairing selects, labelled "Gap {id} ="
  (`interactions/gapMatch/PropertiesPanel.tsx`).
- Text entry's Response type, and extended text's Comparison mode
  (`interactions/*/PropertiesPanel.tsx`).
- Each inline choice's ID and Text (`interactions/inlineChoice/PropertiesPanel.tsx`).
- The feedback condition, "Show this feedback when:"
  (`elements/feedback/IdentifierSelector.tsx`), and the image panel's Replace
  Image (`elements/image/PropertiesPanel.tsx`).

**Impact:** screen reader users hear an unnamed select or field.

**Possible direction:** wrap each control in its label, or use `htmlFor`, so the
name matches the visible text (WCAG 2.5.3). Take the `id` from `useId()`, since
author-chosen gap ids can collide.

## setCorrectPairValues is duplicated in two panels

**Issue:** `setCorrectPairValues` is copied verbatim in
`interactions/gapMatch/PropertiesPanel.tsx` and
`interactions/match/PropertiesPanel.tsx` (`cutie-editor`).

**Impact:** a fix to one copy has to be repeated in the other.

**Possible direction:** make `cardinality` optional on `setCorrectValues`
(`utils/responseDeclaration.ts`), leaving it unchanged when omitted. Have both
panels call it, and delete `setCorrectPairValues`.

## Identifier attributes written with spaces are compared as written

**Issue:** identifier attributes are NCNames, so XML whitespace around them
isn't part of the value. Core puts them in canonical form when it parses an
item. The editor doesn't, which causes two separate problems:

- Its own reads compare imported attributes as written, e.g.
  `serialization/xmlToSlate.ts` matching `response-identifier` to a declaration.
- The documents it passes to core's mapping helpers
  (`utils/responseProcessingGenerator.ts`: `inferResponseMaxScore`,
  `canMappingBeNegative`, `getResponseFullCredit`)
  still hold padded identifiers, and those helpers find declarations,
  interactions and variables by their identifiers as written.

**Impact:** only hand-edited XML with padded identifiers. An interaction whose
`response-identifier` is padded differently from its declaration may not be
linked to it, and a generated score may miss its mapping. Delivery handles such
items correctly.

**Open question:** whether the editor should put these attributes in canonical
form on import (the padded and trimmed forms are the same NCName) or keep them
as written and warn, in line with never dropping author data. Either way core
would need to export its normalizer.

## Text entry shows some numeric values as empty

**Issue:** for an integer or float response, text entry's Correct value input
and its map-key inputs (`cutie-editor` `interactions/textEntry/PropertiesPanel.tsx`)
are controlled `type="number"` inputs. A number input shows text it can't read
as a number, such as `INF` or `1.5abc`, as empty.

**Impact:** the author sees an empty field for a value the item has, and isn't
told why. Typing into it replaces the value. An integer or float that isn't a
number now gets a warning, but its text still isn't shown. A valid value the input
can't show, such as `+2` for an integer or `INF` for a float, still looks empty
with no note.

**Suggested fix:** use the mapping fields' pattern (`useNumberInput` in
`components/properties/`). Keep the saved text apart from the input, show a note
for a valid value the input can't show, and show a warning quoting invalid text.
Don't use `inputMode="decimal"`: the iOS keypad for it has no minus sign.

## Editing a Max Choices 1 choice item rewrites its multiple response as single

**Issue:** QTI 3 lets `max-choices="1"` bind to a single or a multiple response.
On any edit of such an item with 0 or 1 correct values, the choice properties
panel writes single cardinality (`withChoiceCardinality`,
`interactions/choice/cardinality.ts`).

**Impact:** an imported item with a multiple response can lose its valid
cardinality. Custom response processing that uses `qti-member` or `qti-contains`
on that response is then invalid.

**Possible direction:** keep a declared multiple cardinality when the edit doesn't
call for changing it.

## A shared stylesheet is removed while components still use it

**Issue:** `useStyle` (`cutie-editor` `hooks/useStyle.ts`) adds one `<style>` per
id, and only the component that added it removes it. When that component
unmounts, the stylesheet goes even if other mounted components use the same id.
They don't add it back.

**Impact:** the remaining components lose those styles until one that uses the
id mounts again.

**Suggested fix:** count each id's users, and remove the stylesheet when the last
one unmounts.
