<!-- spell-checker: ignore hottext -->
# Outstanding standard issues

Known gaps in how cutie applies the QTI standard that haven't been fixed yet,
outside the spec divergences tracked in `docs/qti/suggested_spec_corrections.md`.

## A mapped match, gap match or associate response has no inferred maximum

**Issue:** `inferResponseMaxScore`
(`packages/cutie-core/src/lib/deriveMaxScore.ts`) only infers the most a
multiple-cardinality mapping can award where the interaction limits how many
values count by `max-choices` (choice, hottext, select point). For match, gap
match and associate interactions it returns null, though their gaps,
`match-max` and `max-associations` bound how many pairs can count at once.

**Impact:** an item scoring such a response with `qti-map-response`, and no
declared `MAXSCORE`, has no known maximum score (the spec's gap match, match
and associate examples), so it gets no scaled score and its verdict comes from
each response's full-credit value (`getResponseFullCredit`, the correct
response's mapped value) rather than from the score.

Until then, the editor's generated correctness check for such a response with
no correct response never passes (it falls back to `qti-match` against a
missing correct response). Under allCorrect scoring the item always scores 0,
even for the best answer; the editor reaches this whenever an author maps a gap
match or match response and turns its correct answer off. Under sumScores the
best answer gets `_partial` feedback where the item has it.

**Suggested fix:** infer the best placement under the interaction's gap,
`match-max` and `max-associations` limits through a per-interaction hook
alongside `maxChoices` and `selectable` (`lib/interactions/<x>.ts`), not in
`deriveMaxScore.ts`. Never bound it by the correct response's mapped value,
which is a reference for full credit, not a maximum.

## The editor's full-credit check ignores a correct response set by template processing

**Issue:** the editor writes a mapped response's full-credit value into its
generated check as a literal (`qti-gte(qti-map-response, n)`), taken from the
authored `qti-correct-response`. Core judges each response against the
attempt's own correct response, which `qti-set-correct-response` in template
processing can change.

**Impact:** in an item whose template processing sets a mapped response's
correct response, the editor's generated score and feedback can disagree with
core's verdict for that attempt. Such items need custom response processing.

**Suggested fix:** have the classifier keep an item whose template processing
sets a correct response in custom mode, so the editor never writes the literal
for it.

## A full-credit answer can fall just short of its full-credit value

**Issue:** `mapResponse` (`packages/cutie-core/src/lib/responseDeclarations.ts`)
sums a container's mapped values in the order they were submitted, while the
full-credit value (`getResponseFullCredit`) sums the correct response's mapped
values in the order they're authored. Floating-point addition depends on
order, so with values binary floating point can't represent exactly (such as
0.1, 0.2 and 0.3), a learner who submits the correct set in a different order
can land one unit in the last place below the full-credit value. The order
differs when the choices are shuffled, or when the correct response isn't
authored in display order, since the client submits in document order.

**Impact:** that full-credit answer scores 0 under the editor's allCorrect
check (`qti-gte` against the full-credit value) and gets a "partial" verdict
and feedback. This predates the shared full-credit value: the old
`qti-equal` check had it too. Current samples and examples use exact values
(1, 0.5), so none of them hit it.

**Direction:** undecided.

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

## Choices and gaps hidden by template processing still pass pair validation

**Issue:** `disallowedPairViolations`
(`packages/cutie-core/src/lib/interactionHelpers/constraints.ts`) checks each
gap match and match pair against the choices and targets the item declares.
`instantiateTemplate` (`templateInstance.ts`) only swaps in correct responses;
it doesn't remove choices or gaps that template processing hides
(`template-identifier` with `show-hide`). So a pair naming a hidden choice or
gap is accepted.

**Impact:** only a crafted submission can name a hidden choice or gap. The
check is too loose here, never too strict.

**Suggested fix:** validate against the template-processed item, with hidden
choices and gaps removed.

## Associate interactions aren't validated on submission

**Issue:** `qti-associate-interaction` has no hooks in
`packages/cutie-core/src/lib/interactions/index.ts`, so none of its
constraints (`min-associations`, `max-associations`, `match-max`,
`match-group`, unknown choices) are checked on submission. Pair values with
other than two tokens aren't rejected either. Validation should reject values
that `pairTokens` (`packages/cutie-core/src/utils/typeParser.ts`) can't parse,
by exporting it or adding a `splitPair` alongside `splitDirectedPair`.

## Choice-based interactions don't reject identifiers they don't declare

**Issue:** choice, hottext, hotspot, inline choice and order
(`packages/cutie-core/src/lib/interactions/`) accept a submitted value that
names no choice of the interaction. Their `validate` hooks, where they have
one, only check how many values a response holds.

## Case variants of a string can each hit one case-insensitive map entry

**Issue:** `mapResponse` (`packages/cutie-core/src/lib/responseDeclarations.ts`)
counts each distinct value of a container once, comparing values exactly,
but matches string keys case-insensitively by default. So `['York', 'york']`
maps a `york` entry twice. QTI 3 has `qti-map-response` count the same value
once, and `York` and `york` are different string values, so this is
arguably conformant. The spec doesn't say how the two rules combine.

**Impact:** only a `string` response with multiple or ordered cardinality.
No sample or example has one, and the client's text entries don't produce
one, so it's reached mainly by a crafted submission. It can score above
what the author intended.

**Direction:** undecided. Dedupe by the entry a value hits, or with the same
case folding `findMapEntry` uses.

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

## A max-choices 1 response's shape depends on who reads it

**Issue:** at `max-choices="1"` the client's choice interaction
(`packages/cutie-client/src/transformer/handlers/choiceInteraction.ts`,
`isSingleSelect`) draws radios and submits one bare identifier, whatever the
declaration's cardinality. QTI 3 lets max-choices 1 bind to a single or a
multiple response. When the declaration is `multiple`, core neither converts
the value into a one-member container nor rejects it with a clear error.

**Impact:** for such an item, `match_correct` always scores 0, and response
processing that uses `qti-member` (the editor's per-choice feedback) throws
"Expected array value in <qti-member>, got string" on every submission,
including preview. Mapped scoring still works. The editor can save this state
while it warns that Max Choices is 1 with several correct answers, and
imported items can have it too.

**Suggested fix:** settle the shape in core, the side that has the
declaration. Either convert a single submitted value into a one-member
container for a multiple declaration in the choice interaction's validation,
or reject it there with a clear error. Hottext and hotspot share the same
max-choices rule, so check them too. Also note: the editor's choice panel
writes single cardinality on any edit of such an item with 0 or 1 correct
values. That leaves custom response processing that uses `qti-member` or
`qti-contains` on RESPONSE invalid, so settle this when that scoring is
revisited.
