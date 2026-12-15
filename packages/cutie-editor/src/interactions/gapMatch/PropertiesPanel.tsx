import { Node, Transforms } from 'slate';
import type { Element, Path } from 'slate';
import { useSlate } from 'slate-react';
import { AddIcon, ArrowDownIcon, ArrowUpIcon, DeleteIcon } from '../../components/icons.js';
import { MapEntryList } from '../../components/properties/MapEntryList.js';
import { MappingMetadataFields } from '../../components/properties/MappingMetadataFields.js';
import { PropertyCheckbox } from '../../components/properties/PropertyCheckbox.js';
import { PropertyField } from '../../components/properties/PropertyField.js';
import { ShuffleRadioGroup } from '../../components/properties/ShuffleRadioGroup.js';
import { ToggleableFormSection } from '../../components/properties/ToggleableFormSection.js';
import { useStyle } from '../../hooks/useStyle.js';
import type {
  ElementAttributes,
  GapMatchChoices,
  QtiGap,
  QtiGapImg,
  QtiGapMatchInteraction,
  QtiGapText,
  XmlNode,
} from '../../types.js';
import {
  addEmptyMapping,
  getMapping,
  hasMapping,
  removeMapping,
  type MapEntry,
  type MappingMetadata,
  updateMapping,
} from '../../utils/mappingDeclaration.js';
import {
  getCorrectValues,
  hasCorrectResponse,
  removeCorrectResponse,
  updateIdentifier,
} from '../../utils/responseDeclaration.js';
import { adjacentPeerIndex, moveNodePastPeer } from '../../utils/siblingMove.js';
import { gapImgConfig, gapTextConfig } from './config.js';
import { generateChoiceId, insertGapOrChoiceAtSelection } from './insertion.js';
import {
  findGapMatchInteraction,
  getChoiceIdentifiers,
  getGapIdentifiers,
  removeMatchGroupReferences,
  renameMatchGroupReferences,
} from './matchGroups.js';
import { MatchGroupPicker } from './MatchGroupPicker.js';

/** Gap text and gap image choices are peers in the choice bank */
const isGapChoice = (el: Element) => gapTextConfig.matches(el) || gapImgConfig.matches(el);

interface GapMatchPropertiesPanelProps {
  element: QtiGapMatchInteraction;
  path: Path;
  onUpdate: (path: Path, attributes: ElementAttributes, responseDeclaration?: XmlNode) => void;
}

/**
 * Parse directedPair values into a map of gap -> choice
 */
function parseCorrectPairings(correctValues: string[]): Map<string, string> {
  const pairings = new Map<string, string>();
  for (const value of correctValues) {
    const parts = value.split(' ');
    if (parts.length === 2) {
      const [choice, gap] = parts;
      pairings.set(gap, choice);
    }
  }
  return pairings;
}

/**
 * Convert a map of gap -> choice to directedPair values
 */
function pairingsToCorrectValues(pairings: Map<string, string>): string[] {
  return Array.from(pairings.entries()).map(([gap, choice]) => `${choice} ${gap}`);
}

/**
 * Set correct values with directedPair format
 */
function setCorrectPairValues(decl: XmlNode, values: string[]): XmlNode {
  // Remove old correct response
  const otherChildren = decl.children.filter(
    (c): c is XmlNode => typeof c !== 'string' && c.tagName !== 'qti-correct-response'
  );

  if (values.length === 0) {
    return {
      tagName: decl.tagName,
      attributes: { ...decl.attributes },
      children: otherChildren,
    };
  }

  const correctResponse: XmlNode = {
    tagName: 'qti-correct-response',
    attributes: {},
    children: values.map((v) => ({
      tagName: 'qti-value',
      attributes: {},
      children: [v],
    })),
  };

  return {
    tagName: decl.tagName,
    attributes: { ...decl.attributes },
    children: [...otherChildren, correctResponse],
  };
}

/**
 * Add an empty correct response to a declaration
 */
