import { describe, expect, it } from 'vitest';
import { speedStep, speedText, speedValue } from '../src/speed';

describe('speed typed by hand', () => {
  it('takes 0.05, then tenths from 0.1 to 5, with a comma or a point', () => {
    expect(speedValue('1,5')).toBe(1.5);
    expect(speedValue('0.25')).toBe(.3);
    expect(speedValue(' 2 × ')).toBe(2);
    expect(speedValue('0,05')).toBe(.05);
    expect(speedValue('0')).toBe(.05);
    expect(speedValue('0.08')).toBe(.1);
    expect(speedValue('12')).toBe(5);
    expect(speedValue(String(.1 + .2))).toBe(.3);
    expect(speedValue('abc')).toBeUndefined();
    expect(speedValue('')).toBeUndefined();
  });
  it('steps by a tenth, with 0.05 below 0.1', () => {
    expect(speedStep(.1, false)).toBe(.05);
    expect(speedStep(.05, false)).toBe(.05);
    expect(speedStep(.05, true)).toBe(.1);
    expect(speedStep(.1, true)).toBe(.2);
    expect(speedStep(5, true)).toBe(5);
    expect(speedText(.05)).toBe('0.05');
    expect(speedText(1)).toBe('1.0');
  });
});
