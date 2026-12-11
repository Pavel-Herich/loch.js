export type LxaCamera = { facing: number; tilt: number; center: [number, number, number]; distance: number; focus: number; perspective: boolean };
export type LxaView = LxaCamera & { name: string; duration: number; rotations: number; rotationDuration: number; walker: boolean; transition: boolean; scene: Record<string, string>;
  /** Seconds the picture stands still on arrival at this view (a `hold` attribute, which Loch leaves alone). */
  hold?: number };
/** A symbol for an animation label (none: the text alone). */
export type LabelIcon = 'none' | 'peak' | 'entrance' | 'spring' | 'sinkhole' | 'ponor' | 'point';
export const LABEL_ICONS: LabelIcon[] = ['peak', 'entrance', 'spring', 'sinkhole', 'ponor', 'point', 'none'];
/**
 * A label pinned to a place of the model (S-JTSK, as the views' cameras), shown from the camera's
 * arrival at view `from` until it reaches the view after `to` (indices), fading in and out; or
 * from `delay` seconds after that arrival, for `length` seconds (e.g. during a hold).
 */
/** Water: rain falling over an area, or water flowing along a line (from its first point to its last). */
export type WaterColour = 'blue' | 'turquoise' | 'muddy';
export const WATER_COLOURS: WaterColour[] = ['blue', 'turquoise', 'muddy'];
export type AnimationEffect = {
  kind: 'rain' | 'flow'; name?: string;
  /** S-JTSK: rain, the outline of the area; flow, the line the water follows. */
  points: [number, number, number][];
  from: number; to: number; delay?: number; length?: number;
  /** Rain 0–4 from drizzle to a downpour; flow 1–4 from a trickle to a flood. */
  intensity: number;
  /** Rain: how high above the ground the drops start (m; none: from the size of the area). */
  height?: number;
  /** Flow: the width of the water (m; none: 1 m) and the seconds it takes from start to end (none: 8). */
  width?: number; duration?: number; colour?: WaterColour;
  /** Flow: the Bézier handles of each point (offsets before and after it; none: smooth), and whether it runs on the surface (laid on the terrain) or under it. */
  handles?: [[number, number, number], [number, number, number]][];
  ground?: 'surface' | 'under';
  /** Flow under the surface: shown through the transparent surface as the cave is (none: yes). */
  through?: boolean;
  /** Flow under the surface: its height straight from point to point (none), or a Bézier curve in 3D with its handles ('curve'). */
  heights?: 'curve';
  /** Flow: hidden where the terrain stands between it and the camera, also through a transparent surface (none: yes). */
  hide?: boolean;
};
export type AnimationLabel = {
  /** The text; Enter starts a new line. */
  text: string;
  /** A bold heading above the text (optional). */
  title?: string;
  icon: LabelIcon; position: [number, number, number]; from: number; to: number;
  /** The card moved from its place above the anchor: px right and up. */
  offset?: [number, number];
  /** Hidden while terrain stands between it and the camera (true unless stored as false). */
  hide?: boolean;
  /** Seconds after the arrival at `from` it appears (0: on arrival). */
  delay?: number;
  /** Seconds it stays (none: until the camera reaches the view after `to`). */
  length?: number };
export const DEFAULT_LXA_CAMERA: LxaCamera = { facing: 0, tilt: 0, center: [0, 0, 0], distance: 10, focus: 50, perspective: true };
const cameraFields = ['CameraFacing', 'CameraTilt', 'CameraCenterX', 'CameraCenterY', 'CameraCenterZ', 'CameraDistance', 'CameraFocus', 'CameraPerspective'];
const children = (element: Element) => Array.from(element.childNodes).filter((node): node is Element => node.nodeType === 1);
const truth = (value: string | null) => value === 'true' || value === '1';
const positive = (value: string | null, fallback: number) => value !== null && Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : fallback;
const integer = (value: string | null) => value !== null && value.trim() && Number.isSafeInteger(Number(value)) ? Number(value) : 0;

