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

**Current state:**
- `interactionState` is the only way a host tells the client what the learner can do.
- `'disabled'` is documented as the in-flight state ("nothing for now, as while a submission is
  pending"). The example app sets it while a (mocked) submission runs.
- Previews mount `'readonly'`.
- `'disabled'` now leaves nothing focusable for every interaction.
- `'readonly'` keeps controls focusable, with `aria-disabled` and edits refused, so a finished
  attempt or preview can be reviewed from the keyboard.

**Open questions:**
- Some callers expect a disabled interaction to be really disabled, with nothing focusable (a
  preview list of exercises, for example). That need doesn't have to share a state with an
  in-flight submission. In flight, keeping focus in place and saying why the controls stopped
  responding ("Submitting…") matters more.
- One option discussed is a separate state for in-flight submissions. In it, controls would stay
  focusable with `aria-disabled`, the same convention `'readonly'` uses, and `'disabled'` would
  mean "not interactive". That would change the public `InteractionState` API and the example
  app. Nothing has been decided.
- Whatever convention is chosen should apply to every interaction alike. The tabular match
  interaction already uses `aria-disabled` with a reason for cells the association rules exclude,
  while the interaction is enabled.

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

## Tables don't declare cutie-content containers

**Issue:** tables and table cells hold content in a space of their own size, but they don't
declare the `cutie-content` query container (`CONTENT_CONTAINER` in `styles/breakpoints.ts`).
Components that size themselves with container queries (stacked choices, gap-match banks, tab
containers) measure the nearest item or layout column instead of the cell.

**Impact:** in a narrow cell inside a wide item, a component can pick a wider layout than the
cell holds, and the table stretches to fit it.

**Possible direction:** find a way for tables to declare `cutie-content`, since they are content
containers with a specific size. Naive inline-size containment on an auto-width cell collapses
it, because containment ignores the content's width. It likely needs fixed table layout, an
intrinsic size, or a container on an inner wrapper that the table sizes.

## Filled gaps change appearance once answers are shown

**Issue:** while answering, a filled gap has a chosen option box's look (4px primary border, bold
text). Once answers are shown, it becomes the 1px grey combined inline box (value | mark), like a
text entry or a drop-down. That breaks the rule that the learner's selection keeps its in-progress
look.

**Impact:** a sighted learner sees their gap answers change style on submit. It's visual only:
names and values are unchanged.

**Possible direction:** style a filled gap like an inline control while answering. Owner: "the
actual fix here would be to remove the 'blue/selected' outline from the in progress state, because
its not really a selection, its more like an inline control than a choice. inline controls have a
blue focus ring but not a bold selected outline. if we styled gaps like inline controls, the
alignment is restored." It fits with the gap-match and inline-choice combobox follow-up
(plans/gap-match-combobox.md).
