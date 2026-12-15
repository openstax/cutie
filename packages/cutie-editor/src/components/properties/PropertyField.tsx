import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useStyle } from '../../hooks/useStyle.js';

interface PropertyFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** 'count' takes a whole number, 0 or more (QTI NonNegativeInteger) */
  type?: 'text' | 'count';
  /**
   * Shows the required marker. For count fields it also blocks saving an
   * empty value; for text fields it only shows the marker.
   */
  required?: boolean;
  placeholder?: string;
  /** A hint shown under the input, and read as its description */
  description?: string;
}

/**
 * Reusable input field component for property editing
 */
export function PropertyField({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  placeholder,
  description,
}: PropertyFieldProps): React.JSX.Element {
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
      {type === 'count' ? (
        <CountInput
          id={id}
          value={value}
          onChange={onChange}
          required={required}
          placeholder={placeholder}
          hintId={describedBy}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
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
}

/**
 * Number input for a count. Saves only valid input, flags the rest, and
 * resets to the saved value on blur.
 *
 * The input is uncontrolled inside, though the component's API is controlled
 * (`value` in, `onChange` out). A number input reports `''` for text it can't
 * parse ("-", "2-"), so React state can't hold what's on screen. The DOM holds
 * the text, and the component writes it only when the saved value changes or
 * the field loses focus.
 */
function CountInput({ id, value, onChange, required, placeholder, hintId }: CountInputProps): React.JSX.Element {
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<CountError | null>(null);

  /** Check the field once it shows the saved value (flags a loaded -1, 1.5, abc) */
  const checkSaved = (input: HTMLInputElement) => {
    const lost = value !== '' && input.value === ''; // sanitized away, e.g. a loaded "abc"
    setError(lost ? 'format' : readCount(input, required).error);
  };

  // Write a new saved value (undo, loading an item, selecting another element)
  // to the uncontrolled input. Runs before paint, so the old text never shows.
  useLayoutEffect(() => {
    const input = inputRef.current!;
    const read = readCount(input, required);
    // Keep text that already reads as this value ("007" just saved "7"). So
    // non-canonical text (a loaded "1e2" or "07") can stay when switching to a
    // sibling with an equal saved value; the number is right and nothing wrong
    // is saved, so that's accepted.
    if (read.error !== null || read.text !== value) input.value = value;
    checkSaved(input);
    // Only a new saved value needs this; edits are checked as they're typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const handleInput = (e: React.FormEvent<HTMLInputElement>) => {
    const read = readCount(e.currentTarget, required);
    setError(read.error);
    if (read.error === null && read.text !== value) onChange(read.text);
  };

  // Put the saved value back (reverts invalid text, normalizes "007" to "7"),
  // then check it
  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.value = value;
    checkSaved(e.currentTarget);
  };

  return (
    <>
      <input
        ref={inputRef}
        id={id}
        type="number"
        min="0"
        step="1"
        className="property-input"
        defaultValue={value}
        placeholder={placeholder}
        onInput={handleInput}
        onBlur={handleBlur}
        aria-required={required || undefined}
        aria-invalid={error !== null || undefined}
        aria-describedby={[hintId, error && errorId].filter(Boolean).join(' ') || undefined}
      />
      <p id={errorId} className="property-error" aria-live="polite">
        {error ? COUNT_ERROR_TEXT[error] : ''}
      </p>
    </>
  );
}

const PROPERTY_FIELD_STYLES = `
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

  .property-error {
    margin: 0;
    font-size: 12px;
    color: #d32f2f;
  }

  .property-error:not(:empty) {
    margin-top: 4px;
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
