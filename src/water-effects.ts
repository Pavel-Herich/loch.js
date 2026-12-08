import * as THREE from 'three';
import type { AnimationEffect, WaterColour } from './presentation';
import { curveHandles, drape, sampleCurve, sampleFlat, type Vec3 } from './water-curve';

/**
 * Rain over an area and water flowing along a line, drawn in the model for animations. Every
 * drop and streak moves by the animation's clock alone (no state from frame to frame), so a
 * film frame shows exactly what that moment of playback shows.
 */
export type ShownEffect = { effect: AnimationEffect; alpha: number; key: string };
type HeightAt = (east: number, north: number) => number | undefined;
/** Whether the terrain hides a place (S-JTSK) from the camera; `key` changes when the view does. */
export type Occlusion = { key: string; hides(point: [number, number, number]): boolean };

/**
 * Drizzle, light, moderate, heavy, downpour: drops (per m of the area's side) and how fast they
 * fall (m/s over an area up to 60 m across). The speed grows with the area's size, so rain over a
 * whole massif shows as rain, and never with the height it falls from.
 */
const RAIN_DROPS = [2, 5, 12, 26, 50];
const RAIN_SPEED = [3, 6.5, 8, 9, 9.5];
export const rainSpeed = (effect: AnimationEffect) => RAIN_SPEED[Math.max(0, Math.min(4, effect.intensity))] * Math.max(1, Math.sqrt(planArea(effect.points)) / 60);
const FLOW_LANES = [0, 2, 4, 7, 11];
const WATER: Record<WaterColour, [THREE.Color, THREE.Color]> = {
  blue: [new THREE.Color('#2f7fd6'), new THREE.Color('#d8efff')],
  turquoise: [new THREE.Color('#1fa7a1'), new THREE.Color('#d6fff8')],
  muddy: [new THREE.Color('#8a6a3d'), new THREE.Color('#f0dcb8')],
};

/** Seeded random numbers, so an effect looks the same every time it is built. */
function random(seed: number) {
  let state = seed >>> 0 || 1;
  return () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function seedOf(text: string) { let hash = 2166136261; for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619); return hash >>> 0; }

/** The area of an outline in plan (m²). */
export function planArea(points: readonly (readonly number[])[]) {
  let sum = 0;
  for (let i = 0; i < points.length; i++) { const a = points[i], b = points[(i + 1) % points.length]; sum += a[0] * b[1] - b[0] * a[1]; }
  return Math.abs(sum) / 2;
}
/** The length of a line in space (m). */
export function lineLength(points: readonly (readonly number[])[]) {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]);
  return length;
}
function inside(points: readonly (readonly number[])[], x: number, y: number) {
  let result = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i], [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) result = !result;
  }
  return result;
}
/**
 * The line flowing water follows: its Bézier curve, laid on the terrain when it runs on the surface;
 * under it with heights straight from point to point (or, as a Bézier curve in 3D, the handles' too).
 */
export function flowPath(effect: Pick<AnimationEffect, 'points' | 'handles' | 'ground' | 'heights' | 'width'>, heightAt?: HeightAt, step?: number): Vec3[] {
  const handles = curveHandles(effect.points, effect.handles), size = step ?? Math.max(.25, (effect.width ?? 1) / 2);
  if (effect.ground === 'surface') { const samples = sampleCurve(effect.points, handles, size); return heightAt ? drape(samples, heightAt) : samples; }
  return effect.heights === 'curve' ? sampleCurve(effect.points, handles, size) : sampleFlat(effect.points, handles, size);
}
/** How high the rain starts over an area: from the effect, else from the area's size. */
export function rainHeight(effect: AnimationEffect) {
  return effect.height && effect.height > 0 ? effect.height : Math.max(15, Math.min(400, Math.sqrt(planArea(effect.points)) * .35));
}

interface Item { object: THREE.Object3D; update(seconds: number, alpha: number, occlusion?: Occlusion): void; dispose(): void; through?: boolean }

