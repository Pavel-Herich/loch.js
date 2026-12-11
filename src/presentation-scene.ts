/** Only existing loch.js controls are interpreted; other XML attributes stay untouched. */
const checks: Record<string, string> = {
  'scene-vis-centerline': 'lines', 'scene-vis-walls': 'walls', 'scene-vis-surface': 'surface', 'scene-vis-bbox': 'bounding-box', 'scene-vis-indicators': 'indicators',
  'scene-vis-centerline-cave': 'centreline-underground', 'scene-vis-centerline-surface': 'centreline-surface', 'scene-vis-centerline-splay': 'centreline-splay',
  'scene-vis-centerline-duplicate': 'centreline-duplicate', 'scene-vis-centerline-station': 'station-all', 'scene-vis-centerline-entrance': 'station-entrance',
  'scene-vis-centerline-fix': 'station-fixed', 'scene-surface-transparency': 'surface-transparency', 'scene-surface-texture': 'surface-image-overlay',
  'scene-walls-transparency': 'walls-transparency',
};
export const presentationControlIds = [...Object.values(checks), 'surface-opacity', 'walls-opacity', 'station-label', 'centreline-color'];
const truth = (value: string) => value === 'true' || value === '1';
/**
 * A setting of this app beyond Loch's (map layers, SHP layers, field objects), kept with each view
 * as a scene-lochjs-<key> attribute, which Loch leaves alone. blend draws it part way to the next
 * view's value while the camera travels there.
 */
export type ExtraSceneControl = { key: string; capture(): string; apply(value: string): void; blend?(from: string, to: string, t: number): void };
const extras: ExtraSceneControl[] = [];
export function registerSceneControl(control: ExtraSceneControl) {
  const at = extras.findIndex(item => item.key === control.key);
  if (at >= 0) extras[at] = control; else extras.push(control);
}
const extraKey = (control: ExtraSceneControl) => `scene-lochjs-${control.key}`;
// Controls this app does not have (wall transparency and opacity) are neither saved nor applied; their XML stays as it was.
export function captureSceneSettings(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, id] of Object.entries(checks)) {
    const control = document.querySelector<HTMLInputElement>(`#${id}`);
    if (control) result[key] = String(control.checked);
  }
  for (const type of ['surface', 'walls']) {
    const control = document.querySelector<HTMLInputElement>(`#${type}-opacity`);
    if (control) result[`scene-${type}-opacity`] = String(Number(control.value) / 100);
  }
  Object.assign(result, labelSettings(document.querySelector<HTMLSelectElement>('#station-label')!.value));
  result['scene-color-mode'] = '1';
  result['scene-color-apply-centerline'] = String(document.querySelector<HTMLSelectElement>('#centreline-color')!.value === 'altitude');
  for (const control of extras) result[extraKey(control)] = control.capture();
  return result;
}
function setControl(id: string, value: string | boolean) {
  const element = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
  if (!element) return;
  const changed = typeof value === 'boolean' ? (element as HTMLInputElement).checked !== value : element.value !== value;
  if (!changed) return;
  if (typeof value === 'boolean') (element as HTMLInputElement).checked = value; else element.value = value;
  element.dispatchEvent(new Event(id.endsWith('-opacity') ? 'input' : 'change', { bubbles: true }));
}
/** A station-label mode (the select's value) as a view keeps it. */
export function labelSettings(label: string): Record<string, string> {
  return { 'scene-vis-labels': String(label !== 'none'), 'scene-label-comment': String(label === 'comments'), 'scene-label-altitude': String(label === 'altitude'),
    'scene-label-name': String(['number', 'short', 'full'].includes(label)), 'scene-label-survey': String(['short', 'full'].includes(label)) };
}
/** The station-label mode (the select's value) a view's settings ask for; undefined when they ask for none this app has. */
export function labelModeOf(settings: Record<string, string>) {
  const modes = ['comment', 'name', 'altitude'].filter(mode => truth(settings[`scene-label-${mode}`] ?? 'false'));
  if (settings['scene-vis-labels'] !== undefined && !truth(settings['scene-vis-labels'])) return 'none';
  if (modes.length === 1 && (!truth(settings['scene-label-survey'] ?? '') || modes[0] === 'name'))
    return modes[0] === 'comment' ? 'comments' : modes[0] === 'altitude' ? 'altitude' : truth(settings['scene-label-survey'] ?? '') ? 'full' : 'number';
  if (modes.length === 0 && settings['scene-label-name'] !== undefined && !truth(settings['scene-label-survey'] ?? '')) return 'none';
  return undefined;
}
/**
 * Switches that fade while the camera travels between two views that set them differently (walls,
 * the centreline and its parts, station dots and symbols, labels, indicators, overlays): `fade` gets
 * how far it shows (1 → 0 going off, 0 → 1 coming on), and undefined when the fade is over.
 */
