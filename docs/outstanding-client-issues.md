# Outstanding client issues

Known problems in `@openstax/cutie-client` that haven't been fixed yet.

## Match interaction defaults max-associations to no limit

**Issue:** `qti-match-interaction` without a `max-associations` attribute is rendered with no
limit on the number of associations. The QTI v3 default is 1: the information model says
"Default = "1"", and the ASI XSD declares `max-associations` with `default="1"`. Only an explicit
`max-associations="0"` means no limit.

**Impact:** an item that leaves out `max-associations` accepts more associations in cutie than
in a conformant delivery system. Items written against cutie may depend on the wrong default and
break elsewhere.

**Possible direction:** default `max-associations` to 1 in `matchInteractionHandler.ts`, and fall
back to that default for a value that isn't a number (it currently gives `NaN`). Before changing
it, check the existing samples and example items for match interactions without the attribute and
add an explicit value where they rely on no limit.

## Interactions natively disable their controls while a submission is pending

**Issue:** in the `'disabled'` interaction state (a submission is in flight), interactions set
the native `disabled` attribute on their controls. A focused control that becomes disabled loses
focus, which moves to the page body, so a keyboard or screen reader user loses their place in
the item while the request is pending.

**Impact:** after every submission, keyboard and screen reader users have to find their way back
to where they were. Assistive technology also gets no message about why the controls stopped
responding.

**Possible direction:** in the `'disabled'` state only, use `aria-disabled="true"` with the
controls kept focusable, refuse edits in the event handlers, and describe the state (for
example, "Submitting…") to assistive technology. The `'readonly'` state (a submitted response,
review, or preview) should keep native `disabled`, so the controls stay out of the tab order.
This applies to every interaction, so it should be one convention rather than a change to a
single interaction. The tabular match interaction already uses `aria-disabled` with a reason for
cells the association rules exclude, while the interaction is enabled.

## Generated names and ids aren't unique across mounted items

**Issue:** handlers build radio group names and element ids from the response identifier and
choice identifiers alone, such as `choice-${responseIdentifier}` for a single-choice
interaction's radios and `cutie-choice-${responseIdentifier}-${choiceId}` for each choice's input and the text that names it (`choiceInteraction.ts`), `match-${responseIdentifier}-${sourceId}` for a
tabular match row (`tabularPresentation.ts`), and ids like `cutie-match-label-…` and
`evaluation-…` referenced by `aria-labelledby` and `aria-describedby`. Nearly every item uses
`RESPONSE`, so two items mounted in the same document produce the same names and ids.

**Impact:** radios with the same name and form owner are one native radio group, so choosing an
option in one item unchecks the other item's option without its handler knowing; the displayed
and collected responses disagree. Duplicate ids make assistive technology announce another
item's labels and descriptions. The client currently works only with one item per document.

**Possible direction:** give each mount a unique prefix, created by `mountItem` and carried on
`TransformContext`, and build every generated name and id from it, rather than fixing one
interaction at a time. Add a spec that mounts two items with the same identifiers side by side.