function rainItem(effect: AnimationEffect, origin: THREE.Vector3, heightAt: HeightAt, seed: number): Item {
  const outline = effect.points.map(([x, y, z]) => [x - origin.x, y - origin.y, z - origin.z]);
  const area = planArea(outline), height = rainHeight(effect);
  const level = Math.max(0, Math.min(4, effect.intensity)), drizzle = level === 0;
  const count = Math.round(Math.max(drizzle ? 60 : 150, Math.min(20_000, RAIN_DROPS[level] * Math.sqrt(area))));
  const xs = outline.map(point => point[0]), ys = outline.map(point => point[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const plane = outline.reduce((sum, point) => sum + point[2], 0) / outline.length;
  const next = random(seed);
  // Each drop: where it lands, when it falls (phase) and how fast; drops fall on a slant (wind).
  const ground = new Float32Array(count * 3), phase = new Float32Array(count), pace = new Float32Array(count);
  for (let i = 0, tries = 0; i < count && tries < count * 50; tries++) {
    const x = minX + next() * (maxX - minX), y = minY + next() * (maxY - minY);
    if (!inside(outline, x, y)) continue;
    const terrain = heightAt(x + origin.x, y + origin.y);
    ground.set([x, y, terrain === undefined ? plane : terrain - origin.z], i * 3);
    phase[i] = next(); pace[i] = .85 + next() * .3; i++;
  }
  // Drops fall at the speed of rain (drizzle slowly), however high they start; a streak is what they fall in a tenth of a second.
  const speed = rainSpeed(effect), period = height / speed, streak = speed * (drizzle ? .06 : .1), slant = .12;
  const positions = new Float32Array(count * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  // Brighter at the head, fading up the streak.
  const colours = new Float32Array(count * 8);
  for (let i = 0; i < count; i++) colours.set([.86, .93, 1, drizzle ? .7 : .95, .86, .93, 1, 0], i * 8);
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  const strength = drizzle ? .5 : .7;
  const material = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity: strength });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false; lines.renderOrder = 5;
  return {
    object: lines,
    update(seconds, alpha) {
      material.opacity = strength * alpha;
      for (let i = 0; i < count; i++) {
        const fall = ((seconds * pace[i] / period + phase[i]) % 1 + 1) % 1, above = height * (1 - fall);
        const x = ground[i * 3] + slant * above, y = ground[i * 3 + 1], z = ground[i * 3 + 2] + above, tail = Math.min(streak, height - above);
        positions.set([x, y, z, x + slant * tail, y, z + tail], i * 6);
      }
      geometry.attributes.position.needsUpdate = true;
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}

function flowItem(effect: AnimationEffect, origin: THREE.Vector3, heightAt: HeightAt, seed: number): Item {
  const line = flowPath(effect, heightAt).map(([x, y, z]) => new THREE.Vector3(x - origin.x, y - origin.y, z - origin.z));
  const along = [0];
  for (let i = 1; i < line.length; i++) along.push(along[i - 1] + line[i].distanceTo(line[i - 1]));
  const total = Math.max(along[along.length - 1], .01), width = effect.width && effect.width > 0 ? effect.width : 1;
  const speed = total / (effect.duration && effect.duration > 0 ? effect.duration : 8);
  // Across the flow, in plan (a vertical stretch keeps the last direction).
  const across = line.map((_, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
    const side = new THREE.Vector3(-(b.y - a.y), b.x - a.x, 0);
    return side.lengthSq() > 1e-9 ? side.normalize() : new THREE.Vector3(1, 0, 0);
  });
  const at = (s: number, offset: number, target: THREE.Vector3) => {
    let i = 1; while (i < along.length - 1 && along[i] < s) i++;
    const t = Math.max(0, Math.min(1, (s - along[i - 1]) / Math.max(1e-9, along[i] - along[i - 1])));
    target.lerpVectors(line[i - 1], line[i], t);
    const side = new THREE.Vector3().lerpVectors(across[i - 1], across[i], t).normalize();
    return target.addScaledVector(side, offset);
  };
  const [deep, foam] = WATER[effect.colour ?? 'blue'];

  // The water itself: a band of the flow's width a little above the line.
  const band = new Float32Array(line.length * 6), index: number[] = [];
  line.forEach((point, i) => {
    band.set([point.x + across[i].x * width / 2, point.y + across[i].y * width / 2, point.z + .03, point.x - across[i].x * width / 2, point.y - across[i].y * width / 2, point.z + .03], i * 6);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const bandGeometry = new THREE.BufferGeometry();
  bandGeometry.setAttribute('position', new THREE.BufferAttribute(band, 3)); bandGeometry.setIndex(index);
  // Per-vertex alpha: the band fades where the terrain hides it.
  const bandColours = new Float32Array(line.length * 8);
  for (let i = 0; i < line.length * 2; i++) bandColours.set([1, 1, 1, 1], i * 4);
  bandGeometry.setAttribute('color', new THREE.BufferAttribute(bandColours, 4));
  const bandMaterial = new THREE.MeshBasicMaterial({ color: deep, vertexColors: true, transparent: true, opacity: .45, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const water = new THREE.Mesh(bandGeometry, bandMaterial);
  // Under the surface, shown through the transparent terrain as the cave is: drawn before it.
  const through = effect.ground !== 'surface' && effect.through !== false;
  water.renderOrder = through ? -2 : 4;

  // Streaks of foam carried along, quicker in the middle of the flow.
  const spacing = Math.max(.35, width * .45);
  const count = Math.round(Math.max(30, Math.min(9000, total / spacing * FLOW_LANES[effect.intensity])));
  const next = random(seed);
  const start = new Float32Array(count), lateral = new Float32Array(count), pace = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    start[i] = next() * total; const u = next() - .5; lateral[i] = u * width * .9; pace[i] = (1 - .45 * (2 * u) ** 2) * (.85 + next() * .3);
  }
  const streak = Math.max(.25, Math.min(width * 1.5, speed * .35, total / 8));
  const positions = new Float32Array(count * 6), colours = new Float32Array(count * 8);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  const material = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity: 1 });
  const streaks = new THREE.LineSegments(geometry, material);
  streaks.frustumCulled = false; streaks.renderOrder = through ? -1 : 6;
  const group = new THREE.Group(); group.add(water, streaks);
  const head = new THREE.Vector3(), tail = new THREE.Vector3(), fade = Math.min(total * .06, width * 3);
  // Hidden behind the terrain: tested at up to 160 places along the line, again only when the view changes.
  const hiding = effect.hide !== false, every = Math.max(1, Math.ceil(line.length / 160));
  const checks = line.map((_, i) => i).filter(i => i % every === 0 || i === line.length - 1);
  let seenKey = '', seen = new Float32Array(line.length).fill(1);
  const visibility = (occlusion?: Occlusion) => {
    if (!hiding || !occlusion || occlusion.key === seenKey) return false;
    seenKey = occlusion.key;
    const at = checks.map(i => occlusion.hides([line[i].x + origin.x, line[i].y + origin.y, line[i].z + origin.z]) ? 0 : 1);
    seen = new Float32Array(line.length);
    for (let k = 0; k < checks.length; k++) {
      const from = checks[k], to = checks[Math.min(checks.length - 1, k + 1)];
      for (let i = from; i <= to; i++) seen[i] = to === from ? at[k] : at[k] + (at[Math.min(checks.length - 1, k + 1)] - at[k]) * (i - from) / (to - from);
    }
    for (let i = 0; i < line.length; i++) { bandColours[i * 8 + 3] = seen[i]; bandColours[i * 8 + 7] = seen[i]; }
    bandGeometry.attributes.color.needsUpdate = true;
    return true;
  };
  const seenAt = (s: number) => { let i = 1; while (i < along.length - 1 && along[i] < s) i++; return seen[i]; };
  return {
    object: group, through,
    update(seconds, alpha, occlusion) {
      visibility(occlusion);
      bandMaterial.opacity = .45 * alpha; material.opacity = alpha;
      for (let i = 0; i < count; i++) {
        const s = ((start[i] + seconds * speed * pace[i]) % total + total) % total;
        at(s, lateral[i], head).z += .06; at(Math.max(0, s - streak), lateral[i], tail).z += .06;
        positions.set([head.x, head.y, head.z, tail.x, tail.y, tail.z], i * 6);
        // Streaks fade in at the source and out at the end.
        const ends = Math.max(0, Math.min(1, s / fade, (total - s) / fade)) * (hiding ? seenAt(s) : 1);
        colours.set([foam.r, foam.g, foam.b, .9 * ends, deep.r, deep.g, deep.b, .25 * ends], i * 8);
      }
      geometry.attributes.position.needsUpdate = true; geometry.attributes.color.needsUpdate = true;
    },
    dispose() { bandGeometry.dispose(); bandMaterial.dispose(); geometry.dispose(); material.dispose(); },
  };
}

export class WaterEffects {
  /** The water over everything, and the water under the surface that shows through it (drawn before the surface). */
  readonly group = new THREE.Group();
  readonly under = new THREE.Group();
  get shown() { return this.items.size > 0; }
  get through() { return this.under.children.length > 0; }
  private items = new Map<string, { item: Item; build: string; seconds?: number; alpha?: number; view?: string }>();
  constructor() { this.group.name = 'water-effects'; this.under.name = 'water-under-surface'; }
  /**
   * Shows these effects at this moment (seconds of the animation's clock); returns whether
   * anything changed, so the view must be drawn again (not while the water stands still).
   */
  show(effects: ShownEffect[], seconds: number, origin: THREE.Vector3, heightAt: HeightAt, occlusion?: Occlusion) {
    let changed = false;
    const keep = new Set<string>();
    for (const { effect, alpha, key } of effects) {
      const build = `${JSON.stringify(effect)}|${origin.x},${origin.y},${origin.z}`;
      let entry = this.items.get(key);
      if (entry && entry.build !== build) { entry.item.object.removeFromParent(); entry.item.dispose(); entry = undefined; }
      if (!entry) {
        const seed = seedOf(build);
        entry = { item: effect.kind === 'rain' ? rainItem(effect, origin, heightAt, seed) : flowItem(effect, origin, heightAt, seed), build };
        this.items.set(key, entry); (entry.item.through ? this.under : this.group).add(entry.item.object);
      }
      const shown = Math.max(0, Math.min(1, alpha));
      if (entry.seconds !== seconds || entry.alpha !== shown || entry.view !== occlusion?.key) { entry.item.update(seconds, shown, occlusion); entry.seconds = seconds; entry.alpha = shown; entry.view = occlusion?.key; changed = true; }
      keep.add(key);
    }
    for (const [key, entry] of this.items) if (!keep.has(key)) { entry.item.object.removeFromParent(); entry.item.dispose(); this.items.delete(key); changed = true; }
    return changed;
  }
  clear() { for (const entry of this.items.values()) { entry.item.object.removeFromParent(); entry.item.dispose(); } this.items.clear(); }
}
