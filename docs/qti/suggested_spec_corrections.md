<!-- spell-checker: ignore gcd inlines HINTREQUEST SOLREQUEST -->
# Suggested QTI Spec Corrections

- spec: https://www.imsglobal.org/spec/qti/v3p0/impl

Places where cutie diverges from the QTI 3.0 spec: mostly cutie-core's
template/response processing, plus a few interaction behaviors in
cutie-client. Fixed items are removed. The rest keep their numbers when
others are fixed or added, so the numbering has gaps and isn't an order of
importance. Line references are as
of cutie-core 2.2.1.

---

## 3. Missing default values and built-in variables

**File:** `packages/cutie-core/src/lib/initializeState.ts:190` (`initialVariables`)

**Spec:**
- Template variables start at their `qti-default-value` before template
  processing runs.
- Response variables start at their `qti-default-value`, or NULL if none.
- The built-in response variables `numAttempts` and `duration` exist.
  `numAttempts` goes up by one on each submission.
- The built-in outcome `completionStatus` starts as `not_attempted`.

**Cutie:** Outcomes start at their default, or at 0 if single-cardinality
numeric with none (QTI 3 Information Model §2.2.2.3). Template and response
defaults are ignored. `duration` isn't maintained, so rules that read it get NULL.
`completionStatus` exists only on `AttemptState`, not as a variable, until
response processing sets it. (`numAttempts` is maintained: it starts at 0, goes
up by one on each submission, and starts over with each try.)

**Suggested fix:** Load template and response defaults in `initializeState`,
and seed `completionStatus`.

## 5. `qti-equal` ignores `tolerance-mode`

**File:** `packages/cutie-core/src/lib/expressionEvaluator/comparison.ts:179`

**Spec:** `tolerance-mode` accepts `exact`, `absolute`, or `relative`, using
the `tolerance`, `include-lower-bound`, and `include-upper-bound` attributes.

