export type LxaCamera = { facing: number; tilt: number; center: [number, number, number]; distance: number; focus: number; perspective: boolean };
export type LxaView = LxaCamera & { name: string; duration: number; rotations: number; rotationDuration: number; walker: boolean; transition: boolean; scene: Record<string, string>;
  /** Seconds the picture stands still on arrival at this view (a `hold` attribute, which Loch leaves alone). */
  hold?: number };
/** A symbol for an animation label (none: the text alone). */
export type LabelIcon = 'none' | 'peak' | 'entrance' | 'spring' | 'sinkhole' | 'point';
export const LABEL_ICONS: LabelIcon[] = ['peak', 'entrance', 'spring', 'sinkhole', 'point', 'none'];
/**
 * A label pinned to a place of the model (S-JTSK, as the views' cameras), shown from the camera's
 * arrival at view `from` until it reaches the view after `to` (indices), fading in and out; or
 * from `delay` seconds after that arrival, for `length` seconds (e.g. during a hold).
 */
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
  /** Keep labels on the same views when a view is added (+1 from `index` on) or removed (−1 after it). */
  private shiftLabels(index: number, delta: 1 | -1) {
    this.setLabels(this.labels().map(label => {
      const shift = (value: number) => delta > 0 ? (value >= index ? value + 1 : value) : (value > index ? value - 1 : value);
      return { ...label, from: shift(label.from), to: shift(label.to) };
    }));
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
  edit(index: number, view: Pick<LxaView, 'name' | 'duration' | 'rotations' | 'rotationDuration' | 'walker' | 'transition' | 'hold'>) {
    const node = this.elements[index]; if (!node) return;
    for (const [name, value] of Object.entries({ name: view.name, duration: view.duration, rotations: view.rotations,
      'rotation-duration': view.rotationDuration, 'walker-mode': view.walker, 'transition-view': view.transition })) node.setAttribute(name, String(value));
    if (view.hold && view.hold > 0) node.setAttribute('hold', String(view.hold)); else node.removeAttribute('hold');
  }
  remove(index: number) {
    const node = this.elements[index];
    if (!node) return;
    const labels = this.labels(); node.parentNode?.removeChild(node);
    this.setLabels(labels.map(label => ({ ...label, from: label.from > index ? label.from - 1 : label.from, to: label.to > index || label.to === index && label.to > label.from ? label.to - 1 : label.to }))
      .map(label => ({ ...label, from: Math.max(0, Math.min(label.from, this.count - 1)), to: Math.max(0, Math.min(label.to, this.count - 1)) })));
  }
  move(index: number, delta: -1 | 1) {
    const elements = this.elements, node = elements[index], other = elements[index + delta];
    if (!node || !other) return index;
    // Labels stay with their views.
    const swap = (value: number) => value === index ? index + delta : value === index + delta ? index : value;
    this.setLabels(this.labels().map(label => { const a = swap(label.from), b = swap(label.to); return { ...label, from: Math.min(a, b), to: Math.max(a, b) }; }));
    this.root.insertBefore(node, delta < 0 ? other : other.nextSibling); return index + delta;
  }
  xml() {
    // Line breaks in label texts stay line breaks (browsers that write them raw would let them turn into spaces).
    const xml = new XMLSerializer().serializeToString(this.document)
      .replace(/<LochJsLabel\b[^>]*>/g, tag => tag.replace(/\r/g, '&#13;').replace(/\n/g, '&#10;').replace(/\t/g, '&#9;'));
    return /^<\?xml\b/.test(xml) ? xml : `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`;
  }
}
