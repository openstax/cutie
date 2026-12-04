<!-- spell-checker: ignore parenthesis BPIG -->
# qti-choice-interaction

- spec: https://www.imsglobal.org/spec/qti/v3p0/impl#h.j9nu1oa1tu3b
- vocab: https://www.imsglobal.org/spec/qti/v3p0/vocab#choice-interaction
- conf: https://www.imsglobal.org/spec/qti/v3p0/conf

## choice interaction attributes

| attribute | cert | cutie | notes |
|---|---|---|---|
| response-identifier | basic | :white_check_mark: | |
| max-choices | basic | :white_check_mark: | 1=radio, 0/unset=unlimited checkboxes |
| min-choices | advanced | :white_check_mark: | |
| shuffle | none | :white_check_mark: | server-side in cutie-core |
| orientation | advanced (via vocab) | :white_check_mark: | `orientation` attr handled; vocab classes are advanced |

## simple choice attributes

| attribute | cert | cutie | notes |
|---|---|---|---|
| identifier | basic | :white_check_mark: | |
| fixed | none | :white_check_mark: | respected during shuffle |
| show-hide | none | :white_check_mark: | processed in processTemplateConditionals |
| template-identifier | none | :white_check_mark: | processed in processTemplateConditionals |

## vocabulary classes

### labels — basic cert

| class | cutie | notes |
|---|---|---|
| qti-labels-none | :white_check_mark: | no-op; default has no labels |
| qti-labels-decimal | :white_check_mark: | CSS counter with `decimal` style |
| qti-labels-lower-alpha | :white_check_mark: | CSS counter with `lower-alpha` style |
| qti-labels-upper-alpha | :white_check_mark: | CSS counter with `upper-alpha` style |

### label suffixes — basic cert

| class | cutie | notes |
|---|---|---|
| qti-labels-suffix-none | :white_check_mark: | no-op; default has no suffix |
| qti-labels-suffix-period | :white_check_mark: | appends `.` via CSS `content` |
| qti-labels-suffix-parenthesis | :white_check_mark: | appends `)` via CSS `content` |

### orientation — advanced cert

| class | cutie | notes |
|---|---|---|
| qti-orientation-horizontal | :white_check_mark: | both `orientation` attr and vocab class handled on container |
| qti-orientation-vertical | :white_check_mark: | default layout is a vertical list; with stacking, gives "reverse N" order. The `orientation="vertical"` attribute is read the same way |

### layout — advanced cert

| class | cutie | notes |
|---|---|---|
| qti-choices-stacking-{1-5} | :white_check_mark: | Up to N columns, fewer (down to 1) where they don't fit, each at least 12em: a grid in "Z" order, or filled down each column, "reverse N", with `qti-orientation-vertical`. Without an orientation class, stacking is horizontal (§1.2.1.5: "In the absence of an orientation class (horizontal or vertical), stacking is implicitly horizontal"). The client writes one stylesheet per shape (order, N capped at the option count, and for reverse N the option count) with a container query per column count it uses; a column-major step that adds no used column is skipped. The column steps query the content's space (`cutie-content`: the item or its layout column), so in a table cell they follow that space, not the cell's (see docs/outstanding-client-issues.md). The order is the vocabulary's one rule (§1.2.1.6); the column count is a presentation choice (BPIG §3.2.1, WCAG 1.4.10 Reflow). DOM, keyboard and reading order stay the choice order. |
| qti-input-control-hidden | :white_check_mark: | visually hidden input; stays in DOM for a11y |

### data attributes — advanced cert

| attribute | cutie | notes |
|---|---|---|
| data-max-selections-message | :white_check_mark: | probably not implemented correctly |
| data-min-selections-message | :white_check_mark: | probably not implemented correctly |

### writing mode — not in cert checklist

| class | cutie | notes |
|---|---|---|
| qti-writing-mode-vertical-rl | :x: | CJK vertical text |
| qti-writing-mode-vertical-lr | :x: | |

### uncertain

| class | cutie | notes |
|---|---|---|
| qti-labels-cjk-ideographic | :x: | in vocab but not in cert checklist |