**Cutie:** Always compares exactly (there's a TODO in the code).

**Suggested fix:** Implement absolute and relative tolerance.

The example item `template-simple-interest` (cutie-example) already uses
`tolerance-mode="absolute"`; it scores exact answers correctly today and will
accept near answers once this is implemented.

## 6. `qti-printed-variable` ignores formatting attributes

**File:** `packages/cutie-core/src/lib/renderTemplate.ts:395` (`substituteVariables`)

**Spec:** Supports `format` (printf-style), `base`, `index`, `power-form`,
`field`, and `delimiter`. Container values are printed using the delimiter
(default `;`).

**Cutie:** Prints `String(value)`, so arrays come out comma-joined and no
formatting is applied.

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

## 10. Template variables are deleted when constraint retries run out

**File:** `packages/cutie-core/src/lib/initializeState.ts:36`

**Spec:** If `qti-template-constraint` still fails after the maximum number of
retries (the spec suggests 100), processing continues with the **last
generated values**.

**Cutie:** Loops up to 1000 times. Each failure clears the template
variables, so if every attempt fails they're left deleted and the item
renders with nothing filled in.

**Suggested fix:** On the last attempt, keep the values instead of resetting
them. Consider lowering the cap to match the spec's guidance.

## 11. Unimplemented operators

**File:** `packages/cutie-core/src/lib/expressionEvaluator/index.ts:175`

Any unrecognized expression throws `Unsupported expression type`. Notable
gaps include `qti-lookup-outcome-value`, `qti-default`, `qti-inside`,
`qti-gcd`, `qti-lcm`, `qti-math-operator`,
`qti-math-constant`, `qti-equal-rounded`, `qti-round-to`, `qti-stats-operator`,
`qti-duration-lt`, `qti-duration-gte`, and `qti-custom-operator`. The
response processing rule `qti-response-processing-fragment` isn't supported,
and response processing silently skips any other rule it doesn't recognize.

`qti-min` and `qti-max` are implemented (`expressionEvaluator/arithmetic.ts`),
following the QTI 3 Information Model §2.11.3.13 and §2.11.3.14: values of
multiple and ordered containers are included, and the result is NULL when any
sub-expression is NULL or not numeric.

**Spec example these block:** the 1EdTech
[`Example04-feedbackBlock-templateBlock.xml`](https://github.com/1EdTech/qti-examples/blob/master/qtiv3-examples/packaging/items/Example04-feedbackBlock-templateBlock.xml)
("Find side, directly or sine rule - with solution"), an adaptive item that
uses template blocks to show one of two worked solutions. Beginning an attempt
fails with `Unsupported expression type: qti-math-constant`. To support it,
cutie-core needs:

- `qti-math-constant` (pi) and `qti-math-operator` (sin), in template processing
- `qti-round-to`, in template processing
- `qti-equal-rounded`, in response processing

and cutie-client needs `qti-end-attempt-interaction`, which the item uses for
its hint and solution requests (`HINTREQUEST`, `SOLREQUEST`). With those, it
belongs with the spec examples in the example app, next to `template_image.xml`.

Related: attributes like `min` and `max` on `qti-random-integer` can't take
variable references, which the spec allows. In QTI 3 these are bare
identifiers, not the `{VAR}` syntax of QTI 2.x.

## 12. Correct responses set during template processing are stored in state

**File:** `packages/cutie-core/src/lib/initializeState.ts` (`executeSetCorrectResponse`)

**Not a spec violation, but a security consideration.** `qti-set-correct-response`
stores its value in `state.correctResponses` (kept apart from the item's
variables). The template sent to the client is sanitized properly, but anyone
with the `AttemptState` can read the correct answer. Hosts must never send the
state to the client.

## 13. Record-cardinality correct responses are not supported

**Files:** `packages/cutie-core/src/lib/responseDeclarations.ts` (`getCorrectResponse`),
`packages/cutie-core/src/utils/valueContainer.ts` (`createValueContainer`)

**Spec:** A response declaration may have record cardinality, with a
`qti-correct-response` of `qti-field-value` entries. Template processing may set
one with `qti-set-correct-response` and a `qti-record` expression.

**Cutie:** `getCorrectResponse` reads single, multiple and ordered correct
responses only, so a record correct response (authored or set by template
processing) is never read. A record set by template processing is also written
into the attempt's declaration as a single `qti-value` (`[object Object]`),
since `createValueContainer` doesn't write `qti-field-value` entries.

**When this matters:** Record responses come from custom interactions and PCIs,
which cutie doesn't support, so no supported interaction produces one today.

**Suggested fix:** Read and write `qti-field-value` entries (with each field's
base type) for record cardinality in both places.

## 17. `qti-map-response` of a NULL response returns 0

**File:** `packages/cutie-core/src/lib/responseDeclarations.ts` (`mapResponse`,
and `mapResponsePoint` for `qti-map-response-point`)

**Spec:** The Information Model (Map Response Expression §2.11.1.5) doesn't say
what `qti-map-response` gives for a NULL response. The standard templates handle
it themselves: §2.5.1, `map_response` "If RESPONSE was NULL the SCORE is set to
0.0". The Implementation Guide's composite example (§3.3) guards
`qti-map-response` with `qti-not(qti-is-null(...))` before summing. Read
strictly, a NULL operand makes `qti-sum` NULL (§2.11.3.40), and `qti-min` /
`qti-max` NULL too (§2.11.3.13, §2.11.3.14).

**Cutie:** `mapResponse` returns 0 for a NULL response. The editor's
partial-credit response processing relies on that: `SCORE` is
`qti-sum(qti-map-response…)`, optionally inside `qti-min` / `qti-max`, with no
NULL guards. In cutie an unanswered interaction adds 0. An engine that
propagates NULL would set `SCORE` to NULL whenever any interaction is
unanswered.

**Suggested fix:** For portability, guard each mapped response in generated
response processing (`qti-is-null` → 0, or an intermediate `<responseId>_SCORE`
outcome as unmapped responses use). Keep returning 0 from `mapResponse`, which
matches the templates.

`mapResponse` also maps an empty string response (a blank text entry) as a
value rather than treating it as NULL (§2.2.2).

## 18. Template markup puts `data-cutie-*` attributes on `qti-item-body`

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

## 19. `qti-any-n` takes one container instead of N booleans

**File:** `packages/cutie-core/src/lib/expressionEvaluator/utility.ts` (`evaluateAnyN`)

**Spec:** QTI 3 Information Model §2.11.3.1: `qti-any-n` has any number of
single boolean sub-expressions, and is true when between `min` and `max` of
them are true. If enough are NULL that the result could go either way, it is
NULL.

**Cutie:** It reads one container sub-expression and counts its true members.
A NULL sub-expression throws `Expected array value in <qti-any-n>`.

**Suggested fix:** Count the sub-expressions themselves, with the spec's NULL
rule.

## 20. Arithmetic throws or gives NaN where the spec says NULL

**File:** `packages/cutie-core/src/lib/expressionEvaluator/arithmetic.ts`
(`evaluateDivide`, `evaluateIntegerDivide`, `evaluateIntegerModulus`,
`evaluatePower`, `evaluateRound`, `evaluateTruncate`)

**Spec:** QTI 3 Information Model:
- §2.11.3.19 Divide: if the divisor "is zero or the resulting value is outside
  the value set defined by float (not including positive and negative
  infinity) then the operator should result in NULL." This one is a "should";
  Power's is a "shall".
- §2.11.3.24 Integer Divide and §2.11.3.25 Integer Modulus: "If y is 0, or if
  either of the sub-expressions is NULL then the operator results in NULL."
- §2.11.3.30 Power: "If the resulting value is outside the value set defined
  by float (not including positive and negative infinity) then the operator
  shall result in NULL."
- §2.11.3.37 Round and §2.11.3.38 Truncate: "If the sub-expression is NaN,
  then the result is NULL. If the sub-expression is INF, then the result is
  INF."

**Cutie:**
- Division and modulus by zero throw `Division by zero`, which fails the
  submission. A float division that overflows returns Infinity.
- `qti-power` returns `Math.pow`'s result as it is, so an overflow gives
  Infinity and a negative base with a fractional exponent gives NaN
  (`qti-power(-8, 1/3)`). Power's text doesn't mention NaN, but QTI 3 gives
  NULL for a NaN operand everywhere it addresses one (Round and Truncate
  above), so NULL is the consistent result.
- `qti-round` and `qti-truncate` pass a NaN operand through as NaN. (Passing
  INF and -INF through is correct.)

**Suggested fix:** Return NULL from division, integer division and modulus by
zero, and from a division or power whose result is NaN or infinite. Return
NULL from `qti-round` and `qti-truncate` for a NaN operand.

## 21. `qti-contains` tests membership, not containment

**File:** `packages/cutie-core/src/lib/expressionEvaluator/containers.ts`
(`evaluateContains`)

**Spec:** QTI 3 Information Model §2.11.3.17: both sub-expressions are
containers of the same cardinality. For multiple, the result is true if the
first contains every member of the second, counting repeats ([A,B,B,C]
contains [B,B], [A,B,C] doesn't). For ordered, the second must be a strict
sub-sequence of the first ([A,B,C] contains [B,C] but not [C,A]).

**Cutie:** Compares each member of the first container with the whole second
operand, so it's true only when the second operand equals one member.

**Suggested fix:** Test containment counting repeats for multiple, and sub-sequence
containment for ordered.
