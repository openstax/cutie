<!-- spell-checker: ignore hottext aeiou -->
# Outstanding standard issues

Known gaps in how cutie applies the QTI standard that haven't been fixed yet,
outside the spec divergences tracked in `docs/qti/suggested_spec_corrections.md`.

## A response's maximum mapped value is worked out in more than one way

**Issue:** "the most this response's mapping can award" has three answers,
which disagree for multiple-cardinality responses.

- `inferResponseMaxScore` (`packages/cutie-core/src/lib/deriveMaxScore.ts`), used
  for the item's maximum score, only counts what the interaction allows: the
  best `max-choices` values for choice and hottext interactions, the best
  `max-choices` areas for select point interactions, and no answer (null) for
  other interactions.
- `evaluateResponse` (`packages/cutie-core/src/lib/evaluateResponses.ts`), which
  judges each response correct, partial or incorrect, uses `getMaxMappedValue`
  (`responseDeclarations.ts`). For multiple cardinality that's the sum of every
  positive map entry, whatever the interaction allows.
- The editor's generated feedback conditions
  (`packages/cutie-editor/src/utils/responseProcessingGenerator.ts`,
  `createCorrectnessCheckForId`) use the editor's own `getMaxMappedValue`
  (`utils/mappingDeclaration.ts`), which also sums every positive entry.

**Impact:** a choice interaction with `max-choices="2"` and three choices worth
1 point each has a maximum of 2, but a response worth 2 is judged "partial" and
the generated "correct" feedback (`qti-equal(qti-map-response, 3)`) can never
show. Gap match and match responses get a verdict from a maximum the item can't
reach.

**Suggested fix:** route `evaluateResponse` and the editor's correctness checks
through `inferResponseMaxScore`, and fall back to the correct response (as
`evaluateResponse` already does when there's no mapping maximum) when it gives
null.

## Gap match shuffle misplaces `fixed` choices in mixed text and image banks

**Issue:** when a gap match shuffle order is created (`shuffleGroups` in
`packages/cutie-core/src/lib/interactions/gapMatch.ts`), the choices are listed
as every `qti-gap-text` and then every `qti-gap-img`, not in document order.
`generateShuffleOrder` keeps a `fixed="true"` choice at its index in that list,
so a fixed choice keeps the wrong position whenever text and image choices are
interleaved.

QTI 3 doesn't define `fixed` on GapText or GapImg (the Information Model gives
it only to SimpleChoice, InlineChoice and SimpleAssociableChoice), though
GapMatchInteraction's `shuffle` description refers to "the fixed attribute of
each choice". So this misplaces an attribute cutie honors beyond the standard,
rather than breaking a requirement.

**Impact:** in a gap match whose bank mixes `qti-gap-text` and `qti-gap-img`,
a choice the author marked `fixed` can move when the choices are shuffled.

**Suggested fix:** list the choices in document order (`gapChoices` in the same
module). This only changes the orders of new attempts; saved orders are applied
by identifier.

## Shuffled choices are reinserted at the wrong place in the template

**Issue:** the reorder helpers in
`packages/cutie-core/src/lib/interactionHelpers/shuffleGroups.ts` don't put the
shuffled choices back where the first one was:

- `reorderChildrenByIdentifier` (choice, inline choice and match sets) reads the
  insertion point from the first choice after removing it, so it's always null
  and the choices are appended at the end of their parent.
- `reorderChildChoices` (gap match) looks for the removed first choice among the
  remaining children, never finds it, and inserts the choices at the start of
  the interaction, ahead of a `qti-prompt` or other content.

**Impact:** probably none today: the client lays out each interaction's choices
itself rather than by their place in the template. An alternative renderer that
follows document order would show the choices in the wrong place.

**Suggested fix:** remember the node after the last choice (or the first choice's
previous sibling) before removing the choices, and insert in front of it.

## Response validation ignores the default max-choices and max-associations

**Issue:** `countViolations`
(`packages/cutie-core/src/lib/interactionHelpers/constraints.ts`) treats a
missing `max-choices` or `max-associations` as no limit. QTI 3 gives both a
default of 1: `max-choices` on ChoiceInteraction and HottextInteraction, and
`max-associations` on MatchInteraction and GapMatchInteraction. Only an explicit
0 means no limit. The same interactions' `maxChoices` hooks already apply the
`max-choices` default when inferring a maximum score.

**Impact:** an item that leaves the attribute out accepts any number of values
on submission, where a conformant delivery system accepts one.

**Suggested fix:** apply each interaction's default in its `validate` hook.
Change it together with the client, which also treats a missing
`max-associations` as no limit (see `docs/outstanding-client-issues.md`), and
check the samples and example items for ones that rely on no limit.

## Patterns use JavaScript regular expression syntax

**Issue:** `pattern-mask` and `qti-pattern-match`'s `pattern` are run as
JavaScript regular expressions, anchored to match the whole value
(`matchesXmlSchemaPattern` in core, `matchesPatternMask` in the client). QTI 3
defines both in the regular expression language of XML Schema Part 2,
Appendix F, which differs from JavaScript's in other ways: character class
subtraction (`[a-z-[aeiou]]`), the `\i` and `\c` escapes, and `^` and `$`,
which are literal characters in XML Schema rather than anchors.

**Impact:** a pattern that uses XML Schema-only syntax is read differently, or
throws. A pattern with a literal `^` or `$` is read as anchors; authored
patterns commonly anchor with them, which anchoring makes harmless.

**Suggested fix:** translate XML Schema patterns to JavaScript ones in the
shared helpers, if items that need it turn up.

## Order interaction choices aren't shuffled

**Issue:** `qti-order-interaction` has no `shuffleGroups` hook
(`packages/cutie-core/src/lib/interactions/order.ts`), so its `shuffle`
attribute is ignored. QTI 3 has the delivery engine randomize the order of its
choices when `shuffle` is true, subject to each choice's `fixed`.

**Impact:** none while the client doesn't render order interactions; once it
does, every learner sees the authored order, which for an ordering task is
usually the answer or close to it.

**Suggested fix:** add `shuffleGroups: (interaction) =>
[childShuffleGroup(interaction, 'qti-simple-choice')]` when order support lands.

## Map entries match identifiers case-insensitively

**Issue:** `findMapEntry` (`packages/cutie-core/src/lib/responseDeclarations.ts`)
matches every map key case-insensitively unless the entry sets
`case-sensitive="true"`, whatever the response's base type. QTI 3 gives
MapEntry's `case-sensitive` (Information Model §7.21.3, default false) to
"whether or not a qti-map-entry string is matched case sensitively", and says
identifiers "are always compared case-sensitively". So the case-insensitive
default is right for `string` responses, but not for `identifier`, `pair` or
`directedPair` ones.

**Impact:** only an interaction with two identifiers that differ by case alone
is affected. With choices `a` and `A` and a map entry `A` worth 1, picking `a`
scores 1, and the per-control grades (`keyGrade.ts`, which looks values up the
same way) mark it correct.

**Suggested fix:** apply the case-insensitive default only to `string`
responses, in `findMapEntry`, so scoring and grading change together.
