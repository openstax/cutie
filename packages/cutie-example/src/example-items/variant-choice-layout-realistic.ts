/* spell-checker: ignore lysosome */
// Variant test: stacking with realistic content, options from one word to two or three lines,
// for the responsive column count, the row alignment and the "Correct answer" placement,
// with an authored explanation in some options, shown once the response is submitted

export const name = "Choice Layout - Realistic Content";

export const item = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
xsi:schemaLocation="http://www.imsglobal.org/xsd/imsqtiasi_v3p0
https://purl.imsglobal.org/spec/qti/v3p0/schema/xsd/imsqti_asiv3p0p1_v1p0.xsd"
identifier="variant-choice-layout-realistic" title="Choice Layout - Realistic Content"
adaptive="false" time-dependent="false" xml:lang="en">

  <qti-response-declaration identifier="R1" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>C</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-response-declaration identifier="R2" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>C</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-response-declaration identifier="R3" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>C</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-response-declaration identifier="R4" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>C</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-response-declaration identifier="R5" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>C</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-response-declaration identifier="R6" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>C</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-outcome-declaration identifier="FEEDBACK" cardinality="multiple" base-type="identifier"/>

  <qti-item-body>
    <h3>Vertical + stacking-2, 6 options of mixed length (down then across)</h3>
    <qti-choice-interaction response-identifier="R1" max-choices="1" class="qti-orientation-vertical qti-choices-stacking-2 qti-labels-lower-alpha qti-labels-suffix-parenthesis">
      <qti-prompt>Which organelle packages proteins for secretion?</qti-prompt>
      <qti-simple-choice identifier="A">Mitochondrion</qti-simple-choice>
      <qti-simple-choice identifier="B">The rough endoplasmic reticulum
        <qti-feedback-block outcome-identifier="FEEDBACK" identifier="EXPLAIN" show-hide="show"><p>The rough ER folds proteins and passes them on; it doesn't package them.</p></qti-feedback-block>
      </qti-simple-choice>
      <qti-simple-choice identifier="C">The Golgi apparatus, which modifies, sorts and packages proteins and lipids for secretion or for delivery to other organelles
        <qti-feedback-block outcome-identifier="FEEDBACK" identifier="EXPLAIN" show-hide="show"><p>The Golgi apparatus receives proteins from the ER and ships them in vesicles.</p></qti-feedback-block>
      </qti-simple-choice>
      <qti-simple-choice identifier="D">Ribosome</qti-simple-choice>
      <qti-simple-choice identifier="E">A lysosome, the cell's recycling center</qti-simple-choice>
      <qti-simple-choice identifier="F">The nucleus, which holds the cell's DNA and directs its activity through gene expression</qti-simple-choice>
    </qti-choice-interaction>

    <h3>Vertical + stacking-3, 7 options of mixed length (down then across)</h3>
    <qti-choice-interaction response-identifier="R2" max-choices="1" class="qti-orientation-vertical qti-choices-stacking-3 qti-labels-upper-alpha qti-labels-suffix-period">
      <qti-prompt>Which organelle packages proteins for secretion?</qti-prompt>
      <qti-simple-choice identifier="A">Mitochondrion</qti-simple-choice>
      <qti-simple-choice identifier="B">The rough endoplasmic reticulum</qti-simple-choice>
      <qti-simple-choice identifier="C">The Golgi apparatus, which modifies, sorts and packages proteins and lipids for secretion or for delivery to other organelles</qti-simple-choice>
      <qti-simple-choice identifier="D">Ribosome
        <qti-feedback-block outcome-identifier="FEEDBACK" identifier="EXPLAIN" show-hide="show"><p>Ribosomes build proteins; they don't package them.</p></qti-feedback-block>
      </qti-simple-choice>
      <qti-simple-choice identifier="E">A lysosome, the cell's recycling center</qti-simple-choice>
      <qti-simple-choice identifier="F">The nucleus, which holds the cell's DNA and directs its activity through gene expression</qti-simple-choice>
      <qti-simple-choice identifier="G">Vacuole</qti-simple-choice>
    </qti-choice-interaction>

    <h3>Horizontal + stacking-2, 5 options of mixed length (across then down)</h3>
    <qti-choice-interaction response-identifier="R3" max-choices="1" class="qti-orientation-horizontal qti-choices-stacking-2 qti-labels-decimal qti-labels-suffix-period">
      <qti-prompt>Which organelle packages proteins for secretion?</qti-prompt>
      <qti-simple-choice identifier="A">Mitochondrion</qti-simple-choice>
      <qti-simple-choice identifier="B">The rough endoplasmic reticulum</qti-simple-choice>
      <qti-simple-choice identifier="C">The Golgi apparatus, which modifies, sorts and packages proteins and lipids for secretion or for delivery to other organelles</qti-simple-choice>
      <qti-simple-choice identifier="D">Ribosome</qti-simple-choice>
      <qti-simple-choice identifier="E">A lysosome, the cell's recycling center</qti-simple-choice>
    </qti-choice-interaction>

    <h3>Horizontal + stacking-3, 6 options of mixed length (across then down)</h3>
    <qti-choice-interaction response-identifier="R4" max-choices="1" class="qti-orientation-horizontal qti-choices-stacking-3 qti-labels-decimal qti-labels-suffix-period">
      <qti-prompt>Which organelle packages proteins for secretion?</qti-prompt>
      <qti-simple-choice identifier="A">Mitochondrion</qti-simple-choice>
      <qti-simple-choice identifier="B">The rough endoplasmic reticulum</qti-simple-choice>
      <qti-simple-choice identifier="C">The Golgi apparatus, which modifies, sorts and packages proteins and lipids for secretion or for delivery to other organelles</qti-simple-choice>
      <qti-simple-choice identifier="D">Ribosome</qti-simple-choice>
      <qti-simple-choice identifier="E">A lysosome, the cell's recycling center</qti-simple-choice>
      <qti-simple-choice identifier="F">The nucleus, which holds the cell's DNA and directs its activity through gene expression</qti-simple-choice>
    </qti-choice-interaction>

    <h3>Hidden input + vertical stacking-2, 6 options of mixed length</h3>
    <qti-choice-interaction response-identifier="R5" max-choices="1" class="qti-input-control-hidden qti-orientation-vertical qti-choices-stacking-2 qti-labels-lower-alpha">
      <qti-prompt>Which organelle packages proteins for secretion?</qti-prompt>
      <qti-simple-choice identifier="A">Mitochondrion</qti-simple-choice>
      <qti-simple-choice identifier="B">The rough endoplasmic reticulum</qti-simple-choice>
      <qti-simple-choice identifier="C">The Golgi apparatus, which modifies, sorts and packages proteins and lipids for secretion or for delivery to other organelles</qti-simple-choice>
      <qti-simple-choice identifier="D">Ribosome</qti-simple-choice>
      <qti-simple-choice identifier="E">A lysosome, the cell's recycling center</qti-simple-choice>
      <qti-simple-choice identifier="F">The nucleus, which holds the cell's DNA and directs its activity through gene expression</qti-simple-choice>
    </qti-choice-interaction>

    <h3>Hidden input + horizontal stacking-3, 6 options of mixed length</h3>
    <qti-choice-interaction response-identifier="R6" max-choices="1" class="qti-input-control-hidden qti-orientation-horizontal qti-choices-stacking-3 qti-labels-upper-alpha">
      <qti-prompt>Which organelle packages proteins for secretion?</qti-prompt>
      <qti-simple-choice identifier="A">Mitochondrion</qti-simple-choice>
      <qti-simple-choice identifier="B">The rough endoplasmic reticulum</qti-simple-choice>
      <qti-simple-choice identifier="C">The Golgi apparatus, which modifies, sorts and packages proteins and lipids for secretion or for delivery to other organelles</qti-simple-choice>
      <qti-simple-choice identifier="D">Ribosome</qti-simple-choice>
      <qti-simple-choice identifier="E">A lysosome, the cell's recycling center</qti-simple-choice>
      <qti-simple-choice identifier="F">The nucleus, which holds the cell's DNA and directs its activity through gene expression</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-and>
          <qti-match><qti-variable identifier="R1"/><qti-correct identifier="R1"/></qti-match>
          <qti-match><qti-variable identifier="R2"/><qti-correct identifier="R2"/></qti-match>
          <qti-match><qti-variable identifier="R3"/><qti-correct identifier="R3"/></qti-match>
          <qti-match><qti-variable identifier="R4"/><qti-correct identifier="R4"/></qti-match>
          <qti-match><qti-variable identifier="R5"/><qti-correct identifier="R5"/></qti-match>
          <qti-match><qti-variable identifier="R6"/><qti-correct identifier="R6"/></qti-match>
        </qti-and>
        <qti-set-outcome-value identifier="SCORE"><qti-base-value base-type="float">1</qti-base-value></qti-set-outcome-value>
      </qti-response-if>
      <qti-response-else>
        <qti-set-outcome-value identifier="SCORE"><qti-base-value base-type="float">0</qti-base-value></qti-set-outcome-value>
      </qti-response-else>
    </qti-response-condition>
    <qti-set-outcome-value identifier="FEEDBACK">
      <qti-multiple><qti-base-value base-type="identifier">EXPLAIN</qti-base-value></qti-multiple>
    </qti-set-outcome-value>
  </qti-response-processing>
</qti-assessment-item>`;

export const interactionTypes: string[] = ['choice'];
