import { looksLikeSJTSK, wgs84ToSJTSK } from './geo';
import { zipDirectory, zipEntry, type ZipItem } from './zip';

/**
 * LiDAR candidates: places found in a terrain point cloud (AnLidar) to be checked in the field.
 * One package (ZIP) holds candidates.geojson in EPSG:5514 and the images it names (profile of
 * the point cloud, map of the place). Kept on the device, apart from field objects, until removed.
 */
export const CANDIDATE_FILE = 'candidates.geojson';
export type CandidateStatus = 'open' | 'interesting' | 'checked' | 'excluded';
export const STATUSES: CandidateStatus[] = ['open', 'interesting', 'checked', 'excluded'];
export type Candidate = {
  id: string; name: string; kind: string;
  /** As exported (AnLidar) and as set here in the field; the field one wins. */
  status: CandidateStatus; fieldStatus?: CandidateStatus; fieldDate?: string;
  note: string;
  east: number; north: number; z: number | null;
  /** Depth below the terrain in metres, if the package gives it (for the depth filter). */
  depth: number | null;
  /** Other values from the package, shown as they are. */
  values: [string, string][];
  /** Image paths inside the package (keys of the stored images). */
  images: string[];
};
export type CandidateSet = {
  id: string; name: string; imported: string;
  /** AnLidar version, area and parameters, if the package says. */
  source: string;
  visible: boolean;
  candidates: Candidate[];
};
export type CandidatePackage = { set: CandidateSet; images: Map<string, Blob> };

const KIND_TEXT: Record<string, string> = {
  below_terrain: 'Points below terrain', undercut: 'Points under the slope', closed_depression: 'Closed depression',
  tilted_sinkhole: 'Sinkhole on a slope', user_point: 'Point of interest',
};
export const kindText = (kind: string) => KIND_TEXT[kind] ?? kind.replace(/_/g, ' ');
export const STATUS_TEXT: Record<CandidateStatus, string> = { open: 'Not checked', interesting: 'Interesting', checked: 'Checked', excluded: 'Excluded' };
/** Small mark beside the dot: ? not checked, ! interesting, ✓ checked, ✕ excluded. */
export const STATUS_GLYPH: Record<CandidateStatus, string> = { open: '?', interesting: '!', checked: '✓', excluded: '✕' };
export const STATUS_COLOR: Record<CandidateStatus, string> = { open: '#c18cff', interesting: '#ffb02e', checked: '#4cd964', excluded: '#9aa7b1' };
export const statusOf = (candidate: Candidate) => candidate.fieldStatus ?? candidate.status;

/** Units and names of the package's values in the info card. */
const VALUE_TEXT: [string, string, string][] = [
  ['depth_m', 'Depth', ' m'], ['bottom_z', 'Bottom altitude', ' m'], ['surface_z', 'Surface altitude', ' m'], ['points', 'Points below', ''],
  ['size_m', 'Size', ' m'], ['diameter_m', 'Diameter', ' m'], ['area_m2', 'Area', ' m²'], ['volume_m3', 'Volume', ' m³'],
  ['sigma_m', 'Roughness σ', ' m'], ['ratio', 'Depth / roughness', ''], ['closure_m', 'Closure', ' m'], ['undercut_points', 'Under the slope', ' points'],
  ['slope_deg', 'Slope', '°'], ['score', 'Score', ' / 100'], ['known_entrance', 'Known entrance', ''], ['known_entrance_m', 'Distance to it', ' m'],
];
const ascii = (text: unknown) => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '').trim();
const isStatus = (value: unknown): value is CandidateStatus => STATUSES.includes(value as CandidateStatus);

