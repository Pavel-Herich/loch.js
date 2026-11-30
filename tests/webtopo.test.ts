import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bearingCorrection, findStation, parseWebTopo, placeAll, placeSurvey, sameName, stationReference, WEBTOPO_DETACHED, WEBTOPO_GPS, WEBTOPO_REF, type GpsPlacer, type WebTopoSurvey } from '../src/webtopo';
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
    const data = parseWebTopo(live)!, survey = data.surveys[0];
    expect(data.current).toBe(survey.id);
    expect(survey.stations.map(s => s[0])).toEqual(['1', '2', '3']);
    expect(survey.legs).toEqual([[0, 1], [1, 2]]);
    expect(survey.decl).toBe(6);
    expect(parseWebTopo('{"app":"Other"}')).toBeUndefined();
    expect(parseWebTopo('not json')).toBeUndefined();
    expect(parseWebTopo(null)).toBeUndefined();
    expect(parseWebTopo(JSON.stringify({ app: 'WebTopo', v: 1, id: 'x', stations: [['1', 0, 0, 0]], legs: [[0, 5]], splays: [] }))!.surveys[0].legs).toEqual([]);
    const two = parseWebTopo(JSON.stringify({ app: 'WebTopo', v: 2, current: 'b', surveys: [JSON.parse(live), { ...JSON.parse(live), id: 'b' }, { bad: 1 }] }))!;
    expect(two.current).toBe('b'); expect(two.surveys.map(s => s.id)).toEqual([survey.id, 'b']);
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
    const survey = parseWebTopo(live)!.surveys[0], c = bearingCorrection(A, survey.date, survey.decl);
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

  it('places several surveys, also one continuing from a station of another WebTopo survey', () => {
    const base = parseWebTopo(live)!.surveys[0];
    const s = (id: string, name: string, attach: string): WebTopoSurvey => ({ ...base, id, name, attach });
    const model = [station('C', 'hlavna', 'hlavna.jaskyna', A)];
    const surveys = [
      s('e', 'Piaty', '1@Druhý deň'),          // waits for the second day, placed in a later pass
      s('a', 'Prvý deň', 'C@hlavna'),
      s('b', 'Druhý deň', '3@prvy den'),       // WebTopo name without diacritics and case
      s('c', 'Tretí', ''),                     // attached in loch.js by a tap on station 2 of the first day
      s('d', 'Zlý', 'X@hlavna'),
      s('f', 'Kruh 1', '1@Kruh 2'), s('g', 'Kruh 2', '1@Kruh 1'),
    ];
    const placed = placeAll(surveys, model, { c: `${WEBTOPO_REF}a:2` });
    const by = (id: string) => placed.find(p => p.survey.id === id)!;
    const first = by('a').placed!;
    expect(by('a').at).toBe('C@hlavna.jaskyna');
    expect(by('b').at).toBe('3 in Prvý deň');
    expect(by('b').placed!.stations[0].position).toEqual(first.stations[2].position);
    expect(by('c').placed!.stations[0].position).toEqual(first.stations[1].position);
    expect(by('e').placed!.stations[0].position).toEqual(by('b').placed!.stations[0].position);
    expect(by('d').problem).toBe('Station X@hlavna is not in this model.');
    expect(by('f').placed).toBeUndefined();
    expect(by('f').problem).toMatch(/Waits for WebTopo survey Kruh 2/);
    expect(placeAll([s('x', 'Nič', '')], model, {})[0].problem).toBe('Not attached yet.');
    expect(placeAll([s('x', 'Preč', '')], model, { x: `${WEBTOPO_REF}zz:1` })[0].problem).toMatch(/gone/);
    // Detached in loch.js: not drawn even though WebTopo names a station (or has GPS); surveys on it wait.
    const detached = placeAll([s('a', 'Prvý deň', 'C@hlavna'), s('b', 'Druhý deň', '3@prvy den')], model, { a: WEBTOPO_DETACHED });
    expect(detached[0].placed).toBeUndefined(); expect(detached[0].problem).toBe('Detached from the model.');
    expect(detached[1].problem).toMatch(/Waits for WebTopo survey Prvý deň/);
    expect(placeAll([{ ...s('g', 'G', ''), gps: { lat: 49, lon: 19.6, h: 900, acc: 4, st: base.stations[0][0], t: 0 } }], model, { g: WEBTOPO_DETACHED },
      () => ({ position: A, at: 'GPS' }))[0].placed).toBeUndefined();
    // a model station of that name wins over a WebTopo survey of the same name
    expect(placeAll([s('a', 'hlavna', 'C@hlavna'), s('b', 'B', 'C@hlavna')], model, {})[1].at).toBe('C@hlavna.jaskyna');
    expect(sameName('  Druhý DEŇ ', 'druhy den')).toBe(true);
  });

  it('places a survey by its GPS when it has no station attachment', () => {
    const base = parseWebTopo(live)!.surveys[0];
    const gps = { lat: 49.08, lon: 19.6, h: 735, acc: 6, st: '1', t: 0 };
    const placer: GpsPlacer = g => ({ position: [-380000, -1205000, g.h ?? 0], at: `GPS ±${g.acc} m` });
    const s = (id: string, attach: string, st = '1'): WebTopoSurvey => ({ ...base, id, name: id, attach, gps: { ...gps, st } });
    const model = [station('C', 'hlavna', 'hlavna.jaskyna', [1, 2, 3])];
    const [a, b, c, d] = placeAll([s('a', ''), s('b', 'C@hlavna'), s('c', '', '2'), s('d', 'C@hlavna')], model, { d: WEBTOPO_GPS }, placer);
    expect(a.reference).toBe(WEBTOPO_GPS);
    expect(a.at).toBe('GPS ±6 m');
    expect(a.placed!.stations[0].position).toEqual([-380000, -1205000, 735]);
    expect(b.at).toBe('C@hlavna.jaskyna');                     // a station attachment wins over GPS
    expect(d.at).toBe('GPS ±6 m');                             // unless GPS is chosen in loch.js
    // GPS taken at station 2: station 2 lands on the GPS point, the start 100 m back along the turned bearing
    const two = c.placed!.stations.find(x => x.name === '2')!.position;
    expect(two[0]).toBeCloseTo(-380000, 6); expect(two[1]).toBeCloseTo(-1205000, 6); expect(two[2]).toBeCloseTo(735, 6);
    expect(Math.hypot(c.placed!.stations[0].position[0] - two[0], c.placed!.stations[0].position[1] - two[1])).toBeCloseTo(100, 3);
    expect(placeAll([s('x', '')], model, {})[0].problem).toBe('GPS cannot be placed in this model.');
    expect(placeAll([s('x', '')], model, {}, () => ({ problem: 'no' }))[0].problem).toBe('no');
    expect(placeAll([{ ...base, id: 'y', gps: null }], model, { y: WEBTOPO_GPS })[0].problem).toMatch(/no GPS/);
    const parsed = parseWebTopo(JSON.stringify({ app: 'WebTopo', v: 2, current: 'z', surveys: [{ ...JSON.parse(live), id: 'z', gps }, { ...JSON.parse(live), id: 'w', gps: { ...gps, st: '99' } }] }))!;
    expect(parsed.surveys[0].gps).toEqual(gps);
    expect(parsed.surveys[1].gps).toBeNull();                  // GPS at a station the survey does not have
  });
});
