import { describe, expect, it } from 'vitest';
import { CUTIE_DRAG_TYPE, startOwnDrag } from './dragDrop.js';

function recordingDataTransfer() {
  const calls: string[] = [];
  const values: [string, string][] = [];
  return {
    calls,
    values,
    clearData() { calls.push('clearData'); },
    setData(type: string, value: string) {
      calls.push('setData');
      values.push([type, value]);
    },
  };
}

function dragStart(dataTransfer: object | null): DragEvent {
  const event = new Event('dragstart', { cancelable: true }) as DragEvent;
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  return event;
}

describe('startOwnDrag', () => {
  it('clears the browser data before setting its own', () => {
    const dataTransfer = recordingDataTransfer();
    startOwnDrag(dragStart(dataTransfer));
    expect(dataTransfer.calls).toEqual(['clearData', 'setData']);
  });

  it('sets only the cutie drag type, with a non-empty value', () => {
    const dataTransfer = recordingDataTransfer();
    startOwnDrag(dragStart(dataTransfer));
    expect(dataTransfer.values).toHaveLength(1);
    const [[type, value]] = dataTransfer.values;
    expect(type).toBe(CUTIE_DRAG_TYPE);
    expect(value).not.toBe('');
  });

  it('does nothing without a data store', () => {
    expect(() => startOwnDrag(dragStart(null))).not.toThrow();
  });
});