export type SceneFade = { key: string; fade(amount: number | undefined, on: Record<string, string>): void };
const fades: SceneFade[] = [];
const fading = new Set<SceneFade>();
export function registerSceneFade(fade: SceneFade) {
  const at = fades.findIndex(item => item.key === fade.key);
  if (at >= 0) fades[at] = fade; else fades.push(fade);
}
/** Ends every fade (a view reached, playback or a film stopped): the switches show as they are set. */
export function endSceneFades() {
  for (const fade of fading) fade.fade(undefined, {});
  fading.clear();
}
export function applySceneSettings(settings: Record<string, string>) {
  endSceneFades();
  for (const [key, id] of Object.entries(checks)) if (settings[key] !== undefined) setControl(id, truth(settings[key]));
  for (const type of ['surface', 'walls']) {
    const key = `scene-${type}-opacity`, opacity = Number(settings[key]);
    if (settings[key] !== undefined && Number.isFinite(opacity)) setControl(`${type}-opacity`, String(Math.max(0, Math.min(1, opacity)) * 100));
  }
  if (settings['scene-color-apply-centerline'] !== undefined || settings['scene-color-mode'] !== undefined) {
    const mode = settings['scene-color-mode'];
    if (mode === undefined || mode === '0' || mode === '1') setControl('centreline-color', settings['scene-color-apply-centerline'] !== undefined && !truth(settings['scene-color-apply-centerline']) || mode === '0' ? 'default' : 'altitude');
  }
  const label = labelModeOf(settings);
  if (label !== undefined) setControl('station-label', label);
  for (const control of extras) { const value = settings[extraKey(control)]; if (value !== undefined) control.apply(value); }
}
/**
 * While the camera travels from one view to the next (t from 0 to 1): the surface fades from the
 * first view's visibility and opacity to the next one's (transparent while it does), and the extra
 * settings blend; switches change when the camera arrives.
 */
export function blendSceneSettings(from: Record<string, string>, to: Record<string, string>, t: number) {
  if (!(t > 0)) { endSceneFades(); return; }
  const amount = Math.min(1, t);
  for (const fade of fades) {
    const first = from[fade.key], next = to[fade.key];
    if (first !== undefined && next !== undefined && truth(first) !== truth(next)) {
      fade.fade(truth(first) ? 1 - amount : amount, truth(first) ? from : to); fading.add(fade);
    } else if (fading.delete(fade)) fade.fade(undefined, {});
  }
  const shown = (settings: Record<string, string>) => {
    if (settings['scene-vis-surface'] !== undefined && !truth(settings['scene-vis-surface'])) return 0;
    if (!truth(settings['scene-surface-transparency'] ?? 'false')) return 1;
    const opacity = Number(settings['scene-surface-opacity'] ?? 1);
    return Number.isFinite(opacity) ? Math.max(0, Math.min(1, opacity)) : 1;
  };
  const a = shown(from), b = shown(to);
  if (a !== b && from['scene-vis-surface'] !== undefined && to['scene-vis-surface'] !== undefined) {
    const value = a + (b - a) * Math.min(1, t);
    setControl('surface', true); setControl('surface-transparency', value < 1);
    setControl('surface-opacity', String(Math.round(value * 100)));
  }
  for (const control of extras) {
    const key = extraKey(control), first = from[key], next = to[key];
    if (control.blend && first !== undefined && next !== undefined && first !== next) control.blend(first, next, Math.min(1, t));
  }
}
export function snapshotPresentationControls() {
  const values = presentationControlIds.filter(id => document.getElementById(id)).map(id => {
    const element = document.getElementById(id) as HTMLInputElement | HTMLSelectElement;
    return [id, element instanceof HTMLInputElement && element.type === 'checkbox' ? element.checked : element.value] as const;
  });
  const extraValues = extras.map(control => [control, control.capture()] as const);
  return () => { for (const [id, value] of values) setControl(id, value); for (const [control, value] of extraValues) control.apply(value); };
}

