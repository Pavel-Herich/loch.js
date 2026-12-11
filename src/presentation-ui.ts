import { LABEL_ICONS, Presentation, WATER_COLOURS, type AnimationEffect, type AnimationLabel, type LabelIcon, type LxaCamera, type WaterColour } from './presentation';
import { flowPath, lineLength, planArea, type ShownEffect } from './water-effects';

/** A used button lights up for a moment (also after a tap, where :active hardly shows). */
export function flashButton(target: Element | null) {
  const button = target?.closest?.('button');
  if (!button || button.disabled) return;
  button.classList.remove('used'); void button.offsetWidth; button.classList.add('used');
  setTimeout(() => button.classList.remove('used'), 350);
}
const effectDialogElement = () => globalThis.document.querySelector<HTMLDialogElement>('#effect-dialog');
import type { PositionLabel } from './station-labels';
import { PresentationTimeline, type PresentationPose } from './presentation-timeline';
import { PresentationPlayer } from './presentation-player';
import { applySceneSettings, blendSceneSettings, captureSceneSettings, describeScene, differingScene, sceneValues, type SceneRow, type SceneValue } from './presentation-scene';
import { initializeSaveFile } from './save-image';
import { readPresentationXml } from './presentation-file';

type Host = { capture(): LxaCamera; walker(): boolean; apply(pose: PresentationPose): void; canPlay(): boolean;
  playing(active: boolean): void; error(error: unknown, file?: File): void;
  /** Overall speed (1 = as saved): every duration is divided by it for playing and exporting; the file keeps its own. */
  speed?(): number;
  /** A place picked in the model (S-JTSK), for a label; undefined when cancelled. */
  pick?(): Promise<[number, number, number] | undefined>;
  /** The open model's name, offered as the animation's file name until it has one of its own. */
  modelName?(): string;
  /**
   * Points clicked in the model (S-JTSK) for an area (rain) or a Bézier curve (flow), starting
   * from an effect's own when it is edited; undefined when cancelled.
   */
  pickPath?(kind: 'rain' | 'flow', start?: AnimationEffect): Promise<{ points: [number, number, number][]; handles?: AnimationEffect['handles']; ground?: 'surface' | 'under' } | undefined>;
  /** The view must be drawn again (water paused or let run). */
  redraw?(): void;
  /** A map layer's name by its id, and all the map layers there are (for the list of a view's settings). */
  layerName?(id: string): string;
  layers?(): [string, string][] };