function addEmptyCorrectResponseForGapMatch(decl: XmlNode): XmlNode {
  const cleanDecl = removeCorrectResponse(decl);
  return {
    ...cleanDecl,
    children: [
      ...cleanDecl.children,
      {
        tagName: 'qti-correct-response',
        attributes: {},
        children: [],
      },
    ],
  };
}

/**
 * Properties panel for editing gap-match interaction attributes
 */
export function GapMatchPropertiesPanel({
  element,
  path,
  onUpdate,
}: GapMatchPropertiesPanelProps): React.JSX.Element {
  const editor = useSlate();
  const attrs = element.attributes;
  const responseDecl = element.responseDeclaration;

  const choiceIdentifiers = getChoiceIdentifiers(element);
  const gapIdentifiers = getGapIdentifiers(element);

  const correctValues = getCorrectValues(responseDecl);
  const hasCorrectAnswer = hasCorrectResponse(responseDecl);
  const correctPairings = parseCorrectPairings(correctValues);

  const handleAttributeChange = (key: string, value: string) => {
    const newAttrs = { ...attrs };
    if (value === '') {
      if (key !== 'response-identifier') {
        delete newAttrs[key];
      }
    } else {
      newAttrs[key] = value;
    }

    let updatedDecl = responseDecl;

    // If response-identifier changed, update it in the response declaration too
    if (key === 'response-identifier') {
      updatedDecl = updateIdentifier(updatedDecl, value);
    }

    onUpdate(path, newAttrs, updatedDecl);
  };

  const handleToggleCorrectAnswer = (enabled: boolean) => {
    if (enabled) {
      const updatedDecl = addEmptyCorrectResponseForGapMatch(responseDecl);
      onUpdate(path, attrs, updatedDecl);
    } else {
      const updatedDecl = removeCorrectResponse(responseDecl);
      onUpdate(path, attrs, updatedDecl);
    }
  };

  const handleCorrectPairingChange = (gapId: string, choiceId: string | null) => {
    const newPairings = new Map(correctPairings);
    if (choiceId === null || choiceId === '') {
      newPairings.delete(gapId);
    } else {
      newPairings.set(gapId, choiceId);
    }
    const newValues = pairingsToCorrectValues(newPairings);
    const updatedDecl = setCorrectPairValues(responseDecl, newValues);
    onUpdate(path, attrs, updatedDecl);
  };

  // Mapping data
  const mappingEnabled = hasMapping(responseDecl);
  const mappingData = getMapping(responseDecl);
  const mappingEntries = mappingData?.entries ?? [];
  const mappingMetadata: MappingMetadata = mappingData?.metadata ?? { defaultValue: 0 };

  const handleToggleMapping = (enabled: boolean) => {
    if (enabled) {
      const updatedDecl = addEmptyMapping(responseDecl, -1);
      onUpdate(path, attrs, updatedDecl);
    } else {
      const updatedDecl = removeMapping(responseDecl);
      onUpdate(path, attrs, updatedDecl);
    }
  };

  const handleMappingMetadataChange = (metadata: MappingMetadata) => {
    const updatedDecl = updateMapping(responseDecl, metadata, mappingEntries);
    onUpdate(path, attrs, updatedDecl);
  };

  const handleMappingEntriesChange = (entries: MapEntry[]) => {
    const updatedDecl = updateMapping(responseDecl, mappingMetadata, entries);
    onUpdate(path, attrs, updatedDecl);
  };

  const handleAddMappingEntry = () => {
    // Default to first choice and first gap if available
    const defaultChoice = choiceIdentifiers[0] || '';
    const defaultGap = gapIdentifiers[0] || '';
    const newEntry: MapEntry = {
      mapKey: defaultChoice && defaultGap ? `${defaultChoice} ${defaultGap}` : '',
      mappedValue: 1,
    };
    handleMappingEntriesChange([...mappingEntries, newEntry]);
  };

  const handleAddGapAtCursor = () => {
    insertGapOrChoiceAtSelection(editor);
  };

  return (
    <div className="property-editor">
      <h3>Gap Match Interaction</h3>

      <PropertyField
        label="Response Identifier"
        value={attrs['response-identifier']}
        onChange={(val) => handleAttributeChange('response-identifier', val)}
        required
      />

      <PropertyField
        label="Max Associations"
        type="count"
        value={attrs['max-associations'] || ''}
        onChange={(val) => handleAttributeChange('max-associations', val)}
        placeholder="1 (default)"
        description="0 means no limit. Leave empty for the QTI default of 1."
      />

      <ShuffleRadioGroup
        attributes={attrs}
        onChange={(newAttrs) => onUpdate(path, newAttrs, responseDecl)}
      />

      <div style={{ marginTop: '16px', borderTop: '1px solid #e5e7eb', paddingTop: '16px' }}>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleAddGapAtCursor}
          style={{
            padding: '6px 12px',
            fontSize: '13px',
            backgroundColor: '#f3f4f6',
            border: '1px solid #d1d5db',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          Add gap at cursor
        </button>
        <p style={{ margin: '8px 0 0 0', fontSize: '12px', color: '#666' }}>
          Position cursor in content, or select text to create a choice.
        </p>
      </div>

      <ToggleableFormSection
        label="Set correct answers"
        enabled={hasCorrectAnswer}
        onToggle={handleToggleCorrectAnswer}
      >
        <fieldset className="radio-fieldset">
          <legend className="radio-fieldset-legend">Correct pairings</legend>

          {gapIdentifiers.length === 0 ? (
            <p className="property-empty-state">Add gaps to set correct answers.</p>
          ) : (
            gapIdentifiers.map((gapId) => (
              <div key={gapId} style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '13px', marginBottom: '4px' }}>
                  Gap {gapId} =
                </label>
                <select
                  value={correctPairings.get(gapId) || ''}
                  onChange={(e) =>
                    handleCorrectPairingChange(gapId, e.target.value || null)
                  }
                  className="property-select"
                >
                  <option value="">Select choice...</option>
                  {choiceIdentifiers.map((choiceId) => (
                    <option key={choiceId} value={choiceId}>
                      {choiceId}
                    </option>
                  ))}
                </select>
              </div>
            ))
          )}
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
          responseDisplay={(response, onChange) => {
            // Parse "CHOICE GAP" format (e.g., "A G1")
            const parts = response.split(' ');
            const currentChoice = parts[0] || '';
            const currentGap = parts[1] || '';

            const handleChoiceChange = (choice: string) => {
              onChange(`${choice} ${currentGap}`.trim());
            };

            const handleGapChange = (gap: string) => {
              onChange(`${currentChoice} ${gap}`.trim());
            };

            return (
              <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                <select
                  value={currentChoice}
                  onChange={(e) => handleChoiceChange(e.target.value)}
                  className="property-select"
                  style={{ flex: 1, minWidth: 0 }}
                >
                  <option value="">Choice...</option>
                  {choiceIdentifiers.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
                <span style={{ color: '#666', fontSize: '12px' }}>→</span>
                <select
                  value={currentGap}
                  onChange={(e) => handleGapChange(e.target.value)}
                  className="property-select"
                  style={{ flex: 1, minWidth: 0 }}
                >
                  <option value="">Gap...</option>
                  {gapIdentifiers.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              </div>
            );
          }}
          onAddEntry={handleAddMappingEntry}
          addButtonLabel="Add pair mapping"
        />
      </ToggleableFormSection>
    </div>
  );
}

/**
 * Properties panel for gap-text element
 */
interface GapTextPropertiesPanelProps {
  element: QtiGapText;
  path: Path;
  onUpdate: (path: Path, attributes: ElementAttributes) => void;
}

export function GapTextPropertiesPanel({
  element,
  path,
  onUpdate,
}: GapTextPropertiesPanelProps): React.JSX.Element {
  const editor = useSlate();
  useStyle('gap-text-actions', GAP_TEXT_ACTIONS_STYLES);
  const attrs = element.attributes;

  // Get parent choices container and position info
  const parentPath = path.slice(0, -1);
  const myIndex = path[path.length - 1];
  const parent = Node.get(editor, parentPath) as GapMatchChoices;

  // Count choices
  const choices = parent.children.filter(isGapChoice);
  const choiceCount = choices.length;
  const canMoveLeft = adjacentPeerIndex(parent, myIndex, 'previous', isGapChoice) !== undefined;
  const canMoveRight = adjacentPeerIndex(parent, myIndex, 'next', isGapChoice) !== undefined;
  const canDelete = choiceCount > 1;

  // Get interaction path for generating new IDs
  const interactionPath = parentPath.slice(0, -1);
  const gapIdentifiers = getGapIdentifiers(Node.get(editor, interactionPath) as QtiGapMatchInteraction);

  const handleAttributeChange = (key: string, value: string) => {
    const newAttrs = { ...attrs };
    if (value === '') {
      if (key !== 'identifier') {
        delete newAttrs[key];
      }
    } else {
      newAttrs[key] = value;
    }
    onUpdate(path, newAttrs);
    // Choices are named by identifier in the gaps' match-groups
    if (key === 'identifier') {
      renameMatchGroupReferences(editor, interactionPath, 'choice', attrs.identifier, value);
    }
  };

  const handleMoveLeft = () => {
    moveNodePastPeer(editor, path, 'previous', isGapChoice);
  };

  const handleMoveRight = () => {
    moveNodePastPeer(editor, path, 'next', isGapChoice);
  };

  const handleDelete = () => {
    if (!canDelete) return;
    removeMatchGroupReferences(editor, interactionPath, 'choice', attrs.identifier);
    Transforms.removeNodes(editor, { at: path });
  };

  const handleAddChoice = () => {
    const newId = generateChoiceId(editor, interactionPath);
    const newChoice = {
      type: 'qti-gap-text',
      attributes: { identifier: newId, 'match-max': '1' },
      children: [{ text: `Choice ${newId}` }],
    };

    // Insert after current choice
    Transforms.insertNodes(editor, newChoice as any, {
      at: [...parentPath, myIndex + 1],
    });
  };

  return (
    <div className="property-editor">
      <h3>Gap Text Choice</h3>

      <PropertyField
        label="Identifier"
        value={attrs.identifier}
        onChange={(val) => handleAttributeChange('identifier', val)}
        required
      />

      <PropertyField
        label="Match Max"
        type="count"
        value={attrs['match-max'] ?? ''}
        onChange={(val) => handleAttributeChange('match-max', val)}
        required
      />

      <MatchGroupPicker
        legend="Gaps this choice can fill"
        emptyHint="Leave all unchecked to allow any gap."
        options={gapIdentifiers}
        value={attrs['match-group']}
        onChange={(val) => handleAttributeChange('match-group', val)}
      />

      <PropertyCheckbox
        label="Fixed position"
        checked={attrs.fixed === 'true'}
        onChange={(checked) =>
          handleAttributeChange('fixed', checked ? 'true' : '')
        }
      />

      <div className="gap-text-actions">
        <button
          type="button"
          className="gap-text-action-btn"
          onClick={handleMoveLeft}
          aria-disabled={!canMoveLeft}
          title="Move left"
        >
          <ArrowUpIcon size={16} />
        </button>
        <button
          type="button"
          className="gap-text-action-btn"
          onClick={handleMoveRight}
          aria-disabled={!canMoveRight}
          title="Move right"
        >
          <ArrowDownIcon size={16} />
        </button>
        <button
          type="button"
          className="gap-text-action-btn gap-text-action-btn-delete"
          onClick={handleDelete}
          disabled={!canDelete}
          title={canDelete ? 'Delete choice' : 'Cannot delete (minimum 1 choice)'}
        >
          <DeleteIcon size={16} />
        </button>
        <button
          type="button"
          className="gap-text-action-btn gap-text-action-btn-add"
          onClick={handleAddChoice}
          title="Add choice"
        >
          <AddIcon size={16} />
        </button>
      </div>
    </div>
  );
}

const GAP_TEXT_ACTIONS_STYLES = `
  .gap-text-actions {
    display: flex;
    gap: 4px;
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid #e0e0e0;
  }

  .gap-text-action-btn {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px;
    border: 1px solid #ddd;
    border-radius: 4px;
    background: #fff;
    color: #555;
    cursor: pointer;
    transition: background-color 0.15s, border-color 0.15s, color 0.15s;
  }

  .gap-text-action-btn:hover:not(:disabled):not([aria-disabled="true"]) {
    background-color: #f5f5f5;
    border-color: #bbb;
    color: #333;
  }

  .gap-text-action-btn:disabled,
  .gap-text-action-btn[aria-disabled="true"] {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .gap-text-action-btn-delete:hover:not(:disabled):not([aria-disabled="true"]) {
    background-color: #ffebee;
    border-color: #ef9a9a;
    color: #c62828;
  }

  .gap-text-action-btn-add:hover:not(:disabled):not([aria-disabled="true"]) {
    background-color: #e8f5e9;
    border-color: #a5d6a7;
    color: #2e7d32;
  }
`;

/**
 * Properties panel for gap-img element
 */
interface GapImgPropertiesPanelProps {
  element: QtiGapImg;
  path: Path;
  onUpdate: (path: Path, attributes: ElementAttributes) => void;
}

export function GapImgPropertiesPanel({
  element,
  path,
  onUpdate,
}: GapImgPropertiesPanelProps): React.JSX.Element {
  const editor = useSlate();
  useStyle('gap-text-actions', GAP_TEXT_ACTIONS_STYLES);
  const attrs = element.attributes;

  // Get parent choices container and position info
  const parentPath = path.slice(0, -1);
  const myIndex = path[path.length - 1];
  const parent = Node.get(editor, parentPath) as GapMatchChoices;

  // Count choices
  const choices = parent.children.filter(isGapChoice);
  const choiceCount = choices.length;
  const canMoveLeft = adjacentPeerIndex(parent, myIndex, 'previous', isGapChoice) !== undefined;
  const canMoveRight = adjacentPeerIndex(parent, myIndex, 'next', isGapChoice) !== undefined;
  const canDelete = choiceCount > 1;

  // Get interaction path for generating new IDs
  const interactionPath = parentPath.slice(0, -1);
  const gapIdentifiers = getGapIdentifiers(Node.get(editor, interactionPath) as QtiGapMatchInteraction);

  const handleAttributeChange = (key: string, value: string) => {
    const newAttrs = { ...attrs };
    if (value === '') {
      if (key !== 'identifier') {
        delete newAttrs[key];
      }
    } else {
      newAttrs[key] = value;
    }
    onUpdate(path, newAttrs);
    // Choices are named by identifier in the gaps' match-groups
    if (key === 'identifier') {
      renameMatchGroupReferences(editor, interactionPath, 'choice', attrs.identifier, value);
    }
  };

  const handleMoveLeft = () => {
    moveNodePastPeer(editor, path, 'previous', isGapChoice);
  };

  const handleMoveRight = () => {
    moveNodePastPeer(editor, path, 'next', isGapChoice);
  };

  const handleDelete = () => {
    if (!canDelete) return;
    removeMatchGroupReferences(editor, interactionPath, 'choice', attrs.identifier);
    Transforms.removeNodes(editor, { at: path });
  };

  const handleAddChoice = () => {
    const newId = generateChoiceId(editor, interactionPath);
    const newChoice = {
      type: 'qti-gap-text',
      attributes: { identifier: newId, 'match-max': '1' },
      children: [{ text: `Choice ${newId}` }],
    };

    // Insert after current choice
    Transforms.insertNodes(editor, newChoice as any, {
      at: [...parentPath, myIndex + 1],
    });
  };

  return (
    <div className="property-editor">
      <h3>Gap Image Choice</h3>

      <PropertyField
        label="Identifier"
        value={attrs.identifier}
        onChange={(val) => handleAttributeChange('identifier', val)}
        required
      />

      <PropertyField
        label="Match Max"
        type="count"
        value={attrs['match-max'] ?? ''}
        onChange={(val) => handleAttributeChange('match-max', val)}
        required
      />

      <MatchGroupPicker
        legend="Gaps this choice can fill"
        emptyHint="Leave all unchecked to allow any gap."
        options={gapIdentifiers}
        value={attrs['match-group']}
        onChange={(val) => handleAttributeChange('match-group', val)}
      />

      <PropertyCheckbox
        label="Fixed position"
        checked={attrs.fixed === 'true'}
        onChange={(checked) =>
          handleAttributeChange('fixed', checked ? 'true' : '')
        }
      />

      <div className="gap-text-actions">
        <button
          type="button"
          className="gap-text-action-btn"
          onClick={handleMoveLeft}
          aria-disabled={!canMoveLeft}
          title="Move left"
        >
          <ArrowUpIcon size={16} />
        </button>
        <button
          type="button"
          className="gap-text-action-btn"
          onClick={handleMoveRight}
          aria-disabled={!canMoveRight}
          title="Move right"
        >
          <ArrowDownIcon size={16} />
        </button>
        <button
          type="button"
          className="gap-text-action-btn gap-text-action-btn-delete"
          onClick={handleDelete}
          disabled={!canDelete}
          title={canDelete ? 'Delete choice' : 'Cannot delete (minimum 1 choice)'}
        >
          <DeleteIcon size={16} />
        </button>
        <button
          type="button"
          className="gap-text-action-btn gap-text-action-btn-add"
          onClick={handleAddChoice}
          title="Add choice"
        >
          <AddIcon size={16} />
        </button>
      </div>
    </div>
  );
}

/**
 * Properties panel for gap element
 */
interface GapPropertiesPanelProps {
  element: QtiGap;
  path: Path;
  onUpdate: (path: Path, attributes: ElementAttributes) => void;
}

export function GapPropertiesPanel({
  element,
  path,
  onUpdate,
}: GapPropertiesPanelProps): React.JSX.Element {
  const editor = useSlate();
  useStyle('gap-panel-actions', GAP_PANEL_ACTIONS_STYLES);
  const attrs = element.attributes;
  const found = findGapMatchInteraction(editor, path);
  const choiceIdentifiers = found ? getChoiceIdentifiers(found.interaction) : [];

  const handleAttributeChange = (key: string, value: string) => {
    const newAttrs = { ...attrs };
    if (value === '') {
      if (key !== 'identifier') {
        delete newAttrs[key];
      }
    } else {
      newAttrs[key] = value;
    }
    onUpdate(path, newAttrs);
    // Gaps are named by identifier in the choices' match-groups
    if (key === 'identifier' && found) {
      renameMatchGroupReferences(editor, found.interactionPath, 'gap', attrs.identifier, value);
    }
  };

  const handleDelete = () => {
    if (found) removeMatchGroupReferences(editor, found.interactionPath, 'gap', attrs.identifier);
    Transforms.removeNodes(editor, { at: path });
  };

  return (
    <div className="property-editor">
      <h3>Gap</h3>

      <PropertyField
        label="Identifier"
        value={attrs.identifier}
        onChange={(val) => handleAttributeChange('identifier', val)}
        required
      />

      <MatchGroupPicker
        legend="Choices this gap accepts"
        emptyHint="Leave all unchecked to accept any choice."
        options={choiceIdentifiers}
        value={attrs['match-group']}
        onChange={(val) => handleAttributeChange('match-group', val)}
      />

      <PropertyField
        label="Word bank label"
        value={attrs['data-bank-label'] ?? ''}
        onChange={(val) => handleAttributeChange('data-bank-label', val)}
        placeholder="Over the choices that fill this gap (optional)"
      />

      <div className="gap-panel-actions">
        <button
          type="button"
          className="gap-panel-delete-btn"
          onClick={handleDelete}
          title="Delete gap"
        >
          <DeleteIcon size={16} />
          <span>Delete gap</span>
        </button>
      </div>
    </div>
  );
}

const GAP_PANEL_ACTIONS_STYLES = `
  .gap-panel-actions {
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid #e0e0e0;
  }

  .gap-panel-delete-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    border: 1px solid #ddd;
    border-radius: 4px;
    background: #fff;
    color: #555;
    cursor: pointer;
    font-size: 13px;
    transition: background-color 0.15s, border-color 0.15s, color 0.15s;
  }

  .gap-panel-delete-btn:hover {
    background-color: #ffebee;
    border-color: #ef9a9a;
    color: #c62828;
  }
`;
