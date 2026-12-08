/**
 * The line of flowing water as a Bézier curve through its points, each point with two handles
 * ("wings") as in PreTherion: offsets of the control points before and after it. Handles not
 * set by hand follow the points smoothly (Catmull-Rom).
 */
export type Vec3 = [number, number, number];
export type Handles = [Vec3, Vec3][];

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

/** Smooth handles for each point: a sixth of the chord between its neighbours (a third at the ends). */
export function autoHandles(points: readonly Vec3[]): Handles {
  return points.map((point, i) => {
    if (points.length < 2) return [[0, 0, 0], [0, 0, 0]];
    const before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 1)];
    const ends = i === 0 || i === points.length - 1;
    const tangent = scale(sub(after, before), ends ? 1 / 3 : 1 / 6);
    return [scale(tangent, -1), tangent];
  });
}

/** The handles to use: those given (one pair a point), else smooth ones; `manual` keeps some and smooths the rest. */
export function curveHandles(points: readonly Vec3[], handles?: Handles, manual?: readonly boolean[]): Handles {
  const smooth = autoHandles(points);
  if (!handles || handles.length !== points.length) return smooth;
  return handles.map((pair, i) => manual && !manual[i] ? smooth[i] : pair);
}

/** A handle moved: the other one of the point turns to stay opposite (a smooth curve), keeping its length. */
export function mirrorHandle(pair: [Vec3, Vec3], side: 0 | 1, offset: Vec3): [Vec3, Vec3] {
  const other = pair[1 - side], size = length(other), direction = length(offset);
  const opposite: Vec3 = direction > 1e-9 ? scale(offset, -size / direction) : other;
  return side === 0 ? [offset, opposite] : [opposite, offset];
}

function bezier(a: Vec3, b: Vec3, c: Vec3, d: Vec3, t: number): Vec3 {
  const u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
  return [0, 1, 2].map(axis => k0 * a[axis] + k1 * b[axis] + k2 * c[axis] + k3 * d[axis]) as Vec3;
}

/** The curve as a line of short pieces (about `step` m, 4–96 a segment). */
export function sampleCurve(points: readonly Vec3[], handles: Handles, step = 1): Vec3[] {
  if (points.length < 2) return points.map(point => [...point] as Vec3);
  const result: Vec3[] = [[...points[0]] as Vec3];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], d = points[i];
    const b: Vec3 = [a[0] + handles[i - 1][1][0], a[1] + handles[i - 1][1][1], a[2] + handles[i - 1][1][2]];
    const c: Vec3 = [d[0] + handles[i][0][0], d[1] + handles[i][0][1], d[2] + handles[i][0][2]];
    const rough = length(sub(b, a)) + length(sub(c, b)) + length(sub(d, c));
    const pieces = Math.max(4, Math.min(96, Math.ceil(rough / Math.max(1e-3, step))));
    for (let k = 1; k <= pieces; k++) result.push(bezier(a, b, c, d, k / pieces));
  }
  return result;
}

/** The curve laid on the terrain (a little above it), where there is terrain. */
export function drape(samples: readonly Vec3[], heightAt: (east: number, north: number) => number | undefined, lift = .15): Vec3[] {
  return samples.map(([x, y, z]) => { const ground = heightAt(x, y); return [x, y, ground === undefined ? z : ground + lift]; });
}

/**
 * The curve with its heights from the points alone: in plan it follows the Bézier curve, its height
 * goes straight from each point's height to the next one's along the way (the handles do not lift
 * it, so it never rises between two points that fall).
 */
export function sampleFlat(points: readonly Vec3[], handles: Handles, step = 1): Vec3[] {
  if (points.length < 2) return points.map(point => [...point] as Vec3);
  const level = handles.map(([before, after]) => [[before[0], before[1], 0], [after[0], after[1], 0]] as [Vec3, Vec3]);
  const result: Vec3[] = [[...points[0]] as Vec3];
  for (let i = 1; i < points.length; i++) {
    const segment = sampleCurve([points[i - 1], points[i]], [level[i - 1], level[i]], step);
    const along = [0];
    for (let k = 1; k < segment.length; k++) along.push(along[k - 1] + Math.hypot(segment[k][0] - segment[k - 1][0], segment[k][1] - segment[k - 1][1]));
    const total = along[along.length - 1] || 1, from = points[i - 1][2], to = points[i][2];
    for (let k = 1; k < segment.length; k++) result.push([segment[k][0], segment[k][1], from + (to - from) * along[k] / total]);
  }
  return result;
}

/** The points' heights made to fall (or stay level) from the first point on: water flows downhill. */
export function downhill(points: readonly Vec3[]): Vec3[] {
  let lowest = Infinity;
  return points.map(([x, y, z]) => { lowest = Math.min(lowest, z); return [x, y, lowest]; });
}
