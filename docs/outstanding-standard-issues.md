<!-- spell-checker: ignore hottext -->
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
same way) mark it correct. A crafted submission can also use case variants to
score above the maximum: `mapResponse` counts `A` and `a` as different values
but maps both to `A`'s entry, so `['A', 'a']` scores 2, and likewise
`['S0 T0', 's0 t0']` for pairs.

**Suggested fix:** apply the case-insensitive default only to `string`
responses, in `findMapEntry`, so scoring and grading change together.

## match-min isn't checked on submission

**Issue:** `pairingUseViolations`
(`packages/cutie-core/src/lib/interactionHelpers/constraints.ts`) checks each
choice's `match-max` on submission, but nothing checks its `match-min`. QTI 3
gives `match-min` (GapText, GapImg, SimpleAssociableChoice) as "the minimum
number of gaps this choice must be associated with to form a valid response",
so a response that leaves a choice under it is invalid.

**Impact:** a gap match or match item that requires a choice to be used is
accepted, and scored, without it. It can't raise a score. The client shows a
hint but doesn't block submission either.

**Suggested fix:** count each choice's uses against its `match-min` alongside
`match-max`. That starts rejecting submissions the client allows today, so
change it together with the client.

## Submitted pairs aren't checked against match-group or the interaction's choices

**Issue:** `validate` for gap match and match
(`packages/cutie-core/src/lib/interactions/gapMatch.ts`, `match.ts`) checks how
many pairs a response holds and how often each choice and target is used, but
not whether a pair is one the interaction allows. A pair that a choice's or
target's `match-group` forbids, or that names no choice or target in the
interaction, is accepted.

**Impact:** only a crafted submission can hold such a pair, since the client
offers only the pairings the item allows. It earns something when the mapping
credits it, including through the case-insensitive map lookup (see "Map
entries match identifiers case-insensitively"). A case variant such as
`s0 t0` names no choice or target, so the use limits skip it, yet it maps to
the `S0 T0` entry, and `['S0 T0', 's0 t0']` scores above the maximum.

**Suggested fix:** reject pairs outside `pairingsAt`
(`interactionHelpers/pairings.ts`) in the same `validate` hooks.

## Exit rules stop processing by throwing

**Issue:** `qti-exit-response` and `qti-exit-template` end processing by
throwing `ExitResponseError` (`packages/cutie-core/src/lib/responseProcessing.ts`)
and `ExitTemplateError` (`initializeState.ts`). Each top-level rule loop has to
catch its own exception and rethrow anything else. The exit is a normal end of
processing (Information Model §6.39.5), but it travels the same way as a
failure, and no rule executor's signature shows that it can end the run.

**Impact:** any new place that runs rules has to remember the catch, or exits
crash processing. That's how `qti-exit-response` went uncaught until it was
fixed. Rules that are still missing, such as `qti-response-processing-fragment`
(whose exit also ends the whole run), and test-level outcome processing would
each need a third copy of the try/catch.

**Suggested fix:** make every rule executor return a result. All results share
a base shape that carries the control signal, and a rule that also produces a
value extends that shape rather than returning a separate value:

```ts
interface RuleResult {
  flow: 'continue' | 'exit';
}

// A branch also reports whether its condition matched
interface BranchResult extends RuleResult {
  matched: boolean;
}

function runRules<C>(
  rules: Iterable<Element>,
  context: C,
  execute: (rule: Element, context: C) => RuleResult,
): RuleResult {
  for (const rule of rules) {
    const result = execute(rule, context);
    if (result.flow === 'exit') return result;
  }
  return { flow: 'continue' };
}
```

- The top-level rule list, `qti-response-else`, the rules inside a matched
  `qti-response-if` or `qti-response-else-if`, and the template equivalents all
  go through `runRules`. Exit handling then lives in one place, and both
  exception classes go away.
- `evaluateResponseIf` and `evaluateTemplateIf` return a `BranchResult`. The
  enclosing condition stops trying branches once one has matched, and passes
  `flow` up unchanged.
- New rule results (for example, a fragment or a rule that also records
  something) extend `RuleResult` so `runRules` can still read their `flow`.
- TypeScript doesn't flag an ignored return value, so a caller can still drop
  `flow`. Every caller that runs nested rules should go through `runRules`
  rather than looping by hand.

## Preview copies modal feedback attributes without their namespace

**Issue:** for previews, `modalFeedbackToBlocks`
(`packages/cutie-core/src/lib/renderTemplate.ts`) turns each
`qti-modal-feedback` into a `qti-feedback-block` and copies its attributes with
`setAttribute(attribute.name, attribute.value)`. That drops each attribute's
namespace, so a namespaced attribute such as `xml:lang`, or an `xmlns:` prefix
declared on the element, comes out as a plain attribute that happens to have a
colon in its name. Math-variable substitution in the same file had the same
pattern, and in one case it produced a duplicate `xmlns:` declaration that the
client couldn't parse. It now copies with `setAttributeNS`.

**Impact:** none seen. No example or sample item puts a namespaced attribute on
`qti-modal-feedback`. If one did, the preview could carry the wrong language or
fail to parse.

**Suggested fix:** copy with
`setAttributeNS(attribute.namespaceURI, attribute.name, attribute.value)`, as
`substituteMathVariables` does, and add a preview test with an `xml:lang` and
a prefix declaration on the modal feedback.

## Hotspot max-choices and min-choices aren't checked on submission

**Issue:** `qti-hotspot-interaction` has no `validate` or `maxChoices` hook
(`packages/cutie-core/src/lib/interactions/hotspot.ts`). QTI 3 gives its
`max-choices` a default of 1 (Information Model, HotspotInteraction), and
`min-choices` defaults to 0, as for choice and hottext.

**Impact:** a hotspot response of any length passes validation, and its maximum
score isn't inferred from `max-choices`. The client doesn't render hotspot yet,
so no learner reaches it.

**Suggested fix:** give hotspot the same hooks as choice and hottext:
`choiceCountViolations` and a `maxChoices` that reads `max-choices` with
`readCountLimit` and a default of 1.

## Some example items can't be processed with a valid submission

**Issue:** three cutie-example items fail processing in cutie, each for its own
reason:

- "Multi-Input - Legend" (a verbatim spec copy): RESPONSE4's
  `qti-gap-match-interaction` leaves out `max-associations`, so the QTI 3
  default of 1 applies, and its 3-pair correct response fails response
  validation. The example itself appears to be wrong: the QTI 3 Information
  Model (Table 5.57.3) and the ASI XSD both give `max-associations` a default
  of 1, and the Best Practices and Implementation Guide's own gap-match
  examples set `max-associations="0"` to allow more than one association. As
  published, its correct response can't be entered in a delivery engine that
  applies the spec's default.
- "Template Processing - Dynamic Rounding": its integer response has no correct
  response, so no valid submission can be derived for it, and generated
  responses are rejected by its `pattern-mask`.
- "Extended Text Layouts": its responses have no correct responses, and
  generated responses break R11's and R12's character limits.

**Impact:** any broad response-processing test that uses the example items as
test cases is blocked by these items not working in cutie. The existing
`resumeAttempt.examples.spec.ts` stops at the first `ResponseValidationError`,
so it doesn't reach their later states.

