import { useId } from 'react';
import { parseFloatLexical } from '@openstax/cutie-core';
import { useStyle } from '../../hooks/useStyle.js';
import { PropertyError } from './PropertyError.js';
import { useNumberInput, type NumberRead, type SavedMessages } from './useNumberInput.js';

interface BaseProps {
  label: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** A hint shown under the input, and read as its description */
  description?: string;
}

interface TextualProps {
  value: string;
  /**
   * Shows the required marker. For count fields it also blocks saving an
   * empty value; for text fields it only shows the marker.
   */
  required?: boolean;
}

interface NumericProps {
  /**
   * An error from outside the field, such as a rule that spans fields.
   * Shown when the field has no error of its own; doesn't block saving.
   */
  error?: string;
}

/** Which of a mapping's bounds a field holds */
type Bound = 'lower' | 'upper';

type PropertyFieldProps = BaseProps & (
  | TextualProps & { type?: 'text'; error?: never }
  /** Takes a whole number, 0 or more (QTI NonNegativeInteger) */
  | TextualProps & NumericProps & { type: 'count' }
  /** Takes any number (an xs:double). Saves its text as typed, or '' when cleared. */
  | NumericProps & {
    type: 'number';
    /** The saved text: undefined when absent, '' when written as empty (which is flagged) */
    value: string | undefined;
    required?: never;
    /** Set for a bound, so a saved value that limits nothing is described as such */
    bound?: Bound;
  }
);

/**
 * Reusable input field component for property editing
 */
export function PropertyField(props: PropertyFieldProps): React.JSX.Element {
  const { label, onChange, required = false, placeholder, description } = props;
  useStyle('property-field', PROPERTY_FIELD_STYLES);
  const id = useId();
  const hintId = useId();
  const describedBy = description ? hintId : undefined;

  return (
    <div className="property-field">
      <label className="property-label" htmlFor={id}>
        {label}
        {required && <span className="required-indicator" aria-hidden="true">*</span>}
      </label>
      {props.type === 'count' ? (
        <CountInput
          id={id}
          value={props.value}
          onChange={onChange}
          required={required}
          placeholder={placeholder}
          hintId={describedBy}
          error={props.error}
        />
      ) : props.type === 'number' ? (
        <DoubleInput
          id={id}
          label={label}
          value={props.value}
          onChange={onChange}
          placeholder={placeholder}
          hintId={describedBy}
          error={props.error}
          bound={props.bound}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={props.value}
          onChange={(e) => onChange(e.target.value)}
          className="property-input"
          placeholder={placeholder}
          aria-required={required || undefined}
          aria-describedby={describedBy}
        />
      )}
      {description && <p id={hintId} className="property-hint">{description}</p>}
    </div>
  );
}

type CountError = 'required' | 'format';
type CountRead = { text: string; error: null } | { text: ''; error: CountError };

/** The parts of a number input that readCount looks at */
export interface CountSource {
  value: string;
  valueAsNumber: number;
  validity: Pick<ValidityState, 'badInput' | 'rangeUnderflow' | 'stepMismatch'>;
}

/**
 * Read a `type="number" min="0" step="1"` input as a count: canonical integer
 * text, '' for empty, or an error.
 *
 * Only values the browser can't read as a whole number are flagged, so a
 * loaded "1e2" or "1.0" passes, and is saved canonically ("100", "1") on edit.
 */
export function readCount(input: CountSource, required: boolean): CountRead {
  const { badInput, rangeUnderflow, stepMismatch } = input.validity;
  if (badInput || rangeUnderflow || stepMismatch) return { text: '', error: 'format' };
  if (input.value === '') return required ? { text: '', error: 'required' } : { text: '', error: null };
  // Past 2^53 the number no longer holds the exact integer that was typed
  if (!Number.isSafeInteger(input.valueAsNumber)) return { text: '', error: 'format' };
  return { text: String(input.valueAsNumber), error: null };
}

const COUNT_ERROR_TEXT: Record<CountError, string> = {
  required: 'Required. Enter a whole number, 0 or more.',
  format: 'Enter a whole number, 0 or more.',
};

interface CountInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  required: boolean;
  placeholder?: string;
  hintId?: string;
  /** Shown when the field has no error of its own */
  error?: string;
}

