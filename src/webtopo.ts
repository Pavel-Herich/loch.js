import * as THREE from 'three';
import type { Point } from './lox';
import { temporaryStation, type Station } from './lox-stations';
import { looksLikeSJTSK, sjtskToWgs84 } from './geo';
import { trueNorthBearing } from './measure';
import { decimalYear, magneticDeclination } from './geomag';
import type { PositionLabel } from './station-labels';

/*
 * WebTopo (https://pavel-herich.github.io/WebTopo/) runs on the same origin and publishes its
 * surveys under WEBTOPO_KEY after every shot: for each survey the station positions relative to
 * its start station in metres (east, north, up) with magnetic bearings, leg and splay indices, the
 * survey date and the declination entered in WebTopo (null when not set). `current` is the survey
 * open in WebTopo. Version 1 carried just one survey.
 */
export const WEBTOPO_KEY = 'webtopo.live';
/** Where each WebTopo survey starts, chosen in loch.js, by survey id: a model station or WEBTOPO_REF. */
export const WEBTOPO_ATTACH_KEY = 'loch.js.webtopo-attach';
/** Prefix of an attachment to a station of another WebTopo survey: webtopo:<survey id>:<station>. */
export const WEBTOPO_REF = 'webtopo:';

/** Phone GPS at a station (WGS 84; h = height above sea level, null when the phone gave none). */
export type WebTopoGps = { lat: number; lon: number; h: number | null; acc: number; st: string; t: number };
export type WebTopoSurvey = {
  id: string; name: string; date: string; decl: number | null; start: string; attach: string; cur: string; modified: number;
  stations: [string, number, number, number][]; legs: [number, number][]; splays: [number, number, number, number][];
  gps: WebTopoGps | null;
};
/** Attachment by the survey's GPS instead of a station. */
export const WEBTOPO_GPS = 'gps';
/** Detached in loch.js: not drawn, whatever WebTopo or its GPS would attach it to. */
export const WEBTOPO_DETACHED = '-';
export type WebTopoData = { current: string; surveys: WebTopoSurvey[] };

const finite = (...values: unknown[]) => values.every(value => typeof value === 'number' && Number.isFinite(value));
const text = (value: unknown) => typeof value === 'string' ? value : '';
/** Survey names compared without case, diacritics and surrounding spaces. */
export const sameName = (a: string, b: string) => {
  const n = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  return n(a) === n(b);
};

