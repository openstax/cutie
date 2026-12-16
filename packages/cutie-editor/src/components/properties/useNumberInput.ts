import { useLayoutEffect, useRef, useState } from 'react';

/** What a number input holds: text to save ('' for empty), or why it can't be saved */
export type NumberRead = { text: string; error: null } | { text: ''; error: string };

/** What to show under a field for saved text its input can't show */
export interface SavedMessages {
  /** For text that isn't valid */
  warning?: string;
  /** For valid text */
  note?: string;
}

interface NumberInputOptions {
  /** The saved text: undefined when absent, '' when written as empty */
  value: string | undefined;
  onChange: (text: string) => void;
  /** Reads the input; text with an error isn't saved */
  read: (input: HTMLInputElement) => NumberRead;
  /** Describes saved text that the input shows as empty */
  describeSaved: (value: string) => SavedMessages;
}

interface NumberInput extends SavedMessages {
  ref: React.RefObject<HTMLInputElement | null>;
  onInput: (e: React.FormEvent<HTMLInputElement>) => void;
  onBlur: (e: React.FocusEvent<HTMLInputElement>) => void;
}

/**
 * The state of a `type="number"` input that keeps its saved text apart from
 * what the input shows. Saves only valid input, flags the rest, and resets to
 * the saved value on blur. Saved text the input can't show is described, and
 * stays as it is until the author edits the field. Typing and then deleting
 * counts as an edit, and saves it as empty.
 *
 * The caller renders the input, with `value ?? ''` as its `defaultValue`, and
 * the warning and note. The input is uncontrolled, though the hook's API is
 * controlled (`value` in, `onChange` out). A number input reports `''` for text
 * it can't parse ("-", "2-"), so React state can't hold what's on screen. The
 * DOM holds the text, and the hook writes it only when the saved value changes
 * or the field loses focus.
 */
export function useNumberInput({ value, onChange, read, describeSaved }: NumberInputOptions): NumberInput {
  const ref = useRef<HTMLInputElement>(null);
  const [messages, setMessages] = useState<SavedMessages>({});
  const shown = value ?? '';

  /** Check the field once it shows the saved value (flags a loaded -1, 1.5, abc) */
  const checkSaved = (input: HTMLInputElement) => {
    const hidden = value !== undefined && input.value === ''; // e.g. a loaded "abc", sanitized away
    setMessages(hidden ? describeSaved(value) : { warning: read(input).error ?? undefined });
  };

  // Write a new saved value (undo, loading an item, selecting another element)
  // to the uncontrolled input. Runs before paint, so the old text never shows.
  // Only a new saved value needs this; edits are checked as they're typed.
  useLayoutEffect(() => {
    const input = ref.current!;
    const current = read(input);
    // Keep text that already reads as this value ("007" just saved as the count
    // "7"). So non-canonical text (a loaded "1e2" or "07") can stay when
    // switching to a sibling with an equal saved value; the number is right and
    // nothing wrong is saved, so that's accepted.
    if (current.error !== null || current.text !== shown) input.value = shown;
    checkSaved(input);
  }, [value]);

  const onInput = (e: React.FormEvent<HTMLInputElement>) => {
    const current = read(e.currentTarget);
    if (current.error === null && current.text === shown) {
      checkSaved(e.currentTarget);
      return;
    }
    setMessages({ warning: current.error ?? undefined });
    if (current.error === null) onChange(current.text);
  };

  // Put the saved value back (reverts invalid text, normalizes the count "007"
  // to "7"), then check it
  const onBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.value = shown;
    checkSaved(e.currentTarget);
  };

  return { ref, onInput, onBlur, ...messages };
}