/** Names for the context menu's list: station-label modes and map layers (by their ids, and all there are). */
export type SceneNames = { label?(mode: string): string; labels?: [string, string][]; layer?(id: string): string; layers?: [string, string][] };
/** How a row of a view's settings is changed in its menu, and the value it has. */
export type SceneControl =
  | { type: 'toggle'; value: boolean }
  | { type: 'select'; value: string; options: [string, string][] }
  | { type: 'range'; value: number; min: number; max: number; step: number; unit: string }
  | { type: 'maps'; value: [string, number][]; options: [string, string][] };
export type SceneValue = boolean | string | number | [string, number][];
/** A setting a view keeps: its name, its value in words, its attributes, and how to change it (the attributes a new value gives). */
export type SceneRow = { name: string; value: string; keys: string[]; control?: SceneControl; set?(value: SceneValue): Record<string, string> };
const LABEL_MODES: [string, string][] = [['none', '(None)'], ['number', 'Number'], ['short', 'Short'], ['full', 'Full'], ['altitude', 'Altitude'], ['comments', 'Comments']];
/**
 * A view's kept settings as rows of a list, in the order of the menus: what the view shows with
 * Scene changes. Settings the view does not keep are left out.
 */
export function describeScene(settings: Record<string, string>, names: SceneNames = {}): SceneRow[] {
  const rows: SceneRow[] = [];
  const add = (row: SceneRow) => rows.push(row);
  const onOff = (name: string, key: string) => {
    if (settings[key] === undefined) return;
    const on = truth(settings[key]);
    add({ name, value: on ? 'on' : 'off', keys: [key], control: { type: 'toggle', value: on }, set: value => ({ [key]: String(Boolean(value)) }) });
  };
  const fraction = (value: string | undefined) => Math.max(0, Math.min(1, Number(value ?? 1) || 0));
  const percent = (value: string | undefined) => `${Math.round(fraction(value) * 100)} %`;
  onOff('Walls', 'scene-vis-walls');
  onOff('Centreline', 'scene-vis-centerline');
  onOff('Underground shots', 'scene-vis-centerline-cave'); onOff('Surface shots', 'scene-vis-centerline-surface');
  onOff('Splays', 'scene-vis-centerline-splay'); onOff('Duplicates', 'scene-vis-centerline-duplicate');
  if (settings['scene-color-apply-centerline'] !== undefined || settings['scene-color-mode'] !== undefined) {
    const mode = settings['scene-color-mode'], loch = mode !== undefined && mode !== '0' && mode !== '1';
    const altitude = !(mode === '0' || settings['scene-color-apply-centerline'] !== undefined && !truth(settings['scene-color-apply-centerline']));
    add({ name: 'Centreline colour', value: loch ? 'as in Loch' : altitude ? 'altitude' : 'one colour', keys: ['scene-color-mode', 'scene-color-apply-centerline'],
      control: { type: 'select', value: loch ? '' : altitude ? 'altitude' : 'default', options: [...loch ? [['', 'as in Loch'] as [string, string]] : [], ['altitude', 'altitude'], ['default', 'one colour']] },
      set: value => ({ 'scene-color-mode': '1', 'scene-color-apply-centerline': String(value === 'altitude') }) });
  }
  onOff('Station dots', 'scene-vis-centerline-station'); onOff('Entrances', 'scene-vis-centerline-entrance'); onOff('Fixed points', 'scene-vis-centerline-fix');
  if (Object.keys(settings).some(key => key === 'scene-vis-labels' || key.startsWith('scene-label-'))) {
    const mode = labelModeOf(settings), options = names.labels ?? LABEL_MODES;
    add({ name: 'Station labels', value: mode === undefined ? 'as in Loch' : mode === 'none' ? 'none' : names.label?.(mode) ?? mode,
      keys: ['scene-vis-labels', 'scene-label-comment', 'scene-label-altitude', 'scene-label-name', 'scene-label-survey'],
      control: { type: 'select', value: mode ?? '', options: mode === undefined ? [['', 'as in Loch'], ...options] : options },
      set: value => labelSettings(String(value)) });
  }
  if (settings['scene-vis-surface'] !== undefined) {
    const on = truth(settings['scene-vis-surface']), transparent = truth(settings['scene-surface-transparency'] ?? 'false');
    add({ name: 'Surface', value: !on ? 'off' : transparent ? `transparent, opacity ${percent(settings['scene-surface-opacity'])}` : 'opaque',
      keys: ['scene-vis-surface', 'scene-surface-transparency', 'scene-surface-opacity'],
      control: { type: 'select', value: !on ? 'off' : transparent ? 'transparent' : 'opaque', options: [['off', 'off'], ['opaque', 'opaque'], ['transparent', 'transparent']] },
      set: (value): Record<string, string> => value === 'off' ? { 'scene-vis-surface': 'false' } : { 'scene-vis-surface': 'true', 'scene-surface-transparency': String(value === 'transparent') } });
    if (on && transparent) add({ name: 'Surface opacity', value: percent(settings['scene-surface-opacity']), keys: ['scene-surface-opacity'],
      control: { type: 'range', value: Math.round(fraction(settings['scene-surface-opacity']) * 100), min: 0, max: 100, step: 5, unit: ' %' },
      set: value => ({ 'scene-surface-opacity': String(Number(value) / 100) }) });
  }
  onOff('Nearest layer only', 'scene-lochjs-surface-nearest'); onOff('Opaque underside', 'scene-lochjs-surface-opaque-underside');
  onOff('Image overlay', 'scene-surface-texture');
  const brightness = settings['scene-lochjs-surface-brightness'];
  if (brightness !== undefined) {
    const value = Math.round(Number(brightness) || 0);
    add({ name: 'Image brightness', value: `${value > 0 ? '+' : ''}${value} %`, keys: ['scene-lochjs-surface-brightness'],
      control: { type: 'range', value, min: -50, max: 100, step: 5, unit: ' %' }, set: next => ({ 'scene-lochjs-surface-brightness': String(Number(next)) }) });
  }
  const maps = settings['scene-lochjs-maps'];
  if (maps !== undefined) {
    const layers = maps.split(',').filter(Boolean).map(item => { const [id, opacity] = item.split(':'); return [id, fraction(opacity)] as [string, number]; });
    add({ name: 'Map layers', value: layers.map(([id, opacity]) => `${names.layer?.(id) ?? id} ${Math.round(opacity * 100)} %`).join(', ') || 'none', keys: ['scene-lochjs-maps'],
      control: { type: 'maps', value: layers, options: names.layers ?? [] },
      set: value => ({ 'scene-lochjs-maps': (value as [string, number][]).filter(([, opacity]) => opacity > 0).map(([id, opacity]) => `${id}:${opacity}`).join(',') }) });
  }
  onOff('SHP points', 'scene-lochjs-shp'); onOff('Field objects', 'scene-lochjs-objects'); onOff('LiDAR candidates', 'scene-lochjs-candidates');
  onOff('Bounding box', 'scene-vis-bbox'); onOff('Indicators', 'scene-vis-indicators');
  if (settings['scene-walls-transparency'] !== undefined || settings['scene-walls-opacity'] !== undefined)
    add({ name: 'Wall transparency', value: `${truth(settings['scene-walls-transparency'] ?? 'false') ? `on, opacity ${percent(settings['scene-walls-opacity'])}` : 'off'} (kept for Loch)`, keys: ['scene-walls-transparency', 'scene-walls-opacity'] });
  return rows;
}

/**
 * The settings set now (`current`) that some view has otherwise, each with the views' values: for
 * giving every view chosen settings as they are now.
 */
export function differingScene(views: readonly Record<string, string>[], current: Record<string, string>, names: SceneNames = {}) {
  const viewRows = views.map(view => new Map(describeScene(view, names).map(row => [row.name, row])));
  return describeScene(current, names).filter(row => row.set && row.name !== 'Surface opacity').flatMap(row => {
    const values = viewRows.map(rows => rows.get(row.name)?.value);
    const differing = row.keys.some(key => views.some(view => view[key] !== undefined && view[key] !== current[key]));
    if (!differing) return [];
    const counts = new Map<string, number>();
    for (const value of values) if (value !== undefined) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [{ ...row, views: [...counts].map(([value, count]) => `${value} (${count})`).join(', ') }];
  });
}
/** These settings (by their keys) as they are now, for every view. */
export function sceneValues(current: Record<string, string>, keys: readonly string[]) {
  return Object.fromEntries(keys.filter(key => current[key] !== undefined).map(key => [key, current[key]]));
}