function parseSurvey(data: Record<string, unknown>): WebTopoSurvey | undefined {
  if (!data || typeof data.id !== 'string') return undefined;
  const stations = Array.isArray(data.stations) ? data.stations.filter((s): s is [string, number, number, number] =>
    Array.isArray(s) && typeof s[0] === 'string' && finite(s[1], s[2], s[3])) : [];
  const index = (i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < stations.length;
  const legs = Array.isArray(data.legs) ? data.legs.filter((l): l is [number, number] => Array.isArray(l) && index(l[0]) && index(l[1])) : [];
  const splays = Array.isArray(data.splays) ? data.splays.filter((s): s is [number, number, number, number] =>
    Array.isArray(s) && index(s[0]) && finite(s[1], s[2], s[3])) : [];
  const g = data.gps as Record<string, unknown> | null | undefined;
  const gps = g && finite(g.lat, g.lon, g.acc) && typeof g.st === 'string' && stations.some(s => s[0] === g.st)
    ? { lat: g.lat as number, lon: g.lon as number, h: finite(g.h) ? g.h as number : null, acc: g.acc as number, st: g.st, t: finite(g.t) ? g.t as number : 0 } : null;
  return {
    id: data.id, name: text(data.name), date: text(data.date), decl: finite(data.decl) ? data.decl as number : null,
    start: text(data.start), attach: text(data.attach).trim(), cur: text(data.cur), modified: finite(data.modified) ? data.modified as number : 0,
    stations, legs, splays, gps,
  };
}

export function parseWebTopo(json: string | null | undefined): WebTopoData | undefined {
  if (!json) return undefined;
  let data: Record<string, unknown>;
  try { data = JSON.parse(json); } catch { return undefined; }
  if (!data || data.app !== 'WebTopo') return undefined;
  if (data.v === 1) { const survey = parseSurvey(data); return survey ? { current: survey.id, surveys: [survey] } : undefined; }
  if (data.v !== 2 || !Array.isArray(data.surveys)) return undefined;
  const surveys = data.surveys.map(parseSurvey).filter((s): s is WebTopoSurvey => !!s);
  return { current: text(data.current), surveys };
}

/**
 * The model station a name stands for: "12", "12@survey" or a longer Therion path
 * ("12@survey.cave"). Equated stations at one place count once; several places are ambiguous.
 */
export function findStation(stations: readonly Station[], reference: string): { station?: Station; matches: number } {
  const [name, path = ''] = reference.trim().split('@');
  if (!name) return { matches: 0 };
  const found = stations.filter(station => station.name === name && !temporaryStation(station)
    && (!path || station.survey === path || station.fullSurvey === path || station.fullSurvey.startsWith(path + '.')));
  const places = new Set(found.map(station => station.position.join(',')));
  return { station: places.size === 1 ? found[0] : undefined, matches: places.size };
}

/** Full Therion name of a model station, e.g. 12@hlavna.vecna_robota. */
export const stationReference = (station: Station) => station.fullSurvey ? `${station.name}@${station.fullSurvey}` : station.name;

export type BearingCorrection = {
  /** Degrees added to WebTopo's magnetic bearings to get grid bearings of the model. */
  rotation: number;
  declination: number; convergence: number;
  /** Where the declination came from. */
  source: 'webtopo' | 'wmm' | 'none';
};

function surveyYear(date: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return decimalYear(match ? new Date(Date.UTC(+match[1], +match[2] - 1, +match[3], 12)) : new Date());
}

/**
 * Magnetic → grid bearing at the attachment point. In S-JTSK (cs ijtsk) as Therion does it:
 * declination (WebTopo's if set, otherwise WMM2025 for the place and survey date) plus the
 * meridian convergence. In local model coordinates only WebTopo's declination, if any.
 */
export function bearingCorrection(at: Point, date: string, declination: number | null): BearingCorrection {
  if (!looksLikeSJTSK(at[0], at[1])) {
    const d = declination ?? 0;
    return { rotation: d, declination: d, convergence: 0, source: declination === null ? 'none' : 'webtopo' };
  }
  const convergence = trueNorthBearing(at[0], at[1]);
  let d = declination, source: BearingCorrection['source'] = 'webtopo';
  if (d === null) {
    const [latitude, longitude] = sjtskToWgs84(at[0], at[1], at[2]);
    d = magneticDeclination(latitude, longitude, at[2] / 1000, surveyYear(date));
    source = 'wmm';
  }
  return { rotation: d + convergence, declination: d, convergence, source };
}

export type PlacedSurvey = { stations: { name: string; position: Point }[]; legs: [Point, Point][]; splays: [Point, Point][]; length: number };

/** WebTopo's stations turned by `rotation` degrees (clockwise) about its start and moved onto `at`. */
export function placeSurvey(survey: WebTopoSurvey, at: Point, rotation: number): PlacedSurvey {
  const r = rotation * Math.PI / 180, cos = Math.cos(r), sin = Math.sin(r);
  const place = (e: number, n: number, z: number): Point => [at[0] + e * cos + n * sin, at[1] - e * sin + n * cos, at[2] + z];
  const positions = survey.stations.map(([, e, n, z]) => place(e, n, z));
  let length = 0;
  const legs = survey.legs.map(([a, b]) => {
    const [p, q] = [positions[a], positions[b]];
    length += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    return [p, q] as [Point, Point];
  });
  const splays = survey.splays.map(([a, e, n, z]) => {
    const [, e0, n0, z0] = survey.stations[a];
    return [positions[a], place(e0 + e, n0 + n, z0 + z)] as [Point, Point];
  });
  return { stations: survey.stations.map(([name], i) => ({ name, position: positions[i] })), legs, splays, length };
}

export type Placement = {
  survey: WebTopoSurvey;
  /** The attachment used: chosen in loch.js, else entered in WebTopo. */
  reference: string;
  /** Where it starts, for people: a model station or "3 in <WebTopo survey>". */
  at: string;
  correction?: BearingCorrection; placed?: PlacedSurvey;
  /** Why it is not drawn. */
  problem: string;
};

/** Model position of a GPS fix (S-JTSK and height), or why there is none. */
export type GpsPlacer = (gps: WebTopoGps) => { position: Point; at: string } | { problem: string };

/**
 * Places every survey that has an attachment: at a model station, or at a station of another
 * WebTopo survey once that one is placed ("webtopo:<id>:<station>" from a tap, or "3@<survey name>"
 * typed in WebTopo when no model station has that name), so a day's survey can continue another;
 * a survey with no station attachment but with GPS (or attached "gps" here) goes where its GPS is.
 */
export function placeAll(surveys: readonly WebTopoSurvey[], stations: readonly Station[], attachments: Record<string, string>, gpsPlacer?: GpsPlacer): Placement[] {
  const list: Placement[] = surveys.map(survey => {
    if (attachments[survey.id] === WEBTOPO_DETACHED) return { survey, reference: WEBTOPO_DETACHED, at: '', problem: '' };
    const reference = (attachments[survey.id] || survey.attach || '').trim();
    return { survey, reference: reference || (survey.gps ? WEBTOPO_GPS : ''), at: '', problem: '' };
  });
  /** position = where `station` of the survey is (its start unless GPS was taken elsewhere). */
  type Found = { position: Point; at: string; station?: string } | { wait: Placement } | { problem: string };
  const stationOf = (target: Placement, name: string): Found => {
    if (!target.placed) return { wait: target };
    const station = target.placed.stations.find(s => s.name === name);
    return station ? { position: station.position, at: `${name} in ${target.survey.name}` } : { problem: `Station ${name} is not in WebTopo survey ${target.survey.name}.` };
  };
  const resolve = (p: Placement): Found => {
    const r = p.reference;
    if (r === WEBTOPO_GPS) {
      const gps = p.survey.gps;
      if (!gps) return { problem: 'Attached by GPS, but WebTopo has no GPS for this survey.' };
      if (!gpsPlacer) return { problem: 'GPS cannot be placed in this model.' };
      const found = gpsPlacer(gps);
      return 'problem' in found ? found : { ...found, station: gps.st };
    }
    if (r.startsWith(WEBTOPO_REF)) {
      const [id, ...rest] = r.slice(WEBTOPO_REF.length).split(':');
      const target = list.find(x => x.survey.id === id && x !== p);
      return target ? stationOf(target, rest.join(':')) : { problem: 'The WebTopo survey it was attached to is gone.' };
    }
    const found = findStation(stations, r);
    if (found.station) return { position: found.station.position, at: stationReference(found.station) };
    const [name, path] = r.split('@');
    if (path && !found.matches) {
      const targets = list.filter(x => x !== p && sameName(x.survey.name, path));
      if (targets.length === 1) return stationOf(targets[0], name);
    }
    return { problem: found.matches > 1 ? `${r} is in ${found.matches} places, add @survey.` : `Station ${r} is not in this model.` };
  };
  for (let pass = 0; pass <= list.length; pass++) {
    let progress = false;
    for (const p of list) {
      if (p.placed || !p.reference || p.reference === WEBTOPO_DETACHED) continue;
      const found = resolve(p);
      if (!('position' in found)) continue;
      p.at = found.at;
      p.correction = bearingCorrection(found.position, p.survey.date, p.survey.decl);
      let start = found.position;
      if (found.station && found.station !== p.survey.start) {
        const offset = placeSurvey(p.survey, [0, 0, 0], p.correction.rotation).stations.find(s => s.name === found.station)?.position ?? [0, 0, 0];
        start = [start[0] - offset[0], start[1] - offset[1], start[2] - offset[2]];
      }
      p.placed = placeSurvey(p.survey, start, p.correction.rotation);
      progress = true;
    }
    if (!progress) break;
  }
  for (const p of list) {
    if (p.placed) continue;
    if (!p.reference) { p.problem = 'Not attached yet.'; continue; }
    if (p.reference === WEBTOPO_DETACHED) { p.problem = 'Detached from the model.'; continue; }
    const found = resolve(p);
    p.problem = 'problem' in found ? found.problem : 'wait' in found ? `Waits for WebTopo survey ${found.wait.survey.name}, which is not placed.` : '';
  }
  return list;
}

const CURRENT = 0xff4fd8, OTHER = 0xc690ff;
export type WebTopoStation = { surveyId: string; surveyName: string; name: string; position: Point };

/**
 * The WebTopo surveys in the scene: legs, splays and station dots, hidden behind walls and
 * passages in front of them like the model's own centreline (not drawn over the passages above).
 */
export class WebTopoOverlay {
  readonly group = new THREE.Group();
  private shown: Placement[] = [];
  private current = '';
  constructor(parent: THREE.Object3D) { this.group.name = 'WebTopo surveys'; this.group.renderOrder = 10; parent.add(this.group); }

  /** Placed surveys, the one open in WebTopo first. */
  get placements() { return this.shown; }

  set(placements: readonly Placement[], current: string, origin: THREE.Vector3) {
    this.clear();
    this.current = current;
    this.shown = placements.filter(p => p.placed).sort((a, b) => Number(b.survey.id === current) - Number(a.survey.id === current));
    const local = (p: Point) => [p[0] - origin.x, p[1] - origin.y, p[2] - origin.z];
    const add = (object: THREE.Object3D) => { object.renderOrder = 10; object.frustumCulled = false; this.group.add(object); };
    const geometry = (points: Point[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points.flatMap(local)), 3));
      return g;
    };
    for (const own of [true, false]) {
      const parts = this.shown.filter(p => (p.survey.id === current) === own).map(p => p.placed!);
      if (!parts.length) continue;
      const color = own ? CURRENT : OTHER;
      const splays = parts.flatMap(p => p.splays.flat()), legs = parts.flatMap(p => p.legs.flat()), dots = parts.flatMap(p => p.stations.map(s => s.position));
      if (splays.length) add(new THREE.LineSegments(geometry(splays), new THREE.LineBasicMaterial({ color, transparent: true, opacity: .45, toneMapped: false })));
      if (legs.length) add(new THREE.LineSegments(geometry(legs), new THREE.LineBasicMaterial({ color, toneMapped: false })));
      if (dots.length) add(new THREE.Points(geometry(dots), new THREE.PointsMaterial({ color, size: own ? 6 : 5, sizeAttenuation: false, toneMapped: false })));
    }
  }

  /** Every drawn WebTopo station, for tapping. */
  stations(): WebTopoStation[] {
    return this.shown.flatMap(p => p.placed!.stations.map(({ name, position }) => ({ surveyId: p.survey.id, surveyName: p.survey.name, name, position })));
  }

  /** Station names of the survey open in WebTopo; the other surveys only their name at their start. */
  labels(): PositionLabel[] {
    if (!this.group.visible) return [];
    return this.shown.flatMap(p => p.survey.id === this.current ? p.placed!.stations.map(({ name, position }) => ({ name, position }))
      : p.placed!.stations.slice(0, 1).map(({ position }) => ({ name: p.survey.name.normalize('NFD').replace(/[̀-ͯ]/g, ''), position })));
  }

  clear() {
    for (const object of [...this.group.children] as (THREE.LineSegments | THREE.Points)[]) {
      this.group.remove(object); object.geometry.dispose(); (object.material as THREE.Material).dispose();
    }
    this.shown = [];
  }
}
