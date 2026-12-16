<!-- spell-checker: ignore patternmask -->
# qti-inline-choice-interaction

- spec: https://www.imsglobal.org/spec/qti/v3p0/impl#h.8zaq47h31112
- vocab: https://www.imsglobal.org/spec/qti/v3p0/vocab#inline-choice-interaction
- conf: https://www.imsglobal.org/spec/qti/v3p0/conf
- cert levels: see [Cert levels](../README.md#cert-levels)

Note: inline-choice is entirely **advanced** cert (Q12 is Level 2).

## inline-choice interaction attributes

| attribute | cert | cutie | notes |
|---|---|---|---|
| response-identifier | advanced | :white_check_mark: | |
| required | advanced | :white_check_mark: | |
| shuffle | elective | :white_check_mark: | server-side in cutie-core |
| min-choices | advanced | :white_check_mark: | |
| data-min-selections-message | advanced | :white_check_mark: | tooltip on required indicator |

## inline choice attributes (qti-inline-choice)

| attribute | cert | cutie | notes |
|---|---|---|---|
| identifier | advanced | :white_check_mark: | |
| MathML or image content | advanced | :x: | the drop-down shows text only, so math and images are lost |
| fixed | elective | :white_check_mark: | respected during shuffle |
| show-hide | elective | :white_check_mark: | processed in processTemplateConditionals |
| template-identifier | elective | :white_check_mark: | processed in processTemplateConditionals |

## vocabulary classes

### input width — advanced cert

| class | cutie | notes |
|---|---|---|
| qti-input-width-{1,2,3,4,6,10,15,20,25,30,35,40,45,50,72} | :white_check_mark: | sets select width in ch units |

### data attributes — advanced cert

| attribute | cutie | notes |
|---|---|---|
| data-prompt | :white_check_mark: | custom placeholder text for the dropdown |

### writing mode — unspecified

| class | cutie | notes |
|---|---|---|
| qti-writing-orientation-vertical-rl | :x: | |
