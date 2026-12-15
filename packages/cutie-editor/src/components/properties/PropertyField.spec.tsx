import { describe, expect, it, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PropertyField, readCount, type CountSource } from './PropertyField.js';

// Tell React this environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const valid = { badInput: false, rangeUnderflow: false, stepMismatch: false };
const source = (value: string, validity: Partial<CountSource['validity']> = {}): CountSource => ({
  value,
  valueAsNumber: value === '' ? NaN : Number(value),
  validity: { ...valid, ...validity },
});

describe('readCount', () => {
  it('reads whole numbers as canonical integer text', () => {
    expect(readCount(source('0'), false)).toEqual({ text: '0', error: null });
    expect(readCount(source('3'), false)).toEqual({ text: '3', error: null });
    expect(readCount(source('007'), false)).toEqual({ text: '7', error: null });
    expect(readCount(source('1e2'), false)).toEqual({ text: '100', error: null });
  });

  it('flags badInput, rangeUnderflow and stepMismatch as format errors', () => {
    expect(readCount(source('', { badInput: true }), false)).toEqual({ text: '', error: 'format' });
    expect(readCount(source('-1', { rangeUnderflow: true }), false)).toEqual({ text: '', error: 'format' });
    expect(readCount(source('1.5', { stepMismatch: true }), false)).toEqual({ text: '', error: 'format' });
  });

  it('flags numbers too large to be a safe integer', () => {
    expect(readCount(source('1e20'), false)).toEqual({ text: '', error: 'format' });
  });

  it('reads empty as "" when optional and as a required error when required', () => {
    expect(readCount(source(''), false)).toEqual({ text: '', error: null });
    expect(readCount(source(''), true)).toEqual({ text: '', error: 'required' });
  });
});

