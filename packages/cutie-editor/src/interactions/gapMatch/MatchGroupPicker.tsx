import { useId } from 'react';
import { PropertyCheckbox } from '../../components/properties/PropertyCheckbox.js';
import { useStyle } from '../../hooks/useStyle.js';
import { parseMatchGroupAttribute } from './matchGroups.js';

interface MatchGroupPickerProps {
  /** What the checked items are, such as "Gaps this choice can fill" */
  legend: string;
  /** What leaving every item unchecked means */
  emptyHint: string;
  /** The identifiers that can be picked */
  options: string[];
  /** The current match-group attribute */
  value: string | undefined;
  /** Called with the new match-group attribute; '' removes it */
  onChange: (value: string) => void;
}

/**
 * Picks a match-group: the identifiers on the other side that a choice or gap
 * may be matched with, one checkbox each. An identifier in the attribute that
 * isn't an option stays listed and checked, so viewing the panel doesn't
 * change it.
 */
export function MatchGroupPicker({
  legend,
  emptyHint,
  options,
  value,
  onChange,
}: MatchGroupPickerProps): React.JSX.Element {
  useStyle('match-group-picker', MATCH_GROUP_PICKER_STYLES);
  const hintId = useId();
  const selected = parseMatchGroupAttribute(value);
  const listed = [...options, ...selected.filter((identifier) => !options.includes(identifier))];

  const handleToggle = (identifier: string, checked: boolean) => {
    const next = listed.filter((item) => (item === identifier ? checked : selected.includes(item)));
    onChange(next.join(' '));
  };

  return (
    <fieldset className="radio-fieldset match-group-picker" aria-describedby={hintId}>
      <legend className="radio-fieldset-legend">{legend}</legend>
      <p id={hintId} className="match-group-picker-hint">{emptyHint}</p>
      {listed.map((identifier) => (
        <PropertyCheckbox
          key={identifier}
          label={identifier}
          checked={selected.includes(identifier)}
          onChange={(checked) => handleToggle(identifier, checked)}
        />
      ))}
      {listed.length === 0 && <p className="property-empty-state">Nothing to pick yet.</p>}
    </fieldset>
  );
}

const MATCH_GROUP_PICKER_STYLES = `
  .match-group-picker .radio-fieldset-legend {
    margin-bottom: 4px;
  }

  .match-group-picker-hint {
    margin: 0 0 8px 0;
    font-size: 12px;
    color: #666;
  }
`;
