<!-- spell-checker: ignore patternmask -->
# qti-gap-match-interaction

- spec: https://www.imsglobal.org/spec/qti/v3p0/impl#h.7sroqk3xl8e1
- vocab: https://www.imsglobal.org/spec/qti/v3p0/vocab#gap-match-interaction
- conf: https://www.imsglobal.org/spec/qti/v3p0/conf
- cert levels: see [Cert levels](../README.md#cert-levels)

Note: gap-match is entirely **advanced** cert (Q6 is Level 2).

Note: QTI 3 types `match-group` as an IdentifierList and describes it only as "a list of the identifiers for the objects that can be matched with" the element. It doesn't say how the two sides combine, no 1EdTech QTI 3 example or conformance test uses it, and certification doesn't check it, so cutie's reading is a best guess: a choice's `match-group` lists the gaps it may fill, a gap's lists the choices it accepts, and a pairing needs each side that has a `match-group` to name the other (a side without one adds no restriction). qti-match-interaction reads it the same way.

## gap-match interaction attributes

| attribute | cert | cutie | notes |
|---|---|---|---|
| response-identifier | advanced | :white_check_mark: | |
| shuffle | elective | :white_check_mark: | server-side in cutie-core |
| min-associations | advanced | :white_check_mark: | client + server validation |
| max-associations | advanced | :white_check_mark: | client + server validation; 1 when unset, 0 = no limit |

## gap-text attributes (qti-gap-text)

| attribute | cert | cutie | notes |
|---|---|---|---|
| identifier | advanced | :white_check_mark: | |
| MathML or image content | advanced | :x: | choices show text only, so math and images are lost |
| match-max | advanced | :white_check_mark: | 0 = unlimited reuse |
| match-group | optional | :white_check_mark: | client + server validation; the gaps it may fill (see note) |
| match-min | optional | :x: | no hint, and not checked on submission |
| template-identifier | elective | :white_check_mark: | processed in processTemplateConditionals |
| show-hide | elective | :white_check_mark: | processed in processTemplateConditionals |

## gap-img attributes (qti-gap-img)

| attribute | cert | cutie | notes |
|---|---|---|---|
| identifier | advanced | :white_check_mark: | |
| child `<img>` | advanced | :x: | the image doesn't show: the client reads `src` and `alt` from `qti-gap-img` itself |
| match-max | advanced | :white_check_mark: | |
| match-group | optional | :white_check_mark: | client + server validation; the gaps it may fill (see note) |
| match-min | optional | :x: | no hint, and not checked on submission |
| object-label | optional | :x: | label for the image |
| top | optional | :x: | CSS positioning |
| left | optional | :x: | CSS positioning |
| template-identifier | elective | :white_check_mark: | processed in processTemplateConditionals |
| show-hide | elective | :white_check_mark: | processed in processTemplateConditionals |

## gap attributes (qti-gap)

| attribute | cert | cutie | notes |
|---|---|---|---|
| identifier | advanced | :white_check_mark: | |
| match-group | optional | :white_check_mark: | client + server validation; the choices it accepts (see note) |
| required | optional | :x: | |
| template-identifier | elective | :white_check_mark: | processed in processTemplateConditionals |
| show-hide | elective | :white_check_mark: | processed in processTemplateConditionals |

## vocabulary classes

### choices positioning — advanced cert

| class | cutie | notes |
|---|---|---|
| qti-choices-top | :white_check_mark: | word bank above content |
| qti-choices-bottom | :white_check_mark: | word bank below content |
| qti-choices-left | :white_check_mark: | word bank left of content |
| qti-choices-right | :white_check_mark: | word bank right of content |

### container sizing — advanced cert

| attribute | cutie | notes |
|---|---|---|
| data-choices-container-width | :white_check_mark: | sets the word bank's width in pixels |

### input width — advanced cert

| class | cutie | notes |
|---|---|---|
| qti-input-width-{1,2,3,4,6,10,15,20,25,30,35,40,45,50,72} | :x: | gap element width |

### data attributes — advanced cert

| attribute | cutie | notes |
|---|---|---|
| data-max-selections-message | :x: | custom message when max-associations violated |
| data-min-selections-message | :x: | custom message when min-associations violated |

### gap placement — unspecified

| class | cutie | notes |
|---|---|---|
| qti-gap-placement | :x: | |

### data attributes — spec extensions

| attribute | cutie | notes |
|---|---|---|
| data-bank-label | :white_check_mark: | on a qti-gap: labels the word bank of choices that fill it. See [Word Bank Labels](../../../README.md#word-bank-labels-data-bank-label) |
