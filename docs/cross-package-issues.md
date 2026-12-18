<!-- spell-checker: ignore hottext -->
# Cross-package issues

Known problems that sit between packages: a contract between them, or a rule
each keeps its own copy of. An issue whose fix lands mostly in one package goes
in that package's issues file instead. Fixed issues are removed.

Features cutie doesn't support yet aren't issues: they're listed in the
[QTI support tables](qti/README.md).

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

## Choices hidden by template processing still count toward the most a mapped response can award

**Issue:** cutie-core's `inferResponseMaxScore`
(`packages/cutie-core/src/lib/deriveMaxScore.ts`) counts every choice and map
entry, including those template processing hides (`template-identifier` with
`show-hide`). Three things use it:

- cutie-core's maximum for an item scored by the `map_response` template.
- The full-credit value the editor writes into its generated check
  (`createCorrectnessCheck`, through `getResponseFullCredit`) for a mapped
  response with no correct response.
- The `MAXSCORE` the editor calculates for partial credit.

The editor's two are stored in the item and are the same for every variant.

**Impact:** with a hidden choice worth 2 and a shown best choice worth 1, the
best possible answer scores 1 out of 2 and is judged partially correct, and
under the editor's "All or nothing" it scores 0.

**Possible direction:** for core's maximum, work it out from the
template-processed item: `shownItem`
(`packages/cutie-core/src/lib/visibility.ts`) and the smart number of tries
each remove template-hidden content for themselves, and removing it once, in
`instantiateTemplate`, would cover both and this. That can't correct what the
editor stored: it should warn that a variant can hide a mapped choice, so the
author enters a correct response and a maximum score.
