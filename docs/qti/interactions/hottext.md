<!-- spell-checker: ignore hottext -->
# qti-hottext-interaction

- spec: https://www.imsglobal.org/spec/qti/v3p0/impl
- vocab: https://www.imsglobal.org/spec/qti/v3p0/vocab#hot-text-interaction
- conf: https://www.imsglobal.org/spec/qti/v3p0/conf
- cert levels: see [Cert levels](../README.md#cert-levels)

Note: hottext is entirely **advanced** cert (Q11 is Level 2).

## hottext interaction attributes

| attribute | cert | cutie | notes |
|---|---|---|---|
| response-identifier | advanced | :white_check_mark: | the response's cardinality decides single or multiple selection |
| max-choices | advanced | :white_check_mark: | client + server validation; 1 when unset, 0 = no limit |
| min-choices | advanced | :white_check_mark: | client + server validation |

## hottext attributes (qti-hottext)

| attribute | cert | cutie | notes |
|---|---|---|---|
| identifier | advanced | :white_check_mark: | |
| template-identifier | elective | :white_check_mark: | processed in processTemplateConditionals |
| show-hide | elective | :white_check_mark: | processed in processTemplateConditionals |

## vocabulary classes

### input control — advanced cert

| class | cutie | notes |
|---|---|---|
| qti-input-control-hidden | :white_check_mark: | no-op; choices never show an input control |

### unselected choices — unspecified

| class | cutie | notes |
|---|---|---|
| qti-unselected-hidden | :x: | |

### data attributes — advanced cert

| attribute | cutie | notes |
|---|---|---|
| data-max-selections-message | :yellow_circle: | announced to screen readers when a selection is refused, but not shown |
| data-min-selections-message | :white_check_mark: | |
