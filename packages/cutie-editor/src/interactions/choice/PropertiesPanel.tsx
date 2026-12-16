import { useId, useLayoutEffect, useRef } from 'react';
import type { Path } from 'slate';
import { PropertyField } from '../../components/properties/PropertyField.js';
import { ShuffleRadioGroup } from '../../components/properties/ShuffleRadioGroup.js';
import { PropertyCheckbox } from '../../components/properties/PropertyCheckbox.js';
import { PropertyError } from '../../components/properties/PropertyError.js';
import { ToggleableFormSection } from '../../components/properties/ToggleableFormSection.js';
import { MappingMetadataFields } from '../../components/properties/MappingMetadataFields.js';
import { MapEntryList } from '../../components/properties/MapEntryList.js';
import type { QtiChoiceInteraction, QtiSimpleChoice, ChoiceIdLabel, ElementAttributes, XmlNode } from '../../types.js';
import {
  getCorrectValues,
  setCorrectValues,
  hasCorrectResponse,
  removeCorrectResponse,
  addEmptyCorrectResponse,
  updateIdentifier,
} from '../../utils/responseDeclaration.js';
import {
  hasMapping,
  getMapping,
  removeMapping,
  addEmptyMapping,
  updateMapping,
  type MappingMetadata,
  type MapEntry,
} from '../../utils/mappingDeclaration.js';
import { minAboveMaxError } from '../../utils/countLimits.js';
import { choiceCardinality, withChoiceCardinality } from './cardinality.js';

const TOO_MANY_CORRECT_WARNING =
  'Max Choices is 1, so learners can pick only one answer. Uncheck all but one correct answer.';

interface ChoicePropertiesPanelProps {
  element: QtiChoiceInteraction;
  path: Path;
  onUpdate: (path: Path, attributes: ElementAttributes, responseDeclaration?: XmlNode) => void;
}

/**
 * Get choice identifiers from the element's children by reading from choice-id-label attributes
 */
function getChoiceIdentifiers(element: QtiChoiceInteraction): string[] {
  return element.children
    .filter((child): child is QtiSimpleChoice => 'type' in child && child.type === 'qti-simple-choice')
    .map(choice => {
      // Find the choice-id-label child and extract identifier from its attributes
      const idLabel = choice.children.find(
        (c): c is ChoiceIdLabel => 'type' in c && c.type === 'choice-id-label'
      );
      if (idLabel?.attributes?.identifier) {
        return idLabel.attributes.identifier;
      }
      // Fallback to parent attribute if no label found
      return choice.attributes.identifier;
    })
    .filter(Boolean);
}

/**
 * Properties panel for editing choice interaction attributes
 */
