import { Matrix4, Vector3, type Camera } from 'three';
import { overlayRatio } from './overlay-ratio';
import { symbolShown, symbolSizeAt } from './station-labels';
import { claimSymbol } from './declutter';
import {
  CandidateStore, keepFieldStatus, kindText, readCandidatePackage, shortName, statusCsv, statusOf,
  STATUS_COLOR, STATUS_GLYPH, STATUS_TEXT, type Candidate, type CandidateSet, type CandidateStatus,
} from './candidates';

type Photo = { name: string; type: string; blob: Blob };
export type CandidateInfo = { title: string; rows: [string, string][]; image?: Promise<Blob | undefined>; images: number; actions: { label: string; run: () => void; primary?: boolean }[] };
type Options = {
  store?: CandidateStore;
  getSymbols: () => { visible: boolean; label: string };
  /** Scene origin in file coordinates when the model is in S-JTSK. */
  getOrigin: () => Vector3 | undefined;
  heightAt: (east: number, north: number) => number | undefined;
  onChange: () => void;
  announce: (text: string, error?: boolean) => void;
  showPhotos: (photos: Photo[], index: number) => void;
  /** New field object at this place, its name and note filled in. */
  recordAt: (title: string, note: string, east: number, north: number, z: number) => void;
  showSymbols: () => void;
};
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
/** Full-size dot radius in CSS pixels. */
const DOT = 3.4;

/** File → LiDAR candidates…: packages from AnLidar drawn as a dot with ?, !, ✓ or ✕ and checked in the field. */
export class LidarCandidates {
  sets: CandidateSet[] = [];
  private store: CandidateStore;
  private visible = $<HTMLInputElement>('#candidates-visible');
  private hideDone = $<HTMLInputElement>('#candidates-hide-done');

