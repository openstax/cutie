import { splitDirectedPair } from '@openstax/cutie-core';
import { useStyle } from '../../hooks/useStyle.js';

interface DirectedPairSelectsProps {
  /** The directedPair value ("SOURCE TARGET") */
  value: string;
  /** Called with a complete directedPair when either side is picked */
  onChange: (value: string) => void;
  sourceIds: string[];
  targetIds: string[];
  sourcePlaceholder: string;
  targetPlaceholder: string;
  /** Accessible name of the source select */
  sourceLabel: string;
  /** Accessible name of the target select */
  targetLabel: string;
  /** Description id applied to both selects */
  describedBy?: string;
  /** Marks both selects invalid */
  invalid?: boolean;
}

/**
 * A source select and a target select for editing one directedPair value.
 *
 * Each side shows its placeholder when the value isn't a directedPair or its
 * token isn't one of that side's current identifiers. A pick only ever writes a
 * complete pair: it keeps the other side's token when the value parses, and
 * otherwise fills the other side with its first identifier.
 */
export function DirectedPairSelects({
  value,
  onChange,
  sourceIds,
  targetIds,
  sourcePlaceholder,
  targetPlaceholder,
  sourceLabel,
  targetLabel,
  describedBy,
  invalid,
}: DirectedPairSelectsProps): React.JSX.Element {
  useStyle('directed-pair-selects', DIRECTED_PAIR_SELECTS_STYLES);

  const pair = splitDirectedPair(value);
  const sourceValue = pair && sourceIds.includes(pair.source) ? pair.source : '';
  const targetValue = pair && targetIds.includes(pair.target) ? pair.target : '';

  const handleSourceChange = (source: string) => {
    const target = pair?.target ?? targetIds[0];
    if (source === '' || !target) return;
    onChange(`${source} ${target}`);
  };

  const handleTargetChange = (target: string) => {
    const source = pair?.source ?? sourceIds[0];
    if (target === '' || !source) return;
    onChange(`${source} ${target}`);
  };

  return (
    <div className="directed-pair-selects">
      <select
        value={sourceValue}
        onChange={(e) => handleSourceChange(e.target.value)}
        className="property-select"
        aria-label={sourceLabel}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
      >
        {sourceValue === '' && <option value="">{sourcePlaceholder}</option>}
        {sourceIds.map((id) => (
          <option key={id} value={id}>
            {id}
          </option>
        ))}
      </select>
      <span className="directed-pair-arrow" aria-hidden="true">&rarr;</span>
      <select
        value={targetValue}
        onChange={(e) => handleTargetChange(e.target.value)}
        className="property-select"
        aria-label={targetLabel}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
      >
        {targetValue === '' && <option value="">{targetPlaceholder}</option>}
        {targetIds.map((id) => (
          <option key={id} value={id}>
            {id}
          </option>
        ))}
      </select>
    </div>
  );
}

const DIRECTED_PAIR_SELECTS_STYLES = `
  .directed-pair-selects {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    gap: 8px;
    align-items: center;
  }

  .directed-pair-selects select {
    width: 100%;
    min-width: 0;
  }

  .directed-pair-arrow {
    color: #666;
    font-size: 12px;
  }
`;
