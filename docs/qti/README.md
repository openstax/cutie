<!-- spell-checker: ignore basetype fullwidth hottext FEEDBACKBASIC -->
# QTI 3.0 Delivery Certification — Non-Interaction Features

- spec: https://www.imsglobal.org/spec/qti/v3p0/impl
- conf: https://www.imsglobal.org/spec/qti/v3p0/conf

This document covers certification requirements **outside** of the individual
interaction types. Interaction-specific coverage is tracked in interaction docs.

## Cert levels

| cert | meaning |
|---|---|
| basic, advanced, elevated | required at that level, by the conformance spec or 1EdTech's delivery checklist |
| optional | an optional part of the QTI spec that the checklist doesn't test; see [Optional attributes](#optional-attributes) |
| elective | a feature the conformance spec doesn't require at any level |
| unspecified | in the shared vocabulary, but not on the checklist |

## Support

| cutie | meaning |
|---|---|
| :white_check_mark: | supported |
| :yellow_circle: | partly supported; the notes, or the interaction's doc, say what's missing |
| :x: | not supported |

An interaction is partly supported when something its certification level requires is missing.

## Interactions

| interaction | ID | cert | cutie | doc |
|---|---|---|---|---|
| choice | Q2 | basic | :white_check_mark: | [interactions/choice.md](interactions/choice.md) |
| extended text | Q5 | basic | :white_check_mark: | [interactions/extended-text.md](interactions/extended-text.md) |
| text entry | Q20 | basic | :white_check_mark: | [interactions/text-entry.md](interactions/text-entry.md) |
| gap match | Q6 | advanced | :yellow_circle: | [interactions/gap-match.md](interactions/gap-match.md) |
| graphic gap match | Q8 | advanced | :x: | |
| hotspot | Q10 | advanced | :x: | |
| hot text | Q11 | advanced | :yellow_circle: | [interactions/hottext.md](interactions/hottext.md) |
| inline choice | Q12 | advanced | :yellow_circle: | [interactions/inline-choice.md](interactions/inline-choice.md) |
| match | Q13 | advanced | :yellow_circle: | [interactions/match.md](interactions/match.md) |
| associate | Q1 | elective | :x: | |
| drawing | Q3 | elective | :x: | |
| end attempt | Q4 | elective | :x: | |
| graphic associate | Q7 | elective | :x: | |
| graphic order | Q9 | elective | :x: | |
| media | Q14 | elective | :x: | |
| order | Q15 | elective | :x: | |
| portable custom (PCI) | Q16 | elective | :x: | |
| position object | Q17 | elective | :x: | |
| select point | Q18 | elective | :x: | |
| slider | Q19 | elective | :x: | |
| upload | Q21 | elective | :x: | |
| custom (proprietary) | Q31 | elective | :x: | |
| custom (LTI) | Q32 | elective | :x: | |