export function initializePresentation(host: Host) {
  let document = Presentation.create(), timeline = new PresentationTimeline([], true), filename = '', dirty = false, appliedScene = -1;
  const panel = globalThis.document.querySelector<HTMLDialogElement>('#presentation-panel')!;
  const panelToggle = globalThis.document.querySelector<HTMLButtonElement>('#animation-toggle')!;
  const list = globalThis.document.querySelector<HTMLSelectElement>('#presentation-views')!;
  const loop = globalThis.document.querySelector<HTMLInputElement>('#presentation-loop')!;
  const sceneChanges = globalThis.document.querySelector<HTMLInputElement>('#presentation-scene-changes')!;
  const caption = globalThis.document.querySelector<HTMLInputElement>('#presentation-caption');
  const title = globalThis.document.querySelector<HTMLElement>('#presentation-title')!;
  const summary = globalThis.document.querySelector<HTMLElement>('#presentation-summary')!;
  const checkbox = globalThis.document.querySelector<HTMLInputElement>('#play-presentation')!;
  const play = globalThis.document.querySelector<HTMLButtonElement>('#presentation-play')!;
  const input = globalThis.document.querySelector<HTMLInputElement>('#presentation-file')!;
  const edit = globalThis.document.querySelector<HTMLDialogElement>('#presentation-edit-dialog')!;
  const fields = Object.fromEntries(['name', 'duration', 'hold', 'rotations', 'rotation-duration', 'walker', 'transition'].map(name =>
    [name, globalThis.document.querySelector<HTMLInputElement>(`#presentation-${name}`)!])) as Record<string, HTMLInputElement>;
  const player = new PresentationPlayer(pose => {
    if (document.sceneChanges && appliedScene !== pose.sceneIndex) { applySceneSettings(timeline.views[pose.sceneIndex].scene); appliedScene = pose.sceneIndex; }
    if (document.sceneChanges && pose.nextIndex !== undefined && pose.nextIndex !== pose.sceneIndex)
      blendSceneSettings(timeline.views[pose.sceneIndex].scene, timeline.views[pose.nextIndex].scene, pose.blend ?? 0);
    host.apply(pose);
    if (list.selectedIndex !== pose.sceneIndex) list.selectedIndex = pose.sceneIndex;
  }, active => { checkbox.checked = active; play.textContent = active ? 'Stop' : 'Play'; host.playing(active); });
  function refresh() {
    const selected = list.selectedIndex >= 0, ready = host.canPlay();
    panelToggle.hidden = !timeline.views.length;
    panelToggle.setAttribute('aria-pressed', String(panel.open));
    panelToggle.setAttribute('aria-expanded', String(panel.open));
    panelToggle.title = panel.open ? 'Hide animation' : 'Show animation';
    panelToggle.setAttribute('aria-label', panelToggle.title);
    play.disabled = checkbox.disabled = !ready || !timeline.views.length;
    for (const id of ['mark', 'hold-add', 'update']) { const button = panel.querySelector<HTMLButtonElement>(`#presentation-${id}`); if (button) button.disabled = !ready || id === 'update' && !selected; }
    for (const id of ['edit', 'delete', 'up', 'down']) panel.querySelector<HTMLButtonElement>(`#presentation-${id}`)!.disabled = !selected
      || id === 'up' && list.selectedIndex === 0 || id === 'down' && list.selectedIndex === timeline.views.length - 1;
    panel.querySelector<HTMLButtonElement>('#presentation-save')!.disabled = !timeline.views.length;
    if (labelList) {
      labelAdd!.disabled = !ready || !timeline.views.length || !host.pick;
      labelEdit!.disabled = labelDelete!.disabled = labelList.selectedIndex < 0;
    }
    if (effectList) {
      for (const id of ['rain', 'flow']) panel.querySelector<HTMLButtonElement>(`#effect-${id}`)!.disabled = !ready || !timeline.views.length || !host.pickPath;
      panel.querySelector<HTMLButtonElement>('#effect-edit')!.disabled = panel.querySelector<HTMLButtonElement>('#effect-delete')!.disabled = effectList.selectedIndex < 0;
    }
  }
  // Labels pinned to the model, shown between two views.
  const labelList = globalThis.document.querySelector<HTMLSelectElement>('#presentation-labels');
  const labelAdd = globalThis.document.querySelector<HTMLButtonElement>('#label-add');
  const labelEdit = globalThis.document.querySelector<HTMLButtonElement>('#label-edit');
  const labelDelete = globalThis.document.querySelector<HTMLButtonElement>('#label-delete');
  const labelDialog = globalThis.document.querySelector<HTMLDialogElement>('#label-dialog');
  // Fields are looked up in the dialog: it may live in the animation's own window.
  const labelField = (name: string) => labelDialog!.querySelector<HTMLInputElement & HTMLSelectElement>(`#label-${name}`)!;
  let labelEditing = -1;
  const viewName = (index: number) => timeline.views[index]?.name ?? String(index);
  function rebuildLabels(selected = labelList?.selectedIndex ?? -1) {
    if (!labelList) return;
    const labels = document.labels();
    labelList.replaceChildren(...labels.map((label, index) => {
      const option = globalThis.document.createElement('option'); option.value = String(index);
      const timing = `${label.delay ? ` +${label.delay} s` : ''}${label.length ? ` for ${label.length} s` : ''}`;
      option.textContent = `${label.title || label.text.split('\n').find(line => line.trim()) || '(icon only)'} · ${label.from === label.to ? viewName(label.from) : `${viewName(label.from)} – ${viewName(label.to)}`}${timing}`;
      return option;
    }));
    labelList.selectedIndex = Math.max(-1, Math.min(selected, labels.length - 1));
  }
  function openLabel(label: AnimationLabel, index: number) {
    if (!labelDialog) return;
    labelEditing = index;
    for (const name of ['from', 'to']) labelField(name).replaceChildren(...timeline.views.map((view, i) => new Option(view.name, String(i))));
    labelField('text').value = label.text; labelField('heading').value = label.title ?? ''; labelField('icon').value = label.icon;
    labelField('dx').value = String(label.offset?.[0] ?? 0); labelField('dy').value = String(label.offset?.[1] ?? 0);
    labelField('from').value = String(label.from); labelField('to').value = String(label.to);
    (['x', 'y', 'z'] as const).forEach((axis, i) => { labelField(axis).value = label.position[i].toFixed(2); });
    labelField('hide').checked = label.hide !== false;
    labelField('delay').value = label.delay ? String(label.delay) : ''; labelField('length').value = label.length ? String(label.length) : '';
    labelDraft = label;
    labelDialog.showModal();
  }
  /** The label as the dialog describes it now. */
  function labelFromForm(): AnimationLabel {
    const from = Number(labelField('from').value), to = Number(labelField('to').value), icon = labelField('icon').value as LabelIcon;
    const label: AnimationLabel = { text: labelField('text').value.replace(/\r\n?/g, '\n').replace(/^\s*\n|\s+$/g, ''), icon: LABEL_ICONS.includes(icon) ? icon : 'peak',
      position: (['x', 'y', 'z'] as const).map(axis => labelField(axis).valueAsNumber) as [number, number, number], from: Math.min(from, to), to: Math.max(from, to),
      hide: labelField('hide').checked };
    const heading = labelField('heading').value.trim();
    if (heading) label.title = heading;
    const dx = Math.round(labelField('dx').valueAsNumber || 0), dy = Math.round(labelField('dy').valueAsNumber || 0);
    if (dx || dy) label.offset = [dx, dy];
    const delay = labelField('delay').valueAsNumber, length = labelField('length').valueAsNumber;
    if (delay > 0) label.delay = delay;
    if (length > 0) label.length = length;
    return label;
  }
  /** The label being edited, drawn in the view as it changes (while the dialog is open). */
  let labelDraft: AnimationLabel | undefined, labelPicking = false;
  const updateDraft = () => { if (labelDialog?.open) { const label = labelFromForm(); if (label.position.every(Number.isFinite)) labelDraft = label; } };
  labelDialog?.addEventListener('input', updateDraft);
  labelDialog?.addEventListener('change', updateDraft);
  labelDialog?.addEventListener('close', () => { if (!labelPicking) labelDraft = undefined; });
  // Arrows move the card by 10 px (1 px with Shift); Reset puts it back above the place.
  labelDialog?.querySelector('.label-shift-pad')?.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-shift]');
    if (!button) return;
    const step = (event as MouseEvent).shiftKey ? 1 : 10;
    if (button.dataset.shift === 'reset') { labelField('dx').value = '0'; labelField('dy').value = '0'; }
    else {
      const [right, up] = button.dataset.shift!.split(',').map(Number);
      labelField('dx').value = String((Math.round(labelField('dx').valueAsNumber) || 0) + right * step);
      labelField('dy').value = String((Math.round(labelField('dy').valueAsNumber) || 0) + up * step);
    }
    updateDraft();
  });
  // Another place for the label: the dialog steps aside while it is picked, then comes back as it was.
  labelDialog?.querySelector('#label-pick')?.addEventListener('click', () => {
    if (!host.pick || !labelDialog) return;
    const kept = labelFromForm(), editing = labelEditing;
    labelPicking = true; labelDialog.close(); labelPicking = false;
    labelDraft = kept;
    void host.pick().then(position => { openLabel(position ? { ...kept, position } : kept, editing); });
  });
  // Ctrl+Enter applies (Enter alone starts a new line of the text).
  labelField('text').addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); labelDialog!.querySelector('form')!.requestSubmit(); }
  });
  labelDialog?.querySelector('form')!.addEventListener('submit', event => {
    event.preventDefault(); if (!(event.currentTarget as HTMLFormElement).reportValidity()) return;
    const label = labelFromForm();
    if (!label.text && !label.title && label.icon === 'none') { labelField('text').setCustomValidity('A text, a heading or an icon'); labelField('text').reportValidity(); labelField('text').setCustomValidity(''); return; }
    const labels = document.labels();
    if (labelEditing < 0) labels.push(label); else labels[labelEditing] = label;
    document.setLabels(labels); dirty = true; title.textContent = 'Animation *';
    labelDialog.close(); rebuildLabels(labelEditing < 0 ? labels.length - 1 : labelEditing); refresh();
  });
  globalThis.document.querySelector('#label-cancel')?.addEventListener('click', () => labelDialog?.close());
  labelDialog?.addEventListener('keydown', event => { if (event.key !== 'Escape') event.stopPropagation(); });
  labelAdd?.addEventListener('click', () => {
    player.stop();
    const at = Math.max(0, list.selectedIndex);
    void host.pick?.().then(position => { if (position) openLabel({ text: '', icon: 'peak', position, from: at, to: at, hide: true }, -1); });
  });
  labelEdit?.addEventListener('click', () => { const label = document.labels()[labelList!.selectedIndex]; if (label) openLabel(label, labelList!.selectedIndex); });
  labelDelete?.addEventListener('click', () => {
    const labels = document.labels(); labels.splice(labelList!.selectedIndex, 1);
    document.setLabels(labels); dirty = true; title.textContent = 'Animation *'; rebuildLabels(); refresh();
  });
  labelList?.addEventListener('change', () => refresh());
  labelList?.addEventListener('dblclick', () => labelEdit?.click());
  /**
   * The labels to draw now: at a time of the animation (a film's frame), while it plays at the
   * player's time, and while it is stopped those of the selected view (only with the editor open).
   */
  function labelsAt(seconds?: number): PositionLabel[] {
    const labels = document.labels();
    // The label being edited as the dialog has it (a new one at the end).
    if (labelDraft && seconds === undefined && !player.playing) { if (labelEditing < 0) labels.push(labelDraft); else labels[labelEditing] = labelDraft; }
    if (!labels.length || !timeline.views.length) return [];
    const time = seconds ?? (player.playing ? player.time : undefined);
    if (time === undefined) {
      const selected = list.selectedIndex;
      if (!panel.open || selected < 0) return [];
      return labels.map((label, index) => ({ label, index })).filter(({ label }) => label.from <= selected && selected <= label.to)
        .map(({ label, index }) => ({ name: label.text, title: label.title, offset: label.offset, position: [...label.position] as [number, number, number], icon: label.icon, alpha: 1, key: String(index), hide: label.hide !== false }));
    }
    return labels.map((label, index) => ({ name: label.text, title: label.title, offset: label.offset, position: [...label.position] as [number, number, number], icon: label.icon,
      alpha: timeline.labelAlpha(label, time), key: String(index), hide: label.hide !== false })).filter(label => label.alpha > 0);
  }

  // Every button of the animation lights up briefly when used, so a press is seen to have worked.
  for (const element of [panel, edit, labelDialog, effectDialogElement()]) element?.addEventListener('click', event => flashButton(event.target as Element));
  // Water: rain over an area and water flowing along a line, shown between two views like labels.
  const effectList = globalThis.document.querySelector<HTMLSelectElement>('#presentation-effects');
  const effectDialog = globalThis.document.querySelector<HTMLDialogElement>('#effect-dialog');
  const effectField = (name: string) => effectDialog!.querySelector<HTMLInputElement & HTMLSelectElement>(`#effect-${name}`)!;
  let effectEditing = -1, effectDraft: AnimationEffect | undefined, effectDrawing = false, effectPoints: [number, number, number][] = [], effectKind: 'rain' | 'flow' = 'rain';
  let effectHandles: AnimationEffect['handles'];
  // The water can be stopped while the animation is made: it stands still at the moment it was stopped.
  let waterStopped: number | undefined;
  const waterPause = globalThis.document.querySelector<HTMLButtonElement>('#effect-pause');
  waterPause?.addEventListener('click', () => {
    waterStopped = waterStopped === undefined ? performance.now() / 1000 : undefined;
    waterPause.textContent = waterStopped === undefined ? 'Stop water' : 'Run water';
    waterPause.setAttribute('aria-pressed', String(waterStopped !== undefined));
    host.redraw?.();
  });
  const RAIN_NAMES = ['Drizzle', 'Light', 'Moderate', 'Heavy', 'Downpour'], FLOW_NAMES = ['', 'Trickle', 'Stream', 'Strong', 'Flood'];
  const size = (effect: Pick<AnimationEffect, 'kind' | 'points'>) => {
    if (effect.kind === 'rain') { const area = planArea(effect.points); return area >= 10_000 ? `${(area / 10_000).toFixed(area >= 1e6 ? 0 : 2)} ha` : `${Math.round(area)} m²`; }
    const length = lineLength(flowPath(effect as AnimationEffect)); return length >= 1000 ? `${(length / 1000).toFixed(2)} km` : `${Math.round(length)} m`;
  };
  function rebuildEffects(selected = effectList?.selectedIndex ?? -1) {
    if (!effectList) return;
    const effects = document.effects();
    effectList.replaceChildren(...effects.map((effect, index) => {
      const option = globalThis.document.createElement('option'); option.value = String(index);
      const timing = `${effect.delay ? ` +${effect.delay} s` : ''}${effect.length ? ` for ${effect.length} s` : ''}`;
      const what = effect.name || `${effect.kind === 'rain' ? `Rain (${RAIN_NAMES[effect.intensity].toLowerCase()})` : `Flow (${FLOW_NAMES[effect.intensity].toLowerCase()})`}, ${size(effect)}`;
      option.textContent = `${what} · ${effect.from === effect.to ? viewName(effect.from) : `${viewName(effect.from)} – ${viewName(effect.to)}`}${timing}`;
      return option;
    }));
    effectList.selectedIndex = Math.max(-1, Math.min(selected, effects.length - 1));
  }
  function openEffect(effect: AnimationEffect, index: number) {
    if (!effectDialog) return;
    effectEditing = index; effectKind = effect.kind; effectPoints = effect.points.map(point => [...point] as [number, number, number]);
    const rain = effect.kind === 'rain';
    effectDialog.classList.toggle('rain', rain); effectDialog.classList.toggle('flow', !rain);
    effectDialog.querySelector('#effect-title')!.textContent = rain ? 'Rain' : 'Flowing water';
    effectField('draw').textContent = rain ? 'Edit the area in the model…' : 'Edit the curve in the model…';
    effectDialog.querySelector('#effect-intensity-label')!.textContent = rain ? 'Intensity' : 'Amount of water';
    effectField('intensity').replaceChildren(...(rain ? [0, 1, 2, 3, 4] : [1, 2, 3, 4]).map(level => new Option((rain ? RAIN_NAMES : FLOW_NAMES)[level], String(level))));
    effectField('ground').value = effect.ground ?? 'under';
    effectField('hide').checked = effect.hide !== false; effectField('through').checked = effect.through !== false; effectField('heights').value = effect.heights ?? ''; syncThrough();
    for (const name of ['from', 'to']) effectField(name).replaceChildren(...timeline.views.map((view, i) => new Option(view.name, String(i))));
    effectField('name').value = effect.name ?? ''; effectField('intensity').value = String(effect.intensity);
    effectField('height').value = effect.height ? String(effect.height) : ''; effectField('width').value = effect.width ? String(effect.width) : '';
    effectField('duration').value = effect.duration ? String(effect.duration) : ''; effectField('colour').value = effect.colour ?? 'blue';
    effectField('from').value = String(effect.from); effectField('to').value = String(effect.to);
    effectField('delay').value = effect.delay ? String(effect.delay) : ''; effectField('length').value = effect.length ? String(effect.length) : '';
    effectHandles = effect.handles;
    effectSummary();
    effectDraft = effect;
    effectDialog.showModal();
  }
  function effectSummary() {
    const shape = { kind: effectKind, points: effectPoints };
    effectDialog!.querySelector('#effect-summary')!.textContent = effectKind === 'rain'
      ? `An area of ${size(shape)} with ${effectPoints.length} corners; the drops fall on the terrain (or the area's height).`
      : `A curve of ${size({ ...shape, handles: effectHandles } as AnimationEffect)} through ${effectPoints.length} points; the water flows from the first point to the last.`;
  }
  /** The effect as the dialog describes it now. */
  function effectFromForm(): AnimationEffect {
    const from = Number(effectField('from').value), to = Number(effectField('to').value);
    const level = Number(effectField('intensity').value);
    const effect: AnimationEffect = { kind: effectKind, points: effectPoints, from: Math.min(from, to), to: Math.max(from, to), intensity: Math.max(effectKind === 'rain' ? 0 : 1, Math.min(4, Number.isFinite(level) ? level : 2)) };
    const name = effectField('name').value.trim(); if (name) effect.name = name;
    const positive = (field: string) => { const value = effectField(field).valueAsNumber; return value > 0 ? value : undefined; };
    if (positive('delay')) effect.delay = positive('delay');
    if (positive('length')) effect.length = positive('length');
    if (effectKind === 'rain') { if (positive('height')) effect.height = positive('height'); }
    else {
      if (positive('width')) effect.width = positive('width');
      if (positive('duration')) effect.duration = positive('duration');
      if (effectHandles?.length === effectPoints.length) effect.handles = effectHandles;
      effect.ground = effectField('ground').value === 'surface' ? 'surface' : 'under';
      if (effect.ground === 'under' && !effectField('through').checked) effect.through = false;
      if (effect.ground === 'under' && effectField('heights').value === 'curve') effect.heights = 'curve';
      if (!effectField('hide').checked) effect.hide = false;
      const colour = effectField('colour').value as WaterColour;
      if (colour !== 'blue' && WATER_COLOURS.includes(colour)) effect.colour = colour;
    }
    return effect;
  }
  const updateEffectDraft = () => { if (effectDialog?.open) effectDraft = effectFromForm(); syncThrough(); };
  /** Shown through the surface: only for a flow under it. */
  function syncThrough() { effectDialog?.querySelectorAll<HTMLElement>('.effect-through').forEach(element => element.toggleAttribute('hidden', effectField('ground').value !== 'under')); }
  effectDialog?.addEventListener('input', updateEffectDraft);
  effectDialog?.addEventListener('change', updateEffectDraft);
  effectDialog?.addEventListener('close', () => { if (!effectDrawing) effectDraft = undefined; });
  effectDialog?.addEventListener('keydown', event => { if (event.key !== 'Escape') event.stopPropagation(); });
  effectDialog?.querySelector('#effect-cancel')?.addEventListener('click', () => effectDialog.close());
  effectDialog?.querySelector('form')!.addEventListener('submit', event => {
    event.preventDefault(); if (!(event.currentTarget as HTMLFormElement).reportValidity()) return;
    const effects = document.effects(), effect = effectFromForm();
    if (effectEditing < 0) effects.push(effect); else effects[effectEditing] = effect;
    document.setEffects(effects); dirty = true; title.textContent = 'Animation *';
    effectDialog.close(); rebuildEffects(effectEditing < 0 ? effects.length - 1 : effectEditing); refresh();
  });
  /** Draws the area or line (again); the dialog steps aside meanwhile and comes back as it was. */
  async function drawEffect(kind: 'rain' | 'flow', kept?: AnimationEffect, index = -1) {
    if (!host.pickPath) return;
    player.stop();
    if (effectDialog?.open) { effectDrawing = true; effectDialog.close(); effectDrawing = false; }
    effectDraft = kept;
    const drawn = await host.pickPath(kind, kept);
    if (drawn) {
      const shape = { points: drawn.points, ...(drawn.handles ? { handles: drawn.handles } : {}), ...(drawn.ground ? { ground: drawn.ground } : {}) };
      openEffect(kept ? { ...kept, ...shape } : { kind, ...shape, from: Math.max(0, list.selectedIndex), to: Math.max(0, list.selectedIndex), intensity: kind === 'rain' ? 1 : 2 }, index);
    }
    else if (kept) openEffect(kept, index);
    else effectDraft = undefined;
  }
  globalThis.document.querySelector('#effect-rain')?.addEventListener('click', () => void drawEffect('rain'));
  globalThis.document.querySelector('#effect-flow')?.addEventListener('click', () => void drawEffect('flow'));
  effectDialog?.querySelector('#effect-draw')?.addEventListener('click', () => void drawEffect(effectKind, effectFromForm(), effectEditing));
  globalThis.document.querySelector('#effect-edit')?.addEventListener('click', () => { const effect = document.effects()[effectList!.selectedIndex]; if (effect) openEffect(effect, effectList!.selectedIndex); });
  globalThis.document.querySelector('#effect-delete')?.addEventListener('click', () => {
    const effects = document.effects(); effects.splice(effectList!.selectedIndex, 1);
    document.setEffects(effects); dirty = true; title.textContent = 'Animation *'; rebuildEffects(); refresh();
  });
  effectList?.addEventListener('change', () => refresh());
  effectList?.addEventListener('dblclick', () => panel.querySelector<HTMLButtonElement>('#effect-edit')?.click());
  /** The effects to show now, as labelsAt: a film's frame, playback, or the selected view while the editor is open. */
  function effectsAt(seconds?: number): ShownEffect[] {
    const effects = document.effects();
    if (effectDraft && seconds === undefined && !player.playing) { if (effectEditing < 0) effects.push(effectDraft); else effects[effectEditing] = effectDraft; }
    if (!effects.length || !timeline.views.length) return [];
    const time = seconds ?? (player.playing ? player.time : undefined);
    if (time === undefined) {
      const selected = list.selectedIndex;
      if (!panel.open || selected < 0) return [];
      return effects.map((effect, index) => ({ effect, alpha: 1, key: String(index) })).filter(({ effect }) => effect.from <= selected && selected <= effect.to);
    }
    return effects.map((effect, index) => ({ effect, alpha: timeline.labelAlpha(effect, time, 1), key: String(index) })).filter(shown => shown.alpha > 0);
  }

  function rebuild(selected = list.selectedIndex) {
    const speed = host.speed?.() ?? 1;
    const views = document.views().map(view => speed === 1 ? view : { ...view, duration: view.duration / speed, rotationDuration: view.rotationDuration / speed, hold: (view.hold ?? 0) / speed });
    timeline = new PresentationTimeline(views, document.loop, document.sceneChanges, 15 / speed); appliedScene = -1;
    list.replaceChildren();
    timeline.views.forEach((view, index) => {
      const option = globalThis.document.createElement('option'); option.value = String(index);
      const time = timeline.viewTimes[index];
      option.textContent = `${view.name} — ${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, '0')}${view.hold ? ` · hold ${+view.hold.toFixed(2)} s` : ''}`;
      list.append(option);
    });
    list.selectedIndex = Math.max(-1, Math.min(selected, timeline.views.length - 1));
    loop.checked = document.loop; sceneChanges.checked = document.sceneChanges;
    if (caption && globalThis.document.activeElement !== caption) caption.value = document.caption;
    title.textContent = `Animation${dirty ? ' *' : ''}`;
    rebuildLabels(); rebuildEffects();
    summary.textContent = `${timeline.views.length} views · ${timeline.duration.toFixed(2).replace(/\.00$/, '')} seconds${document.loop ? ' · loop' : ''}${speed === 1 ? '' : ` · speed ${speed}×`}`;
    refresh();
  }
  function select() {
    player.stop(); appliedScene = -1;
    const index = list.selectedIndex, view = timeline.views[index]; if (!view || !host.canPlay()) return;
    if (document.sceneChanges) { applySceneSettings(view.scene); appliedScene = index; }
    host.apply({ ...view, center: [...view.center], sceneIndex: index }); refresh();
  }
  function toggle() {
    if (player.playing) player.stop();
    else if (host.canPlay()) { appliedScene = -1; player.start(timeline, Math.max(0, list.selectedIndex)); }
  }
  function mutate(action: () => number | void) {
    player.stop(); const selected = action(); dirty = true; rebuild(typeof selected === 'number' ? selected : list.selectedIndex);
  }
  globalThis.document.querySelector('#animation-editor')!.addEventListener('click', () => { if (!panel.open) panel.show(); refresh(); });
  panelToggle.addEventListener('click', () => { if (detached) { detached.close(); return; } if (panel.open) panel.close(); else panel.show(); refresh(); });
  globalThis.document.querySelector('#presentation-close')!.addEventListener('click', () => { if (detached) detached.close(); panel.close(); });
  /*
   * The editor in a window of its own (Document Picture-in-Picture, Chrome and Edge): it can stand
   * beside or outside the browser window and stays on top; closing it brings the editor back.
   */
  type PipApi = { requestWindow(options: { width: number; height: number }): Promise<Window>; window: Window | null };
  const pipApi = (globalThis as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture;
  const detachButton = panel.querySelector<HTMLButtonElement>('#presentation-detach');
  let detached: Window | undefined;
  if (detachButton) detachButton.hidden = !pipApi;
  detachButton?.addEventListener('click', async () => {
    if (detached) { detached.close(); return; }
    if (!pipApi) return;
    try {
      const own = await pipApi.requestWindow({ width: 540, height: Math.min(820, Math.max(500, (globalThis.screen?.availHeight ?? 900) - 120)) });
      for (const sheet of Array.from(globalThis.document.styleSheets)) {
        try {
          const style = own.document.createElement('style'); style.textContent = Array.from(sheet.cssRules).map(rule => rule.cssText).join('\n'); own.document.head.append(style);
        } catch {
          if (sheet.href) { const link = own.document.createElement('link'); link.rel = 'stylesheet'; link.href = sheet.href; own.document.head.append(link); }
        }
      }
      own.document.title = 'Animation'; own.document.body.classList.add('presentation-window');
      own.document.body.append(...[panel, edit, labelDialog, effectDialog, allDialog].filter((element): element is HTMLDialogElement => Boolean(element)));
      panel.classList.add('detached'); if (!panel.open) panel.show();
      detached = own; detachButton.textContent = '⇲'; detachButton.title = 'Back into the page'; detachButton.setAttribute('aria-label', detachButton.title);
      own.document.addEventListener('keydown', escape);
      own.addEventListener('pagehide', () => {
        detached = undefined; panel.classList.remove('detached');
        const open = panel.open;
        globalThis.document.body.append(...[panel, edit, labelDialog, effectDialog, allDialog].filter((element): element is HTMLDialogElement => Boolean(element)));
        if (open) { panel.close(); panel.show(); }
        detachButton.textContent = '⧉'; detachButton.title = 'Move into a window of its own'; detachButton.setAttribute('aria-label', detachButton.title);
        refresh();
      });
      refresh();
    } catch (error) { host.error(error); }
  });
  play.addEventListener('click', toggle); checkbox.checked = false; checkbox.addEventListener('change', toggle);
  list.addEventListener('change', () => { listChanged = performance.now(); select(); });
  // A click on the view already selected goes there again (no change event comes for it): after a model
  // opened later than the animation, or once the camera has moved away.
  let listChanged = 0;
  list.addEventListener('click', () => { if (performance.now() - listChanged > 300 && list.selectedIndex >= 0) select(); });
  globalThis.document.querySelector('#presentation-mark')!.addEventListener('click', () => mutate(() => document.add(host.capture(), host.walker(), captureSceneSettings(), list.selectedIndex < 0 ? document.count - 1 : list.selectedIndex)));
  globalThis.document.querySelector('#presentation-update')!.addEventListener('click', () => mutate(() => document.update(list.selectedIndex, host.capture(), host.walker(), captureSceneSettings())));
  globalThis.document.querySelector('#presentation-delete')!.addEventListener('click', () => mutate(() => { document.remove(list.selectedIndex); }));
  for (const [id, delta] of [['up', -1], ['down', 1]] as const) globalThis.document.querySelector(`#presentation-${id}`)!.addEventListener('click', () => mutate(() => document.move(list.selectedIndex, delta)));
  globalThis.document.querySelector('#presentation-new')!.addEventListener('click', () => mutate(() => { document = Presentation.create(); filename = ''; return -1; }));
  for (const control of [loop, sceneChanges]) control.addEventListener('change', () => mutate(() => { document.loop = loop.checked; document.sceneChanges = sceneChanges.checked; }));
  caption?.addEventListener('input', () => { document.caption = caption.value; dirty = true; title.textContent = 'Animation *'; });
  caption?.addEventListener('keydown', event => event.stopPropagation());
  globalThis.document.querySelector('#presentation-edit')!.addEventListener('click', () => openEdit());
  function openEdit(focusHold = false) {
    player.stop(); const view = document.views()[list.selectedIndex]; if (!view) return;
    fields.hold.value = view.hold ? String(view.hold) : '';
    fields.name.value = view.name; fields.duration.value = String(view.duration); fields.rotations.value = String(view.rotations);
    fields['rotation-duration'].value = String(view.rotationDuration); fields.walker.checked = view.walker; fields.transition.checked = view.transition; edit.showModal();
    if (focusHold) { fields.hold.focus(); fields.hold.select(); }
  }
  // A hold: the current view, standing still for 3 s (set in the dialog that opens).
  globalThis.document.querySelector('#presentation-hold-add')?.addEventListener('click', () => {
    mutate(() => {
      const index = document.add(host.capture(), host.walker(), captureSceneSettings(), list.selectedIndex < 0 ? document.count - 1 : list.selectedIndex);
      const view = document.views()[index];
      document.edit(index, { ...view, name: `Hold ${String(index).padStart(4, '0')}`, transition: false, hold: 3 });
      return index;
    });
    openEdit(true);
  });
  edit.querySelector('form')!.addEventListener('submit', event => {
    event.preventDefault(); if (!(event.currentTarget as HTMLFormElement).reportValidity()) return;
    mutate(() => document.edit(list.selectedIndex, { name: fields.name.value, duration: fields.duration.valueAsNumber, hold: Math.max(0, fields.hold.valueAsNumber || 0),
      rotations: fields.rotations.valueAsNumber, rotationDuration: fields['rotation-duration'].valueAsNumber, walker: fields.walker.checked, transition: fields.transition.checked }));
    edit.close(); select();
  });
  globalThis.document.querySelector('#presentation-edit-cancel')!.addEventListener('click', () => edit.close());
  async function loadFile(file: File, xml?: string) {
    player.stop();
    try {
      const source = xml ?? await readPresentationXml(file);
      if (source === undefined) throw new Error('Not a LochPresentation animation XML file.');
      const next = Presentation.parse(source, host.capture());
      document = next; filename = file.name; dirty = false; rebuild(0); select();
      if (!panel.open) panel.show();
    } catch (error) { host.error(error, file); }
  }
  input.addEventListener('change', () => { if (input.files?.[0]) void loadFile(input.files[0]); });
  globalThis.document.querySelector('#presentation-load')!.addEventListener('click', () => { player.stop(); input.value = ''; input.click(); });
  let captured = false, failed = false;
  const save = globalThis.document.querySelector<HTMLButtonElement>('#presentation-save')!;
  save.addEventListener('click', () => { captured = failed = false; });
  initializeSaveFile(save, async () => { captured = true; return new Blob([document.xml()], { type: 'application/xml' }); }, () => filename || `${host.modelName?.() || 'presentation'}.lxa`,
    error => { failed = true; host.error(error); }, () => { if (captured && !failed) dirty = false; rebuild(); }, () => 'lxa');
  // A new animation is offered under the model's name; one opened from a file keeps that file's name.
  function escape(event: KeyboardEvent) {
    const own = (event.currentTarget as Document | null) ?? globalThis.document;
    if (event.key !== 'Escape' || own.querySelector('dialog:modal')) return;
    // Esc closes a view's menu first (the browser does), not the editor under it.
    if (own.querySelector('#view-menu:popover-open')) return;
    if (player.playing) { player.stop(); event.preventDefault(); }
    else if (panel.open && !detached) { panel.close(); event.preventDefault(); }
  }
  globalThis.document.addEventListener('keydown', escape);
  /*
   * A view's context menu (right click, a long press, or the context-menu key on the list): the
   * settings it keeps, with Go to view, Edit… and Update.
   */
  const viewMenu = panel.querySelector<HTMLElement>('#view-menu');
  let menuIndex = -1;
  /** The list of a view's settings, each changed in place: the view keeps it, and the view shows it. */
  function fillViewMenu() {
    const view = timeline.views[menuIndex];
    if (!viewMenu || !view) return;
    const own = viewMenu.ownerDocument;
    const time = timeline.viewTimes[menuIndex];
    viewMenu.querySelector('.view-menu-title')!.textContent = `${view.name} — ${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, '0')}`;
    const rows = describeScene(view.scene, sceneNames());
    const note = viewMenu.querySelector<HTMLElement>('.view-menu-note')!;
    note.hidden = document.sceneChanges && rows.length > 0;
    note.textContent = !rows.length ? 'This view keeps no settings (Update gives it the current ones).' : 'Scene changes is off: the animation keeps the view as it is and does not apply these.';
    function element(tag: 'input', props?: Record<string, unknown>): HTMLInputElement;
    function element(tag: 'select', props?: Record<string, unknown>): HTMLSelectElement;
    function element(tag: string, props?: Record<string, unknown>): HTMLElement;
    function element(tag: string, props: Record<string, unknown> = {}): HTMLElement { return Object.assign(own.createElement(tag), props) as HTMLElement; }
    const list = viewMenu.querySelector('.view-menu-settings')!;
    list.replaceChildren(...rows.flatMap(row => {
      const term = element('dt', { textContent: row.name }), detail = element('dd');
      const change = (value: SceneValue) => changeViewSetting(row, value);
      const control = row.control;
      if (!control || !row.set) { detail.textContent = row.value; if (row.value === 'off' || row.value === 'none') detail.className = 'off'; }
      else if (control.type === 'toggle') {
        const box = element('input', { type: 'checkbox', checked: control.value });
        box.setAttribute('aria-label', row.name);
        const text = element('span', { textContent: control.value ? 'on' : 'off', className: control.value ? '' : 'off' });
        box.addEventListener('change', () => change(box.checked));
        detail.append(element('label', { className: 'view-menu-toggle' }));
        detail.firstElementChild!.append(box, text);
      } else if (control.type === 'select') {
        const select = element('select');
        select.setAttribute('aria-label', row.name);
        for (const [value, label] of control.options) select.append(element('option', { value, textContent: label, selected: value === control.value, disabled: value === '' }));
        select.addEventListener('change', () => { if (select.value) change(select.value); });
        detail.append(select);
      } else if (control.type === 'range') {
        const range = element('input', { type: 'range', min: String(control.min), max: String(control.max), step: String(control.step), value: String(control.value) });
        range.setAttribute('aria-label', row.name);
        const output = element('output', { textContent: `${control.value}${control.unit}` });
        range.addEventListener('input', () => { output.textContent = `${range.value}${control.unit}`; });
        range.addEventListener('change', () => change(Number(range.value)));
        detail.append(range, output);
      } else {
        const layers = control.value.map(([id, opacity]) => [id, opacity] as [string, number]);
        for (const [i, [id, opacity]] of layers.entries()) {
          const line = element('div', { className: 'view-menu-map' });
          const range = element('input', { type: 'range', min: '0', max: '100', step: '5', value: String(Math.round(opacity * 100)) });
          const label = control.options.find(([option]) => option === id)?.[1] ?? id;
          range.setAttribute('aria-label', `${label} opacity (0 takes it away)`);
          const output = element('output', { textContent: `${range.value} %` });
          range.addEventListener('input', () => { output.textContent = `${range.value} %`; });
          range.addEventListener('change', () => { layers[i] = [id, Number(range.value) / 100]; change(layers); });
          line.append(element('span', { textContent: label }), range, output);
          detail.append(line);
        }
        const free = control.options.filter(([id]) => !layers.some(([layer]) => layer === id));
        if (free.length) {
          const add = element('select');
          add.setAttribute('aria-label', 'Add a map layer');
          add.append(element('option', { value: '', textContent: layers.length ? 'Add a layer…' : 'none — add a layer…' }), ...free.map(([value, label]) => element('option', { value, textContent: label })));
          add.addEventListener('change', () => { if (add.value) change([...layers, [add.value, 1]]); });
          detail.append(add);
        } else if (!layers.length) detail.textContent = 'none';
      }
      return [term, detail];
    }));
  }
  /** A setting changed in a view's menu: kept by the view (and saved with the animation), shown at that view. */
  function changeViewSetting(row: SceneRow, value: SceneValue) {
    const index = menuIndex, values = row.set?.(value);
    if (!values || index < 0) return;
    mutate(() => { document.setViewScene(index, values); return index; });
    // The view as it now is: gone to (or shown again) with its settings.
    list.selectedIndex = index; select();
    fillViewMenu();
  }
  function openViewMenu(index: number, x: number, y: number) {
    if (!viewMenu || !timeline.views[index] || typeof viewMenu.showPopover !== 'function') return;
    menuIndex = index;
    fillViewMenu();
    const own = viewMenu.ownerDocument;
    if (viewMenu.matches(':popover-open')) viewMenu.hidePopover();
    viewMenu.style.left = '0px'; viewMenu.style.top = '0px';
    viewMenu.showPopover();
    const width = viewMenu.offsetWidth, height = viewMenu.offsetHeight, window_ = own.defaultView ?? globalThis.window;
    viewMenu.style.left = `${Math.max(8, Math.min(window_.innerWidth - width - 8, x))}px`;
    viewMenu.style.top = `${Math.max(8, Math.min(window_.innerHeight - height - 8, y))}px`;
    viewMenu.focus({ preventScroll: true });
  }
  const optionIndex = (target: EventTarget | null) => target instanceof Element && target.closest('option') ? (target.closest('option') as HTMLOptionElement).index : list.selectedIndex;
  // A right press neither moves the selection nor leaves the list's text cursor behind.
  list.addEventListener('mousedown', event => { if (event.button === 2) event.preventDefault(); });
  list.addEventListener('contextmenu', event => {
    const index = optionIndex(event.target);
    if (index < 0) return;
    event.preventDefault();
    // From the keyboard: beside the selected view.
    const rect = (list.options[index] ?? list).getBoundingClientRect();
    openViewMenu(index, event.clientX || rect.left + 24, event.clientY || rect.bottom);
  });
  // A long press on a phone (where there is no context menu of the browser's).
  let pressTimer: ReturnType<typeof setTimeout> | undefined, pressAt: { x: number; y: number } | undefined;
  list.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    const index = optionIndex(event.target); pressAt = { x: event.clientX, y: event.clientY };
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => { if (index >= 0 && pressAt) openViewMenu(index, pressAt.x, pressAt.y); }, 550);
  });
  const cancelPress = (event: PointerEvent) => { if (event.type !== 'pointermove' || pressAt && Math.hypot(event.clientX - pressAt.x, event.clientY - pressAt.y) > 10) { clearTimeout(pressTimer); pressAt = undefined; } };
  for (const type of ['pointerup', 'pointercancel', 'pointermove'] as const) list.addEventListener(type, cancelPress);
  viewMenu?.addEventListener('click', event => {
    const action = (event.target as Element).closest<HTMLElement>('[data-action]')?.dataset.action;
    if (!action) return;
    viewMenu.hidePopover();
    if (action === 'close' || menuIndex < 0 || menuIndex >= timeline.views.length) return;
    list.selectedIndex = menuIndex;
    if (action === 'go') select();
    else panel.querySelector<HTMLButtonElement>(action === 'edit' ? '#presentation-edit' : '#presentation-update')?.click();
  });
  /*
   * To all views…: the settings set now that some view has otherwise, each to tick, given to every
   * view (Mark and Update take them for one view; this for all at once).
   */
  const allDialog = globalThis.document.querySelector<HTMLDialogElement>('#scene-all-dialog');
  const sceneNames = () => ({
    label: (mode: string) => globalThis.document.querySelector<HTMLOptionElement>(`#station-label option[value="${mode}"]`)?.textContent ?? mode,
    labels: Array.from(globalThis.document.querySelectorAll<HTMLOptionElement>('#station-label option')).map(option => [option.value, option.textContent ?? option.value] as [string, string]),
    layer: (id: string) => host.layerName?.(id) ?? id,
    layers: host.layers?.() ?? [],
  });
  let allRows: ReturnType<typeof differingScene> = [];
  globalThis.document.querySelector('#presentation-all')?.addEventListener('click', () => {
    if (!allDialog || !document.count) return;
    allRows = differingScene(document.views().map(view => view.scene), captureSceneSettings(), sceneNames());
    const own = allDialog.ownerDocument, body = allDialog.querySelector('.scene-all-list')!;
    allDialog.querySelector<HTMLElement>('.scene-all-none')!.hidden = allRows.length > 0;
    body.replaceChildren(...allRows.map((row, index) => {
      const label = own.createElement('label'), box = own.createElement('input'), text = own.createElement('span');
      box.type = 'checkbox'; box.value = String(index);
      text.innerHTML = '<b></b> <span class="now"></span><br/><small></small>';
      text.querySelector('b')!.textContent = row.name; text.querySelector('.now')!.textContent = `→ ${row.value}`;
      text.querySelector('small')!.textContent = `views now: ${row.views}`;
      label.append(box, text); return label;
    }));
    allDialog.querySelector<HTMLButtonElement>('button[value=apply]')!.disabled = !allRows.length;
    allDialog.showModal();
  });
  allDialog?.addEventListener('close', () => {
    if (allDialog.returnValue !== 'apply') return;
    const current = captureSceneSettings();
    const keys = Array.from(allDialog.querySelectorAll<HTMLInputElement>('.scene-all-list input:checked')).flatMap(box => allRows[Number(box.value)]?.keys ?? []);
    if (keys.length) mutate(() => { document.setScene(sceneValues(current, keys)); });
  });
  rebuild();
  return { player, loadFile, refresh, toggle, timeline: () => timeline, resetScene() { appliedScene = -1; },
    /** Rebuild the timeline (after a speed change), keeping the selected view. */
    rebuild() { player.stop(); rebuild(); },
    labelsAt, effectsAt,
    /** A model has opened: an animation loaded before it goes to its selected view, now that it can. */
    modelOpened() { if (timeline.views.length && list.selectedIndex >= 0 && !player.playing) select(); else refresh(); },
    /** The animation has rain or flowing water. */
    hasWater: () => document.effects().length > 0,
    /** The water's clock while not playing: the wall clock, or the moment the water was stopped. */
    waterClock: (now: number) => waterStopped ?? now,
    /** The film's caption (empty: the model's name). */
    caption: () => document.caption.trim(),
    /** The view-edit dialog (in the page or in the editor's own window). */
    editDialog: edit };
}
