import { useId } from 'react';
import { useStyle } from '../../hooks/useStyle.js';
import type { MapEntry } from '../../utils/mappingDeclaration.js';
import { PropertyError } from './PropertyError.js';
import { describeSavedDouble, doubleMessages, readDouble } from './PropertyField.js';
import { PropertyHint } from './PropertyHint.js';
import { useNumberInput } from './useNumberInput.js';

/** What a row's response control needs for its name and its warning */
interface MapEntryRowInfo {
  /** "Mapping N", to build the control's accessible name from */
  labelBase: string;
  /** The row error's id, while the response has a warning */
  describedBy?: string;
  /** Whether the response has a warning */
  invalid?: boolean;
}

type ResponseDisplay = (
  response: string,
  onChange: (value: string) => void,
  row: MapEntryRowInfo
) => React.JSX.Element;

interface MapEntryListProps {
  entries: MapEntry[];
  onEntriesChange: (entries: MapEntry[]) => void;
  /** Render prop for custom response display/input */
  responseDisplay: ResponseDisplay;
  /** Called when user wants to add a new entry */
  onAddEntry: () => void;
  /** Optional custom add button content */
  addButtonLabel?: string;
  /** What a row's key is called in its warnings */
  keyName?: string;
  /** Gives the warning for a key that isn't valid, naming it with the label */
  keyWarning?: (mapKey: string, label: string) => string | undefined;
}

/**
 * Extensible component for editing map entries.
 * Uses a slot pattern (responseDisplay render prop) to allow customization
 * of how response keys are displayed/edited for different interaction types.
 */
export function MapEntryList({
  entries,
  onEntriesChange,
  responseDisplay,
  onAddEntry,
  addButtonLabel = 'Add entry',
  keyName = 'response',
  keyWarning,
}: MapEntryListProps): React.JSX.Element {
  useStyle('map-entry-list', MAP_ENTRY_LIST_STYLES);

  const handleResponseChange = (index: number, mapKey: string) => {
    const newEntries = [...entries];
    newEntries[index] = { ...newEntries[index], mapKey };
    onEntriesChange(newEntries);
  };

  const handlePointsChange = (index: number, value: string) => {
    const newEntries = [...entries];
    newEntries[index] = { ...newEntries[index], mappedValue: value === '' ? undefined : value };
    onEntriesChange(newEntries);
  };

  const handleRemoveEntry = (index: number) => {
    const newEntries = entries.filter((_, i) => i !== index);
    onEntriesChange(newEntries);
  };

  return (
    <div className="map-entry-list">
      {entries.length > 0 && (
        <div className="map-entry-header">
          <span className="map-entry-header-response">Response</span>
          <span className="map-entry-header-points">Points</span>
          <span className="map-entry-header-action"></span>
        </div>
      )}

      {entries.map((entry, index) => (
        <MapEntryRow
          key={index}
          entry={entry}
          index={index}
          keyName={keyName}
          keyWarning={keyWarning}
          responseDisplay={responseDisplay}
          onResponseChange={(value) => handleResponseChange(index, value)}
          onPointsChange={(value) => handlePointsChange(index, value)}
          onRemove={() => handleRemoveEntry(index)}
        />
      ))}

      <button
        type="button"
        className="map-entry-add-btn"
        onClick={onAddEntry}
      >
        + {addButtonLabel}
      </button>
    </div>
  );
}

interface MapEntryRowProps {
  entry: MapEntry;
  index: number;
  keyName: string;
  keyWarning: MapEntryListProps['keyWarning'];
  responseDisplay: ResponseDisplay;
  onResponseChange: (value: string) => void;
  onPointsChange: (value: string) => void;
  onRemove: () => void;
}

/**
 * One map entry. Its warnings share one message under the row, because the
 * Points column is too narrow for one.
 */