Note: cutie is an **item-level** renderer and processor. Test-level delivery
features (test parts, sections, navigation, time limits) are out of scope.
Cutie's own delivery options (feedback withholding, evaluation, shuffle
override, multiple tries) stand in for some item session controls; see
[Delivery Extensions](../../README.md#delivery-extensions).

---

## Item features — basic cert

| feature | ID | cutie | notes |
|---|---|---|---|
| assessment item root | I0 | :white_check_mark: | `qti-assessment-item` attributes parsed |
| response declaration | I1 | :yellow_circle: | all base-types but `file`; see [Variables](#variables) for what isn't supported |
| outcome declaration | I2 | :yellow_circle: | default values (incl. record), multiple/single/ordered; lookup tables not supported |
| item body | I7 | :white_check_mark: | recursive transform of block + inline content |
| HTML5 subset | I8 | :white_check_mark: | passthrough handler preserves standard HTML |
| response processing — fixed templates | I9b | :white_check_mark: | `match_correct`, `map_response` |
| shared interaction vocabulary — subset | I19 | :white_check_mark: | see the interaction docs |
| reporting invalid item files | — | :x: | malformed XML, a wrong namespace, malformed identifiers, most missing required attributes, interactions where the spec forbids them (such as in a template block), contradictory attributes (such as `min-choices` above `max-choices`) and a standard response processing template without a declared `RESPONSE` (it scores 0 every time) are accepted without an error |
| alt text for graphics | A1 | :white_check_mark: | `alt` attributes pass through on `<img>` |

## Item features — advanced cert

| feature | ID | cutie | notes |
|---|---|---|---|
| response processing — full | I9a | :yellow_circle: | conditions, expressions, custom rules; some operators and rules are missing, see [Response processing](#response-processing) |
| composite items | I17 | :white_check_mark: | multiple interactions per item body |
| MathML v2/v3 | I18 | :yellow_circle: | pass-through + `math-variable` template substitution (`mi`→`mn`, `ci`→`cn`); not in gap match or inline choice choices |
| rubric block (HTML) | I11 | :white_check_mark: | server strips non-candidate views; candidate rubrics rendered |
| shared stimulus | I4 | :yellow_circle: | docked stimuli inlined server-side; others rendered by the host with `renderStimulus` + `mountStimulus`; stimulus stylesheets and catalogs not supported. See [Shared Stimulus](../../README.md#shared-stimulus) |
| shared interaction vocabulary — full | I19 | :yellow_circle: | gaps are listed in the interaction docs |
| shared CSS classes | I20 | :yellow_circle: | only layout rows and columns, and `qti-fullwidth`; see [Shared CSS classes](#shared-css-classes) |
| catalog resources | I14 | :x: | `qti-catalog-info` not implemented; also required for elevated accessibility |
| ARIA subset | A2a | :white_check_mark: | aria attributes pass through in HTML |
| captions (`<track>`) | A13b | :x: | video/audio elements pass through but no caption UI |
| glossary on-screen | A15 | :x: | requires catalog resource support |
| magnification | A30a | :yellow_circle: | UI supports browser zoom and font-size changes; doesn't provide controls |
| text appearance (color) | A42a | :x: | delivery system concern; no color-change UI |

## Item features — elective or optional

| feature | ID | cutie | notes |
|---|---|---|---|
| response processing — `map_response_point` | I9b | :yellow_circle: | required only with select point, which isn't supported; `%` coordinates are read as pixels |
| template declaration | I3 | :white_check_mark: | all cardinalities/base-types, default values, constraint retries (up to 100 iterations) |
| template processing | I5 | :yellow_circle: | conditions, expressions, randomization; same missing operators as [Response processing](#response-processing) |
| modal feedback | I10 | :white_check_mark: | native `<dialog>`, decorative icons |
| feedback block/inline | — | :white_check_mark: | show-hide visibility server-side |
| template block/inline | — | :white_check_mark: | show-hide visibility server-side |
| printed variable | — | :yellow_circle: | value only, without formatting; see [Printed variables](#printed-variables) |
| content language (`xml:lang`) | — | :x: | optional; not mapped to HTML `lang`, so assistive technology doesn't get it |
| stylesheet | I6 | :x: | `qti-stylesheet` element ignored |
| include (xi:include) | I12 | :x: | not implemented |
| companion materials | I13 | :x: | `qti-companion-materials-info` not implemented |
| context declarations | I15 | :x: | `qti-context-declaration` not implemented |
| item time limits | I16 | :x: | `qti-time-limits` not implemented |
| adaptive items | — | :white_check_mark: | `adaptive="true"` with multi-turn response processing |

---

## Elevated accessibility (separate cert track)

These require PNP (Personal Needs and Preferences) profile support,
which cutie does not currently implement.

| feature | ID | cutie | notes |
|---|---|---|---|
| ARIA subset | A2a | :white_check_mark: | aria attributes pass through in HTML |
| additional directions | A5 | :x: | requires PNP + catalog |
| braille | A10a | :x: | requires PNP |
| long description | A29 | :x: | requires catalog support |
| sign language | A36 | :x: | requires catalog + video |
| tactile | A41 | :x: | requires catalog + tactile tour |
| audio description | A9 | :x: | requires catalog + alt video track |
| captions (PNP toggle) | A13 | :x: | requires PNP |
| glossary (PNP) | A15 | :x: | requires PNP + catalog |
| transcript | A44 | :x: | requires catalog |
| additional testing time | A6 | :x: | delivery system + PNP |
| answer masking | A8 | :x: | delivery system + PNP |
| breaks | A11 | :x: | delivery system + PNP |
| magnification (zoom) | A30a | :yellow_circle: | UI supports zoom; PNP-driven controls are delivery system concern |
| screen reader | A40a | :x: | delivery system + PNP |
| text-to-speech | A40b | :x: | delivery system + PNP |
| text/background color | A42a | :x: | delivery system + PNP |

---

## Notes

### Optional attributes

The conformance spec (§3.1.1) says advanced systems "need to support the required and optional
elements and attributes for interactions", unless noted otherwise. 1EdTech's checklist and test
items don't exercise the attributes marked optional here, so they could be expected at advanced
level, but nothing tests them.

### Variables

- **Response defaults:** the client shows them, but response processing and template processing see
  NULL until the learner submits.
- **`duration`:** not maintained, so it reads as NULL.
- **`completionStatus`:** kept on the attempt state. It isn't a variable until response processing
  sets it.
- **`file`:** a value can't be submitted or kept in the attempt state.
- **Record responses:** a `qti-correct-response` of record cardinality is ignored. Only custom
  interactions and PCIs commonly use one.

### Response processing

1EdTech's certification items use only supported operators and rules. Not supported:

- **Operators:** `qti-custom-operator`, `qti-default`, `qti-duration-gte`, `qti-duration-lt`,
  `qti-equal-rounded`, `qti-inside`, `qti-math-operator` and `qti-stats-operator`. An item that uses
  one fails with an error.
- **Rules:** `qti-lookup-outcome-value` and `qti-response-processing-fragment`. They are skipped
  without an error.
- **`tolerance-mode` on `qti-equal`:** `absolute` and `relative` are compared exactly, without an
  error, so a near answer is marked wrong.
- **A `template` with inline rules:** core runs the template and ignores the rules; QTI 3 (§4.6.1)
  prefers the inline rules.
- **CC2 templates:** core runs `CC2_match_basic` as `match_correct` (`SCORE` 1 on a match, not
  `MAXSCORE`, and no `FEEDBACKBASIC`) and `CC2_map_response` as `map_response` (no `FEEDBACK`).

1EdTech's
[`Example04-feedbackBlock-templateBlock.xml`](https://github.com/1EdTech/qti-examples/blob/master/qtiv3-examples/packaging/items/Example04-feedbackBlock-templateBlock.xml)
needs `qti-math-operator`, `qti-equal-rounded` and the end attempt interaction.

### Printed variables

- `format`, `base`, `index`, `power-form`, `field`, `delimiter` and `mapping-indicator` are ignored.
- Multiple and ordered values print separated by commas, not the default `;`. Record values don't
  print usefully.
- Response variables print too, though the spec doesn't allow it.

### Shared CSS classes

Not supported outside interactions: text style (`qti-underline`, `qti-italic`), `qti-bordered`,
`qti-well`, horizontal and vertical alignment, layout offsets, padding, margin, display, width
(except `qti-fullwidth`) and height.
