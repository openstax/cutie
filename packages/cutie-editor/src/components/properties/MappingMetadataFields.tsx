import type { MappingMetadata } from '../../utils/mappingDeclaration.js';
import { PropertyField } from './PropertyField.js';

interface MappingMetadataFieldsProps {
  metadata: MappingMetadata;
  onChange: (metadata: MappingMetadata) => void;
}

/**
 * Reusable component for editing mapping metadata:
 * - Default Value (optional, 0 when absent)
 * - Lower Bound (optional)
 * - Upper Bound (optional)
 */
export function MappingMetadataFields({
  metadata,
  onChange,
}: MappingMetadataFieldsProps): React.JSX.Element {
  /** Saves a field's text, or leaves its attribute out when cleared */
  const set = (field: keyof MappingMetadata) => (text: string) =>
    onChange({ ...metadata, [field]: text === '' ? undefined : text });

  return (
    <div className="mapping-metadata-fields">
      <PropertyField
        type="number"
        label="Default Value"
        value={metadata.defaultValue}
        onChange={set('defaultValue')}
        description="Leave empty for 0"
      />
      <PropertyField
        type="number"
        label="Lower Bound"
        value={metadata.lowerBound}
        onChange={set('lowerBound')}
        bound="lower"
        placeholder="Optional"
      />
      <PropertyField
        type="number"
        label="Upper Bound"
        value={metadata.upperBound}
        onChange={set('upperBound')}
        bound="upper"
        placeholder="Optional"
      />
    </div>
  );
}
