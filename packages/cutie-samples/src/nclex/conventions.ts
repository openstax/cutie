/* Shared NCLEX authoring guidance composed into the descriptions of NCLEX
 * samples, alongside the standard conventions. */

export const clinicalScenario = `\
Start with a short clinical scenario that gives the client's situation and the \
data the question depends on. Refer to the person receiving care as "the client".`;

export const clientRecord = `\
A client record holds the client's data when it has more than one part, such as \
notes, vital signs, and laboratory results. It is a \`div\` with class \
\`cutie-tab-container\` and an \`aria-label\` such as "Client record", which is \
shown as tabs. Each tab is a \`section\` that \
starts with an \`h3\` naming it, using NCLEX record names such as "Nurses' Notes", \
"Vital Signs", "Laboratory Results", "History and Physical", or "Medications". \
Present values that changed over time in a table with a column for each time point.`;

export const plusMinusScoring = `\
Score with the NCLEX +/- rule: each correct selection earns 1 point, each \
incorrect selection loses 1 point, and the score can't go below 0. Add a \
\`qti-mapping\` to the response declaration with \`mapped-value="1"\` for each \
correct option, \`default-value="-1"\` so any other selection costs a point, \
\`lower-bound="0"\`, and \`upper-bound\` set to the number of correct options.`;

export const zeroOneMappedScoring = `\
Score with the NCLEX 0/1 rule: each correct selection earns 1 point and \
incorrect selections earn nothing. Add a \`qti-mapping\` to the response \
declaration with \`mapped-value="1"\` for each correct value, \`default-value="0"\`, \
and \`lower-bound="0"\`.`;

export const zeroOneDropDownScoring = `\
Score with the NCLEX 0/1 rule: each drop-down answered correctly earns 1 point. \
For each drop-down, a \`qti-response-condition\` sets an intermediate \
\`<responseId>_SCORE\` outcome (declared as a float with default 0) to 1 when \
the response matches its \`qti-correct\` and 0 otherwise. Then set \`SCORE\` to \
the \`qti-sum\` of those outcomes.`;

export const sumMapResponses = `\
Set \`SCORE\` to a \`qti-sum\` of \`qti-map-response\` for each response, even \
when there is only one.`;

export const cappedSumMapResponses = `\
${sumMapResponses} Wrap the \`qti-sum\` in a \`qti-min\` with the \`MAXSCORE\` \
value: \`<qti-min><qti-base-value base-type="float">MAXSCORE value</qti-base-value><qti-sum>…</qti-sum></qti-min>\`. \
\`MAXSCORE\` only declares the maximum and never limits \`SCORE\`, so the \
\`qti-min\` makes the cap explicit.`;

export const rationaleDyad = `\
This is the dyad form: one cause and one effect, worth 1 point, and both must \
be correct for credit.`;

export const rationaleTriad = `\
This is the triad form: one cause and two effects, worth 2 points. There is no \
credit unless the cause is correct; with the correct cause, each correct effect \
earns 1 point.`;

export const rationaleWordBanks = `\
Put the cause and effect options in two word banks. Set \
\`match-group\` on each cause option to the cause gap's identifier, and on each \
effect option to the effect gaps' identifiers, separated by spaces, such as \
\`match-group="G2 G3"\`, so each blank only accepts options from its own bank. \
Leave \`match-group\` off the gaps. Title each bank with an \`h3\` placed after \
the options and before the sentence, tied by \`data-for-gap\` to a gap its \
options fill, such as \`<h3 data-for-gap="G1">Risk</h3>\`. Name what the blanks \
hold, not the answer.`;

export const rationaleTriadScoring = `\
Score the triad as a sum of mapped responses with a score offset. Give each \
response declaration a \`qti-mapping\` with \`default-value="0"\`, mapping the \
cause's correct option to 2 and each effect's correct option to 1. Set \`SCORE\` \
to a \`qti-sum\` of the offset \`<qti-base-value base-type="float">-2</qti-base-value>\` \
and a \`qti-map-response\` for each response, in the order they appear, wrapped \
in a \`qti-max\` with 0 so the score can't go below 0: \
\`<qti-max><qti-base-value base-type="float">0</qti-base-value><qti-sum>…</qti-sum></qti-max>\`. \
A wrong cause leaves at most 1 + 1 - 2 = 0 points, and the correct cause leaves \
1 point for each correct effect. Set the \`MAXSCORE\` default to 2.`;

export const maxScore = `\
Set the \`MAXSCORE\` default to the most the item can award: one point for \
each correct option, blank, or pair.`;

export const matrixTable = `\
Use a \`qti-match-interaction\` with \`class="qti-match-tabular"\`, shown as a \
table with a row for each choice of the first \`qti-simple-match-set\`, a column \
for each choice of the second, and a radio button or checkbox in each cell. The \
response is a \`multiple\` cardinality \`directedPair\` of "row column" \
identifiers. Set \`data-first-column-header\` to the header of the row labels, \
such as "Assessment finding". The \`qti-prompt\` starts with "For each" and asks \
the question for every row, so the rows are named on their own.`;
