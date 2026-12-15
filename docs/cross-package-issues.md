<!-- spell-checker: ignore hottext -->
# Cross-package issues

Known problems that sit between packages: a contract between them, or a rule
each keeps its own copy of. An issue whose fix lands mostly in one package goes
in that package's issues file instead. Fixed issues are removed.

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

## The client and core each keep a copy of the match-group rule

**Issue:** the client decides which pairings to offer with `matchGroupsAllow`
(`transformer/handlers/matchGroup.ts`), and cutie-core rejects submitted pairs with its own
`allowsPairing` (`packages/cutie-core/src/lib/interactionHelpers/pairings.ts`). The two agree
today, and each has a comment pointing to the other.

**Impact:** if they drift, the client can offer a pairing that the server rejects on submission.

**Possible direction:** share one implementation between the packages, or test both against the
same cases.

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

## `qti-map-response` of a NULL response returns 0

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
