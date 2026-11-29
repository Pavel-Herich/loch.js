import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { decimalYear, magneticDeclination } from '../src/geomag';

// Reference declinations from pygeomag (an independent WMM implementation) with the same WMM2025
// coefficients; the first rows of the 2025.0 / 2027.5 sets are NOAA's published WMM2025 test points.
const reference: [number, number, number, number, number][] = JSON.parse(readFileSync(new URL('./fixtures/wmm2025-declination.json', import.meta.url), 'utf8'));

describe('WMM2025 magnetic declination', () => {
  it('matches the reference values to 0.01°', () => {
    for (const [latitude, longitude, height, year, declination] of reference) {
      expect(Math.abs(magneticDeclination(latitude, longitude, height, year) - declination)).toBeLessThan(.01);
    }
  });
  it('gives about 6° east in Liptov in 2026', () => {
    expect(magneticDeclination(49.08, 19.6, .7, 2026.9)).toBeCloseTo(6.15, 1);
  });
  it('turns a date into a decimal year', () => {
    expect(decimalYear(new Date(Date.UTC(2026, 0, 1)))).toBe(2026);
    expect(decimalYear(new Date(Date.UTC(2026, 6, 2, 12)))).toBeCloseTo(2026.5, 2);
  });
});
