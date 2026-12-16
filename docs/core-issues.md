<!-- spell-checker: ignore gcd inlines HINTREQUEST SOLREQUEST hottext multiset -->
# cutie-core issues

Known problems in `@openstax/cutie-core` that haven't been fixed yet, including
places where it diverges from the QTI 3 spec
(https://www.imsglobal.org/spec/qti/v3p0/impl). Fixed issues are removed.

## Missing default values and built-in variables

**File:** `packages/cutie-core/src/lib/initializeState.ts:215` (`initialVariables`)

**Spec:**
- Response variables start at their `qti-default-value`, or NULL if none.
- The built-in response variables `numAttempts` and `duration` exist.
  `numAttempts` goes up by one on each submission.
- The built-in outcome `completionStatus` starts as `not_attempted`.

**Cutie:** Outcomes start at their default, or at 0 if single-cardinality
numeric with none (QTI 3 Information Model §2.2.2.3). Response defaults are
ignored. `duration` isn't maintained, so rules that read it get NULL.
`completionStatus` exists only on `AttemptState`, not as a variable, until
response processing sets it. (`numAttempts` is maintained: it starts at 0, goes
up by one on each submission, and starts over with each try.)

**Suggested fix:** Load response defaults in `initializeState` (`readValueContainer`
can read them), and seed `completionStatus`.

## `qti-equal` ignores `tolerance-mode`

**File:** `packages/cutie-core/src/lib/expressionEvaluator/comparison.ts:140`

**Spec:** `tolerance-mode` accepts `exact`, `absolute`, or `relative`, using
the `tolerance`, `include-lower-bound`, and `include-upper-bound` attributes.

**Cutie:** Always compares exactly (there's a TODO in the code).

**Suggested fix:** Implement absolute and relative tolerance.

The example item `template-simple-interest` (cutie-example) already uses
`tolerance-mode="absolute"`; it scores exact answers correctly today and will
accept near answers once this is implemented.

## `qti-printed-variable` ignores formatting attributes

**File:** `packages/cutie-core/src/lib/renderTemplate.ts:348` (`substituteVariables`)

**Spec:** Supports `format` (printf-style), `base`, `index`, `power-form`,
`field`, `delimiter`, and `mapping-indicator`. Container values are printed
using the delimiter (default `;`), and record fields as name/value pairs joined
by the mapping indicator (default `=`, §7.30.13).

**Cutie:** Prints the value as `formatValue` (`utils/typeParser.ts`) writes it,
so arrays come out comma-joined, a record value comes out as `[object Object]`,
and no formatting is applied.

**Suggested fix:** Implement at least `format`, `index`, and `delimiter`.

MathML substitution of a `math-variable` template variable (`substituteMathVariables`)
writes its value the same way, so a container value comes out as one
comma-joined `mn` or `cn` (`<mn>1,2</mn>`). QTI 3 doesn't say how a container
fills an `mn` or `cn`, so settle that when this is done.

`substituteVariables` also prints response variables, which PrintedVariable
disallows (Information Model §7.30.6: "The values of response variables cannot
be printed directly"). This is a conformance gap only, as the client already
has the response, so restrict printing to outcome and template declarations
when this is done.

## Unimplemented operators

**File:** `packages/cutie-core/src/lib/expressionEvaluator/index.ts` (`evaluateExpression`)

Any unrecognized expression throws `Unsupported expression type`. Notable
gaps include `qti-lookup-outcome-value`, `qti-default`, `qti-inside`,
`qti-math-operator`, `qti-equal-rounded`, `qti-stats-operator`,
`qti-duration-lt`, `qti-duration-gte`, and `qti-custom-operator`. The
response processing rule `qti-response-processing-fragment` isn't supported,
and response processing silently skips any other rule it doesn't recognize.

`qti-min` and `qti-max` are implemented (`expressionEvaluator/arithmetic.ts`),
following the QTI 3 Information Model §2.11.3.13 and §2.11.3.14: values of
multiple and ordered containers are included, and the result is NULL when any
sub-expression is NULL or not numeric. `qti-gcd`, `qti-lcm`,
`qti-math-constant` and `qti-round-to` are implemented too: gcd and lcm follow
§2.11.3.11 and §2.11.3.12, and round-to follows §2.11.3.43, rounding on decimal
digits. The spec doesn't cover a numeric gcd or lcm operand that isn't an
integer, an lcm too large to hold exactly, or a `figures` that can't be
resolved or is out of range; giving NULL for these is Cutie's choice.

When `qti-default` is implemented, `expressionCardinality`
(`expressionEvaluator/cardinality.ts`) needs a case for it, since it yields its
declaration's cardinality. Without one, `qti-match` compares two `qti-default`s
of multiple variables in order.

**Spec example these block:** the 1EdTech
[`Example04-feedbackBlock-templateBlock.xml`](https://github.com/1EdTech/qti-examples/blob/master/qtiv3-examples/packaging/items/Example04-feedbackBlock-templateBlock.xml)
("Find side, directly or sine rule - with solution"), an adaptive item that
uses template blocks to show one of two worked solutions. Beginning an attempt
fails with `Unsupported expression type: qti-math-operator`. To support it,
cutie-core needs:

- `qti-math-operator` (sin), in template processing
- `qti-equal-rounded`, in response processing; it can reuse the figures handling
  and digit rule in `expressionEvaluator/rounding.ts`, but its `rounding-mode`
  is optional and defaults to `significantFigures` (Table 5.47.1), where
  `parseRoundingMode` throws when it's missing

and cutie-client needs `qti-end-attempt-interaction`, which the item uses for
its hint and solution requests (`HINTREQUEST`, `SOLREQUEST`). With those, it
belongs with the spec examples in the example app, next to `template_image.xml`.

## Other attributes that collapse whitespace are read as written

**File:** `packages/cutie-core/src/utils/identifiers.ts`
(`normalizeIdentifierAttributes`) and the places that read these attributes

**Spec:** besides identifiers, QTI 3 attributes typed in the XSD as numbers
(`max-choices`), booleans (`shuffle`), URIs (`template` on
`qti-response-processing`, `href` on `qti-assessment-stimulus-ref`) or an
`xs:int` or NCName (`n`, `number-repeats`) collapse whitespace. So
`shuffle=" true "` is a valid spelling of `true`. Attributes that take a number
or a variable reference (`figures`, `min` and `max` on `qti-any-n`, `min`, `max`
and `step` on `qti-random-integer`, and `min` and `max` on `qti-random-float`)
collapse around a number, but type the variable name as a restricted
`xs:string`, which keeps whitespace. (Enumerations such as `base-type` also
restrict `xs:string`, so a padded one is invalid.)

**Cutie:** only identifier attributes are put in canonical form when an item is
parsed. The others are read as written. A padded boolean matches neither `true`
nor `false`, a `template` URL with a trailing space makes `submitResponse` throw
"Unknown response processing template", and numeric attributes rely on each
reader's own parsing. `literalOrVariable` (`expressionEvaluator/base.ts`), behind
`resolveIntOrIdentifier` and `resolveFloatOrIdentifier`, trims for itself, so it
also accepts a padded variable name in a number-or-variable attribute, as
leniency.

**Suggested fix:** extend the parse-time normalizer to these attribute types.
If it also trims the number-or-variable ones whatever they hold, which keeps
that leniency, `literalOrVariable`'s own trim becomes unnecessary.

## Authored string values lose their outer spaces

**File:** `packages/cutie-core/src/utils/typeParser.ts` (`parseValue`)

**Spec:** `qti-value` extends `xs:normalizedString` and `qti-base-value` extends
`xs:string`. Neither strips leading or trailing spaces, so they are part of a
string value.

**Cutie:** `parseValue` trims the text of every base type. String map keys and
submitted strings aren't trimmed. So `<qti-value> x </qti-value>` never matches
a submitted ` x `, while `map-key=" x "` does.

**Suggested fix:** decide whether to stop trimming strings. Doing so follows the
spec, but a string value pretty-printed on its own line would then include the
surrounding whitespace and stop matching.

## Integer values parse more loosely than integer attributes

**File:** `packages/cutie-core/src/utils/typeParser.ts` (`parseValue`,
`parseResponseValue`) and `packages/cutie-core/src/lib/responseProcessing.ts`
(`coerceResponseValue`)

**Spec:** a value of base type integer has the XSD integer lexical form: an
optional sign and digits.

**Cutie:** these read integer values with `parseInt`, which ignores trailing
characters, so `2.5` is read as 2 and `3abc` as 3. The attributes read with
`resolveIntOrIdentifier` (`n`, `number-repeats`, `figures`, `min` and `max` on
`qti-any-n`, and `min`, `max` and `step` on `qti-random-integer`) use the strict
`parseInteger`.

Max-score inference is inconsistent as a result. It reads an integer outcome's
default through `parseValue`, but a `qti-base-value` assigned to that outcome
through `parseNumericBaseValue` (`lib/deriveMaxScore.ts`), which uses the strict
`parseNumber`. So `3abc` counts as 3 in a default but stops inference in an
assignment, and `2.5` is 2 in one and 2.5 in the other. The cutie-editor
response processing classifier relies on `parseNumericBaseValue` being strict.

Integer map keys aren't parsed at all: `parseMapKey`
(`lib/responseDeclarations.ts`) keeps them as text, so a `map-key` of `+3` or
`03` never matches a response of 3.

**Suggested fix:** read integer values with `parseInteger`, and decide what
a value that isn't an integer becomes (NULL, or left as text for a
submitted response, as `coerceResponseValue` does today for NaN). Have
`parseNumericBaseValue` read integer base values the same way, and
`parseMapKey` read integer map keys with `parseInteger`.

## Correct responses set during template processing are stored in state

**File:** `packages/cutie-core/src/lib/initializeState.ts` (`executeSetCorrectResponse`)

**Not a spec violation, but a security consideration.** `qti-set-correct-response`
stores its value in `state.correctResponses` (kept apart from the item's
variables). The template sent to the client is sanitized properly, but anyone
with the `AttemptState` can read the correct answer. Hosts must never send the
state to the client.

## Record-cardinality correct responses are not supported

**Files:** `packages/cutie-core/src/lib/responseDeclarations.ts` (`getCorrectResponse`),
`packages/cutie-core/src/utils/valueContainer.ts` (`createValueContainer`, `readValueContainer`)

**Spec:** A response declaration may have record cardinality, with a
`qti-correct-response` of per-field `qti-value` entries, each with
`field-identifier` and `base-type` (§5.35, §7.46). Template processing may set
one with `qti-set-correct-response` and a `qti-record` expression.

**Cutie:** `getCorrectResponse` reads single, multiple and ordered correct
responses only, so a record correct response (authored or set by template
processing) is never read. A record set by template processing is also written
into the attempt's declaration as a single `qti-value` (`[object Object]`),
since `createValueContainer` doesn't write per-field `qti-value` entries.

**When this matters:** Record responses come from custom interactions and PCIs,
which cutie doesn't support, so no supported interaction produces one today.

**Suggested fix:** `getCorrectResponse` reads through `readValueContainer`, which
already reads record values, and `createValueContainer` writes record values as
per-field `qti-value` entries (`field-identifier`, `base-type`).

## Template markup puts `data-cutie-*` attributes on `qti-item-body`

**Files:** `packages/cutie-core/src/lib/renderTemplate.ts` (`markItemVerdict`,
`markPreview`), `packages/cutie-core/src/lib/content.ts` (the reserved
attribute names)

**Spec:** QTI 3 Information Model, ItemBody §5.79: the characteristics are
exactly `id`, `class`, `language`, `label`, `dir` and `data-catalog-idref`.
Unlike the body content classes (`div` and the other BaseSequence classes,
interactions, `qti-modal-feedback`), ItemBody has no `dataExtension`, so it
takes no other `data-*` attributes; `ItemBodyDType` in the ASI XSD has no
`anyAttribute` either.

**Cutie:** The sanitized template core sends to the client marks
`qti-item-body` with `data-cutie-evaluation` (the verdict on the item as a
whole, on a terminal attempt and on a fresh try), `data-cutie-retry-message`
(the retry message, on a fresh try) and `data-cutie-preview` (from
`renderPreview`). The README documents these as cutie template markup, so the
template is a cutie profile of QTI, not schema-valid QTI 3, at the item body.
Authored items are unaffected: core removes any authored copy of these
attributes.

**When this matters:** Only if something other than cutie-client reads the
sanitized template, such as another QTI renderer or a schema validator.

**Suggested fix:** If schema validity of the template becomes a goal, carry
the markup on an element the schema allows `data-*` on, such as a `div` core
inserts as the item body's first child.

## Map entries missing a required attribute are skipped

**File:** `packages/cutie-core/src/lib/responseDeclarations.ts`
(`getResponseMapping`, `getAreaMapping`)

**Spec:** `map-key` and `mapped-value` on `qti-map-entry` (Information Model
Table 7.21), and `shape`, `coords` and `mapped-value` on `qti-area-map-entry`
(Table 7.4), are required.

**Cutie:** an entry with one of these missing or empty is skipped silently.
Operators aren't consistent about a missing required attribute either: it throws
for `figures` on `qti-round-to` and `max` on `qti-random-float` and
`qti-random-integer`, but `n` on `qti-index`, `number-repeats` on `qti-repeat`,
and `min` and `max` on `qti-any-n` get a default.

**Suggested fix:** decide between throwing and skipping. Throwing breaks the
whole item, but no sample or example item has such an entry.

## Random operators mishandle a zero or negative step and a reversed range

**File:** `packages/cutie-core/src/lib/expressionEvaluator/utility.ts`
(`evaluateRandomInteger`, `evaluateRandomFloat`)

**Spec:** both select a value from [`min`, `max`] (Information Model §7.33,
§7.34). For `qti-random-integer`, it is `min` + `step` × n for some integer n,
so a negative `step` allows the same values as its absolute value.

**Cutie:**
- A `step` of 0 divides by zero, so the result is NaN.
- A negative `step` stays in range but almost never picks the values at either
  end. With `min="2" max="11" step="-3"`, the result is 5 or 8, and never 11.
- `min` greater than `max` leaves no value to select, but gives one between
  `max` and `min`.

`min`, `max` and `step` can come from variables, so template processing can
produce any of these.

**Suggested fix:** use the absolute value of `step`, and give NULL for a `step`
of 0 and for `min` greater than `max`, as for an operator attribute that doesn't
resolve.

## Percentage area coordinates are read as pixels

**File:** `packages/cutie-core/src/lib/responseDeclarations.ts` (`getAreaMapping`)

**Spec:** `coords` is a list of integers, each with an optional `%`
(`CoordsDType`).

**Cutie:** each one is read with `parseFloat`, so `50%` is read as 50 pixels.
Decimals and trailing text are accepted too.

**Impact:** low. The client doesn't support select point or hotspot
interactions.

**Suggested fix:** read them with `parseInteger`, and resolve `%` against the
image size, or reject it.

## A float response submitted as non-float text is marked wrong or throws

**Issue:** `coerceResponseValue` (`packages/cutie-core/src/lib/responseProcessing.ts`)
keeps text that isn't a float, such as `9.8 m/s`, as a string, and nothing
rejects it before processing. What happens next depends on the scoring:
- `match_correct` marks it wrong, and `map_response` gives the mapping's default
  value, with nothing to say the answer wasn't a number.
- Numeric operators throw `Expected number value`, so the submission fails with
  an error that doesn't say the response was invalid.

**Impact:** a learner can reach this. A float response can be bound to
`qti-extended-text-interaction` (Information Model §2.4.2.3), whose client
control is a textarea that accepts any text, and whose `validate` hook doesn't
check the base type. For `qti-text-entry-interaction`, the client's number
input submits a valid number or nothing, so only a host-built or tampered
request can send such text.

**Suggested fix:** have `validateSubmission` reject it with
`ResponseValidationError`, as it does for constraint violations. The client
needs a matching check, so the learner sees a useful message.

## Non-finite values don't survive a JSON round trip of `AttemptState`

**Issue:** `AttemptState` is described as serializable, but `JSON.stringify`
writes INF, -INF and NaN as `null`, so they come back as NULL.

**Impact:** a host that stores state as JSON loses any variable or correct
response holding one of these values. An item or a submission can produce them
from valid text (`INF`). No sample or example item does.

**Suggested fix:** decide whether JSON is part of core's contract. If it is,
encode non-finite floats, for example in their lexical form
(`formatFloatLexical`).

## A NaN score is judged partially correct when the item declares a maximum

**Files:** `packages/cutie-core/src/lib/scoreUtils.ts`
(`extractStandardOutcomes`) and `packages/cutie-core/src/lib/tries.ts`
(`evaluateTry`)

**Issue:** when an item declares its maximum (`MAXSCORE` or `normal-maximum`)
and response processing sets `SCORE` to NaN, `state.score` holds NaN as its raw
and scaled scores. `evaluateTry` compares the raw score with 0 and the maximum,
and since NaN is neither, judges the try "partial".

**Impact:** a wrong answer can be shown as partially correct, and the host gets
a NaN score. A malformed mapped value or default causes it, for example
`default-value=""` when the learner picks an unlisted choice. No sample or
example item does.

**Suggested fix:** have `extractStandardOutcomes` give no score when `SCORE`
isn't finite. `evaluateTry` then uses the verdict on each response.

## Formula responses are compared as text outside `qti-match` and `match_correct`

**File:** `packages/cutie-core/src/lib/responseDeclarations.ts` (`findMapEntry`,
`mapResponse`), `packages/cutie-core/src/lib/expressionEvaluator/containers.ts`
(`qti-member`, `qti-delete`, `qti-contains`)

**Spec:** Not covered. Formula responses (`data-response-type="formula"`) are a
Cutie extension.

**Cutie:** A map key matches a formula response as text, and a container's
repeated values are found as text, so `1+x` misses the key `x+1`. The container
operators compare members with `deepEqual`, also as text. This affects single
responses too.

**Impact:** a formula response with a mapping, or hand-written response
processing that uses these operators on one. No sample or example item has
either.

**Suggested fix:** Pass `mathEquals` as the member equality. Share one
`responseMemberEquals(itemDoc, identifier)` in `responseDeclarations.ts`, and one
way to detect formula operands, since `compareResponseValues` and
`evaluateMatch` each pick the equality themselves today.

## Comparing two large submitted containers takes quadratic time

**Issue:** `multisetContains` (`packages/cutie-core/src/utils/equality.ts`),
used by `qti-contains` and, through `valuesEqual`, by `qti-match` and by response
comparison (`compareResponseValues`), compares each member against every
remaining member. `containsRun`
(`expressionEvaluator/containers.ts`) has the same bound for ordered
containers.

**Impact:** only an item that compares two containers that both come from
submitted responses. Through `submitResponse`, two multiple responses with the
same members in opposite order took about 0.5 s at 10,000 members each and
12 s at 50,000. One large response against a small authored key stays linear.
`max-choices` rejects an oversized submission before processing, but
`max-choices="0"` sets no limit. No sample or example item compares two
responses this way.

A multiple formula response reaches this at far smaller sizes, and against an
authored key too, because each pair of members compared is a Compute Engine call.
With the members in reverse order, canonical mode takes roughly 0.2 s at 50
members and 0.6 s at 100. No sample or example item has such a response.

**Suggested fix:** bound the size of a submitted response rather than change
the operators.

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

## max-strings isn't checked on submission

**File:** `packages/cutie-core/src/lib/interactions/extendedText.ts` (`validate`)

**Spec:** A delivery engine "must use the value of this attribute to control the
maximum number of separate strings accepted from the candidate" (QTI 3
Information Model §5.48.6). It's required when the response is a container. The
spec doesn't say what a value of 0 means.

**Cutie:** `max-strings` is never read, so a multiple or ordered extended-text
response with any number of strings is accepted.

**Impact:** only a host-built or crafted submission can hold too many strings.
cutie-client submits one. No sample or example item has an extended-text
interaction bound to a container.

**Suggested fix:** count the non-empty strings against `max-strings`, as
`min-strings` does, and decide what 0 means.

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
`qti-template-constraint` also signals a restart by throwing
(`ConstraintViolationError`), so the `RuleResult` design needs to carry that
signal too.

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