/** Retain the XML document so unknown attributes/elements survive every edit and save. */
export class Presentation {
  private constructor(readonly document: XMLDocument, private defaults: LxaCamera) {}
  static parse(xml: string, defaults = DEFAULT_LXA_CAMERA) {
    if (xml.length > 5 * 1024 * 1024 || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('Invalid or oversized animation XML');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.documentElement?.tagName !== 'LochPresentation' || doc.getElementsByTagName('parsererror').length) throw new Error('Invalid Loch animation (.lxa) file');
    const result = new Presentation(doc, defaults);
    if (result.elements.length > 10000) throw new Error('Animation has too many views');
    result.views(); // Validate before replacing an existing animation.
    return result;
  }
  static create() { return Presentation.parse('<LochPresentation loop-animation="true" scene-changes="false"/>'); }
  private get root() { return this.document.documentElement; }
  private get elements() { return children(this.root).filter(node => node.tagName === 'Scene'); }
  get count() { return this.elements.length; }
  get loop() { return !['false', '0'].includes(this.root.getAttribute('loop-animation') ?? 'true'); }
  set loop(value: boolean) { this.root.setAttribute('loop-animation', String(value)); }
  get sceneChanges() { return truth(this.root.getAttribute('scene-changes')); }
  set sceneChanges(value: boolean) { this.root.setAttribute('scene-changes', String(value)); }
  /** Text shown at the bottom of the film instead of the model's name (an attribute Loch leaves alone). */
  get caption() { return this.root.getAttribute('caption') ?? ''; }
  set caption(value: string) { if (value.trim()) this.root.setAttribute('caption', value); else this.root.removeAttribute('caption'); }
  /** Labels, kept as LochJsLabel elements (which Loch leaves alone). */
  labels(): AnimationLabel[] {
    const count = this.count;
    return children(this.root).filter(node => node.tagName === 'LochJsLabel').map(node => {
      const index = (name: string) => Math.max(0, Math.min(Math.max(0, count - 1), integer(node.getAttribute(name))));
      const icon = node.getAttribute('icon') as LabelIcon;
      const dx = Number(node.getAttribute('dx')) || 0, dy = Number(node.getAttribute('dy')) || 0;
      return { text: node.getAttribute('text') ?? '', ...(node.getAttribute('title') ? { title: node.getAttribute('title')! } : {}),
        ...(dx || dy ? { offset: [dx, dy] as [number, number] } : {}), icon: LABEL_ICONS.includes(icon) ? icon : 'peak',
        position: (['x', 'y', 'z'] as const).map(axis => Number(node.getAttribute(axis)) || 0) as [number, number, number],
        from: Math.min(index('from'), index('to')), to: Math.max(index('from'), index('to')), hide: node.getAttribute('hide') !== 'false',
        ...(Number(node.getAttribute('delay')) > 0 ? { delay: Number(node.getAttribute('delay')) } : {}),
        ...(Number(node.getAttribute('length')) > 0 ? { length: Number(node.getAttribute('length')) } : {}) };
    });
  }
  setLabels(labels: AnimationLabel[]) {
    for (const node of children(this.root).filter(item => item.tagName === 'LochJsLabel')) this.root.removeChild(node);
    for (const label of labels) {
      const node = this.document.createElement('LochJsLabel');
      for (const [name, value] of Object.entries({ text: label.text, icon: label.icon, x: label.position[0].toFixed(3), y: label.position[1].toFixed(3),
        z: label.position[2].toFixed(3), from: label.from, to: label.to, hide: label.hide !== false })) node.setAttribute(name, String(value));
      if (label.title?.trim()) node.setAttribute('title', label.title.trim());
      if (label.offset && (label.offset[0] || label.offset[1])) { node.setAttribute('dx', String(Math.round(label.offset[0]))); node.setAttribute('dy', String(Math.round(label.offset[1]))); }
      if (label.delay && label.delay > 0) node.setAttribute('delay', String(label.delay));
      if (label.length && label.length > 0) node.setAttribute('length', String(label.length));
      this.root.appendChild(node);
    }
  }
  /** Water effects (rain over an area, water flowing along a line), kept as LochJsEffect elements. */
  effects(): AnimationEffect[] {
    const number = (value: string | null, fallback: number) => value !== null && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : fallback;
    return children(this.root).filter(node => node.tagName === 'LochJsEffect').flatMap(node => {
      const kind = node.getAttribute('kind') === 'flow' ? 'flow' as const : 'rain' as const;
      const points = (node.getAttribute('points') ?? '').split(';').map(point => point.trim().split(/[\s,]+/).map(Number))
        .filter(point => point.length === 3 && point.every(Number.isFinite)) as [number, number, number][];
      if (points.length < (kind === 'rain' ? 3 : 2)) return [];
      const effect: AnimationEffect = { kind, points, from: Math.max(0, Math.round(number(node.getAttribute('from'), 0))), to: Math.max(0, Math.round(number(node.getAttribute('to'), 0))),
        intensity: Math.max(kind === 'rain' ? 0 : 1, Math.min(4, Math.round(number(node.getAttribute('intensity'), 2)))) };
      const handles = (node.getAttribute('handles') ?? '').split(';').map(pair => pair.trim().split(/[\s,]+/).map(Number)).filter(pair => pair.length === 6 && pair.every(Number.isFinite));
      if (kind === 'flow' && handles.length === points.length) effect.handles = handles.map(pair => [[pair[0], pair[1], pair[2]], [pair[3], pair[4], pair[5]]]);
      if (kind === 'flow') effect.ground = node.getAttribute('ground') === 'surface' ? 'surface' : 'under';
      if (kind === 'flow' && node.getAttribute('through') === 'false') effect.through = false;
      if (kind === 'flow' && node.getAttribute('heights') === 'curve') effect.heights = 'curve';
      if (kind === 'flow' && node.getAttribute('hide') === 'false') effect.hide = false;
      const name = node.getAttribute('name'); if (name) effect.name = name;
      const delay = number(node.getAttribute('delay'), 0), length = number(node.getAttribute('length'), 0);
      if (delay > 0) effect.delay = delay;
      if (length > 0) effect.length = length;
      const height = number(node.getAttribute('height'), 0), width = number(node.getAttribute('width'), 0), duration = number(node.getAttribute('duration'), 0);
      if (height > 0) effect.height = height;
      if (width > 0) effect.width = width;
      if (duration > 0) effect.duration = duration;
      const colour = node.getAttribute('colour');
      if (colour && WATER_COLOURS.includes(colour as WaterColour)) effect.colour = colour as WaterColour;
      return [effect];
    });
  }
  setEffects(effects: AnimationEffect[]) {
    for (const node of children(this.root).filter(item => item.tagName === 'LochJsEffect')) this.root.removeChild(node);
    for (const effect of effects) {
      const node = this.document.createElement('LochJsEffect');
      node.setAttribute('kind', effect.kind);
      if (effect.name?.trim()) node.setAttribute('name', effect.name.trim());
      node.setAttribute('points', effect.points.map(point => point.map(value => value.toFixed(3)).join(' ')).join(';'));
      node.setAttribute('intensity', String(effect.intensity));
      if (effect.kind === 'flow' && effect.handles?.length === effect.points.length) node.setAttribute('handles', effect.handles.map(pair => [...pair[0], ...pair[1]].map(value => value.toFixed(3)).join(' ')).join(';'));
      if (effect.kind === 'flow') node.setAttribute('ground', effect.ground === 'surface' ? 'surface' : 'under');
      if (effect.kind === 'flow' && effect.through === false) node.setAttribute('through', 'false');
      if (effect.kind === 'flow' && effect.heights === 'curve') node.setAttribute('heights', 'curve');
      if (effect.kind === 'flow' && effect.hide === false) node.setAttribute('hide', 'false');
      for (const [name, value] of Object.entries({ from: effect.from, to: effect.to, delay: effect.delay, length: effect.length,
        height: effect.height, width: effect.width, duration: effect.duration, colour: effect.colour })) if (value !== undefined && value !== 0) node.setAttribute(name, String(value));
      if (effect.from === 0) node.setAttribute('from', '0');
      if (effect.to === 0) node.setAttribute('to', '0');
      this.root.appendChild(node);
    }
  }
  /** Labels and effects, which both span views, changed together. */
  private respan(change: <T extends { from: number; to: number }>(item: T) => T, labels = this.labels(), effects = this.effects()) {
    this.setLabels(labels.map(change));
    this.setEffects(effects.map(change));
  }
  /** Keep labels and effects on the same views when a view is added (+1 from `index` on) or removed (−1 after it). */
  private shiftLabels(index: number, delta: 1 | -1) {
    const shift = (value: number) => delta > 0 ? (value >= index ? value + 1 : value) : (value > index ? value - 1 : value);
    this.respan(item => ({ ...item, from: shift(item.from), to: shift(item.to) }));
  }
  views(): LxaView[] {
    let fallback = this.defaults;
    return this.elements.map((element, index) => {
      const text = new Map(children(element).map(child => [child.tagName, child.textContent ?? '']));
      const number = (key: string, initial: number) => {
        const raw = text.get(key); if (raw === undefined) return initial;
        if (!raw.trim() || !Number.isFinite(Number(raw))) throw new Error(`Invalid ${key} in animation view ${index + 1}`);
        return Number(raw);
      };
      const camera: LxaCamera = { facing: number('CameraFacing', fallback.facing), tilt: number('CameraTilt', fallback.tilt),
        center: [number('CameraCenterX', fallback.center[0]), number('CameraCenterY', fallback.center[1]), number('CameraCenterZ', fallback.center[2])],
        distance: number('CameraDistance', fallback.distance), focus: number('CameraFocus', fallback.focus),
        perspective: text.has('CameraPerspective') ? text.get('CameraPerspective') === 'true' : fallback.perspective };
      if (camera.distance <= 0 || camera.tilt < -90 || camera.tilt > 90) throw new Error(`Invalid camera in animation view ${index + 1}`);
      camera.focus = Math.max(20, Math.min(2000, camera.focus)); fallback = camera;
      return { ...camera, name: element.getAttribute('name') || String(index).padStart(4, '0'),
        duration: positive(element.getAttribute('duration'), 3), rotations: integer(element.getAttribute('rotations')),
        rotationDuration: positive(element.getAttribute('rotation-duration'), 15), walker: truth(element.getAttribute('walker-mode')),
        transition: truth(element.getAttribute('transition-view')), hold: Math.max(0, Number(element.getAttribute('hold')) || 0), scene: Object.fromEntries(Array.from(element.attributes).filter(attr => attr.name.startsWith('scene-')).map(attr => [attr.name, attr.value])) };
    });
  }
  add(camera: LxaCamera, walker: boolean, scene: Record<string, string>, after = this.count - 1) {
    const node = this.document.createElement('Scene'), elements = this.elements;
    this.root.insertBefore(node, after < 0 ? elements[0] ?? null : elements[after]?.nextSibling ?? null);
    const index = this.elements.indexOf(node);
    if (index < this.count - 1) this.shiftLabels(index, 1);
    this.edit(index, { name: String(index).padStart(4, '0'), duration: 3, rotations: 0, rotationDuration: 15, walker, transition: true });
    this.update(index, camera, walker, scene); return index;
  }
  update(index: number, camera: LxaCamera, walker: boolean, scene: Record<string, string>) {
    const node = this.elements[index]; if (!node) return;
    const values = [camera.facing, camera.tilt, ...camera.center, camera.distance, camera.focus, camera.perspective];
    cameraFields.forEach((name, i) => {
      let child = children(node).find(element => element.tagName === name);
      if (!child) { child = this.document.createElement(name); node.appendChild(child); }
      child.textContent = typeof values[i] === 'boolean' ? String(values[i]) : Number(values[i]).toFixed(4);
    });
    node.setAttribute('walker-mode', String(walker));
    const labelModes = ['comment', 'name', 'altitude'].filter(mode => truth(node.getAttribute(`scene-label-${mode}`)));
    const unsupportedLabels = labelModes.length > 1 || truth(node.getAttribute('scene-label-survey')) && (labelModes.length !== 1 || labelModes[0] !== 'name');
    const unsupportedColor = node.hasAttribute('scene-color-mode') && !['0', '1'].includes(node.getAttribute('scene-color-mode')!);
    for (const [name, value] of Object.entries(scene)) {
      if (unsupportedLabels && name.startsWith('scene-label-') || unsupportedColor && name === 'scene-color-mode') continue;
      node.setAttribute(name, value);
    }
  }
  /** These scene settings in one view. */
  setViewScene(index: number, values: Record<string, string>) {
    const node = this.elements[index];
    if (node) for (const [name, value] of Object.entries(values)) node.setAttribute(name, value);
  }
  /** These scene settings in every view. */
  setScene(values: Record<string, string>) {
    for (const node of this.elements) for (const [name, value] of Object.entries(values)) node.setAttribute(name, value);
  }
  edit(index: number, view: Pick<LxaView, 'name' | 'duration' | 'rotations' | 'rotationDuration' | 'walker' | 'transition' | 'hold'>) {
    const node = this.elements[index]; if (!node) return;
    for (const [name, value] of Object.entries({ name: view.name, duration: view.duration, rotations: view.rotations,
      'rotation-duration': view.rotationDuration, 'walker-mode': view.walker, 'transition-view': view.transition })) node.setAttribute(name, String(value));
    if (view.hold && view.hold > 0) node.setAttribute('hold', String(view.hold)); else node.removeAttribute('hold');
  }
  remove(index: number) {
    const node = this.elements[index];
    if (!node) return;
    // Read before the view goes (labels are clamped to the views there are).
    const labels = this.labels(), effects = this.effects();
    node.parentNode?.removeChild(node);
    this.respan(item => {
      const from = item.from > index ? item.from - 1 : item.from, to = item.to > index || item.to === index && item.to > item.from ? item.to - 1 : item.to;
      return { ...item, from: Math.max(0, Math.min(from, this.count - 1)), to: Math.max(0, Math.min(to, this.count - 1)) };
    }, labels, effects);
  }
  move(index: number, delta: -1 | 1) {
    const elements = this.elements, node = elements[index], other = elements[index + delta];
    if (!node || !other) return index;
    // Labels and effects stay with their views.
    const swap = (value: number) => value === index ? index + delta : value === index + delta ? index : value;
    this.respan(item => { const a = swap(item.from), b = swap(item.to); return { ...item, from: Math.min(a, b), to: Math.max(a, b) }; });
    this.root.insertBefore(node, delta < 0 ? other : other.nextSibling); return index + delta;
  }
  xml() {
    // Line breaks in label texts stay line breaks (browsers that write them raw would let them turn into spaces).
    const xml = new XMLSerializer().serializeToString(this.document)
      .replace(/<LochJsLabel\b[^>]*>/g, tag => tag.replace(/\r/g, '&#13;').replace(/\n/g, '&#10;').replace(/\t/g, '&#9;'));
    return /^<\?xml\b/.test(xml) ? xml : `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`;
  }
}
