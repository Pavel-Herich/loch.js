import * as THREE from 'three';
import { StationLabels, type StationMarker, type PositionLabel } from './station-labels';
import { fadeMaterial } from './scene-fade';
import type { CentrelineFades } from './centreline';
import { STATION_SURFACE, STATION_ENTRANCE, STATION_FIXED, STATION_CONTINUATION, temporaryStation, type Station, type StationLabel } from './lox-stations';

export type StationOptions = { stations: boolean; entrance: boolean; fixed: boolean; continuation: boolean; label: StationLabel; entranceLabel: StationLabel; surface: boolean; underground: boolean; splay: boolean };
type Entry = { independent: boolean; points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> };
export function stationMarker(station: Station, options: StationOptions): StationMarker | undefined {
  if (temporaryStation(station)) return;
  if (options.entrance && station.flags & STATION_ENTRANCE) return 'entrance';
  if (options.fixed && station.flags & STATION_FIXED) return 'fixed';
  if (options.continuation && station.flags & STATION_CONTINUATION
    && (station.flags & (STATION_SURFACE | STATION_ENTRANCE | STATION_FIXED) || options.underground)) return 'continuation';
}
export function stationVisible(station: Station, options: StationOptions) {
  return !temporaryStation(station) && Boolean(stationMarker(station, options)
    || options.stations && (station.flags & (STATION_SURFACE | STATION_ENTRANCE | STATION_FIXED) || options.underground));
}
/** Entrance symbols use their own label mode; every other visible station uses the station label. */
export function stationLabelMode(station: Station, options: StationOptions): StationLabel {
  return stationMarker(station, options) === 'entrance' ? options.entranceLabel : options.label;
}
function overlayVisible(options: StationOptions) {
  return options.entrance || options.fixed || options.continuation || options.stations && options.label !== 'none';
}

/** One point draw per station type and one screen canvas for labels, regardless of station count. */
export class StationScene {
  private entries: Entry[] = [];
  private origin = new THREE.Vector3();
  private options: StationOptions = { stations: false, entrance: false, fixed: false, continuation: false, label: 'none', entranceLabel: 'none', surface: true, underground: true, splay: true };
  private labels: StationLabels;
  constructor(private group: THREE.Group, canvas?: HTMLCanvasElement) { this.labels = new StationLabels(canvas); }

  setModel(stations: Station[], origin: THREE.Vector3) {
    this.clear(); this.labels.setStations(stations); this.origin.copy(origin);
    const buckets = new Map<number, Station[]>();
    for (const station of stations) {
      if (temporaryStation(station)) continue;
      const key = station.flags & (STATION_SURFACE | STATION_ENTRANCE | STATION_FIXED);
      const bucket = buckets.get(key);
      if (bucket) bucket.push(station); else buckets.set(key, [station]);
    }
    for (const [key, stations] of buckets) {
      const positions = new Float32Array(stations.length * 3);
      stations.forEach((station, index) => positions.set(station.position.map((value, axis) => value - origin.getComponent(axis)), index * 3));
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const material = new THREE.PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: false, toneMapped: false });
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\nif (length(gl_PointCoord - vec2(0.5)) > 0.5) discard;');
      };
      const points = new THREE.Points(geometry, material); points.name = `Stations ${key}`;
      this.group.add(points); this.entries.push({ independent: Boolean(key), points });
    }
    this.setOptions(this.options);
  }

  private fades: CentrelineFades = {};
  /** Parts fading between animation views: shown while they fade, see-through as far as they have faded. */
  setFades(fades: CentrelineFades) {
    this.fades = { ...fades };
    const group = fades.group ?? 1;
    const marker = (symbol: StationMarker) => group * (symbol === 'entrance' ? fades.entrance ?? 1 : symbol === 'fixed' ? fades.fixed ?? 1 : 1);
    this.labels.fade = Object.keys(fades).length ? {
      marker,
      name: (station, symbol) => (symbol ? marker(symbol) : group * (fades.stations ?? 1) * (station.flags & (STATION_SURFACE | STATION_ENTRANCE | STATION_FIXED) ? 1 : fades.underground ?? 1)) * (fades.labels ?? 1),
    } : undefined;
  }
  /** The options with every fading part shown (and the label mode of the view it fades to or from). */
  private shown(): StationOptions {
    const fades = this.fades, options = this.options;
    return { ...options, stations: options.stations || fades.stations !== undefined, entrance: options.entrance || fades.entrance !== undefined,
      fixed: options.fixed || fades.fixed !== undefined, underground: options.underground || fades.underground !== undefined,
      label: fades.labels !== undefined && fades.labelMode && fades.labelMode !== 'none' ? fades.labelMode : options.label };
  }
  setOptions(options: StationOptions) {
    this.options = { ...options };
    const fades = this.fades, fading = Object.keys(fades).length > 0;
    for (const entry of this.entries) {
      if (!fading) { entry.points.visible = options.stations && (entry.independent || options.underground); fadeMaterial(entry.points.material, undefined); continue; }
      const amount = (fades.stations ?? (options.stations ? 1 : 0)) * (entry.independent ? 1 : fades.underground ?? (options.underground ? 1 : 0)) * (fades.group ?? 1);
      entry.points.visible = amount > 0; fadeMaterial(entry.points.material, amount > 0 ? amount : undefined);
    }
    this.labels.setVisible(this.group.visible && overlayVisible(this.shown()));
  }

  /** Also draws extra named points (animation cameras) when given, and at an export's pixel ratio and background. */
  updateLabels(camera: THREE.Camera, width: number, height: number, pixelRatio?: number, whiteBackground = false, additional: readonly PositionLabel[] = [], origin?: THREE.Vector3) {
    const options = this.shown(), visible = this.group.visible && overlayVisible(options);
    this.labels.setVisible(visible || additional.length > 0);
    if (visible || additional.length) this.labels.draw(camera, width, height, visible ? this.origin : origin ?? this.origin, visible ? station => stationLabelMode(station, options) : 'none',
      station => visible && stationVisible(station, options), visible && (options.entrance || options.fixed || options.continuation) ? station => stationMarker(station, options) : undefined,
      pixelRatio, whiteBackground, additional);
  }

  clear() {
    for (const { points } of this.entries) { this.group.remove(points); points.geometry.dispose(); points.material.dispose(); }
    this.entries = [];
    this.labels.clear();
  }
}