describe('PropertyField', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  interface RenderOptions {
    value: string;
    type?: 'text' | 'count';
    required?: boolean;
    description?: string;
    onChange?: Mock<(value: string) => void>;
  }

  const render = ({ value, type = 'count', required, description, onChange = vi.fn<(value: string) => void>() }: RenderOptions) => {
    act(() => {
      root.render(
        <PropertyField
          label="Field"
          type={type}
          value={value}
          onChange={onChange}
          required={required}
          description={description}
        />,
      );
    });
    return onChange;
  };

  const input = () => container.querySelector('input')!;
  const errorText = () => container.querySelector('.property-error')?.textContent ?? '';
  const describedBy = () => (input().getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
  const errorIsDescribed = () => describedBy().includes(container.querySelector('.property-error')!.id);

  const setValue = (element: HTMLInputElement, text: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      setter.call(element, text);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const type = (element: HTMLInputElement, text: string) => {
    for (let length = 0; length <= text.length; length++) setValue(element, text.slice(0, length));
  };
  const blur = (element: HTMLInputElement) => {
    act(() => {
      element.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
  };
  /** jsdom has no badInput, so stub it the way a browser reports partial text like "-" */
  const typeBadInput = (element: HTMLInputElement) => {
    const real = element.validity;
    Object.defineProperty(element, 'validity', {
      configurable: true,
      get: () => ({
        badInput: true,
        rangeUnderflow: real.rangeUnderflow,
        stepMismatch: real.stepMismatch,
        valid: false,
      }),
    });
    setValue(element, '');
  };
  const clearBadInput = (element: HTMLInputElement) => {
    delete (element as unknown as Record<string, unknown>).validity;
  };

  it('renders a native number input for counts', () => {
    render({ value: '1' });
    expect(input().type).toBe('number');
    expect(input().min).toBe('0');
    expect(input().step).toBe('1');
  });

  it('marks a required field with aria-required and hides the visual marker', () => {
    render({ value: '1', required: true });
    expect(input().getAttribute('aria-required')).toBe('true');
    expect(container.querySelector('.required-indicator')?.getAttribute('aria-hidden')).toBe('true');

    render({ value: '', type: 'text', required: true });
    expect(input().getAttribute('aria-required')).toBe('true');

    render({ value: '1' });
    expect(input().getAttribute('aria-required')).toBeNull();
  });

  it('saves each keystroke of a valid count', () => {
    const onChange = render({ value: '' });
    type(input(), '12');
    expect(onChange.mock.calls).toEqual([['1'], ['12']]);
  });

  it('shows no error for a loaded 0', () => {
    render({ value: '0', required: true });
    expect(input().getAttribute('aria-invalid')).toBeNull();
    expect(errorText()).toBe('');
  });

  it('does not save badInput over a value, and restores the value on blur', () => {
    const onChange = render({ value: '2', description: 'A hint' });
    typeBadInput(input());

    expect(onChange).not.toHaveBeenCalled();
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(errorText()).toBe('Enter a whole number, 0 or more.');
    expect(errorIsDescribed()).toBe(true);
    expect(describedBy()).toHaveLength(2);

    clearBadInput(input());
    blur(input());
    expect(input().value).toBe('2');
    expect(input().getAttribute('aria-invalid')).toBeNull();
    expect(errorText()).toBe('');
    expect(errorIsDescribed()).toBe(false);
  });

  it('does not save badInput on an empty optional field, and writes "" back on blur', () => {
    const onChange = render({ value: '' });
    typeBadInput(input());
    expect(onChange).not.toHaveBeenCalled();
    expect(input().getAttribute('aria-invalid')).toBe('true');

    clearBadInput(input());
    const setter = vi.spyOn(input(), 'value', 'set');
    blur(input());
    expect(setter).toHaveBeenCalledWith('');
    expect(input().value).toBe('');
    expect(input().getAttribute('aria-invalid')).toBeNull();
  });

  it('clears bad text when the saved value changes to one the text would read as', () => {
    render({ value: '3' });
    typeBadInput(input());
    expect(input().getAttribute('aria-invalid')).toBe('true');

    // Bad text reads as '' (the new value), so only its error makes the effect
    // write the field. Like a browser, writing the value clears badInput.
    let bad = true;
    const real = input().validity;
    Object.defineProperty(input(), 'validity', {
      configurable: true,
      get: () => ({ badInput: bad, rangeUnderflow: real.rangeUnderflow, stepMismatch: real.stepMismatch }),
    });
    const prototypeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const element = input();
    const setter = vi.spyOn(element, 'value', 'set').mockImplementation((text: string) => {
      bad = false;
      prototypeSetter.call(element, text);
    });

    render({ value: '' });
    expect(setter).toHaveBeenCalledWith('');
    expect(input().value).toBe('');
    expect(input().getAttribute('aria-invalid')).toBeNull();
  });

  it('flags a negative number and does not save it', () => {
    const onChange = render({ value: '' });
    setValue(input(), '-1');
    expect(onChange).not.toHaveBeenCalled();
    expect(input().getAttribute('aria-invalid')).toBe('true');
  });

  it('flags a decimal, keeping the whole number saved before it', () => {
    const onChange = render({ value: '' });
    type(input(), '1.5');
    expect(onChange.mock.calls).toEqual([['1']]);
    expect(input().getAttribute('aria-invalid')).toBe('true');

    render({ value: '1', onChange });
    blur(input());
    expect(input().value).toBe('1');
    expect(input().getAttribute('aria-invalid')).toBeNull();
  });

  it('saves "" when an optional count is cleared', () => {
    const onChange = render({ value: '4' });
    setValue(input(), '');
    expect(onChange).toHaveBeenCalledWith('');
    expect(input().getAttribute('aria-invalid')).toBeNull();
  });

  it('does not save a cleared required count, and restores it on blur', () => {
    const onChange = render({ value: '4', required: true });
    setValue(input(), '');
    expect(onChange).not.toHaveBeenCalled();
    expect(errorText()).toBe('Required. Enter a whole number, 0 or more.');

    blur(input());
    expect(input().value).toBe('4');
    expect(errorText()).toBe('');
  });

  it('replaces a required count cleared mid-edit with the new number', () => {
    const onChange = render({ value: '2', required: true });
    setValue(input(), '');
    setValue(input(), '3');
    expect(onChange.mock.calls).toEqual([['3']]);

    render({ value: '3', required: true, onChange });
    expect(input().value).toBe('3');
  });

  it('saves "007" as "7" and shows "7" on blur', () => {
    const onChange = render({ value: '' });
    setValue(input(), '007');
    expect(onChange).toHaveBeenCalledWith('7');

    render({ value: '7', onChange });
    expect(input().value).toBe('007');
    blur(input());
    expect(input().value).toBe('7');
  });

  it('follows a value changed elsewhere, dropping the draft and the error', () => {
    render({ value: '2' });
    setValue(input(), '-1');
    expect(input().getAttribute('aria-invalid')).toBe('true');

    render({ value: '5' });
    expect(input().value).toBe('5');
    expect(input().getAttribute('aria-invalid')).toBeNull();
  });

  it('flags a loaded negative number, and keeps it flagged after editing to another', () => {
    render({ value: '-1' });
    expect(input().getAttribute('aria-invalid')).toBe('true');

    setValue(input(), '-2');
    blur(input());
    expect(input().value).toBe('-1');
    expect(input().getAttribute('aria-invalid')).toBe('true');
  });

  it('flags a loaded decimal', () => {
    render({ value: '1.5' });
    expect(input().getAttribute('aria-invalid')).toBe('true');
  });

  it('flags a loaded value the number input sanitizes away', () => {
    render({ value: 'abc' });
    expect(input().value).toBe('');
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(errorText()).toBe('Enter a whole number, 0 or more.');
  });

  it('flags a missing required count', () => {
    render({ value: '', required: true });
    expect(errorText()).toBe('Required. Enter a whole number, 0 or more.');
  });

  it('shows the new value when another element of the same type is selected', () => {
    render({ value: '2' });
    setValue(input(), '-1');
    blur(input());
    render({ value: '6' });
    expect(input().value).toBe('6');
    expect(input().getAttribute('aria-invalid')).toBeNull();
  });

  describe('with an error from outside the field', () => {
    /** Rendered with a literal type="count", since only count fields take `error` */
    const renderWithError = (
      { value, error, onChange = vi.fn<(value: string) => void>() }:
      { value: string; error?: string; onChange?: Mock<(value: string) => void> },
    ) => {
      act(() => {
        root.render(<PropertyField label="Field" type="count" value={value} onChange={onChange} error={error} />);
      });
      return onChange;
    };

    it('shows the error and marks the field invalid', () => {
      renderWithError({ value: '3', error: 'Too many.' });
      expect(errorText()).toBe('Too many.');
      expect(input().getAttribute('aria-invalid')).toBe('true');
      expect(errorIsDescribed()).toBe(true);
    });

    it('shows the field\'s own error while bad text is typed, and the outside error again on blur', () => {
      renderWithError({ value: '3', error: 'Too many.' });
      typeBadInput(input());
      expect(errorText()).toBe('Enter a whole number, 0 or more.');
      expect(input().getAttribute('aria-invalid')).toBe('true');

      clearBadInput(input());
      blur(input());
      expect(errorText()).toBe('Too many.');
      expect(input().getAttribute('aria-invalid')).toBe('true');
      expect(errorIsDescribed()).toBe(true);
    });

    it('still saves valid keystrokes', () => {
      const onChange = renderWithError({ value: '', error: 'Too many.' });
      type(input(), '12');
      expect(onChange.mock.calls).toEqual([['1'], ['12']]);
    });

    it('clears the error text, aria-invalid and description when the error is removed', () => {
      const onChange = renderWithError({ value: '3', error: 'Too many.' });
      renderWithError({ value: '3', onChange });
      expect(errorText()).toBe('');
      expect(input().getAttribute('aria-invalid')).toBeNull();
      expect(errorIsDescribed()).toBe(false);
    });
  });

  it('leaves text fields saving every keystroke with no validation', () => {
    const onChange = render({ value: '', type: 'text' });
    expect(input().type).toBe('text');
    type(input(), '-x');
    expect(onChange.mock.calls).toEqual([['-'], ['-x']]);
    expect(input().getAttribute('aria-invalid')).toBeNull();
    expect(container.querySelector('.property-error')).toBeNull();
  });
});
