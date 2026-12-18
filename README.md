<!-- spell-checker: ignore hotspots hottext -->

# Project Cutie

![cute logo](./cute-image.png)

Project Cutie is an implementation of the QTIv3 standard for displaying and scoring QTI Assessment Items.

## QTI Documentation
- https://www.imsglobal.org/spec/qti/v3p0/impl
- [QTI spec coverage](docs/qti/README.md)

## Design

Response and template processing are separated from the presentational layer using purely stateless and asynchronous functions. This allows item definitions to be processed securely in a backend environment without exposing sensitive content to the client.

### Architecture

**Server-side (cutie-core):**
- **Template processing**: Takes item definition and current state, produces sanitized QTI XML
  - Resolves template variables to their current values
  - Applies conditional visibility based on state
  - Strips sensitive content (response processing rules, correct answers, hidden feedback, variable declarations)
  - Returns presentation-ready QTI XML safe for client consumption
- **Response processing**: A reducer function that accepts current state, item definition, and response submission, then produces a new state

**Client-side (cutie-client):**
- Parses sanitized QTI XML from server
- Converts QTI XML to HTML for rendering
- Wires up interaction handlers (drag/drop, drawing, hotspots, etc.)
- Serializes user responses back to QTI format for submission

**Authoring (cutie-editor):**
- React-based WYSIWYG editor for QTI v3 assessment items
- Built with Slate.js for robust editing experience 
- Supports many QTI v3 interaction types, features, and response processing rules
- Text formatting and media embedding
- Strives to be non-destructive to unrecognized elements

