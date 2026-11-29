import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bearingCorrection, findStation, parseWebTopo, placeSurvey, stationReference } from '../src/webtopo';
import { magneticDeclination } from '../src/geomag';
import { sjtskToWgs84 } from '../src/geo';
import type { Station } from '../src/lox-stations';
import type { Point } from '../src/lox';

// What WebTopo publishes (WT.toLive): 1 → 2 is 100 m at magnetic 0°, 2 → 3 is 50 m at 90° and +30°,
// one splay from 1; declination 6° entered in WebTopo.
const live = readFileSync(new URL('./fixtures/webtopo-live.json', import.meta.url), 'utf8');
const station = (name: string, survey: string, fullSurvey: string, position: Point, id = 0): Station =>
  ({ id, surveyId: 0, name, survey, fullSurvey, position, flags: 0 });
// PROJ 9 (pyproj, EPSG:5514): meridian convergence -3.88495° at this point, i.e. true north lies
// 3.885° clockwise from grid north.
const A: Point = [-380000, -1205000, 700];

describe('WebTopo survey in the model', () => {
  it('reads what WebTopo publishes and ignores anything else', () => {
    const survey = parseWebTopo(live)!;
    expect(survey.stations.map(s => s[0])).toEqual(['1', '2', '3']);
    expect(survey.legs).toEqual([[0, 1], [1, 2]]);
    expect(survey.decl).toBe(6);
    expect(parseWebTopo('{"app":"Other"}')).toBeUndefined();
    expect(parseWebTopo('not json')).toBeUndefined();
    expect(parseWebTopo(null)).toBeUndefined();
    expect(parseWebTopo(JSON.stringify({ app: 'WebTopo', v: 1, id: 'x', stations: [['1', 0, 0, 0]], legs: [[0, 5]], splays: [] }))!.legs).toEqual([]);
  });

  it('finds the model station by number, survey or full Therion name', () => {
    const stations = [station('12', 'hlavna', 'hlavna.vecna_robota', [1, 2, 3]), station('12', 'bocna', 'bocna.vecna_robota', [5, 6, 7]),
      station('7', 'hlavna', 'hlavna.vecna_robota', [8, 8, 8]), station('7', 'spoj', 'spoj.vecna_robota', [8, 8, 8])];
    expect(findStation(stations, '12').matches).toBe(2);
    expect(findStation(stations, '12').station).toBeUndefined();
    expect(findStation(stations, '12@hlavna').station?.position).toEqual([1, 2, 3]);
    expect(findStation(stations, '12@bocna.vecna_robota').station?.position).toEqual([5, 6, 7]);
    expect(findStation(stations, '7').station?.position).toEqual([8, 8, 8]);   // equated: one place
    expect(findStation(stations, '99').matches).toBe(0);
    expect(stationReference(stations[0])).toBe('12@hlavna.vecna_robota');
  });

  it('turns magnetic bearings to S-JTSK grid like Therion: declination plus meridian convergence', () => {
    const own = bearingCorrection(A, '2026-11-29', 6);
    expect(own.source).toBe('webtopo');
    expect(Math.abs(own.convergence - 3.88495)).toBeLessThan(.005);
    expect(own.rotation).toBeCloseTo(6 + own.convergence, 9);
    const wmm = bearingCorrection(A, '2026-11-29', null);
    const [latitude, longitude] = sjtskToWgs84(A[0], A[1], A[2]);
    expect(wmm.source).toBe('wmm');
    expect(wmm.declination).toBeCloseTo(magneticDeclination(latitude, longitude, .7, 2026.91), 2);
    expect(wmm.declination).toBeGreaterThan(5.5); expect(wmm.declination).toBeLessThan(7);
    const local = bearingCorrection([10, 20, 30], '2026-11-29', null);
    expect(local).toEqual({ rotation: 0, declination: 0, convergence: 0, source: 'none' });
  });

  it('places the stations from the attachment station', () => {
    const survey = parseWebTopo(live)!, c = bearingCorrection(A, survey.date, survey.decl);
    const placed = placeSurvey(survey, A, c.rotation), r = c.rotation * Math.PI / 180;
    const [p1, p2, p3] = placed.stations.map(s => s.position);
    expect(p1).toEqual(A);
    expect(p2[0] - A[0]).toBeCloseTo(100 * Math.sin(r), 3);
    expect(p2[1] - A[1]).toBeCloseTo(100 * Math.cos(r), 3);
    const h = 50 * Math.cos(Math.PI / 6);
    expect(p3[0] - p2[0]).toBeCloseTo(h * Math.sin(Math.PI / 2 + r), 2);
    expect(p3[1] - p2[1]).toBeCloseTo(h * Math.cos(Math.PI / 2 + r), 2);
    expect(p3[2] - p2[2]).toBeCloseTo(25, 3);
    expect(placed.length).toBeCloseTo(150, 2);
    // the splay (2 m at 270°, +5°) leaves station 1 to the grid west-ish
    const [from, to] = placed.splays[0];
    expect(from).toEqual(A);
    expect(Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])).toBeCloseTo(2, 2);
    expect(Math.atan2(to[0] - from[0], to[1] - from[1]) * 180 / Math.PI + 360).toBeCloseTo(270 + c.rotation, 1);
  });
});
