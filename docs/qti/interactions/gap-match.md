<!-- spell-checker: ignore patternmask -->
# qti-gap-match-interaction

- spec: https://www.imsglobal.org/spec/qti/v3p0/impl#h.7sroqk3xl8e1
- vocab: https://www.imsglobal.org/spec/qti/v3p0/vocab#gap-match-interaction
- conf: https://www.imsglobal.org/spec/qti/v3p0/conf

Note: gap-match is entirely **advanced** cert (Q6 is Level 2).

Note: when a finished attempt shows the correct response, a gap that holds no correct or accepted choice shows the choice cutie-core picks for it (`data-cutie-key-answer`): its own correct choice if still free, else a free choice the mapping accepts there, else its own correct choice though it is used. The picks are greedy, gap by gap, so an unusual key can still repeat a used choice where another assignment would not.

Note: QTI 3 types `match-group` as an IdentifierList and describes it only as "a list of the identifiers for the objects that can be matched with" the element. It doesn't say how the two sides combine, no 1EdTech QTI 3 example or conformance test uses it, and certification doesn't check it, so cutie's reading is a best guess: a choice's `match-group` lists the gaps it may fill, a gap's lists the choices it accepts, and a pairing needs each side that has a `match-group` to name the other (a side without one adds no restriction). qti-match-interaction reads it the same way.

## gap-match interaction attributes

| attribute | cert | cutie | notes |
|---|---|---|---|
| response-identifier | advanced | :white_check_mark: | |
| shuffle | advanced | :white_check_mark: | server-side in cutie-core |
| min-associations | advanced | :white_check_mark: | client + server validation |
| max-associations | advanced | :white_check_mark: | client + server validation |

## gap-text attributes (qti-gap-text)

| attribute | cert | cutie | notes |
|---|---|---|---|
| identifier | advanced | :white_check_mark: | |
| match-max | advanced | :white_check_mark: | 0 = unlimited reuse |
| match-group | not in checklist | :white_check_mark: | the gaps it may fill (see note) |
| match-min | not in checklist | :x: | |
| template-identifier | not in checklist | :white_check_mark: | processed in processTemplateConditionals |
| show-hide | not in checklist | :white_check_mark: | processed in processTemplateConditionals |

## gap-img attributes (qti-gap-img)

| attribute | cert | cutie | notes |
|---|---|---|---|
| identifier | advanced | :white_check_mark: | |
| match-max | advanced | :white_check_mark: | |
| match-group | not in checklist | :white_check_mark: | the gaps it may fill (see note) |
| match-min | not in checklist | :x: | |
| object-label | not in checklist | :x: | alt text for the image |
| top | not in checklist | :x: | CSS positioning |
| left | not in checklist | :x: | CSS positioning |
| template-identifier | not in checklist | :white_check_mark: | processed in processTemplateConditionals |
| show-hide | not in checklist | :white_check_mark: | processed in processTemplateConditionals |

## gap attributes (qti-gap)

| attribute | cert | cutie | notes |
|---|---|---|---|
| identifier | advanced | :white_check_mark: | |
| match-group | not in checklist | :white_check_mark: | the choices it accepts (see note) |
| required | not in checklist | :x: | |
| template-identifier | not in checklist | :white_check_mark: | processed in processTemplateConditionals |
| show-hide | not in checklist | :white_check_mark: | processed in processTemplateConditionals |

## vocabulary classes

### choices positioning — advanced cert

| class | cutie | notes |
|---|---|---|
| qti-choices-top | :x: | word bank above content |
| qti-choices-bottom | :x: | word bank below content |
| qti-choices-left | :x: | word bank left of content |
| qti-choices-right | :x: | word bank right of content |

### container sizing — advanced cert

| attribute | cutie | notes |
|---|---|---|
| data-choices-container-width | :x: | width of the choices container |

### input width — advanced cert

| class | cutie | notes |
|---|---|---|
| qti-input-width-{1,2,3,4,6,10,15,20,25,30,35,40,45,50,72} | :x: | gap element width |

### data attributes — advanced cert

| attribute | cutie | notes |
|---|---|---|
| data-max-selections-message | :x: | custom message when max-associations violated |
| data-min-selections-message | :x: | custom message when min-associations violated |

### data attributes — spec extensions

| attribute | cutie | notes |
|---|---|---|
| data-bank-label | :white_check_mark: | on a qti-gap: labels the word bank of choices that fill it. See [Word Bank Labels](../../../README.md#word-bank-labels-data-bank-label) |