/** Number input for a count (see useNumberInput) */
function CountInput({ id, value, onChange, required, placeholder, hintId, error }: CountInputProps): React.JSX.Element {
  const errorId = useId();
  const field = useNumberInput({
    value: value || undefined, // a count's empty text means it's absent
    onChange,
    read: (input) => {
      const { text, error: countError } = readCount(input, required);
      return countError === null ? { text, error: null } : { text: '', error: COUNT_ERROR_TEXT[countError] };
    },
    describeSaved: () => ({ warning: COUNT_ERROR_TEXT.format }),
  });
  // The field's own error wins while bad text is typed
  const message = field.warning ?? error;

  return (
    <>
      <input
        ref={field.ref}
        id={id}
        type="number"
        min="0"
        step="1"
        className="property-input"
        defaultValue={value}
        placeholder={placeholder}
        onInput={field.onInput}
        onBlur={field.onBlur}
        aria-required={required || undefined}
        aria-invalid={message ? true : undefined}
        aria-describedby={[hintId, message && errorId].filter(Boolean).join(' ') || undefined}
      />
      <PropertyError id={errorId} message={message} />
    </>
  );
}

/**
 * The warnings for a field that takes a number. Each names the field, because
 * they're announced from a live region, which doesn't read the label.
 */
export function doubleMessages(label: string) {
  const rule = `${label} must be a number, such as 2 or -0.5.`;
  return {
    badTyping: `${rule} Scoring can't use this value.`,
    invalidSaved: (text: string) => `${rule} Scoring can't use the saved value "${text}".`,
    missing: `${label} is missing. Enter a number.`,
  };
}

/**
 * Read a `type="number" step="any"` input as xs:double text, exactly as typed:
 * '' for empty, or an error
 */
export function readDouble(input: HTMLInputElement, label: string): NumberRead {
  const { value, validity } = input;
  if (validity.badInput || (value !== '' && parseFloatLexical(value) === null)) {
    return { text: '', error: doubleMessages(label).badTyping };
  }
  return { text: value, error: null };
}

/**
 * Describe saved text that a number input shows as empty: a note for a valid
 * xs:double it can't show, such as INF, or a warning for anything else,
 * including an attribute written as ""
 */
export function describeSavedDouble(label: string, value: string, bound?: Bound): SavedMessages {
  const number = parseFloatLexical(value);
  if (number === null) return { warning: doubleMessages(label).invalidSaved(value) };

  const limitsNothing = bound !== undefined
    && (Number.isNaN(number) || number === (bound === 'upper' ? Infinity : -Infinity));
  return { note: `Saved value: ${value}${limitsNothing ? ', same as leaving this empty' : ''}` };
}

interface DoubleInputProps {
  id: string;
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  placeholder?: string;
  hintId?: string;
  /** Shown when the field has no error of its own */
  error?: string;
  bound?: Bound;
}

/** Number input for an xs:double (see useNumberInput) */
function DoubleInput({ id, label, value, onChange, placeholder, hintId, error, bound }: DoubleInputProps): React.JSX.Element {
  const errorId = useId();
  const noteId = useId();
  const field = useNumberInput({
    value,
    onChange,
    read: (input) => readDouble(input, label),
    describeSaved: (saved) => describeSavedDouble(label, saved, bound),
  });
  // The field's own error wins while bad text is typed
  const message = field.warning ?? error;

  return (
    <>
      <input
        ref={field.ref}
        id={id}
        type="number"
        step="any"
        className="property-input"
        defaultValue={value ?? ''}
        placeholder={placeholder}
        onInput={field.onInput}
        onBlur={field.onBlur}
        aria-invalid={message ? true : undefined}
        aria-describedby={[hintId, message && errorId, field.note && noteId].filter(Boolean).join(' ') || undefined}
      />
      <PropertyError id={errorId} message={message} />
      {field.note && <p id={noteId} className="property-hint">{field.note}</p>}
    </>
  );
}

export const PROPERTY_FIELD_STYLES = `
  .property-field {
    margin-bottom: 16px;
  }

  .property-label {
    display: block;
    font-size: 13px;
    font-weight: 500;
    color: #333;
    margin-bottom: 6px;
  }

  .property-hint {
    margin: 4px 0 0 0;
    font-size: 12px;
    color: #666;
  }

  .required-indicator {
    color: #d32f2f;
    margin-left: 4px;
  }

  .property-input {
    width: 100%;
    padding: 8px;
    border: 1px solid #ccc;
    border-radius: 4px;
    font-size: 14px;
    font-family: inherit;
    box-sizing: border-box;
  }

  .property-input:focus {
    outline: none;
    border-color: #2196f3;
    box-shadow: 0 0 0 2px rgba(33, 150, 243, 0.1);
  }

  .property-input[aria-invalid="true"] {
    border-color: #d32f2f;
  }

  .property-input:disabled {
    background-color: #f5f5f5;
    cursor: not-allowed;
  }
`;