export function ChoicePropertiesPanel({
  element,
  path,
  onUpdate,
}: ChoicePropertiesPanelProps): React.JSX.Element {
  const attrs = element.attributes;

  const responseDecl = element.responseDeclaration;
  const correctValues = getCorrectValues(responseDecl);
  const hasCorrectAnswer = hasCorrectResponse(responseDecl);
  const choiceIdentifiers = getChoiceIdentifiers(element);
  // Correct values whose choice was renamed or deleted still get a control,
  // so the author can see and uncheck them
  const orphanedValues = correctValues.filter(v => !choiceIdentifiers.includes(v));
  const answerOptions = [
    ...choiceIdentifiers.map(identifier => ({ identifier, label: identifier })),
    ...orphanedValues.map(identifier => ({ identifier, label: `${identifier} (no matching choice)` })),
  ];
  // Duplicate correct values (only from imported XML) count toward cardinality
  // but share one control, so unchecking it clears every copy
  const isSingleCardinality = choiceCardinality(attrs['max-choices'], correctValues.length) === 'single';
  const tooManyCorrect = attrs['max-choices'] === '1' && !isSingleCardinality;
  const warningId = useId();
  const fieldsetRef = useRef<HTMLFieldSetElement>(null);
  const focusCheckedRadio = useRef(false);

  // Unchecking down to one answer swaps the checkboxes for radios, which
  // unmounts the focused checkbox; move focus to the checked radio instead
  useLayoutEffect(() => {
    if (!focusCheckedRadio.current || !isSingleCardinality) return;
    focusCheckedRadio.current = false;
    const fieldset = fieldsetRef.current;
    if (!fieldset) return;
    const target = fieldset.querySelector<HTMLInputElement>('input[type="radio"]:checked')
      ?? fieldset.querySelector<HTMLInputElement>('input[type="radio"]')
      ?? fieldset;
    target.focus();
  }, [isSingleCardinality]);

  const minChoicesError = minAboveMaxError({
    min: attrs['min-choices'],
    max: attrs['max-choices'],
    maxDefault: 1,
    minLabel: 'Min Choices',
    maxLabel: 'Max Choices',
  });

  /** Save, with the cardinality the attributes and correct values need */
  const save = (newAttrs: typeof attrs, decl: XmlNode) =>
    onUpdate(path, newAttrs, withChoiceCardinality(decl, newAttrs['max-choices']));

  const handleAttributeChange = (key: string, value: string) => {
    const newAttrs = { ...attrs };
    if (value === '') {
      // Remove attribute if empty (except for required fields)
      if (key !== 'response-identifier' && key !== 'max-choices') {
        delete newAttrs[key];
      }
    } else {
      newAttrs[key] = value;
    }

    // If response-identifier changed, update it in the response declaration too
    const updatedDecl = key === 'response-identifier'
      ? updateIdentifier(responseDecl, value)
      : responseDecl;

    save(newAttrs, updatedDecl);
  };

  const handleToggleCorrectAnswer = (enabled: boolean) => {
    if (enabled) {
      save(attrs, addEmptyCorrectResponse(responseDecl));
    } else {
      save(attrs, removeCorrectResponse(responseDecl));
    }
  };

  const handleCorrectValueToggle = (choiceId: string, isCorrect: boolean) => {
    let newValues = [...correctValues];
    if (isCorrect) {
      if (isSingleCardinality) {
        // Single cardinality: only one correct answer
        newValues = [choiceId];
      } else {
        // Multiple cardinality: add to list
        if (!newValues.includes(choiceId)) {
          newValues.push(choiceId);
        }
      }
    } else {
      // Remove from list
      newValues = newValues.filter(v => v !== choiceId);
    }

    if (!isSingleCardinality && choiceCardinality(attrs['max-choices'], newValues.length) === 'single') {
      focusCheckedRadio.current = true;
    }
    save(attrs, setCorrectValues(responseDecl, newValues));
  };

  // Mapping data
  const mappingEnabled = hasMapping(responseDecl);
  const mappingData = getMapping(responseDecl);
  const mappingEntries = mappingData?.entries ?? [];
  const mappingMetadata: MappingMetadata = mappingData?.metadata ?? {};

  // Get choice identifiers that are not already mapped
  const mappedKeys = new Set(mappingEntries.map(e => e.mapKey));
  const unmappedChoices = choiceIdentifiers.filter(id => !mappedKeys.has(id));

  const handleToggleMapping = (enabled: boolean) => {
    if (enabled) {
      save(attrs, addEmptyMapping(responseDecl, 0));
    } else {
      save(attrs, removeMapping(responseDecl));
    }
  };

  const handleMappingMetadataChange = (metadata: MappingMetadata) => {
    save(attrs, updateMapping(responseDecl, metadata, mappingEntries));
  };

  const handleMappingEntriesChange = (entries: MapEntry[]) => {
    save(attrs, updateMapping(responseDecl, mappingMetadata, entries));
  };

  const handleAddMappingEntry = () => {
    // Add a new entry with the first unmapped choice, or empty if none available
    const newEntry: MapEntry = {
      mapKey: unmappedChoices[0] || '',
      mappedValue: '1',
    };
    handleMappingEntriesChange([...mappingEntries, newEntry]);
  };

  return (
    <div className="property-editor">
      <h3>Choice Interaction</h3>

      <PropertyField
        label="Response Identifier"
        value={attrs['response-identifier']}
        onChange={(val) => handleAttributeChange('response-identifier', val)}
        required
      />

      <PropertyField
        label="Max Choices"
        type="count"
        value={attrs['max-choices'] ?? ''}
        onChange={(val) => handleAttributeChange('max-choices', val)}
        required
        description="0 means no limit."
      />

      <PropertyField
        label="Min Choices"
        type="count"
        value={attrs['min-choices'] || ''}
        onChange={(val) => handleAttributeChange('min-choices', val)}
        error={minChoicesError}
      />

      <ShuffleRadioGroup
        attributes={attrs}
        onChange={(newAttrs) => save(newAttrs, responseDecl)}
      />

      <ToggleableFormSection
        label="Set correct answer"
        enabled={hasCorrectAnswer}
        onToggle={handleToggleCorrectAnswer}
      >
        <fieldset
          ref={fieldsetRef}
          className="radio-fieldset"
          tabIndex={-1}
          aria-describedby={tooManyCorrect ? warningId : undefined}
        >
          <legend className="radio-fieldset-legend">
            {isSingleCardinality ? 'Correct answer' : 'Correct answers'}
          </legend>

          {isSingleCardinality ? (
            // Radio buttons for single cardinality
            answerOptions.map(({ identifier, label }, i) => (
              <label key={`${i}-${identifier}`} className="radio-option">
                <input
                  type="radio"
                  name="correct-answer"
                  checked={correctValues.includes(identifier)}
                  onChange={() => handleCorrectValueToggle(identifier, true)}
                />
                <span>{label}</span>
              </label>
            ))
          ) : (
            // Checkboxes for multiple cardinality
            answerOptions.map(({ identifier, label }, i) => (
              <PropertyCheckbox
                key={`${i}-${identifier}`}
                label={label}
                checked={correctValues.includes(identifier)}
                onChange={(checked) => handleCorrectValueToggle(identifier, checked)}
              />
            ))
          )}

          {answerOptions.length === 0 && (
            <p className="property-empty-state">No choices available yet.</p>
          )}

          <PropertyError id={warningId} message={tooManyCorrect ? TOO_MANY_CORRECT_WARNING : undefined} />
        </fieldset>
      </ToggleableFormSection>

      <ToggleableFormSection
        label="Response mapping"
        enabled={mappingEnabled}
        onToggle={handleToggleMapping}
      >
        <MappingMetadataFields
          metadata={mappingMetadata}
          onChange={handleMappingMetadataChange}
        />
        <MapEntryList
          entries={mappingEntries}
          onEntriesChange={handleMappingEntriesChange}
          responseDisplay={(response, onChange, _index, row) => (
            <select
              value={response}
              onChange={(e) => onChange(e.target.value)}
              aria-label={`${row.labelBase} response`}
              aria-describedby={row.describedBy}
              aria-invalid={row.invalid || undefined}
            >
              <option value="">Select choice...</option>
              {unmappedChoices.map(id => (
                <option key={id} value={id}>{id}</option>
              ))}
              {/* Show current value if it's mapped (so it appears selected) */}
              {response && !unmappedChoices.includes(response) && (
                <option value={response}>{response}</option>
              )}
            </select>
          )}
          onAddEntry={handleAddMappingEntry}
          addButtonLabel="Add choice mapping"
        />
      </ToggleableFormSection>
    </div>
  );
}