/** candidates.geojson → candidates; coordinates in EPSG:5514 (or WGS 84, converted). */
export function parseCandidates(text: string, setId: string): Candidate[] {
  const json = JSON.parse(text);
  if (json?.type !== 'FeatureCollection' || !Array.isArray(json.features)) throw new Error(`${CANDIDATE_FILE} is not a GeoJSON FeatureCollection.`);
  const wgs = !/5514|102067|JTSK/i.test(JSON.stringify(json.crs ?? ''));
  const result: Candidate[] = [], used = new Set<string>();
  json.features.forEach((feature: { id?: unknown; geometry?: { type?: string; coordinates?: number[] }; properties?: Record<string, unknown> }, index: number) => {
    const c = feature.geometry?.type === 'Point' ? feature.geometry.coordinates : undefined;
    if (!c || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) return;
    let [east, north] = c;
    if (wgs && Math.abs(east) <= 180 && Math.abs(north) <= 90) [east, north] = wgs84ToSJTSK(north, east, c[2] ?? 0);
    if (!looksLikeSJTSK(east, north)) return;
    const p = feature.properties ?? {};
    let id = ascii(p.id ?? feature.id ?? '') || `${setId}_${index + 1}`;
    while (used.has(id)) id += '_';
    used.add(id);
    const values: [string, string][] = [];
    for (const [key, label, unit] of VALUE_TEXT) {
      const value = p[key];
      if (value === undefined || value === null || value === '') continue;
      values.push([label, typeof value === 'number' ? `${value}${unit}` : `${ascii(value)}${unit}`]);
    }
    result.push({
      id, name: ascii(p.name ?? id) || id, kind: ascii(p.kind ?? 'candidate') || 'candidate', status: isStatus(p.status) ? p.status : 'open', note: ascii(p.note),
      east, north, z: Number.isFinite(c[2]) ? c[2] : null, depth: typeof p.depth_m === 'number' && Number.isFinite(p.depth_m) ? p.depth_m : null, values,
      images: Array.isArray(p.images) ? p.images.filter((image): image is string => typeof image === 'string') : [],
    });
  });
  return result;
}

const IMAGE_TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** Where the package is in a ZIP: at its root, in a folder, or as a *_loch.zip inside a whole AnLidar export. */
export function findPackage(names: string[]): { geojson?: string; nested?: string } {
  if (names.includes(CANDIDATE_FILE)) return { geojson: CANDIDATE_FILE };
  const inFolder = names.find(name => name.endsWith(`/${CANDIDATE_FILE}`));
  if (inFolder) return { geojson: inFolder };
  const nested = names.find(name => /_loch\.zip$/i.test(name)) ?? names.find(name => /\.zip$/i.test(name));
  return nested ? { nested } : {};
}
/** Does this ZIP hold LiDAR candidates (directly or as a package inside an AnLidar export)? */
export const holdsCandidates = (names: string[]) => Boolean(findPackage(names).geojson || names.some(name => /_loch\.zip$/i.test(name)));

/**
 * A package picked or dropped: the ZIP with candidates.geojson and its images. A whole AnLidar
 * export (folder with the .th, profiles, point clouds and the *_loch.zip) works too: only the
 * package inside is read, the point clouds are not loaded.
 */
export async function readCandidatePackage(file: Blob & { name?: string }, now = new Date(), depth = 0): Promise<CandidatePackage> {
  const items = await zipDirectory(file);
  if (!items.length) throw new Error('Not a ZIP file.');
  const where = findPackage(items.map(item => item.name));
  if (!where.geojson && where.nested && depth < 2) {
    const inner = items.find(item => item.name === where.nested)!;
    return readCandidatePackage(Object.assign(new Blob([(await zipEntry(file, inner)) as Uint8Array<ArrayBuffer>]), { name: inner.name.split('/').pop() }), now, depth + 1);
  }
  if (!where.geojson) throw new Error(`No ${CANDIDATE_FILE} in the package (export from AnLidar with the Loch.js option on).`);
  const folder = where.geojson.slice(0, where.geojson.length - CANDIDATE_FILE.length), byName = new Map<string, ZipItem>(items.map(item => [item.name, item]));
  const text = new TextDecoder().decode(await zipEntry(file, byName.get(where.geojson)!));
  const json = JSON.parse(text);
  const meta = json.anlidar ?? {};
  const name = ascii(json.name) || ascii((file.name ?? 'candidates').replace(/(_loch)?\.zip$/i, '')) || 'candidates';
  const id = name;
  const candidates = parseCandidates(text, id);
  if (!candidates.length) throw new Error('The package has no candidates in S-JTSK.');
  const images = new Map<string, Blob>();
  for (const candidate of candidates) {
    candidate.images = candidate.images.filter(path => byName.has(folder + path) && /\.(jpe?g|png|webp)$/i.test(path));
    for (const path of candidate.images) {
      if (images.has(path)) continue;
      images.set(path, new Blob([(await zipEntry(file, byName.get(folder + path)!)) as Uint8Array<ArrayBuffer>], { type: IMAGE_TYPES[path.split('.').pop()!.toLowerCase()] ?? 'image/jpeg' }));
    }
  }
  const source = [meta.app && `${ascii(meta.app)} ${ascii(meta.version)}`.trim(), ascii(meta.area), meta.created && ascii(String(meta.created).slice(0, 10))].filter(Boolean).join(', ');
  return { set: { id, name, imported: now.toISOString(), source, visible: true, candidates }, images };
}

