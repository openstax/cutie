/**
 * Native checkboxes and radios made read-only while a response is final
 * (interaction state `'readonly'`), rather than natively disabled: a disabled
 * checkbox or radio loses its checked glyph's color and its focus, so the
 * learner's own answer would be hard to see and impossible to review from the
 * keyboard. A read-only input stays enabled and focusable, is aria-disabled,
 * and every change is cancelled (a click, Space, or an arrow key on a radio
 * group, which the browser turns into a click).
 *
 * Add each input before registering any other click listener on it, so a
 * cancelled click reaches none of them.
 */
export interface ReadOnlyInputs {
  /** Take an input into the set (before any other click listener on it) */
  add(input: HTMLInputElement): void;
  /** Make the inputs read-only, or editable again */
  set(readOnly: boolean): void;
}

export function readOnlyInputs(initial: HTMLInputElement[] = []): ReadOnlyInputs {
  const inputs: HTMLInputElement[] = [];
  // The checked state the response was made read-only with. Cancelling a
  // click restores the clicked input; a radio's click also unchecks the
  // group's other radios first, and not every engine restores those, so they
  // are put back here.
  let held: boolean[] = [];

  const add = (input: HTMLInputElement) => {
    inputs.push(input);
    input.addEventListener('click', (e) => {
      if (!isReadOnly(input)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      inputs.forEach((other, index) => {
        if (other !== input) other.checked = held[index] ?? other.checked;
      });
    });
  };
  initial.forEach(add);

  return {
    add,
    set(readOnly: boolean) {
      held = readOnly ? inputs.map((input) => input.checked) : [];
      for (const input of inputs) {
        if (readOnly) {
          input.dataset.readOnly = 'true';
          input.setAttribute('aria-disabled', 'true');
        } else if (input.dataset.readOnly) {
          delete input.dataset.readOnly;
          input.removeAttribute('aria-disabled');
        }
      }
    },
  };
}

/** Whether an input is read-only (see readOnlyInputs), rather than aria-disabled for another reason */
export function isReadOnly(input: HTMLInputElement): boolean {
  return input.dataset.readOnly === 'true';
}