function MapEntryRow({
  entry,
  index,
  keyName,
  keyWarning: warnKey,
  responseDisplay,
  onResponseChange,
  onPointsChange,
  onRemove,
}: MapEntryRowProps): React.JSX.Element {
  const rowErrorId = useId();
  const noteId = useId();
  const labelBase = `Mapping ${index + 1}`;
  const pointsLabel = `${labelBase} points`;
  const points = useNumberInput({
    value: entry.mappedValue,
    onChange: onPointsChange,
    read: (input) => readDouble(input, pointsLabel),
    describeSaved: (saved) => describeSavedDouble(pointsLabel, saved),
  });
  // An empty key isn't flagged as missing: it's a valid xs:normalizedString
  const keyLabel = `${labelBase} ${keyName}`;
  const keyWarning = entry.mapKey === undefined ? `${keyLabel} is missing.` : warnKey?.(entry.mapKey, keyLabel);
  const pointsWarning = points.warning
    ?? (entry.mappedValue === undefined ? doubleMessages(pointsLabel).missing : undefined);
  const message = [keyWarning, pointsWarning].filter(Boolean).join(' ');

  return (
    <div className="map-entry-row">
      <div className="map-entry-response">
        {responseDisplay(entry.mapKey ?? '', onResponseChange, {
          labelBase,
          describedBy: keyWarning ? rowErrorId : undefined,
          invalid: keyWarning !== undefined,
        })}
      </div>

      <div className="map-entry-points">
        <input
          ref={points.ref}
          type="number"
          step="any"
          className="map-entry-points-input"
          defaultValue={entry.mappedValue ?? ''}
          onInput={points.onInput}
          onBlur={points.onBlur}
          aria-label={pointsLabel}
          aria-invalid={pointsWarning ? true : undefined}
          aria-describedby={[pointsWarning && rowErrorId, points.note && noteId].filter(Boolean).join(' ') || undefined}
        />
      </div>

      <div className="map-entry-action">
        <button
          type="button"
          className="map-entry-remove-btn"
          onClick={onRemove}
          aria-label={`Remove ${labelBase}`}
          title="Remove entry"
        >
          &times;
        </button>
      </div>

      <PropertyError id={rowErrorId} message={message} />
      <PropertyHint id={noteId} text={points.note} />
    </div>
  );
}

const MAP_ENTRY_LIST_STYLES = `
  .map-entry-list {
    margin-top: 12px;
  }

  .map-entry-header {
    display: grid;
    grid-template-columns: 1fr 80px 32px;
    gap: 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid #e0e0e0;
    margin-bottom: 8px;
  }

  .map-entry-header span {
    font-size: 11px;
    font-weight: 600;
    color: #666;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .map-entry-header-action {
    /* Empty column for remove button alignment */
  }

  .map-entry-row {
    display: grid;
    grid-template-columns: 1fr 80px 32px;
    gap: 8px;
    row-gap: 0;
    align-items: center;
    margin-bottom: 8px;
  }

  .map-entry-row > .property-error,
  .map-entry-row > .property-hint {
    grid-column: 1 / -1;
  }

  .map-entry-response [aria-invalid="true"],
  .map-entry-points-input[aria-invalid="true"] {
    border-color: #d32f2f;
  }

  .map-entry-response select,
  .map-entry-response input {
    width: 100%;
    padding: 6px 8px;
    border: 1px solid #ccc;
    border-radius: 4px;
    font-size: 13px;
    font-family: inherit;
    box-sizing: border-box;
  }

  .map-entry-response select:focus,
  .map-entry-response input:focus {
    outline: none;
    border-color: #2196f3;
    box-shadow: 0 0 0 2px rgba(33, 150, 243, 0.1);
  }

  .map-entry-points-input {
    width: 100%;
    padding: 6px 8px;
    border: 1px solid #ccc;
    border-radius: 4px;
    font-size: 13px;
    font-family: inherit;
    box-sizing: border-box;
    text-align: right;
  }

  .map-entry-points-input:focus {
    outline: none;
    border-color: #2196f3;
    box-shadow: 0 0 0 2px rgba(33, 150, 243, 0.1);
  }

  .map-entry-remove-btn {
    width: 28px;
    height: 28px;
    padding: 0;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: #999;
    font-size: 18px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background-color 0.15s, color 0.15s;
  }

  .map-entry-remove-btn:hover {
    background-color: #ffebee;
    color: #d32f2f;
  }

  .map-entry-add-btn {
    width: 100%;
    padding: 8px;
    border: 1px dashed #ccc;
    border-radius: 4px;
    background: transparent;
    color: #666;
    font-size: 13px;
    cursor: pointer;
    transition: background-color 0.15s, border-color 0.15s, color 0.15s;
    margin-top: 4px;
  }

  .map-entry-add-btn:hover {
    background-color: #f5f5f5;
    border-color: #2196f3;
    color: #2196f3;
  }
`;