/** A package imported again keeps what was set in the field for the same candidates. */
export function keepFieldStatus(next: CandidateSet, previous: CandidateSet | undefined) {
  if (!previous) return next;
  const old = new Map(previous.candidates.map(candidate => [candidate.id, candidate]));
  for (const candidate of next.candidates) {
    const before = old.get(candidate.id);
    if (before?.fieldStatus) { candidate.fieldStatus = before.fieldStatus; candidate.fieldDate = before.fieldDate; }
  }
  next.visible = previous.visible;
  return next;
}

/** Label beside the dot: the name without the package name in front. */
export function shortName(set: CandidateSet, candidate: Candidate) {
  return candidate.name.startsWith(`${set.name}_`) ? candidate.name.slice(set.name.length + 1) : candidate.name;
}

/** Statuses set in the field, for AnLidar or a spreadsheet: one row per candidate. */
export function statusCsv(sets: CandidateSet[]) {
  const rows = ['package;id;kind;status;field_status;field_date;east;north;z'];
  for (const set of sets) for (const c of set.candidates) {
    rows.push([set.name, c.id, c.kind, statusOf(c), c.fieldStatus ?? '', c.fieldDate ?? '', c.east.toFixed(2), c.north.toFixed(2), c.z === null ? '' : c.z.toFixed(2)].join(';'));
  }
  return rows.join('\r\n') + '\r\n';
}

/** Packages and their images stay on this device (IndexedDB) until removed. */
export class CandidateStore {
  private db?: Promise<IDBDatabase>;
  constructor(private name = 'loch.js-candidates', private factory: IDBFactory | undefined = globalThis.indexedDB) {}
  private open() {
    this.db ??= new Promise((resolve, reject) => {
      if (!this.factory) { reject(new Error('This browser cannot store candidates (IndexedDB unavailable).')); return; }
      const request = this.factory.open(this.name, 1);
      request.onupgradeneeded = () => { request.result.createObjectStore('sets', { keyPath: 'id' }); request.result.createObjectStore('images'); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Could not open candidate storage.'));
    });
    return this.db;
  }
  private async run<T>(stores: string[], mode: IDBTransactionMode, action: (transaction: IDBTransaction) => IDBRequest<T> | void) {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(stores, mode), request = action(transaction);
      transaction.oncomplete = () => resolve(request ? request.result : undefined as T);
      transaction.onerror = () => reject(transaction.error ?? new Error('Candidate storage failed.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Candidate storage was aborted (storage full?).'));
    });
  }
  list() { return this.run<CandidateSet[]>(['sets'], 'readonly', t => t.objectStore('sets').getAll() as IDBRequest<CandidateSet[]>); }
  putSet(set: CandidateSet) { return this.run(['sets'], 'readwrite', t => t.objectStore('sets').put(set)); }
  async put(pack: CandidatePackage) {
    await this.removeImages(pack.set.id);
    await this.run(['sets', 'images'], 'readwrite', t => {
      t.objectStore('sets').put(pack.set);
      for (const [path, blob] of pack.images) t.objectStore('images').put(blob, `${pack.set.id}/${path}`);
    });
    try { await navigator.storage?.persist?.(); } catch { /* Not supported. */ }
  }
  image(setId: string, path: string) { return this.run<Blob | undefined>(['images'], 'readonly', t => t.objectStore('images').get(`${setId}/${path}`) as IDBRequest<Blob | undefined>); }
  private removeImages(setId: string) {
    return this.run(['images'], 'readwrite', t => t.objectStore('images').delete(IDBKeyRange.bound(`${setId}/`, `${setId}/￿`)));
  }
  async delete(setId: string) {
    await this.removeImages(setId);
    await this.run(['sets'], 'readwrite', t => t.objectStore('sets').delete(setId));
  }
}
