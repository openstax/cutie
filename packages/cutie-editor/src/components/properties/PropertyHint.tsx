import { useStyle } from '../../hooks/useStyle.js';

/**
 * A property's hint or note, or nothing when it has no text. Not a live
 * region: it's read as the control's description.
 *
 * The caller always renders it, so its stylesheet doesn't come and go with the
 * text. The caller also owns `id`: it adds it to its control's
 * `aria-describedby` only while there is text.
 */
export function PropertyHint({ id, text }: { id: string; text?: string }): React.JSX.Element | null {
  useStyle('property-hint', PROPERTY_HINT_STYLES);
  return text ? <p id={id} className="property-hint">{text}</p> : null;
}

const PROPERTY_HINT_STYLES = `
  .property-hint {
    margin: 4px 0 0 0;
    font-size: 12px;
    color: #666;
  }
`;