**Learner state**: `AttemptState`, a plain object holding only JSON data, representing a learner's attempt at an item. A host can
store it as it is or as JSON. It belongs to the item it began with: that item's later versions can open it only while they
declare the same variables with the same types. It contains:
- Opaque `variables` object managed by QTI processing (host application doesn't interpret)
- Standardized `completionStatus` field: `completed` once the attempt is terminal. No further submissions are
  taken, except that a response awaiting manual scoring (`pendingManualScoring`) can still be resubmitted
- `score`, the xAPI-style score of the attempt (the last try's, with [multiple tries](#multiple-tries)). It is `null`
  when the item has no scaled score to give, because it sets no score or its maximum isn't known. The maximum is
  `MAXSCORE`, else `normal-maximum` on `SCORE`, else what a standard response processing template can score
  (`match_correct` 1, `map_response` and `map_response_point` the most `RESPONSE`'s mapping can award).
  cutie-core never works one out from inline response processing, so such an item needs a declared maximum (the
  editor declares one for its own scoring modes when it can). No maximum is valid, not an error. A declared maximum
  that isn't valid (a `normal-maximum` that isn't a positive number, a `MAXSCORE` that isn't a single number) throws
  from `beginAttempt` and `renderPreview`, and a score, maximum or scaled score that isn't a finite number makes the
  operation throw.
- `pendingManualScoring`, set once a submission completes an item whose `SCORE` is `external-scored="human"`, holds its
  `maxScore`, or `null` when it isn't known. It is the only signal that a person needs to score the item, and
  `setScore` clears it. When the maximum is known, `setScore` refuses a score above it or below its negative
- `options`, the [delivery options](#delivery-extensions) the attempt began under, and the
  [tries](#multiple-tries) counts `triesAllowed`, `triesUsed` and `triesRemaining`
- `correctResponses` and `defaultValues`, the values template processing set with `qti-set-correct-response`
  and `qti-set-default-value`, kept apart from `variables`. They make the attempt its own clone of an item
  template, taking the place of the declared values

**Typed values**: Every value of a QTI variable that crosses a package boundary says what type it is: the responses
`collectResponses()` and `onResponseChange` give, which `submitResponse` takes, and the `variables`, `correctResponses`
and `defaultValues` of an `AttemptState`. The format is that of the QTI 3 Implementation Guide, Appendix C ("JSON Binding
for QTI variables in PCI"):

| Cardinality | Form | NULL |
|---|---|---|
| single | `{ "base": { "float": 2.5 } }` | `{ "base": null }` |
| multiple, ordered | `{ "list": { "identifier": ["A", "B"] } }` | `{ "list": null }` |
| record | `{ "record": [{ "name": "x", "base": { "integer": 4 } }] }` | `{ "record": null }` |

- Points and pairs are arrays of two: `{ "base": { "point": [10, 20] } }`, `{ "base": { "directedPair": ["A", "G1"] } }`.
- JSON has no number for `INF`, `-INF` or `NaN`, so cutie writes them as that text: `{ "base": { "float": "INF" } }`. Floats
  and durations can be any of them, and integers `INF` or `-INF`.
- An integer or float may also be the text the learner entered, in XSD lexical form: `{ "base": { "float": "2.50" } }`,
  `{ "base": { "integer": "150" } }`. The client sends it that way, and core checks a `pattern-mask` against it. A JSON number
  is checked against its canonical text instead. Text for an integer must be an integer: `"150.0"` is rejected, as is any whitespace.
- A duration is ISO 8601 text, such as `PT90.5S`. Years and months aren't accepted: they aren't a fixed number of seconds. Weeks aren't either: xs:duration has none.
- `submitResponse` throws a `ResponseValidationError` for a value that doesn't have the type its response declares.

### Benefits

- **Platform flexibility**: XML intermediate format enables alternative renderers (native mobile apps, PDF generation, accessibility tools)
- **Security**: Server acts as content filter, never exposing sensitive item data
- **Separation of concerns**: Server handles QTI logic, client handles presentation
- **Testability**: Easy to verify server output is valid, sanitized QTI XML

## QTI Extensions

### Feedback Type Attribute (`data-feedback-type`)

QTI uses "feedback" elements (`qti-feedback-block`, `qti-feedback-inline`, `qti-modal-feedback`) for any conditionally-displayed content based on response variables. In practice, this conflates two distinct purposes:

1. **Genuine feedback** - Messages shown to learners about their performance ("Correct!", "Try again", hints)
2. **Conditional content** - Content that changes based on state, especially in adaptive items (problem variations, dynamic instructions)

This distinction matters for delivery: learner feedback benefits from visual treatment (colored borders, emphasis), while conditional content should render as normal prose.

**Solution**: Cutie extends QTI feedback elements with an optional `data-feedback-type` attribute:

| Value | Purpose | Styling |
|-------|---------|---------|
| `correct` | Positive feedback | Green accent |
| `incorrect` | Negative feedback | Red accent |
| `info` | Neutral/informational feedback | Blue accent |
| (none) | Conditional content, not feedback | No special styling |

This attribute is set in `cutie-editor` and preserved through `cutie-core` processing. `cutie-client` applies appropriate styles based on the value.

Items authored without this attribute will render feedback elements unstyled, maintaining backward compatibility with standard QTI content.

### Formula Response Type (`data-response-type="formula"`)

QTI's standard `qti-extended-text-interaction` treats responses as plain text, comparing strings exactly. For mathematical content, this is problematic: `5x` and `x*5` are mathematically equivalent but fail string comparison.

**Solution**: Cutie extends `qti-response-declaration` with attributes that enable mathematical formula comparison:

```xml
<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
  data-response-type="formula" data-comparison-mode="algebraic">
  <qti-correct-response>
    <qti-value>x^2-1</qti-value>
  </qti-correct-response>
</qti-response-declaration>
```

**Attributes on `qti-response-declaration`:**

| Attribute | Values | Description |
|-----------|--------|-------------|
| `data-response-type` | `formula` | Enables formula processing for this response |
| `data-comparison-mode` | `strict`, `canonical`, `algebraic` | How to compare expressions (default: `canonical`) |

**Comparison Modes:**

| Mode | Description | Example equivalences |
|------|-------------|---------------------|
| `strict` | AST structure must match exactly after parsing | Only identical LaTeX matches |
| `canonical` | Normalized forms compared | `5x` = `x*5`, `x+y` = `y+x` |
| `algebraic` | Full mathematical equivalence | `2x+3x` = `5x`, `(x+1)(x-1)` = `x^2-1` |

**Client-side rendering**: When `cutie-client` encounters a `qti-extended-text-interaction` linked to a formula response, it renders a [MathLive](https://cortexjs.io/mathlive/) math-field instead of a textarea, providing a rich math editing experience. Falls back to a LaTeX textarea if MathLive fails to load.

**Server-side scoring**: `cutie-core` uses the [Compute Engine](https://cortexjs.io/compute-engine/) to compare LaTeX expressions according to the specified mode when evaluating `qti-match` elements.

Standard QTI items without these attributes continue to work normally with string comparison.

### Character Limits (`data-min-characters`, `data-max-characters`)

QTI's `expected-length` attribute is a sizing hint — it suggests a response length but does
not enforce it. Some assessment scenarios require hard character limits that prevent
submission when constraints are not met.

**Solution**: Cutie extends `qti-extended-text-interaction` with character limit attributes:

```xml
<qti-extended-text-interaction response-identifier="RESPONSE"
  data-min-characters="20" data-max-characters="200" class="qti-counter-up">
```

| Attribute | Element | Description |
|-----------|---------|-------------|
| `data-min-characters` | `qti-extended-text-interaction` | Minimum character requirement; response is invalid when not met |
| `data-max-characters` | `qti-extended-text-interaction` | Hard character limit; response is invalid when exceeded |

`data-max-characters` always displays a live character counter (defaulting to count-down).
The `qti-counter-up` / `qti-counter-down` vocab classes can override the counter direction.
Unlike `expected-length` (which shows "suggested characters"), `data-max-characters` uses
hard-limit language ("characters remaining" / "over limit") and fails validation on submit.

`data-min-characters` displays a constraint message (`"Write at least N characters"`) and
implies the response is required — empty input fails validation without needing `min-strings="1"`.

The two attributes pair well together with `qti-counter-up` to give learners a clear picture
of the acceptable response length range.

### Word Bank Labels (`data-bank-label`)

When a gap-match interaction's choices fit different gaps (for example, causes and effects in a
rationale sentence, each choice's `match-group` naming the gaps it may fill), cutie gives each set
of choices its own word bank. QTI has no way to label a word bank, so learners and screen readers
can't tell the banks apart.

**Solution**: Cutie lets an author label a word bank with a custom data attribute (the spec's
extension point for behavior beyond QTI) on a gap the bank's choices fill:

```xml
<qti-gap-match-interaction response-identifier="RESPONSE" shuffle="true" min-associations="2" max-associations="0">
  <qti-gap-text identifier="bleeding" match-max="1" match-group="G1">bleeding</qti-gap-text>
  <qti-gap-text identifier="platelets" match-max="1" match-group="G2">platelet count</qti-gap-text>
  <p>The client is at highest risk for <qti-gap identifier="G1" data-bank-label="Risk"/>
    as evidenced by the <qti-gap identifier="G2" data-bank-label="Finding"/>.</p>
</qti-gap-match-interaction>
```

| Attribute | Element | Description |
|-----------|---------|-------------|
| `data-bank-label` | `qti-gap` | Plain-text label for the word bank of choices that fill this gap |

`cutie-editor` sets it in each gap's "Word bank label" field. `cutie-core` passes it through
unchanged. `cutie-client` shows it above the gap's word bank and uses it to name the bank for
screen readers (`aria-labelledby`). It's a label, not a heading, since an item can't know its place
in the page's heading outline. When several gaps of one bank have a label, the first is used.

**Word bank layout**: choices that `match-group` lets fill the same gaps share a word bank. When
there are two or more such banks, or a bank has a label, each gets its own; otherwise all choices
share one. Banks are ordered by where their gaps first appear in the content (choices that fit no
gap come last), so `shuffle` mixes the options within each bank without reordering the banks. A
bank without a label is named by position ("Word bank 1", "Word bank 2", …). If any gap could be
filled from two banks (a choice fits gaps of two banks), all choices share one bank and the labels
are not shown, since separate banks would misrepresent where it can go.

Other delivery systems ignore the attribute, so nothing about word banks shows in the content.

## Delivery Extensions

QTI puts delivery controls such as `show-feedback`, `show-solution` and `max-attempts` on
`qti-item-session-control`, at the test level. Cutie is an item-level engine with no test context,
so it takes its own **delivery options** when an attempt begins. They are extensions, not
implementations of those attributes, and a caller passing none gets standard QTI behavior.

### Attempt lifecycle

```typescript
import { beginAttempt, resumeAttempt, setScore, submitResponse } from '@openstax/cutie-core';

// Processing options (e.g. the asset resolver) go to every operation; delivery options only to beginAttempt
const processing = { resolveAssets };

let { state, template } = await beginAttempt(itemXml, processing, { showEvaluation: 'correctness', maxTries: 'smart' });
({ state, template } = await submitResponse(responses, state, itemXml, processing));
({ state, template } = await resumeAttempt(state, itemXml, processing)); // same template, state unchanged
({ state, template } = await setScore(4, 'Good work', state, itemXml, processing)); // for manual scoring
```

Every operation returns an `AttemptResult`:

| Field | Description |
|---|---|
| `state` | The `AttemptState` to persist and pass to the next operation |
| `template` | Sanitized QTI XML for `cutie-client` |
| `hasNewFeedback` | The template shows something the previous one didn't: a feedback element, a verdict, or a correct response. Always `false` from `beginAttempt` and `resumeAttempt`. Always `true` when a submission ends a try and the template shows a verdict, even one that repeats the last. Hosts use it to decide whether to hold after a submission. |
| `tryConsumed` | The operation ended a try (see [Multiple tries](#multiple-tries)). Only `submitResponse` ends tries. |

- Options are accepted only by `beginAttempt`, recorded with defaults filled in as `state.options`, and fixed
  for the life of the attempt.
- `resumeAttempt` re-renders a state without advancing it: the template is identical to the one the state was
  produced with, and nothing is re-randomized.
- The attempt is **terminal** when `completionStatus === 'completed'`, and `submitResponse` rejects further
  submissions. The exception: until `setScore` clears `pendingManualScoring`, the response can still be
  resubmitted (so hosts shouldn't lock editing on `completionStatus` alone), and evaluation waits.
- Within a try, only an adaptive item (`adaptive="true"` or `"1"`) can leave the attempt `incomplete`, as QTI says; any
  other item's try ends with each submission, whatever its response processing sets. Between tries (see
  [Multiple tries](#multiple-tries)), any item's attempt is `incomplete`.

### Delivery options

| Option | Values | Default | Description |
|---|---|---|---|
| `showFeedback` | `boolean` | `true` | Show feedback that appears when the attempt becomes terminal |
| `showEvaluation` | `'none'`, `'correctness'`, `'correctResponse'` | `'none'` | What the learner is told about how their response was judged, once terminal |
| `shuffleOverride` | `'none'`, `'shuffle'`, `'never'` | `'none'` | Override the item's `shuffle` attributes |
| `maxTries` | positive integer, `'smart'` | `1` | How many tries the learner gets |
| `retryMessage` | `string` | `"That wasn't quite right. Tries remaining: {n}"` | Leads an item on a fresh try |

Scoring is the same under every option. `maxTries` is the only option that changes the lifecycle.

### Withholding feedback (`showFeedback`)

With `showFeedback: false`, feedback elements (`qti-feedback-block`, `qti-feedback-inline`,
`qti-modal-feedback`) that would appear on the turn the attempt becomes terminal, or later, are removed from
the template. Feedback shown on earlier turns, such as an adaptive item's hints, is untouched. What is withheld
is decided once and stored in `state.withheldFeedback`, so resuming reproduces it. `data-feedback-type` plays
no part.

### Evaluation (`showEvaluation`)

Once the attempt is terminal, cutie-core can tell the client how the response was judged. Each level includes
the one before it:

- **`'correctness'`**: a verdict on the item as a whole, `correct`, `incorrect` or `partial`, as
  `data-cutie-evaluation` on `qti-item-body`, judged by the score: correct at the maximum, incorrect at 0 or
  below, partial between. An item without a score or a maximum above 0 gets no verdict.
- **`'correctResponse'`**: also a `qti-correct-response` in each response declaration that has one, holding
  this attempt's value (including one set by `qti-set-correct-response`).

Interactions get no verdict of their own: response processing can combine responses (an NCLEX rationale
item scores nothing unless the cause is right), so a response judged on its own can mislead.

`cutie-client` draws the item's verdict as a feedback block leading the item, with an icon and text (never
color alone), announced to screen readers on renders after the first. On a fresh try the text is the retry
message, and the icon carries the verdict as its accessible label. It draws the correct response alongside
the learner's response, per interaction type. Interactions that mark options (choice, hottext, match tables)
mark the correct options, and the selected options that aren't; inline interactions (inline choice, text
entry, gap match) show the correct answer above each blank, without saying whether the response matches it.

### Multiple tries

A **try** ends when response processing completes the item: every submission for a non-adaptive item, or the
submission an adaptive item sets `completionStatus` to `completed` on. A try is not a QTI attempt: QTI's
built-in `numAttempts` counts every submission within a try, restarting with each fresh try, so an adaptive
item's rules (e.g. a hint after the second submission) start over too.

- `triesAllowed` is `maxTries` resolved at `beginAttempt` (`'smart'` replaced by its number), fixed for the
  attempt. `triesUsed` counts the tries that have ended, one per `tryConsumed`. The try in progress is
  `triesUsed + 1`, and once the attempt is terminal `triesUsed` is the try it ended on, so a host can show
  "try 2 of 3" without counting tries itself.
- **Terminal** after a fully correct try, the last try, a try that awaits manual scoring, or a try with no
  verdict (the item has no score or no maximum above 0, see `score`). `triesRemaining`
  is then `0`. The attempt is `completed`, but while a try awaits manual scoring its response can still be
  resubmitted, which edits that try rather than using another.
- **Fresh try** after a try that falls short (incorrect or partial) with tries left:
  - `completionStatus` is `incomplete`, `triesRemaining` counts down, and `retryVerdict` holds the last try's
    verdict until the fresh try ends. The verdict is drawn until the fresh try's first submission.
  - Outcomes reset to their defaults and `numAttempts` restarts, so the last try's feedback doesn't show.
    Template variables and shuffle orders carry over, so it is the same variant.
  - `score` stays the last try's until the fresh try ends, including through an adaptive item's steps. There
    is no penalty per try.
  - The item carries the last try's verdict on the item as a whole, as a terminal attempt does, whatever
    `showEvaluation` says, with `retryMessage` (`{n}` replaced by the tries remaining) to show with it.
    `cutie-client` draws them as one feedback block and announces it. No interaction is marked, so the learner
    learns how close the try came without learning which responses to change.
  - A **non-adaptive** item keeps the learner's responses; an **adaptive** item starts over.
- Feedback and evaluation wait for the attempt to be terminal, then follow `showFeedback` and
  `showEvaluation`.
- **`'smart'`** is resolved when the attempt begins. A try is judged for the item as a whole, so the options
  counted are those of every guessable interaction this variant shows (after template conditionals), pooled.
  The item allows half of them, rounded down, at least one and at most four:

  | Interaction | Options counted |
  |---|---|
  | choice, order | `qti-simple-choice` |
  | inline choice | `qti-inline-choice` |
  | hotspot | `qti-hotspot-choice` |
  | hottext | `qti-hottext` |
  | gap match | every pairing of a `qti-gap-text` or `qti-gap-img` with a `qti-gap` |
  | match | every pairing of a choice in the first `qti-simple-match-set` with one in the second |
  | text entry, formula entry | none |

  A pairing counts when each side's `match-group` (if any) lists the other, so an option limited to one
  column counts once, for that column. Any other interaction (an essay, for one), an externally scored
  item (`external-scored` by a human or machine), an item with no maximum above 0 when the attempt begins (it can't be judged), or an
  item with no options gets one try.

### Shuffle override (`shuffleOverride`)

- `'none'` follows the item's `shuffle` attributes, as QTI does.
- `'shuffle'` shuffles every interaction that supports shuffling unless it says `shuffle="false"`. This
  departs from QTI, where a missing `shuffle` means no shuffling.
- `'never'` never shuffles.

`fixed` choices keep their position under every value. The order is generated when the attempt begins, stored
in `state.shuffleOrders`, and reused on every turn and on resume.

### Preview (`renderPreview`)

For instructors and authors, `renderPreview` renders an item outside any attempt: the item as an attempt at it
begins, with each interaction's correct response and all of its feedback. QTI has no preview mode, so this is an
extension. There is no state and nothing can be submitted, so mount it read-only:

```typescript
const template = await renderPreview(itemXml, processing, { compact: false });
const item = mountItem(container, template, { interactionState: 'readonly' });
```

- Every `qti-response-declaration` with a correct response gets a `qti-correct-response`, with no verdict.
- Every feedback element is shown, whatever its condition, so feedback that never appears together can appear
  side by side. Modal feedback is shown as block feedback at the end of the item body, rather than as dialogs.
  With `compact: true`, feedback follows the item's initial outcomes, as when an attempt begins.
- An **adaptive** item is always previewed compact: its feedback belongs to the stages of an attempt.
- A `qti-printed-variable` naming an outcome prints as a placeholder (`[SCORE]`), since no response has been
  processed. Template variables take one generated set of values, and choices keep their authored order.

The preview reveals correct responses and all feedback, so it must never reach a learner.

### Template markup added by cutie-core

These appear only in the sanitized template sent to the client. Core removes any authored copy before adding
its own, so the client only ever sees what core computed:

| Markup | Where | When |
|---|---|---|
| `data-cutie-evaluation="correct\|incorrect\|partial"` | `qti-item-body` | terminal under `showEvaluation` `'correctness'` or above; a fresh try |
| `data-cutie-retry-message` | `qti-item-body` | a fresh try: the `retryMessage`, `{n}` replaced |
| `qti-correct-response` | `qti-response-declaration` | terminal under `showEvaluation: 'correctResponse'`; every `renderPreview` |
| `data-cutie-preview="true"` | `qti-item-body` | every `renderPreview` |

### Response changes (`onResponseChange`)

`mountItem` accepts an `onResponseChange` callback, called with the current responses, before validation, on
every learner edit (including each keystroke), and never when values are restored or re-rendered. It shows no
validation messages. For a numeric response, text that isn't a number yet reads as NULL. Hosts that want debouncing do it themselves.

### Interaction state (`interactionState`)

What the learner can do with the interactions is one of three states, set with `setInteractionState`, or from the
start with the `interactionState` option of `mountItem` (default `'enabled'`). `update()` keeps the current state.

| State | When | Shown as |
|---|---|---|
| `'enabled'` | the learner is responding | the controls |
| `'disabled'` | for now, as while a submission is pending | the controls, disabled |
| `'readonly'` | the response is final and no longer takes submissions: a finished attempt, an instructor grading it, or a preview | the controls, disabled; an extended text interaction shows its response as content in place of its input |

A submission that ends the attempt goes `'enabled'` → `'disabled'` while it is pending → `update()` with the new
template → `'readonly'`. A response awaiting manual scoring (`pendingManualScoring`) still takes submissions, so it
stays `'enabled'`. With no response, a read-only extended text interaction notes that there is none, or, in a
preview (`data-cutie-preview`), where students will write it.

## Shared Stimulus

A shared stimulus (`qti-assessment-stimulus`) is content kept outside the items that reference it with
`qti-assessment-stimulus-ref`, such as a passage several items ask about. A stimulus declares no variables and has
no processing, so it renders the same for every learner. Where it is shown depends on the item:

- **Docked**: the item body places it, with an element whose `data-stimulus-idref` names the reference. Core
  copies the body of the stimulus into that element, and it renders with the item.
- **Not docked**: QTI leaves placement to the delivery system. The host renders it with `renderStimulus` and
  `mountStimulus`, wherever it likes, possibly once above several items.

```typescript
import { listItemDependencies, renderStimulus } from '@openstax/cutie-core';
import { mountStimulus } from '@openstax/cutie-client';

// Everything external the item references, for the host to resolve
const { assets, stimuli } = listItemDependencies(itemXml);
// stimuli: [{ identifier: 'Stimulus1', href: 'passages/night.xml', title: 'Night', docked: false }]

// Docked stimuli: resolved in batch, returning each stimulus's XML in order
const processing = { resolveAssets, resolveStimuli: async (refs) => refs.map((ref) => loadXml(ref.href)) };
const { state, template } = await beginAttempt(itemXml, processing);

// Stimuli that are not docked: the host places them
const stimulus = await renderStimulus(stimulusXml, { resolveAssets });
mountStimulus(container, stimulus);
```

- Rendering an item that docks a stimulus requires `resolveStimuli`. It throws without one, when the resolver
  returns nothing for a stimulus, or when a dock names a stimulus the item doesn't reference: the item can't be
  shown as authored. Only docked stimuli are passed to the resolver, and only docks a template shows.
- Asset URLs are passed to `resolveAssets` as authored, so a relative URL is relative to the document it appears
  in. Each request names that document: `{ url, base? }`, where `base` is the href the rendered document
  references it by (a docked stimulus's `href`), and is missing for the rendered document's own assets. An item's
  assets and those of the stimuli it docks are resolved in one batch.
- For `renderStimulus`, the stimulus is the rendered document, so its assets arrive with no `base`: the resolver
  passed to it must resolve relative to the stimulus. A missing `base` means the rendered document, not the item.
- `listItemDependencies` and `listStimulusDependencies` each list only their own document's references, relative
  to it. To inventory an item's assets with its stimuli's, pair each stimulus asset with the stimulus's `href` as
  its `base`:

  ```typescript
  const { assets, stimuli } = listItemDependencies(itemXml);
  const inventory = [
    ...assets.map((url) => ({ url })),
    ...(await Promise.all(stimuli.map(async (ref) =>
      listStimulusDependencies(await loadXml(ref.href)).assets.map((url) => ({ url, base: ref.href }))
    ))).flat(),
  ];
  ```
- HTML `id`s pass through unchanged. QTI expects authoring systems to keep them unique across an item and its
  stimuli.
- Known gaps: the stimulus's `qti-stylesheet` is not applied (no stylesheets are), and its `qti-catalog-info` is
  not supported (no catalogs are).
