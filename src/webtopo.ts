import * as THREE from 'three';
import type { Point } from './lox';
import { temporaryStation, type Station } from './lox-stations';
import { looksLikeSJTSK, sjtskToWgs84 } from './geo';
import { trueNorthBearing } from './measure';
import { decimalYear, magneticDeclination } from './geomag';
import type { PositionLabel } from './station-labels';

/*
 * WebTopo (https://pavel-herich.github.io/WebTopo/) runs on the same origin and publishes the
 * survey being measured under WEBTOPO_KEY after every shot: station positions relative to its
 * start station in metres (east, north, up) with magnetic bearings, leg and splay indices, the
 * survey date and the declination entered in WebTopo (null when not set).
 */
export const WEBTOPO_KEY = 'webtopo.live';
/** Model station chosen in loch.js for a WebTopo survey's start, by survey id. */
export const WEBTOPO_ATTACH_KEY = 'loch.js.webtopo-attach';

export type WebTopoSurvey = {
  id: string; name: string; date: string; decl: number | null; start: string; attach: string; cur: string; modified: number;
  stations: [string, number, number, number][]; legs: [number, number][]; splays: [number, number, number, number][];
};

const finite = (...values: unknown[]) => values.every(value => typeof value === 'number' && Number.isFinite(value));

export function parseWebTopo(text: string | null | undefined): WebTopoSurvey | undefined {
  if (!text) return undefined;
  let data: Record<string, unknown>;
  try { data = JSON.parse(text); } catch { return undefined; }
  if (!data || data.app !== 'WebTopo' || data.v !== 1 || typeof data.id !== 'string') return undefined;
  const stations = Array.isArray(data.stations) ? data.stations.filter((s): s is [string, number, number, number] =>
    Array.isArray(s) && typeof s[0] === 'string' && finite(s[1], s[2], s[3])) : [];
  const legs = Array.isArray(data.legs) ? data.legs.filter((l): l is [number, number] =>
    Array.isArray(l) && Number.isInteger(l[0]) && Number.isInteger(l[1]) && l[0] < stations.length && l[1] < stations.length && l[0] >= 0 && l[1] >= 0) : [];
  const splays = Array.isArray(data.splays) ? data.splays.filter((s): s is [number, number, number, number] =>
    Array.isArray(s) && Number.isInteger(s[0]) && s[0] >= 0 && s[0] < stations.length && finite(s[1], s[2], s[3])) : [];
  const text_ = (value: unknown) => typeof value === 'string' ? value : '';
  return {
    id: data.id, name: text_(data.name), date: text_(data.date), decl: finite(data.decl) ? data.decl as number : null,
    start: text_(data.start), attach: text_(data.attach).trim(), cur: text_(data.cur), modified: finite(data.modified) ? data.modified as number : 0,
    stations, legs, splays,
  };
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

const COLOR = 0xff4fd8;

/** The WebTopo survey in the scene: legs, splays and station dots, drawn through the walls. */
export class WebTopoOverlay {
  readonly group = new THREE.Group();
  private placed: PlacedSurvey | undefined;
  constructor(parent: THREE.Object3D) { this.group.name = 'WebTopo survey'; this.group.renderOrder = 10; parent.add(this.group); }

  get survey() { return this.placed; }

  set(placed: PlacedSurvey | undefined, origin: THREE.Vector3) {
    this.clear(); this.placed = placed;
    if (!placed) return;
    const segments = (pairs: [Point, Point][]) => {
      const positions = new Float32Array(pairs.length * 6);
      pairs.forEach(([a, b], i) => positions.set([a[0] - origin.x, a[1] - origin.y, a[2] - origin.z, b[0] - origin.x, b[1] - origin.y, b[2] - origin.z], i * 6));
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      return geometry;
    };
    const add = (object: THREE.Object3D) => { object.renderOrder = 10; object.frustumCulled = false; this.group.add(object); };
    if (placed.splays.length) add(new THREE.LineSegments(segments(placed.splays), new THREE.LineBasicMaterial({ color: COLOR, transparent: true, opacity: .45, depthTest: false, toneMapped: false })));
    if (placed.legs.length) add(new THREE.LineSegments(segments(placed.legs), new THREE.LineBasicMaterial({ color: COLOR, depthTest: false, toneMapped: false })));
    const dots = new Float32Array(placed.stations.length * 3);
    placed.stations.forEach(({ position: p }, i) => dots.set([p[0] - origin.x, p[1] - origin.y, p[2] - origin.z], i * 3));
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(dots, 3));
    add(new THREE.Points(geometry, new THREE.PointsMaterial({ color: COLOR, size: 6, sizeAttenuation: false, depthTest: false, toneMapped: false })));
  }

  /** Station names for the label layer (file coordinates). */
  labels(): PositionLabel[] {
    return this.group.visible && this.placed ? this.placed.stations.map(({ name, position }) => ({ name, position })) : [];
  }

  clear() {
    for (const object of [...this.group.children] as (THREE.LineSegments | THREE.Points)[]) {
      this.group.remove(object); object.geometry.dispose(); (object.material as THREE.Material).dispose();
    }
    this.placed = undefined;
  }
}
