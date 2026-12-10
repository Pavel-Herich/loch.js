import { describe, expect, it } from 'vitest';
import { speedValue } from '../src/speed';

describe('speed typed by hand', () => {
  it('takes tenths from 0.1 to 5, with a comma or a point', () => {
    expect(speedValue('1,5')).toBe(1.5);
    expect(speedValue('0.25')).toBe(.3);
    expect(speedValue(' 2 × ')).toBe(2);
    expect(speedValue('0')).toBe(.1);
    expect(speedValue('12')).toBe(5);
    expect(speedValue(String(.1 + .2))).toBe(.3);
    expect(speedValue('abc')).toBeUndefined();
    expect(speedValue('')).toBeUndefined();
  });
});
