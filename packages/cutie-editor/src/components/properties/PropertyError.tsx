import { useStyle } from '../../hooks/useStyle.js';

/**
 * A property's error message. Always rendered, even when empty, so it works
 * as a polite live region: screen readers announce text that appears in it.
 *
 * The caller owns `id`: it adds it to its control's `aria-describedby`, and
 * sets `aria-invalid`, only while `message` is non-empty.
 */
export function PropertyError({ id, message }: { id: string; message?: string }): React.JSX.Element {
  useStyle('property-error', PROPERTY_ERROR_STYLES);
  return (
    <p id={id} className="property-error" aria-live="polite">
      {message ?? ''}
    </p>
  );
}

const PROPERTY_ERROR_STYLES = `
  .property-error {
    margin: 0;
    font-size: 12px;
    color: #d32f2f;
  }

  .property-error:not(:empty) {
    margin-top: 4px;
  }
`;