  constructor(private options: Options) {
    this.store = options.store ?? new CandidateStore();
    const dialog = $<HTMLDialogElement>('#candidates-dialog'), input = $<HTMLInputElement>('#candidates-file');
    $<HTMLButtonElement>('#candidates-open').addEventListener('click', () => {
      document.querySelectorAll<HTMLDetailsElement>('#menus details').forEach(group => { group.open = false; });
      this.render(); dialog.showModal(); $<HTMLButtonElement>('#candidates-close').focus();
    });
    $<HTMLButtonElement>('#candidates-close').addEventListener('click', () => dialog.close());
    $<HTMLButtonElement>('#candidates-import').addEventListener('click', () => input.click());
    input.addEventListener('change', () => { const file = input.files?.[0]; input.value = ''; if (file) void this.importFile(file); });
    $<HTMLButtonElement>('#candidates-export').addEventListener('click', () => this.exportStatuses());
    this.visible.checked = true;
    this.visible.addEventListener('change', () => options.onChange());
    try { this.hideDone.checked = localStorage.getItem('loch.candidates.hideDone') === '1'; } catch { /* No storage. */ }
    this.hideDone.addEventListener('change', () => {
      try { localStorage.setItem('loch.candidates.hideDone', this.hideDone.checked ? '1' : '0'); } catch { /* No storage. */ }
      this.render(); options.onChange();
    });
    $<HTMLElement>('#candidates-list').addEventListener('change', event => {
      const box = (event.target as HTMLElement).closest<HTMLInputElement>('input[data-set]');
      const set = box && this.sets.find(item => item.id === box.dataset.set);
      if (!set) return;
      set.visible = box.checked; void this.store.putSet(set).catch(() => undefined); options.onChange();
    });
    $<HTMLElement>('#candidates-list').addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-remove]');
      const set = button && this.sets.find(item => item.id === button.dataset.remove);
      if (!button || !set) return;
      // Confirm inside the dialog: browser confirm() is unreliable in installed apps.
      if (button.dataset.armed !== 'true') { button.dataset.armed = 'true'; button.textContent = 'Remove?'; return; }
      this.sets = this.sets.filter(item => item !== set);
      void this.store.delete(set.id).catch(() => undefined);
      this.render(); options.onChange();
    });
    void this.reload();
  }

  async reload() {
    try { this.sets = (await this.store.list()).sort((a, b) => a.imported.localeCompare(b.imported)); } catch { this.sets = []; }
    this.options.onChange();
  }

  /** A package from AnLidar (ZIP with candidates.geojson); the same package again replaces it, keeping field statuses. */
  async importFile(file: File) {
    try {
      const pack = await readCandidatePackage(file);
      const previous = this.sets.find(set => set.id === pack.set.id);
      keepFieldStatus(pack.set, previous);
      try { await this.store.put(pack); } catch { this.options.announce('Candidates kept for this session only (no room on the device).', true); }
      this.sets = [...this.sets.filter(set => set.id !== pack.set.id), pack.set];
      this.visible.checked = true; this.options.showSymbols();
      const origin = this.options.getOrigin();
      this.options.announce(`${pack.set.name}: ${pack.set.candidates.length} LiDAR candidates, ${pack.images.size} images${previous ? ' (replaced, field statuses kept)' : ''}${origin ? '' : '. Open a model in S-JTSK to see them.'}`);
      this.render(); this.options.onChange();
    } catch (error) {
      this.options.announce(`Cannot import candidates: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }

  private shown(candidate: Candidate) {
    const status = statusOf(candidate);
    return !(this.hideDone.checked && (status === 'checked' || status === 'excluded'));
  }
  /** Candidates drawn now: the layer on, the package on, not filtered out. */
  drawable() {
    if (!this.visible.checked || !this.options.getOrigin()) return [];
    return this.sets.filter(set => set.visible).flatMap(set => set.candidates.filter(candidate => this.shown(candidate)).map(candidate => ({ set, candidate })));
  }
  heightOf(candidate: Candidate, fallback: number) {
    return this.options.heightAt(candidate.east, candidate.north) ?? candidate.z ?? fallback;
  }

  draw(canvas: HTMLCanvasElement, camera: Camera, width: number, height: number) {
    const origin = this.options.getOrigin(), symbols = this.options.getSymbols(), items = this.drawable();
    canvas.hidden = !origin || !symbols.visible || !items.length;
    if (canvas.hidden || !origin) return;
    const ratio = overlayRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); }
    const context = canvas.getContext('2d');
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0); context.clearRect(0, 0, width, height);
    camera.updateMatrixWorld();
    const m = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    context.textBaseline = 'middle'; context.lineJoin = 'round';
    for (const { set, candidate } of items) {
      if (!symbolShown(candidate.east, candidate.north)) continue;
      const z = this.heightOf(candidate, origin.z);
      const x = candidate.east - origin.x, y = candidate.north - origin.y, h = z - origin.z;
      const w = m[3] * x + m[7] * y + m[11] * h + m[15];
      if (w <= 0) continue;
      const cx = (m[0] * x + m[4] * y + m[8] * h + m[12]) / w, cy = (m[1] * x + m[5] * y + m[9] * h + m[13]) / w, cz = (m[2] * x + m[6] * y + m[10] * h + m[14]) / w;
      if (Math.abs(cx) > 1.02 || Math.abs(cy) > 1.02 || Math.abs(cz) > 1) continue;
      const sx = (cx + 1) / 2 * width, sy = (1 - cy) / 2 * height, size = symbolSizeAt(w), radius = Math.max(DOT * size, 2);
      if (!claimSymbol(candidate, sx, sy, radius + 3, size)) continue;
      const status = statusOf(candidate), color = STATUS_COLOR[status];
      context.beginPath(); context.arc(sx, sy, radius + 1.3, 0, Math.PI * 2); context.fillStyle = '#09131c'; context.fill();
      context.beginPath(); context.arc(sx, sy, radius, 0, Math.PI * 2); context.fillStyle = color; context.fill();
      // The small mark up and to the right of the dot.
      const font = Math.round(9 + 4 * size), gx = sx + radius + 1, gy = sy - radius - font * 0.35;
      context.font = `700 ${font}px system-ui, sans-serif`; context.lineWidth = 3; context.strokeStyle = '#09131c'; context.fillStyle = color;
      context.strokeText(STATUS_GLYPH[status], gx, gy); context.fillText(STATUS_GLYPH[status], gx, gy);
      const text = symbols.label === 'name' ? shortName(set, candidate) : symbols.label === 'altitude' ? `${Math.round(z)} m` : '';
      if (!text) continue;
      context.font = '11px system-ui, sans-serif';
      const left = gx + context.measureText(STATUS_GLYPH[status]).width + 4;
      context.lineWidth = 3; context.strokeStyle = '#09131c'; context.fillStyle = '#ead9ff';
      context.strokeText(text, left, sy); context.fillText(text, left, sy);
    }
  }

  private setStatus(set: CandidateSet, candidate: Candidate, status: CandidateStatus | undefined) {
    candidate.fieldStatus = status; candidate.fieldDate = status ? new Date().toISOString() : undefined;
    void this.store.putSet(set).catch(() => undefined);
    this.render(); this.options.onChange();
    this.options.announce(`${shortName(set, candidate)}: ${STATUS_TEXT[statusOf(candidate)]}`);
  }

  private async photos(set: CandidateSet, candidate: Candidate) {
    const photos: Photo[] = [];
    for (const path of candidate.images) {
      const blob = await this.store.image(set.id, path).catch(() => undefined);
      if (blob) photos.push({ name: path.split('/').pop()!, type: blob.type || 'image/jpeg', blob });
    }
    return photos;
  }

  /** What the info card shows when a candidate is tapped. */
  info(set: CandidateSet, candidate: Candidate, z: number): CandidateInfo {
    const status = statusOf(candidate), name = shortName(set, candidate);
    const rows: [string, string][] = [
      ['Type', `LiDAR candidate · ${kindText(candidate.kind)}`], ['Status', STATUS_TEXT[status] + (candidate.fieldDate ? ` (${candidate.fieldDate.slice(0, 10)})` : '')],
      ['Package', set.name], ...candidate.values,
      ['x  y', `${candidate.east.toFixed(1)}  ${candidate.north.toFixed(1)}`], ['Altitude', `${z.toFixed(1)} m`], ['Note', candidate.note],
    ];
    const actions: CandidateInfo['actions'] = [];
    if (candidate.images.length) actions.push({ label: candidate.images.length > 1 ? `Images (${candidate.images.length})` : 'Image', primary: true, run: () => void this.photos(set, candidate).then(photos => { if (photos.length) this.options.showPhotos(photos, 0); }) });
    if (status !== 'checked') actions.push({ label: 'Checked', run: () => this.setStatus(set, candidate, 'checked') });
    if (status !== 'interesting') actions.push({ label: 'Interesting', run: () => this.setStatus(set, candidate, 'interesting') });
    if (status !== 'excluded') actions.push({ label: 'Excluded', run: () => this.setStatus(set, candidate, 'excluded') });
    if (candidate.fieldStatus) actions.push({ label: 'Undo status', run: () => this.setStatus(set, candidate, undefined) });
    const values = candidate.values.map(([key, value]) => `${key} ${value}`).join(', ');
    actions.push({ label: 'Record as field object', run: () => this.options.recordAt(candidate.name, `LiDAR candidate ${candidate.name}${values ? `: ${values}` : ''}`, candidate.east, candidate.north, z) });
    return { title: name, rows, images: candidate.images.length, image: candidate.images.length ? this.store.image(set.id, candidate.images[0]).catch(() => undefined) : undefined, actions };
  }

  private exportStatuses() {
    if (!this.sets.length) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([statusCsv(this.sets)], { type: 'text/csv' }));
    const now = new Date(), pad = (value: number) => String(value).padStart(2, '0');
    link.download = `lidar_candidates_${pad(now.getFullYear() % 100)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }

  private render() {
    const list = $<HTMLElement>('#candidates-list');
    $<HTMLElement>('#candidates-empty').hidden = this.sets.length > 0;
    $<HTMLButtonElement>('#candidates-export').disabled = !this.sets.length;
    list.replaceChildren(...this.sets.map(set => {
      const row = document.createElement('li'), label = document.createElement('label'), box = document.createElement('input');
      box.type = 'checkbox'; box.checked = set.visible; box.dataset.set = set.id;
      const name = document.createElement('span'); name.className = 'candidates-name'; name.textContent = set.name;
      label.append(box, name);
      const counts = document.createElement('span'); counts.className = 'candidates-counts';
      const by = (status: CandidateStatus) => set.candidates.filter(candidate => statusOf(candidate) === status).length;
      counts.textContent = (['open', 'interesting', 'checked', 'excluded'] as CandidateStatus[]).map(status => `${STATUS_GLYPH[status]} ${by(status)}`).join('  ');
      const source = document.createElement('span'); source.className = 'candidates-source'; source.textContent = set.source;
      const remove = document.createElement('button'); remove.type = 'button'; remove.dataset.remove = set.id; remove.textContent = 'Remove';
      row.append(label, counts, source, remove); return row;
    }));
  }
}
