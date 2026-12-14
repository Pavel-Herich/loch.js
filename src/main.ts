import * as THREE from 'three';
import { initializeAbout } from './about';
import { createCameraControls, resizeCamera, setCameraView, setPerspective, setTiltLocked, type ViewCamera } from './camera';
import { exceptionMessage, showLoadError, type LoadContext } from './errors';
import { parseLox, type Model, type Point } from './lox';
import { initializeMenus } from './menus';
import { createHeadlight, initializeLightControls } from './lighting';
import { loadWallTexture, setTexturedWalls, wallMaterial } from './wall-material';
import type { GeometryBatch, LargeModel, LoadProgress } from './large-lox';
import { largeWallMaterial, LargeScene } from './large-scene';
import { ProgressiveView } from './progressive-view';
import { WallPreparation } from './wall-preparation';
import { setStatusProgress, setStatusText } from './status';
import { surfacePoint, type Surface } from './lox-surface';
import { SurfaceScene, initializeSurfaceControls } from './surface';
import { cropGrid, cropWindow, dmrLox, dmrSteps, dmrSurface, dmrTherion, dmrThconfig, hillshade, imagePlan, imageSize, reliefFromFile, type ReliefStyle, type Contours, RELIEF_IMAGE, inspectDmr, resampleDmr, tiffFromZip, wholeFile, windowCorners, type CellWindow, type Dmr } from './dmr';
import type { GeoTiff } from './geotiff';
import { forgetDmr, loadDmr, saveDmr } from './dmr-store';
import { CentrelineScene, initializeCentrelineControls } from './centreline';
import { initializeIndicators, metresPerPixel } from './indicators';
import { FULL_SIZE_METRES_PER_PIXEL, setSymbolFilter, setSymbolView } from './station-labels';
import { displayProjectTitle } from './lox-title';
import { AUTOROTATE_PERIOD_SECONDS, initializeAutorotateControls } from './autorotate';
import { initializeDock } from './dock';
import { WalkerControls } from './walker';
import { orbitTo, ViewLocks, type CompassMode } from './view-locks';
import { FieldObjects } from './objects-ui';
import { objectHeight, objectKind, ObjectStore } from './objects';
import { looksLikeSJTSK, sjtskToWgs84, wgs84ToSJTSK } from './geo';
import { drawLayers, LayerStore, readShapefileLayer, type PointLayer, readPointFileLayer } from './layers';
import { LidarCandidates } from './candidates-ui';
import { holdsCandidates } from './candidates';
import { zipNames } from './zip';
import { POINT_FORMATS, toCsv, toGeoJson, toGpx, toKml, toShapefile, type ExportPoint } from './formats';
import { LayerBrowser } from './layers-ui';
import { searchModel, type SearchResult } from './search';
import { browsablePoints } from './layers-ui';
import { STATION_ENTRANCE, temporaryStation, type Station, type StationLabel } from './lox-stations';
import { animateRotationCentre, pickModelPoint, RotationCentrePicker, setRotationCentre } from './pivot';
import { DeviceLocation, formatFix, markerScreenPosition, type LocationFix, type LocationState, headingScreenAngle } from './location';
import { DeviceHeading, phoneView } from './heading';
import { altitudeFraction, colourRange, customAltitudeRange, recallAltitudeRange, rememberAltitudeRange, setCustomAltitudeRange, type AltitudeRange } from './altitude-range';
import { addLocalMap, localMaps, localService, localTiles, removeLocalMap } from './local-maps';
import { customLayers, customService, guessType, layersFile, newLayerId, parseWmsCapabilities, parseWmtsCapabilities, pickFormat, readLayersFile, saveCustomLayers, serviceAddress, wmsSrs, type CustomLayer, type CustomLayerType, type WmsLayerChoice, type WmtsLayerChoice } from './custom-layers';
import { getMapUrl, mercatorPixel, withQuery, downloadEstimate, fetchMap, loadBlob, markStandIn, missingTiles, prepareWms, nearestPointGap, offlineTiles, OFFLINE_BASE, planPieces, tileGround, tileTemplate, tileUrl, UNDERLAY_SERVICES, zoomFor, type TileSource, type UnderlayService, type XyzService } from './underlay';
import { forgetStored, forgetStoredUnderlays, forgetStoredUnderlaysOf, loadStoredTile, loadStoredUnderlay, storedKeys, storeTile, storeUnderlay, underlayKey } from './underlay-cache';
import { createZip } from './zip';
import { inSection, makeSection, SECTION_WIDTHS, withWidth, type Section } from './section';
import { sectionCsv, sectionSvg, type ProfileStation } from './section-export';
import { formatDistance, navigate, surfaceDistance } from './navigation';
import { forgetLastModel, loadLastModel, saveLastModel } from './model-store';
import { viewOrientation } from './indicators';
import { resetSymbolSpace, symbolHidden } from './declutter';
import { initializeLayout } from './layout';
import { degrees, metres, segment, signedMetres, type MeasurePoint, type Segment } from './measure';
import { drawMeasure } from './measure-draw';
import { modelFileFormat, parseModelFile } from './model-file';
import { canvasJpeg, canvasPng, composeImage, composeImageLater, initializeSaveFile, type ImageOverlay } from './save-image';
import { initializeImageSizeDialog } from './image-size';
import { imageCamera, renderImage } from './render-image';
import { applyImageBackground, setAnnotationContrast } from './image-print-theme';
import { flashButton, initializePresentation } from './presentation-ui';
import { capturePresentationCamera, presentationCamera, type PresentationPose } from './presentation-timeline';
import { applySceneSettings, blendSceneSettings, endSceneFades, labelModeOf, registerSceneControl, registerSceneFade, snapshotPresentationControls } from './presentation-scene';
import { fadeObject } from './scene-fade';
import { WaterEffects, flowPath } from './water-effects';
import { speedStep, speedText, speedValue } from './speed';
import { WaterComposite } from './water-composite';
import { curveHandles, downhill, mirrorHandle, type Handles, type Vec3 } from './water-curve';
import { PresentationGuides } from './presentation-guides';
import { readPresentationXml } from './presentation-file';
import { AnimationWakeLock } from './screen-wake-lock';
import { setOverlayRatio } from './overlay-ratio';
import type { PositionLabel } from './station-labels';
import { parseWebTopo, placeAll, stationReference, WEBTOPO_ATTACH_KEY, WEBTOPO_DETACHED, WEBTOPO_GPS, WEBTOPO_KEY, WEBTOPO_REF, WebTopoOverlay, type GpsPlacer, type Placement, type WebTopoData } from './webtopo';
import { removeDiacritics } from './objects';
import './style.css';

initializeAbout();

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const status = document.querySelector<HTMLElement>('#status')!;
const legend = document.querySelector<HTMLElement>('#legend')!;
const projectTitle = document.querySelector<HTMLElement>('#project-title')!;
const detail = document.querySelector<HTMLSelectElement>('#detail')!;
// Full detail at every start (browsers may restore a choice from an earlier visit).
detail.value = 'full';
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
let camera: ViewCamera = new THREE.PerspectiveCamera(45, 1, .01, 1e9);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const controls = createCameraControls(camera, canvas);
const fillLight = new THREE.HemisphereLight(0xcfe9ff, 0x213847, 2.1); scene.add(fillLight);
const light = new THREE.DirectionalLight(0xffffff, 2); scene.add(light, light.target);
const headlight = createHeadlight(); scene.add(headlight, headlight.target);
const walls = new THREE.Group(), lines = new THREE.Group(); scene.add(walls, lines);
const surfaceGroup = new THREE.Group(); scene.add(surfaceGroup);
// Animation cameras and their path, shown while an animation is stopped.
const presentationGuides = new PresentationGuides(); scene.add(presentationGuides.group);
// Rain and flowing water of animations.
const water = new WaterEffects(); scene.add(water.group, water.under);
const waterComposite = new WaterComposite();
/** The water moved and must be drawn again (over the stored picture of a still view); when it last moved. */
let waterDirty = false, waterMoved = 0;
const terrainHeight = (east: number, north: number) => surfaceScene.heightAt(east, north);
const boundingBox = new THREE.Box3Helper(new THREE.Box3(), 0xff0000);
boundingBox.visible = false;
scene.add(boundingBox);
/** The bounding box shows for a few seconds after opening a model or switching projection. */
const BOUNDING_BOX_SECONDS = 3;
let boundingBoxTimer = 0;
function flashBoundingBox() {
  clearTimeout(boundingBoxTimer);
  boundingBox.visible = !activeBox.isEmpty() && document.querySelector<HTMLInputElement>('#bounding-box')!.checked;
  if (boundingBox.visible) boundingBoxTimer = window.setTimeout(() => { boundingBox.visible = false; invalidateView(); }, BOUNDING_BOX_SECONDS * 1000);
  invalidateView();
}
let activeBox = new THREE.Box3();
/** File coordinates of the scene origin; the scene is drawn relative to it. */
const worldOrigin = new THREE.Vector3();
let hasModel = false;
let loadId = 0;
let largeWorker: Worker | undefined;
let loadingLargeWalls = false;
let largeScene: LargeScene | undefined;
let largeModel: { name: string; model: LargeModel; file: File } | undefined;
let sceneDirty = true;
let viewRefined = false;
let loadingError = false;
let lastViewChange = performance.now();
let progressiveView: ProgressiveView | undefined;
let preparationPending = false;
let preparation: WallPreparation | undefined;
let collapseAfterRender = false;
function reportPreparation() {
  if (!largeModel) return;
  const phase = preparation?.phase ?? 'Preparing geometry';
  const progress = preparation ? preparation.progress : 0;
  setStatusText(status, `${largeModel.name} · ${phase}${progress === null ? '…' : ` · ${Math.round(progress * 100)}%`}`);
  setStatusProgress(status, progress);
}
function invalidateView() {
  sceneDirty = true; viewRefined = false; lastViewChange = performance.now(); waterComposite.valid = false;
  progressiveView?.dispose(); progressiveView = undefined;
  preparation?.dispose(); preparation = undefined;
  if (!largeWorker && !loadingError) {
    if (preparationPending && largeModel && walls.visible) reportPreparation();
    else { setStatusProgress(status); updateLargeStatus(); }
  }
}
/**
 * Something moving in the model (rain, flowing water) needs the view drawn again, while the view
 * itself stays: the stationary refinement starts over later, but a model still being prepared
 * keeps being prepared and the status is left alone.
 */
function redrawView() { waterDirty = true; waterMoved = performance.now(); }
function reportLoadError(error: unknown, context: LoadContext) {
  loadingError = true; preparationPending = false;
  collapseAfterRender = false;
  preparation?.dispose(); preparation = undefined;
  showLoadError(status, error, context);
  // The same model failing a second time: most likely too large for this device.
  if (loadGuard.failed()) giveUpModel(context.file?.name);
}
/*
 * A model that fails to open, or takes the page down (out of memory, the browser reloads it), is
 * counted on the device; at the second time loch.js says it is too large and starts empty (New),
 * so it does not get stuck reopening it at every start.
 */
const LOADING = 'loch.js-loading';
const loadGuard = {
  current: '',
  read(): { key: string; attempts: number } | undefined {
    try { return JSON.parse(localStorage.getItem(LOADING) ?? 'null') ?? undefined; } catch { return undefined; }
  },
  start(key: string) {
    const previous = this.read();
    const attempts = previous?.key === key ? previous.attempts + 1 : 1;
    this.current = key;
    try { localStorage.setItem(LOADING, JSON.stringify({ key, attempts })); } catch { /* Not counted. */ }
  },
  /** Counted as failed; true at the second time. */
  failed() {
    if (!this.current) return false;
    this.current = '';
    return (this.read()?.attempts ?? 0) >= 2;
  },
  done() {
    this.current = '';
    try { localStorage.removeItem(LOADING); } catch { /* Nothing kept. */ }
  },
};
/*
 * The page can also go down while a model is in use (the browser runs out of memory; on a phone it
 * shows its own error page). The model in use is noted, and while the app is in front it counts as
 * open; leaving it (another app, closing the tab) counts as closed cleanly. Found open at the next
 * start, the page went down: twice with the same model within an hour, and loch.js does not open
 * it again but starts empty (New) and says why.
 */
const SESSION = 'loch.js-session';
type SessionNote = { key: string; open: boolean; crashes: number[] };
const sessionGuard = {
  note: { key: '', open: false, crashes: [] } as SessionNote,
  read(): SessionNote | undefined {
    try { return JSON.parse(localStorage.getItem(SESSION) ?? 'null') ?? undefined; } catch { return undefined; }
  },
  write() { try { localStorage.setItem(SESSION, JSON.stringify(this.note)); } catch { /* Not counted. */ } },
  /** At start: the model the page went down with, if it did so twice lately. */
  start() {
    const previous = this.read(), now = Date.now();
    let crashes = (previous?.crashes ?? []).filter(time => now - time < 3600e3);
    if (previous?.open && previous.key) crashes = [...crashes, now];
    this.note = { key: previous?.key ?? '', open: document.visibilityState === 'visible', crashes };
    this.write();
    return previous?.key && crashes.length >= 2 ? previous.key : undefined;
  },
  /** The model now in use (its crashes count only for it). */
  track(key: string) {
    if (key !== this.note.key) this.note = { key, open: this.note.open, crashes: [] };
    this.write();
  },
  setOpen(open: boolean) { if (this.note.open !== open) { this.note.open = open; this.write(); } },
};
document.addEventListener('visibilitychange', () => sessionGuard.setOpen(document.visibilityState === 'visible'));
window.addEventListener('pagehide', () => sessionGuard.setOpen(false));
window.addEventListener('pageshow', () => sessionGuard.setOpen(document.visibilityState === 'visible'));
function giveUpModel(name = '', inUse = false) {
  loadGuard.done();
  newScene();
  try { localStorage.setItem(START_EMPTY, '1'); localStorage.removeItem(LAST_TERRAIN); } catch { /* The sample may open next time. */ }
  void forgetLastModel().catch(() => undefined);
  announce(inUse
    ? `The app closed unexpectedly twice with the model ${name ? `${name} ` : ''}open: it is probably too large for this device. It was not opened again; loch.js starts empty (File → New). It can be opened again with File → Open.`
    : `The model ${name ? `${name} ` : ''}could not be opened twice: it is probably too large for this device (or damaged). loch.js starts empty (File → New).`, true, 20000);
  sessionGuard.track('');
}
const lighting = initializeLightControls({ directional: light, fill: fillLight, headlight }, () => camera, () => controls.target, invalidateView);
const surfaceScene = new SurfaceScene(surfaceGroup, invalidateView, error => reportLoadError(error, {
  phase: 'Loading surface image', ...(largeModel ? { file: largeModel.file } : { source: 'LOX surface image' }),
}));
initializeSurfaceControls(surfaceScene);
const centreline = new CentrelineScene(lines, invalidateView, document.querySelector<HTMLCanvasElement>('#station-labels')!);
initializeCentrelineControls(centreline);
/*
 * WebTopo: the surveys measured on this phone (WebTopo on the same origin) drawn in the model, each
 * from the station it starts at. They follow every new shot (storage event) and each return to loch.js.
 */
const webtopoOverlay = new WebTopoOverlay(scene);
const webtopoToggle = document.querySelector<HTMLInputElement>('#webtopo-visible')!;
let webtopoData: WebTopoData | undefined, webtopoPlacements: Placement[] = [];
let webtopoShowWanted = new URLSearchParams(location.search).has('webtopo');
let webtopoPick: string | undefined, webtopoPickDown: { x: number; y: number } | undefined;
const asciiName = (name: string) => removeDiacritics(name);
/** WebTopo surveys hidden in loch.js (by id); they still carry the surveys attached to them. */
const WEBTOPO_HIDDEN_KEY = 'loch.js.webtopo-hidden';
function webtopoHidden(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(WEBTOPO_HIDDEN_KEY) || '[]')); } catch { return new Set(); }
}
function setWebtopoHidden(id: string, hidden: boolean) {
  const all = webtopoHidden();
  if (hidden) all.add(id); else all.delete(id);
  try { localStorage.setItem(WEBTOPO_HIDDEN_KEY, JSON.stringify([...all])); } catch { /* Storage full. */ }
}
function webtopoAttachments(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(WEBTOPO_ATTACH_KEY) || '{}') ?? {}; } catch { return {}; }
}
function setWebtopoAttachment(id: string, reference: string | undefined) {
  const all = webtopoAttachments();
  if (reference) all[id] = reference; else delete all[id];
  try { localStorage.setItem(WEBTOPO_ATTACH_KEY, JSON.stringify(all)); } catch { /* Storage full. */ }
}
/** Surveys worth listing: with shots, or the one open in WebTopo. */
function webtopoListed() {
  return (webtopoData?.surveys ?? []).filter(s => s.stations.length > 1 || s.splays.length || s.id === webtopoData?.current);
}
/** WebTopo GPS (WGS 84, sea-level height) in the model: S-JTSK, height from the terrain if loaded, else from the GPS. */
const webtopoGps: GpsPlacer = gps => {
  if (!looksLikeSJTSK(worldOrigin.x, worldOrigin.y)) return { problem: 'GPS needs a model in S-JTSK (Therion cs ijtsk).' };
  const [east, north] = wgs84ToSJTSK(gps.lat, gps.lon, gps.h ?? 0);
  const terrain = surfaceScene.heightAt(east, north), height = terrain ?? gps.h;
  if (height === null || height === undefined) return { problem: 'The GPS has no height and no terrain is loaded.' };
  return { position: [east, north, height], at: `GPS ±${Math.round(gps.acc)} m, height from ${terrain !== undefined ? 'terrain' : 'GPS'}` };
};
function refreshWebTopo() {
  let json: string | null = null;
  try { json = localStorage.getItem(WEBTOPO_KEY); } catch { /* No storage. */ }
  webtopoData = parseWebTopo(json);
  webtopoPlacements = hasModel && centreline.stationDetails.length ? placeAll(webtopoListed(), centreline.stationDetails, webtopoAttachments(), webtopoGps) : [];
  const hidden = webtopoHidden();
  webtopoOverlay.set(webtopoPlacements.filter(p => !hidden.has(p.survey.id)), webtopoData?.current ?? '', worldOrigin);
  webtopoOverlay.group.visible = webtopoToggle.checked;
  invalidateView();
  if (webtopoShowWanted && hasModel) { webtopoShowWanted = false; showWebTopo(true); }
  else if (!infoCard.hidden && infoTitle.textContent === 'WebTopo surveys') showWebTopo();
}
const webtopoCurrent = () => webtopoPlacements.find(p => p.survey.id === webtopoData?.current);
/**
 * One card for all surveys, one block each (the one open in WebTopo first): its name and where it
 * starts (or why it is not drawn), its buttons in one row below, date, bearings and sizes under
 * More; Hide all / Show all in the card's header.
 */
function showWebTopo(focus = false) {
  const notes: [string, string][] = [];
  const hidden = webtopoHidden(), listed = webtopoListed();
  if (!webtopoData || !listed.length) notes.push(['Note', 'No WebTopo survey on this device yet. Measure in WebTopo (pavel-herich.github.io/WebTopo) on this phone and it appears here.']);
  else if (!hasModel || !centreline.stationDetails.length) notes.push(['Note', 'Open the cave model first.']);
  showInfo('WebTopo surveys', notes);
  if (webtopoPlacements.some(p => p.placed)) {
    infoHeaderAction.textContent = webtopoToggle.checked ? 'Hide all' : 'Show all'; infoHeaderAction.hidden = false;
    infoHeaderAction.onclick = () => { webtopoToggle.checked = !webtopoToggle.checked; webtopoToggle.dispatchEvent(new Event('change', { bubbles: true })); showWebTopo(); };
  }
  const current = webtopoCurrent();
  const ordered = [...webtopoPlacements].sort((a, b) => Number(b === current) - Number(a === current));
  const again = (focusAfter = false) => { refreshWebTopo(); showWebTopo(focusAfter); };
  for (const p of ordered) {
    const id = p.survey.id, isHidden = hidden.has(id);
    const row = document.createElement('tr'), cell = document.createElement('td');
    row.className = `webtopo-survey${p === current ? ' current' : ''}`; cell.colSpan = 2;
    const head = document.createElement('div'); head.className = 'webtopo-head';
    const name = document.createElement('strong'); name.textContent = asciiName(p.survey.name); if (p === current) name.title = 'Open in WebTopo';
    const summary = document.createElement('span');
    summary.textContent = p.placed
      ? `${p.survey.start} = ${asciiName(p.at)} · ${p.placed.stations.length} st. · ${p.placed.length.toFixed(0)} m${isHidden ? ' · hidden' : ''}`
      : asciiName(p.problem);
    head.append(name, summary);
    const buttons = document.createElement('div'); buttons.className = 'webtopo-buttons';
    const button = (label: string, title: string, run: () => void, primary = false) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.title = title; if (primary) b.className = 'primary';
      b.addEventListener('click', run); buttons.append(b);
    };
    if (p.placed && !isHidden) button('Go to', 'Show where the surveyors are', () => { infoCard.hidden = true; focusWebTopo(p); }, p === current);
    if (p.placed) button(isHidden ? 'Show' : 'Hide', isHidden ? 'Draw it again' : 'Not drawn (still carries the surveys attached to it)', () => { setWebtopoHidden(id, !isHidden); again(); });
    button(p.placed ? 'Move…' : 'Attach…', 'Tap the model station (or a station of another WebTopo survey) where it starts', () => startWebtopoPick(id), !p.placed);
    if (p.survey.gps && p.reference !== WEBTOPO_GPS) button('By GPS', `Place it where the phone's GPS was at station ${p.survey.gps.st}`, () => { setWebtopoAttachment(id, WEBTOPO_GPS); again(true); });
    if (p.reference && p.reference !== WEBTOPO_DETACHED) button('Detach', 'Remove it from the model (Attach… puts it back)', () => { setWebtopoAttachment(id, WEBTOPO_DETACHED); again(); });
    const more = document.createElement('details'); more.className = 'webtopo-more';
    const moreTitle = document.createElement('summary'); moreTitle.textContent = 'More';
    const c = p.correction, time = p.survey.modified ? new Date(p.survey.modified).toLocaleString([], { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    const facts = [
      `Survey date ${p.survey.date || '–'}${time ? ` · last shot ${time}` : ''}`,
      p.placed ? `${p.placed.stations.length} stations · legs ${p.placed.length.toFixed(1)} m · ${p.survey.splays.length} splays` : `${p.survey.stations.length} stations · ${p.survey.splays.length} splays`,
      p.survey.cur ? `Current station ${p.survey.cur}` : '',
      c ? `Bearings ${c.declination >= 0 ? '+' : ''}${c.declination.toFixed(2)}° declination ${c.source === 'wmm' ? '(WMM2025)' : c.source === 'webtopo' ? '(WebTopo)' : '(none, local model)'}`
        + (c.convergence ? ` ${c.convergence >= 0 ? '+' : ''}${c.convergence.toFixed(2)}° convergence` : '') : '',
      p.reference === WEBTOPO_GPS && p.survey.gps ? `GPS at ${p.survey.gps.st} ±${p.survey.gps.acc.toFixed(0)} m` : '',
    ].filter(Boolean);
    more.append(moreTitle, ...facts.map(fact => { const line = document.createElement('div'); line.textContent = asciiName(fact); return line; }));
    cell.append(head, buttons, more); row.append(cell); infoRows.append(row);
  }
  if (focus && current?.placed && !hidden.has(current.survey.id)) focusWebTopo(current);
}
/** The view to a survey's current station (where the surveyors are). */
function focusWebTopo(p: Placement) {
  if (!p.placed?.stations.length) return;
  const [east, north, z] = (p.placed.stations.find(station => station.name === p.survey.cur) ?? p.placed.stations[p.placed.stations.length - 1]).position;
  focusOn(new THREE.Vector3(east - worldOrigin.x, north - worldOrigin.y, z - worldOrigin.z));
}
function startWebtopoPick(id: string) {
  const survey = webtopoData?.surveys.find(s => s.id === id);
  if (!survey) return;
  infoCard.hidden = true; webtopoPick = id;
  pivotHint.textContent = `${asciiName(survey.name)}: tap the station where WebTopo station ${survey.start} is (model or another WebTopo survey) · Esc cancels`;
  pivotHint.hidden = false;
}
function endWebtopoPick() { webtopoPick = undefined; pivotHint.hidden = true; }
/** Nearest model or WebTopo station on the screen within 28 px; never one of the survey being attached. */
function stationNear(clientX: number, clientY: number, except: string) {
  const rect = canvas.getBoundingClientRect(), point = new THREE.Vector3();
  let best: string | undefined, bestDistance = 28;
  const consider = (position: Point, reference: string) => {
    point.set(position[0] - worldOrigin.x, position[1] - worldOrigin.y, position[2] - worldOrigin.z).project(camera);
    if (point.z < -1 || point.z > 1) return;
    const distance = Math.hypot(rect.left + (point.x + 1) / 2 * rect.width - clientX, rect.top + (1 - point.y) / 2 * rect.height - clientY);
    if (distance < bestDistance) { bestDistance = distance; best = reference; }
  };
  for (const station of centreline.stationDetails) if (!temporaryStation(station)) consider(station.position, stationReference(station));
  if (webtopoToggle.checked) for (const station of webtopoOverlay.stations()) {
    if (station.surveyId !== except) consider(station.position, `${WEBTOPO_REF}${station.surveyId}:${station.name}`);
  }
  return best;
}
canvas.addEventListener('pointerdown', event => { if (webtopoPick) webtopoPickDown = { x: event.clientX, y: event.clientY }; }, { capture: true });
canvas.addEventListener('click', event => {
  if (!webtopoPick) return;
  event.stopImmediatePropagation();
  // A drag turns the view; only a tap picks.
  if (webtopoPickDown && Math.hypot(event.clientX - webtopoPickDown.x, event.clientY - webtopoPickDown.y) > 6) return;
  const id = webtopoPick, reference = stationNear(event.clientX, event.clientY, id);
  if (!reference) { pivotHint.textContent = 'No station there. Tap a centreline or WebTopo station · Esc cancels'; return; }
  endWebtopoPick();
  setWebtopoAttachment(id, reference);
  refreshWebTopo();
  const placed = webtopoPlacements.find(p => p.survey.id === id);
  if (placed?.placed) { announce(`${asciiName(placed.survey.name)}: ${placed.survey.start} = ${asciiName(placed.at)}`); focusWebTopo(placed); }
  else showWebTopo();
}, { capture: true });
document.addEventListener('keydown', event => { if (webtopoPick && event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); endWebtopoPick(); } }, { capture: true });
webtopoToggle.addEventListener('change', () => { webtopoOverlay.group.visible = webtopoToggle.checked; invalidateView(); });
document.querySelector<HTMLButtonElement>('#webtopo-open')!.addEventListener('click', () => {
  document.querySelectorAll<HTMLDetailsElement>('#menus details').forEach(group => { group.open = false; });
  refreshWebTopo(); showWebTopo(true);
});
window.addEventListener('storage', event => { if (event.key === WEBTOPO_KEY || event.key === WEBTOPO_ATTACH_KEY) refreshWebTopo(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshWebTopo(); });
const indicators = initializeIndicators(canvas, () => camera, () => controls.target);
const autorotate = initializeAutorotateControls(controls);
const walker = new WalkerControls(controls, canvas);
const walkerCheckbox = document.querySelector<HTMLInputElement>('#walker')!;
// The projection switch cycles Persp → Ortho → Walk (the Walker, in perspective) → Persp.
const projectionIndicator = document.querySelector<HTMLElement>('#projection-indicator')!;
walkerCheckbox.checked = false;
function syncProjection() {
  const mode = walker.enabled ? 'walk' : document.querySelector<HTMLInputElement>('#perspective')!.checked ? 'persp' : 'ortho';
  document.querySelector('#projection-perspective')!.toggleAttribute('hidden', mode !== 'persp');
  document.querySelector('#projection-orthographic')!.toggleAttribute('hidden', mode !== 'ortho');
  document.querySelector('#projection-walker')!.toggleAttribute('hidden', mode !== 'walk');
  document.querySelector('#projection-value')!.textContent = { persp: 'Persp', ortho: 'Ortho', walk: 'Walk' }[mode];
  projectionIndicator.setAttribute('aria-pressed', String(mode !== 'persp'));
  projectionIndicator.title = { persp: 'Perspective. Click for orthographic', ortho: 'Orthographic. Click for the Walker', walk: 'Walker: drag to look, wheel/pinch to walk. Click for perspective' }[mode];
  projectionIndicator.setAttribute('aria-label', projectionIndicator.title);
}
function setWalker(enabled: boolean) {
  pivotPicker.enabled = false;
  walker.enabled = enabled; walkerCheckbox.checked = enabled;
  syncProjection();
  // Like the projection switch, a view mode change flashes the model's red box.
  flashBoundingBox();
}
function cycleProjection() {
  const perspectiveBox = document.querySelector<HTMLInputElement>('#perspective')!;
  // The compass's north map and the tilt indicator's views switch only between orthographic and perspective.
  const { compass, tilt } = viewLocks.state;
  if ((compass === 'north' || tilt === 'side' || tilt === 'plan') && !walker.enabled) { perspectiveBox.checked = !perspectiveBox.checked; perspectiveBox.dispatchEvent(new Event('change')); }
  else if (walker.enabled) setWalker(false);
  else if (perspectiveBox.checked) { perspectiveBox.checked = false; perspectiveBox.dispatchEvent(new Event('change')); }
  else { perspectiveBox.checked = true; perspectiveBox.dispatchEvent(new Event('change')); setWalker(true); }
  syncProjection();
}
walkerCheckbox.addEventListener('change', () => setWalker(walkerCheckbox.checked));
projectionIndicator.addEventListener('click', cycleProjection);
projectionIndicator.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); cycleProjection(); }
});
controls.addEventListener('change', invalidateView);
const pivotHint = document.querySelector<HTMLElement>('#pivot-hint')!;
const pivotMarker = document.querySelector<HTMLElement>('#pivot-marker')!;
let pivotMarkerTimer = 0;
const pivotPicker = new RotationCentrePicker({
  canvas, controls, getCamera: () => camera, getRoots: () => [walls, surfaceGroup, lines],
  onModeChange: active => {
    pivotHint.textContent = 'Click the model to set the rotation centre · Esc cancels';
    pivotHint.hidden = !active;
  },
  onMiss: () => { pivotHint.textContent = 'Nothing there. Click a wall, the surface or a centreline shot · Esc cancels'; },
  onPicked: () => {
    // Restart the fade so repeated picks each show the marker.
    pivotMarker.hidden = true; void pivotMarker.offsetWidth; pivotMarker.hidden = false;
    clearTimeout(pivotMarkerTimer);
    pivotMarkerTimer = window.setTimeout(() => { pivotMarker.hidden = true; }, 1500);
  },
});
document.querySelector<HTMLButtonElement>('#pivot-menu')!.addEventListener('click', () => { pivotPicker.enabled = true; });
// Safari ignores user-scalable=no for pinches; block its page gestures so only the model zooms.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, event => event.preventDefault(), { passive: false });

/** Double click or double tap on the model sets the rotation centre there. */
function centreAt(clientX: number, clientY: number) {
  if (walker.enabled || pivotPicker.enabled || objectPicker.enabled) return;
  // A double tap while measuring centres the view and adds no point.
  cancelPendingMeasure(); lastCentreAt = performance.now();
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  const point = pickModelPoint(camera, [walls, surfaceGroup, lines], ndc, rect.height, controls.target);
  if (!point) return;
  animateRotationCentre(camera, controls, point);
  pivotMarker.hidden = true; void pivotMarker.offsetWidth; pivotMarker.hidden = false;
  if (phoneCentreWanted) { phoneCentreWanted = false; pivotHint.hidden = true; followPhone(); }
}
canvas.addEventListener('dblclick', event => { event.preventDefault(); centreAt(event.clientX, event.clientY); });
// Touch has no reliable dblclick: two short taps within 300 ms and 30 px.
let tapStart: { id: number; x: number; y: number; time: number } | undefined;
let lastTap: { x: number; y: number; time: number } | undefined;
canvas.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch') tapStart = event.isPrimary ? { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp } : undefined;
});
canvas.addEventListener('pointerup', event => {
  if (event.pointerType !== 'touch' || !tapStart || tapStart.id !== event.pointerId) return;
  const short = event.timeStamp - tapStart.time < 250 && Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) < 10;
  tapStart = undefined;
  if (!short) { lastTap = undefined; return; }
  if (lastTap && event.timeStamp - lastTap.time < 300 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 30) {
    lastTap = undefined; centreAt(event.clientX, event.clientY);
  } else lastTap = { x: event.clientX, y: event.clientY, time: event.timeStamp };
});
// Tap or click a symbol (entrance, SHP point, field object) to see what it is.
const infoCard = document.querySelector<HTMLElement>('#info-card')!;
const infoTitle = document.querySelector<HTMLElement>('#info-title')!;
const infoRows = document.querySelector<HTMLElement>('#info-rows')!;
const infoActions = document.querySelector<HTMLElement>('#info-actions')!;
type InfoAction = { label: string; run: () => void; primary?: boolean };
/** Picture at the top of the card (a LiDAR candidate's profile); a tap shows it full size. */
type InfoImage = { blob: Promise<Blob | undefined>; count: number; open: () => void };
const infoImage = document.querySelector<HTMLButtonElement>('#info-image')!;
let infoImageOpen: (() => void) | undefined, infoImageToken = 0;
infoImage.addEventListener('click', () => infoImageOpen?.());
function setInfoImage(image?: InfoImage) {
  const picture = infoImage.querySelector('img')!, token = ++infoImageToken;
  if (picture.src) URL.revokeObjectURL(picture.src);
  picture.removeAttribute('src'); infoImage.hidden = true; infoImageOpen = image?.open;
  // Longer cards (a candidate with its image and values) keep their buttons readable over the scrolled rows.
  infoCard.classList.toggle('has-image', Boolean(image));
  document.querySelector<HTMLElement>('#info-image-count')!.textContent = image && image.count > 1 ? `1 / ${image.count}` : '';
  void image?.blob.then(blob => {
    if (!blob || token !== infoImageToken) return;
    picture.src = URL.createObjectURL(blob); infoImage.hidden = false;
  });
}
const infoHeaderAction = document.querySelector<HTMLButtonElement>('#info-header-action')!;
function showInfo(title: string, rows: [string, string][], actions: InfoAction[] = [], image?: InfoImage) {
  infoTitle.textContent = title;
  infoHeaderAction.hidden = true; infoHeaderAction.onclick = null;
  setInfoImage(image);
  infoActions.replaceChildren(...actions.map(action => {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = action.label; if (action.primary) button.className = 'primary';
    button.addEventListener('click', action.run); return button;
  }));
  infoActions.hidden = !actions.length;
  infoRows.replaceChildren(...rows.filter(([, value]) => value !== '').map(([key, value]) => {
    const row = document.createElement('tr'), th = document.createElement('th'), td = document.createElement('td');
    th.scope = 'row'; th.textContent = key; td.textContent = value; row.append(th, td); return row;
  }));
  infoCard.hidden = false;
}
document.querySelector<HTMLButtonElement>('#info-close')!.addEventListener('click', () => { infoCard.hidden = true; });
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (phoneCentreWanted) { phoneCentreWanted = false; pivotHint.hidden = true; followPhone(); }
  infoCard.hidden = true; select(null);
  if (sectionPicks) { sectionPicks = undefined; pivotHint.hidden = true; sectionToggle.setAttribute('aria-pressed', String(Boolean(section))); }
  if (measuring) setMeasuring(false);
});
const SYMBOL_HIT_PIXELS = 16;
type SymbolHit = { distance: number; open: () => void; name: string; position: MeasurePoint; gps?: boolean; key?: string };
/** Nearest visible symbol under the pointer; `measuring` also snaps to shown stations and the GPS position. */
function symbolAt(clientX: number, clientY: number, measuring = false): SymbolHit | undefined {
  const symbols = symbolOptions();
  if (!hasModel || (!symbols.visible && !measuring)) return undefined;
  const rect = canvas.getBoundingClientRect(), point = new THREE.Vector3();
  let best: SymbolHit | undefined;
  const consider = (east: number, north: number, z: number, name: string, open: () => void, gps = false, key?: string, ref?: object) => {
    // A symbol hidden behind another cannot be tapped.
    if (ref && symbolHidden(ref)) return;
    point.set(east - worldOrigin.x, north - worldOrigin.y, z - worldOrigin.z).project(camera);
    if (point.z < -1 || point.z > 1) return;
    const distance = Math.hypot(rect.left + (point.x + 1) / 2 * rect.width - clientX, rect.top + (1 - point.y) / 2 * rect.height - clientY);
    if (distance <= SYMBOL_HIT_PIXELS && (!best || distance < best.distance)) best = { distance, open, name, position: { name, east, north, z }, gps, key };
  };
  if (measuring && deviceLocation.active && deviceLocation.state.kind === 'fix') {
    const fix = deviceLocation.state.fix;
    consider(fix.east, fix.north, fix.height, 'My location', () => undefined, true);
  }
  if (measuring && lines.visible && document.querySelector<HTMLInputElement>('#station-all')!.checked) for (const station of centreline.stationDetails) {
    if (temporaryStation(station)) continue;
    const [east, north, z] = station.position;
    consider(east, north, z, `${station.name}@${station.survey}`, () => undefined);
  }
  if (webtopoToggle.checked) for (const { surveyId, surveyName, name, position: [east, north, z] } of webtopoOverlay.stations()) {
    const title = `${name} · ${asciiName(surveyName)}`;
    consider(east, north, z, title, () => showInfo(title, [
      ['WebTopo survey', asciiName(surveyName)], ['Station', name], ['Altitude', `${z.toFixed(1)} m`], ['x  y', `${east.toFixed(1)}  ${north.toFixed(1)}`],
    ], [{ label: 'Attach this survey elsewhere…', run: () => startWebtopoPick(surveyId) }, { label: 'All WebTopo surveys', run: () => showWebTopo() },
      ...navigateActions({ name: title, east, north, z })]));
  }
  if (!symbols.visible) return best;
  if (lines.visible) for (const station of centreline.stationDetails) {
    if (!(station.flags & STATION_ENTRANCE) || temporaryStation(station)) continue;
    const [east, north, z] = station.position;
    const name = station.comment?.trim() || `${station.name}@${station.survey}`;
    consider(east, north, z, name, () => showInfo(name, [
      ['Type', 'Cave entrance'], ['Station', `${station.name}@${station.survey}`], ['Survey', station.fullSurvey],
      ['Altitude', `${z.toFixed(1)} m`], ['x  y', `${Math.round(east)}  ${Math.round(north)}`],
    ], navigateActions({ name, east, north, z })), false, undefined, station);
  }
  const georeferenced = looksLikeSJTSK(worldOrigin.x, worldOrigin.y);
  if (georeferenced && document.querySelector<HTMLInputElement>('#objects-visible')!.checked) for (const object of fieldObjects.objects) {
    const position = object.position;
    if (!position) continue;
    const z = objectHeight(object, (east, north) => surfaceScene.heightAt(east, north), worldOrigin.z), cave = objectKind(object) === 'cave';
    consider(position.east, position.north, z, object.title || object.name, () => showInfo(object.title || object.name, [
      ['Type', cave ? 'Field object in the cave' : 'Field object'], ['Saved as', object.name],
      ['x  y  z', cave ? `${position.east.toFixed(1)}  ${position.north.toFixed(1)}  ${position.height === null ? '–' : position.height.toFixed(1)}`
        : `${Math.round(position.east)}  ${Math.round(position.north)}  ${position.height === null ? '–' : Math.round(position.height)}`],
      ['Note', object.note], ['Photos', object.photos.length ? String(object.photos.length) : ''],
    ], [{ label: 'Open', primary: true, run: () => { infoCard.hidden = true; fieldObjects.open(object); } },
      ...navigateActions({ name: object.title || object.name, east: position.east, north: position.north, z })]), false, undefined, object);
  }
  if (georeferenced) for (const { set, candidate } of lidarCandidates.drawable()) {
    const z = lidarCandidates.heightOf(candidate, worldOrigin.z);
    consider(candidate.east, candidate.north, z, candidate.name, () => {
      const info = lidarCandidates.info(set, candidate, z);
      showInfo(info.title, info.rows, [...info.actions, ...navigateActions({ name: info.title, east: candidate.east, north: candidate.north, z })],
        info.image ? { blob: info.image, count: info.images, open: info.actions[0].run } : undefined);
    }, false, undefined, candidate);
  }
  if (georeferenced && layersVisible.checked) for (const layer of pointLayers) {
    browsablePoints(layer).forEach((index, position) => {
      const shp = layer.points[index], terrain = surfaceScene.heightAt(shp.east, shp.north);
      const name = shp.label || `${layer.name} #${position + 1}`, z = shp.z ?? terrain ?? worldOrigin.z;
      consider(shp.east, shp.north, z, name, () => showInfo(name, [
        ['Layer', layer.name], ['x  y', `${Math.round(shp.east)}  ${Math.round(shp.north)}`],
        ['Z (file)', shp.z === null ? '' : `${shp.z.toFixed(2)} m`], ['Terrain height', terrain === undefined ? '' : `${Math.round(terrain)} m`],
        ...Object.entries(shp.attributes ?? {}),
      ], navigateActions({ name, east: shp.east, north: shp.north, z })), false, `shp:${layer.id}:${index}`, shp);
    });
  }
  return best;
}
/*
 * A long press (touch) or a right click on the model gives the point there, on the terrain first:
 * its altitude and position and, with a GPS fix, how far it is from you (over the terrain and
 * horizontally), how much higher or lower, and which way; Navigate leads there.
 */
function showPointAt(clientX: number, clientY: number) {
  if (!hasModel || walker.enabled || pivotPicker.enabled || objectPicker.enabled || measuring || sectionPicks) return false;
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  const local = (surfaceGroup.visible ? pickModelPoint(camera, [surfaceGroup], ndc, rect.height, controls.target) : undefined)
    ?? pickModelPoint(camera, [walls, surfaceGroup, lines], ndc, rect.height, controls.target);
  if (!local) return false;
  const east = local.x + worldOrigin.x, north = local.y + worldOrigin.y, z = local.z + worldOrigin.z;
  const georeferenced = looksLikeSJTSK(worldOrigin.x, worldOrigin.y);
  const target: MeasurePoint = { name: 'Point', east, north, z };
  const rows: [string, string][] = [[georeferenced ? 'Altitude' : 'Z', `${z.toFixed(1)} m`], ['x  y', `${east.toFixed(1)}  ${north.toFixed(1)}`]];
  const terrain = surfaceScene.heightAt(east, north);
  if (terrain !== undefined && Math.abs(terrain - z) > .5) rows.push(['Terrain above', `${terrain.toFixed(1)} m`]);
  const fix = georeferenced && deviceLocation.active && deviceLocation.state.kind === 'fix' ? deviceLocation.state.fix : undefined;
  if (fix) {
    const way = navigate(fix, target, deviceHeading.heading), height = Math.round(way.dz);
    rows.push(['From you', `${formatDistance(surfaceDistance(fix, target, (e, n) => surfaceScene.heightAt(e, n)))} over the terrain`],
      ['Horizontal', formatDistance(way.horizontal)],
      ['Height', height === 0 ? 'same as you' : `${height > 0 ? '↑' : '↓'} ${Math.abs(height)} m`],
      ['Direction', `${Math.round(way.trueBearing) % 360}°`]);
  }
  select(target);
  showInfo(fix ? 'Point · from your position' : 'Point', rows, navigateActions(target));
  return true;
}
let clickStart: { x: number; y: number } | undefined;
let longPress: { timer: number; x: number; y: number } | undefined, longPressed = false, touches = 0, lastPointer = 'mouse';
const LONG_PRESS_MS = 550;
function cancelLongPress() { if (longPress) { clearTimeout(longPress.timer); longPress = undefined; } }
canvas.addEventListener('pointerdown', event => {
  clickStart = { x: event.clientX, y: event.clientY }; lastPointer = event.pointerType; longPressed = false;
  if (event.pointerType !== 'touch') return;
  if (event.isPrimary) touches = 0;
  touches++; cancelLongPress();
  if (touches > 1) return;
  const { clientX, clientY } = event;
  longPress = { x: clientX, y: clientY, timer: window.setTimeout(() => {
    longPress = undefined;
    if (touches === 1 && showPointAt(clientX, clientY)) { longPressed = true; navigator.vibrate?.(15); }
  }, LONG_PRESS_MS) };
});
canvas.addEventListener('pointermove', event => { if (longPress && Math.hypot(event.clientX - longPress.x, event.clientY - longPress.y) > 10) cancelLongPress(); });
for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, event => { if (event.pointerType === 'touch') { touches = Math.max(0, touches - 1); cancelLongPress(); } });
// iPhone: no text selection started by a long press (CSS alone does not always stop it), and the
// end of a long press is no tap.
document.addEventListener('selectstart', event => {
  const target = event.target instanceof Element ? event.target : (event.target as Node | null)?.parentElement;
  if (!target?.closest('input, textarea, select, [contenteditable], #info-card td, .selectable')) event.preventDefault();
});
canvas.addEventListener('touchend', event => { if (longPressed && event.cancelable) event.preventDefault(); }, { passive: false });
canvas.addEventListener('contextmenu', event => {
  event.preventDefault();
  // Touch has its own long press; a right drag that panned is no click.
  if (lastPointer === 'touch' || (clickStart && Math.hypot(event.clientX - clickStart.x, event.clientY - clickStart.y) > 6)) return;
  showPointAt(event.clientX, event.clientY);
});
canvas.addEventListener('click', event => {
  // A drag that rotated or panned is not a click, nor is the end of a long press.
  if (longPressed) { longPressed = false; return; }
  if (!clickStart || Math.hypot(event.clientX - clickStart.x, event.clientY - clickStart.y) > 6) return;
  if (walker.enabled || pivotPicker.enabled || objectPicker.enabled) return;
  if (sectionPicks) { addSectionPick(event.clientX, event.clientY); return; }
  if (measuring) { queueMeasurePoint(event.clientX, event.clientY); return; }
  const hit = symbolAt(event.clientX, event.clientY);
  // The tapped point is ringed; the ring moves with the next tapped point and goes with a tap beside them.
  if (hit) { select(hit.position); hit.open(); } else { infoCard.hidden = true; select(null); }
});
// Measuring: tap points (snapping to entrances, objects, SHP points, shown stations and the GPS
// position, else the model under the finger); the card gives the last leg and the total.
const measureButton = document.querySelector<HTMLButtonElement>('#measure-toggle')!;
const measureCanvas = document.querySelector<HTMLCanvasElement>('#measure-overlay')!;
let measuring = false;
let measured: (MeasurePoint & { gps?: boolean })[] = [];
let surfaceLink: { from: MeasurePoint; to: MeasurePoint; above?: number; sideways?: MeasurePoint } | undefined;
const MEASURE_HINT = 'Tap points to measure: entrances, objects, SHP points, your location or the model · Esc ends';
function setMeasuring(on: boolean) {
  measuring = on; measured = []; surfaceLink = undefined; cancelPendingMeasure();
  if (on) { pivotPicker.enabled = false; if (walker.enabled) setWalker(false); }
  measureButton.setAttribute('aria-pressed', String(on));
  measureButton.title = on ? 'Stop measuring' : 'Measure distances: tap points, entrances, objects or your location';
  pivotHint.textContent = MEASURE_HINT; pivotHint.hidden = !on;
  infoCard.hidden = true;
  invalidateView();
}
measureButton.addEventListener('click', () => setMeasuring(!measuring));
/** A tap adds its point only once it is clearly not the first half of a double tap. */
const DOUBLE_TAP_MS = 300;
let pendingMeasure: { timer: number; x: number; y: number } | undefined;
/** On touch the double tap is recognised before the second tap's click arrives. */
let lastCentreAt = 0;
function cancelPendingMeasure() { if (pendingMeasure) { clearTimeout(pendingMeasure.timer); pendingMeasure = undefined; } }
function queueMeasurePoint(clientX: number, clientY: number) {
  if (performance.now() - lastCentreAt < 400) return;
  if (pendingMeasure && Math.hypot(clientX - pendingMeasure.x, clientY - pendingMeasure.y) < 30) { cancelPendingMeasure(); return; }
  cancelPendingMeasure();
  const timer = window.setTimeout(() => { pendingMeasure = undefined; addMeasurePoint(clientX, clientY); }, DOUBLE_TAP_MS);
  pendingMeasure = { timer, x: clientX, y: clientY };
}
function addMeasurePoint(clientX: number, clientY: number) {
  const hit = symbolAt(clientX, clientY, true);
  let point: (MeasurePoint & { gps?: boolean }) | undefined = hit ? { ...hit.position, gps: hit.gps } : undefined;
  if (!point) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const local = pickModelPoint(camera, [walls, surfaceGroup, lines], ndc, rect.height, controls.target);
    if (local) point = { name: `Point ${measured.length + 1}`, east: local.x + worldOrigin.x, north: local.y + worldOrigin.y, z: local.z + worldOrigin.z };
  }
  if (!point) { pivotHint.textContent = 'Nothing there. Tap a symbol, a wall, the surface or a centreline shot · Esc ends'; pivotHint.hidden = false; return; }
  const last = measured.at(-1);
  // A second tap on the same spot (e.g. a double tap) adds nothing.
  if (last && Math.hypot(last.east - point.east, last.north - point.north, last.z - point.z) < .5) return;
  measured.push(point); surfaceLink = undefined;
  pivotHint.hidden = true;
  showMeasure(); invalidateView();
}
function nearestToSurface() {
  const from = measured.at(-1);
  if (!from) return;
  const found = surfaceScene.nearestPoint(from.east, from.north, from.z);
  if (!found) { announce('No surface in this model to measure to.', true); return; }
  const sideways = surfaceScene.nearestHorizontalPoint(from.east, from.north, from.z);
  surfaceLink = {
    from, to: { name: 'Surface', east: found.east, north: found.north, z: found.z }, above: surfaceScene.heightAt(from.east, from.north),
    ...(sideways ? { sideways: { name: 'Surface (horizontal)', east: sideways.east, north: sideways.north, z: sideways.z } } : {}),
  };
  showMeasure(); invalidateView();
}
function showMeasure() {
  const georeferenced = looksLikeSJTSK(worldOrigin.x, worldOrigin.y);
  const position = (p: MeasurePoint) => `${Math.round(p.east)}  ${Math.round(p.north)}  ${Math.round(p.z)}`;
  // Compact rows so the card leaves the measured line in view on phones.
  const legRows = (leg: Segment): [string, string][] => [
    ['Distance', `${metres(leg.slope)} · horizontal ${metres(leg.horizontal)}`],
    ['Height', `${signedMetres(leg.dz)} · inclination ${Math.round(leg.inclination)}°`],
    ['Bearing', `${degrees(leg.bearing)} grid${leg.trueBearing === undefined ? '' : ` · ${degrees(leg.trueBearing)} true`}`],
  ];
  const actions: InfoAction[] = [
    { label: 'Nearest to surface', run: nearestToSurface, primary: true },
    ...(measured.length > 1 ? [{ label: 'Undo', run: () => { measured.pop(); surfaceLink = undefined; showMeasure(); invalidateView(); } }] : []),
    { label: 'Clear', run: () => { measured = []; surfaceLink = undefined; infoCard.hidden = true; pivotHint.textContent = MEASURE_HINT; pivotHint.hidden = false; invalidateView(); } },
  ];
  if (surfaceLink) {
    const leg = segment(surfaceLink.from, surfaceLink.to), above = surfaceLink.above;
    const onSurface = leg.slope < .5;
    showInfo(`${surfaceLink.from.name} → nearest surface`, [
      ['Nearest', onSurface ? '0 m · the point is on the surface' : `${metres(leg.slope)} · inclination ${Math.round(leg.inclination)}°${leg.horizontal >= .5 ? ` · bearing ${degrees(leg.bearing)}` : ''}`],
      ['Horizontal', surfaceLink.sideways ? (() => { const out = segment(surfaceLink.from, surfaceLink.sideways); return out.horizontal < .5 ? '0 m' : `${metres(out.horizontal)} · bearing ${degrees(out.bearing)}`; })() : 'the terrain never reaches this height'],
      ['Vertical', above === undefined ? 'outside the surface' : `${signedMetres(above - surfaceLink.from.z)} to the terrain above`],
      ['Surface x y z', position(surfaceLink.to)],
    ], actions);
    return;
  }
  const last = measured.at(-1);
  if (!last) { infoCard.hidden = true; return; }
  if (measured.length === 1) {
    showInfo(last.name, [['x  y  z', position(last)], ['Next', 'tap a second point']], actions);
    return;
  }
  const previous = measured[measured.length - 2], leg = segment(previous, last);
  let total = 0, totalHorizontal = 0;
  for (let i = 1; i < measured.length; i++) { const part = segment(measured[i - 1], measured[i]); total += part.slope; totalHorizontal += part.horizontal; }
  showInfo(`${previous.name} → ${last.name}`, [
    ...legRows(leg),
    ...(measured.length > 2 ? [['Total', `${metres(total)} · horizontal ${metres(totalHorizontal)} · ${measured.length - 1} legs`]] as [string, string][] : []),
    ...(georeferenced ? [] : [['Coordinates', 'local model units']] as [string, string][]),
  ], actions);
}
/** Measured GPS positions follow new fixes. */
function updateMeasuredLocation(fix: LocationFix) {
  if (!measuring || !measured.some(point => point.gps)) return;
  for (const point of measured) if (point.gps) Object.assign(point, { east: fix.east, north: fix.north, z: fix.height });
  if (surfaceLink && measured.at(-1)?.gps) surfaceLink = undefined;
  if (!infoCard.hidden) showMeasure();
  invalidateView();
}
// Navigation to an object: distance, height difference and an arrow turned from where the phone points.
let navTarget: MeasurePoint | undefined;
const navPanel = document.querySelector<HTMLElement>('#nav-panel')!;
const navArrow = document.querySelector<SVGElement>('#nav-arrow')!;
const navText = document.querySelector<HTMLElement>('#nav-text')!;
function navigateActions(target: MeasurePoint): InfoAction[] {
  if (!looksLikeSJTSK(worldOrigin.x, worldOrigin.y)) return [];
  return [{ label: 'Navigate', run: () => {
    // The target has its own marker: no selection ring over it.
    navTarget = target; infoCard.hidden = true; select(null);
    // Navigation needs the position and, for the arrow, the compass (asked for during this tap on iPhone).
    if (!deviceLocation.active) toggleLocation(); else deviceHeading.start();
    invalidateView();
  } }];
}
document.querySelector<HTMLButtonElement>('#nav-stop')!.addEventListener('click', () => { navTarget = undefined; invalidateView(); });
function updateNavigation() {
  navPanel.hidden = !navTarget;
  if (!navTarget) return;
  const fix = deviceLocation.state.kind === 'fix' ? deviceLocation.state.fix : undefined;
  const title = document.createElement('strong'); title.textContent = navTarget.name;
  if (!fix) {
    navText.replaceChildren(title, deviceLocation.active ? 'Waiting for GPS fix…' : 'Location is off');
    navArrow.style.opacity = '.3'; return;
  }
  const way = navigate(fix, navTarget, deviceHeading.heading);
  // Without a compass the arrow points the way on the map as it is shown on screen.
  const angle = way.turn ?? way.gridBearing - viewOrientation(camera).bearing;
  navArrow.style.transform = `rotate(${angle}deg)`; navArrow.style.opacity = '1';
  const height = Math.round(way.dz);
  // The way over the terrain (its rises and falls along the line), not the horizontal distance.
  const over = surfaceDistance(fix, navTarget, (east, north) => surfaceScene.heightAt(east, north));
  navText.replaceChildren(title, `${formatDistance(over)} · ${height === 0 ? 'same height' : `${height > 0 ? '↑' : '↓'} ${Math.abs(height)} m`} · ${Math.round(way.trueBearing) % 360}°${way.turn === undefined ? ' (no compass: arrow on the map)' : ''}`);
}

function download(name: string, text: string, type: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type })); link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
document.querySelector<HTMLButtonElement>('#maps-forget')!.addEventListener('click', () => {
  void forgetStoredUnderlays().then(() => announce('Saved map underlays are forgotten; they download again when chosen.')).catch(() => undefined);
});
document.querySelector<HTMLButtonElement>('#model-forget')!.addEventListener('click', () => {
  try { localStorage.removeItem(START_EMPTY); } catch { /* Nothing kept. */ }
  void forgetLastModel().then(() => announce('The saved model is forgotten; the sample cave opens next time.')).catch(() => undefined);
});
/** After File → New the app starts empty (not with the sample) until a model is opened. */
const START_EMPTY = 'loch.js-start-empty';
document.querySelector<HTMLButtonElement>('#new')!.addEventListener('click', () => {
  menus.close(); // the File dropdown closes too
  newScene();
  try { localStorage.setItem(START_EMPTY, '1'); localStorage.removeItem(LAST_TERRAIN); } catch { /* The sample may open next time. */ }
  void forgetLastModel().catch(() => undefined);
});

// Vertical section: tap two points; only a slab around the vertical plane through them stays,
// seen straight across, so passages show as a profile along the line.
const sectionPanel = document.querySelector<HTMLElement>('#section-panel')!;
const sectionText = document.querySelector<HTMLElement>('#section-text')!;
const sectionWidth = document.querySelector<HTMLInputElement>('#section-width')!;
const sectionWidthValue = document.querySelector<HTMLOutputElement>('#section-width-value')!;
let section: Section | undefined, sectionFlipped = false;
let sectionPicks: THREE.Vector3[] | undefined;
const SECTION_HINT = 'Tap two points on the model for the section line · Esc cancels';
const sectionToggle = document.querySelector<HTMLButtonElement>('#section-toggle')!;
function startSectionPick() {
  if (measuring) setMeasuring(false);
  // Out of the way, so the model can be tapped.
  menus.close();
  sectionPicks = []; pivotHint.textContent = SECTION_HINT; pivotHint.hidden = false; infoCard.hidden = true;
  sectionToggle.setAttribute('aria-pressed', 'true');
}
sectionToggle.addEventListener('click', () => {
  if (sectionPicks) { sectionPicks = undefined; pivotHint.hidden = true; sectionToggle.setAttribute('aria-pressed', String(Boolean(section))); }
  else if (section) applySection(undefined);
  else startSectionPick();
});
function addSectionPick(clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  const point = pickModelPoint(camera, [walls, surfaceGroup, lines], ndc, rect.height, controls.target);
  if (!point || !sectionPicks) { pivotHint.textContent = 'Nothing there. Tap a wall, the surface or a centreline shot · Esc cancels'; return; }
  sectionPicks.push(point);
  pivotMarker.style.left = `${clientX - rect.left}px`; pivotMarker.style.top = `${clientY - rect.top}px`;
  pivotMarker.hidden = true; void pivotMarker.offsetWidth; pivotMarker.hidden = false;
  if (sectionPicks.length < 2) { pivotHint.textContent = 'Now tap the second point · Esc cancels'; return; }
  const [a, b] = sectionPicks; sectionPicks = undefined; pivotHint.hidden = true;
  setTimeout(() => { pivotMarker.style.left = ''; pivotMarker.style.top = ''; }, 1500);
  const made = makeSection(a, b, SECTION_WIDTHS[Number(sectionWidth.value)]);
  if (!made) { announce('The two points are too close together for a section.', true); return; }
  sectionFlipped = false; applySection(made, true);
}
function applySection(next: Section | undefined, turnView = false) {
  section = next;
  sectionToggle.setAttribute('aria-pressed', String(Boolean(next)));
  renderer.clippingPlanes = next ? next.planes : [];
  sectionPanel.hidden = !next;
  if (next) {
    // Symbols, labels and objects outside the slab are hidden too (file coordinates).
    setSymbolFilter((east, north) => inSection(next, { x: east - worldOrigin.x, y: north - worldOrigin.y }));
    sectionWidthValue.value = `${next.width} m`;
    sectionText.textContent = `Section ${Math.round(next.length)} m long, bearing ${Math.round(next.lineBearing)}°${sectionFlipped ? ' (seen from the other side)' : ''}`;
    if (turnView) {
      orbitTo(camera, controls, (next.bearing + (sectionFlipped ? 180 : 0)) % 360, 0);
      animateRotationCentre(camera, controls, next.a.clone().add(next.b).multiplyScalar(.5));
    }
  } else setSymbolFilter(undefined);
  invalidateView();
}
document.querySelector<HTMLButtonElement>('#section-menu')!.addEventListener('click', startSectionPick);
// Export of the section: a 1:1000 profile drawing, an image of the view, or the stations in it.
const sectionExportMenu = document.querySelector<HTMLElement>('#section-export-menu')!;
document.querySelector<HTMLButtonElement>('#section-export')!.addEventListener('click', () => { sectionExportMenu.hidden = !sectionExportMenu.hidden; });
document.addEventListener('pointerdown', event => {
  if (!sectionExportMenu.hidden && !sectionExportMenu.parentElement!.contains(event.target as Node)) sectionExportMenu.hidden = true;
});
function sectionStations(): ProfileStation[] {
  return centreline.stationDetails.filter(station => !temporaryStation(station)).map(station => ({
    name: station.flags & STATION_ENTRANCE && station.comment?.trim() ? station.comment.trim() : `${station.name}@${station.survey}`,
    x: station.position[0] - worldOrigin.x, y: station.position[1] - worldOrigin.y, z: station.position[2] - worldOrigin.z,
    entrance: Boolean(station.flags & STATION_ENTRANCE),
  }));
}
function sectionShots() {
  const shots: [THREE.Vector3, THREE.Vector3][] = [];
  lines.updateMatrixWorld(true);
  lines.traverse(object => {
    if (!(object instanceof THREE.LineSegments) || !object.visible) return;
    const position = object.geometry.getAttribute('position');
    for (let i = 0; i + 1 < position.count; i += 2) shots.push([
      new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld),
      new THREE.Vector3().fromBufferAttribute(position, i + 1).applyMatrix4(object.matrixWorld)]);
  });
  return shots;
}
sectionExportMenu.addEventListener('click', event => {
  const kind = (event.target as HTMLElement).closest<HTMLElement>('[data-export]')?.dataset.export;
  if (!kind || !section) return;
  sectionExportMenu.hidden = true;
  const name = `section_${Math.round(section.lineBearing)}deg_${Math.round(section.length)}m`;
  const title = `${document.querySelector('#project-title')?.textContent?.trim() || 'loch.js'}: section ${Math.round(section.length)} m`;
  if (kind === 'svg') {
    const current = section, dx = current.b.x - current.a.x, dy = current.b.y - current.a.y, length = Math.hypot(dx, dy);
    const terrainAt = (s: number) => surfaceScene.heightAt(current.a.x + dx / length * s + worldOrigin.x, current.a.y + dy / length * s + worldOrigin.y);
    download(`${name}.svg`, sectionSvg(current, sectionShots(), sectionStations(), terrainAt, worldOrigin.z, title), 'image/svg+xml');
  } else if (kind === 'csv') download(`${name}.csv`, sectionCsv(section, sectionStations(), worldOrigin.z), 'text/csv');
  else {
    // The 3D view and its symbol overlays, drawn the moment after a fresh render.
    renderer.render(scene, camera);
    const image = document.createElement('canvas'); image.width = canvas.width; image.height = canvas.height;
    const context = image.getContext('2d')!;
    context.fillStyle = '#09131c'; context.fillRect(0, 0, image.width, image.height);
    context.drawImage(canvas, 0, 0);
    for (const overlay of Array.from(document.querySelectorAll<HTMLCanvasElement>('#station-labels, #layer-points, #measure-overlay'))) {
      if (!overlay.hidden && overlay.width) context.drawImage(overlay, 0, 0, image.width, image.height);
    }
    image.toBlob(blob => {
      if (!blob) return;
      const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `${name}.png`;
      document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    }, 'image/png');
  }
});

document.querySelector<HTMLButtonElement>('#section-end')!.addEventListener('click', () => applySection(undefined));
document.querySelector<HTMLButtonElement>('#section-flip')!.addEventListener('click', () => { if (section) { sectionFlipped = !sectionFlipped; applySection(section, true); } });
sectionWidth.addEventListener('input', () => {
  sectionWidthValue.value = `${SECTION_WIDTHS[Number(sectionWidth.value)]} m`;
  if (section) applySection(withWidth(section, SECTION_WIDTHS[Number(sectionWidth.value)]));
});

// File → Export points…: entrances, all stations, field objects or an imported layer, in GIS formats.
const exportDialog = document.querySelector<HTMLDialogElement>('#export-dialog')!;
const exportWhat = document.querySelector<HTMLSelectElement>('#export-what')!;
const exportFormat = document.querySelector<HTMLSelectElement>('#export-format')!;
const exportCount = document.querySelector<HTMLElement>('#export-count')!;
function exportSources(): { id: string; title: string; points: () => ExportPoint[] }[] {
  const stations = centreline.stationDetails.filter(station => !temporaryStation(station));
  const station = (s: Station): ExportPoint => ({ name: s.comment?.trim() || `${s.name}@${s.survey}`, east: s.position[0], north: s.position[1], z: s.position[2],
    attributes: { station: `${s.name}@${s.survey}`, survey: s.fullSurvey } });
  return [
    { id: 'entrances', title: 'Cave entrances', points: () => stations.filter(s => s.flags & STATION_ENTRANCE).map(station) },
    { id: 'stations', title: 'All survey stations', points: () => stations.map(s => ({ ...station(s), name: `${s.name}@${s.survey}` })) },
    { id: 'objects', title: 'Field objects', points: () => fieldObjects.objects.filter(o => o.position).map(o => ({
      name: o.title || o.name, east: o.position!.east, north: o.position!.north,
      z: objectHeight(o, (east, north) => surfaceScene.heightAt(east, north)), attributes: { id: o.name, note: o.note, type: objectKind(o) === 'cave' ? 'cave' : 'surface' } })) },
    ...pointLayers.map(layer => ({ id: `layer:${layer.id}`, title: `Layer ${layer.name}`, points: () => browsablePoints(layer).map(index => {
      const p = layer.points[index];
      return { name: p.label, east: p.east, north: p.north, z: p.z ?? surfaceScene.heightAt(p.east, p.north) ?? 0, attributes: p.attributes };
    }) })),
  ];
}
function updateExportCount() {
  const source = exportSources().find(item => item.id === exportWhat.value);
  const count = source?.points().length ?? 0;
  exportCount.textContent = `${count} point${count === 1 ? '' : 's'}${!looksLikeSJTSK(worldOrigin.x, worldOrigin.y) ? ' · this model is not in S-JTSK: coordinates are local and WGS 84 formats are meaningless' : ''}`;
}
document.querySelector<HTMLButtonElement>('#export-open')!.addEventListener('click', () => {
  document.querySelectorAll<HTMLDetailsElement>('#menus details').forEach(group => { group.open = false; });
  exportWhat.replaceChildren(...exportSources().map(item => new Option(item.title, item.id)));
  updateExportCount(); exportDialog.showModal(); document.querySelector<HTMLButtonElement>('#export-close')!.focus();
});
exportWhat.addEventListener('change', updateExportCount);
document.querySelector<HTMLButtonElement>('#export-close')!.addEventListener('click', () => exportDialog.close());
document.querySelector<HTMLButtonElement>('#export-go')!.addEventListener('click', () => {
  const source = exportSources().find(item => item.id === exportWhat.value);
  const points = source?.points() ?? [];
  if (!source || !points.length) { announce('Nothing to export there.', true); return; }
  const base = source.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const format = exportFormat.value;
  if (format === 'shp') {
    const files = toShapefile(points);
    const blob = createZip(Object.entries(files).map(([extension, data]) => ({ name: `${base}.${extension}`, data })));
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `${base}_shp.zip`;
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  } else if (format === 'kml') download(`${base}.kml`, toKml(points, source.title), 'application/vnd.google-earth.kml+xml');
  else if (format === 'gpx') download(`${base}.gpx`, toGpx(points), 'application/gpx+xml');
  else if (format === 'csv') download(`${base}.csv`, toCsv(points), 'text/csv');
  else download(`${base}${format === 'geojson-wgs' ? '_wgs84' : ''}.geojson`, toGeoJson(points, format === 'geojson-wgs'), 'application/geo+json');
  announce(`${points.length} points exported.`);
});

// Map layers over the LOX image: orthophotos, outdoor maps and the geological map, each
// switched on and given an opacity on its own; imagery and maps are draped in pieces sharper
// near the cave. Downloaded maps are kept on the device; on mobile data the app asks first,
// with the expected size.
const underlayToggle = document.querySelector<HTMLButtonElement>('#underlay-toggle')!;
const underlayMenu = document.querySelector<HTMLElement>('#underlay-menu')!;
const layerList = document.querySelector<HTMLElement>('#map-layers')!;
type MapLayerState = {
  on: boolean; opacity: number; request?: AbortController;
  /** On-demand layers: API key, failures in a row, and whether the attribution was announced. */
  apiKey?: string; failures?: number; announced?: boolean;
  /** Offline layers: zooms kept on the device (lowest, and the highest for each piece). */
  low?: number; highest?: Map<string, number>;
  /** On-demand layers: the zoom each piece shows or is loading, and its request. */
  shown?: Map<string, { zoom: number; pixels: number; loading?: AbortController; canvas?: HTMLCanvasElement; missing?: number; retries?: number }>;
  /** Map files: where their tiles come from. */
  source?: TileSource;
  /** On-demand layers in a film or playback: the pieces and zooms for all of it, kept the whole time. */
  plan?: PlannedPiece[];
};
type PlannedPiece = { key: string; extent: [number, number, number, number]; distance: number; zoom: number };
// Map files added earlier (MBTiles) join the layers, under the geological map.
for (const map of localMaps()) UNDERLAY_SERVICES.splice(UNDERLAY_SERVICES.findIndex(service => service.id === 'geology'), 0, localService(map));
/** A layer of the user's own: base maps after the other base maps, overlays under the geological map. */
function insertService(service: UnderlayService) {
  const at = service.kind === 'xyz' && service.exclusive
    ? UNDERLAY_SERVICES.reduce((last, item, i) => item.kind === 'xyz' && item.exclusive ? i + 1 : last, 0)
    : UNDERLAY_SERVICES.findIndex(item => item.id === 'geology');
  UNDERLAY_SERVICES.splice(at < 0 ? UNDERLAY_SERVICES.length : at, 0, service);
}
for (const layer of customLayers()) insertService(customService(layer));
const mapLayers = new Map<string, MapLayerState>(UNDERLAY_SERVICES.map(service => [service.id, { on: false, opacity: service.opacity }]));
// One row per layer: a switch and, while it is on, its opacity.
for (const service of UNDERLAY_SERVICES) addLayerRow(service);
function addLayerRow(service: UnderlayService) {
  const row = document.createElement('div'); row.className = 'map-layer'; row.dataset.layer = service.id;
  const toggle = document.createElement('button'); toggle.type = 'button'; toggle.setAttribute('role', 'menuitemcheckbox'); toggle.textContent = service.title;
  const range = document.createElement('label'); range.className = 'menu-range';
  const input = document.createElement('input'); input.type = 'range'; input.min = '5'; input.max = '100'; input.step = '5'; input.setAttribute('aria-label', `${service.title} opacity`);
  const output = document.createElement('output');
  range.append('Opacity', input, output);
  const status = document.createElement('small'); status.className = 'layer-status';
  row.append(toggle, range, status);
  // In the order the layers are drawn (the geological map stays last, on top).
  const next = UNDERLAY_SERVICES.slice(UNDERLAY_SERVICES.indexOf(service) + 1).map(item => layerList.querySelector(`.map-layer[data-layer="${item.id}"]`)).find(Boolean);
  if (next) layerList.insertBefore(row, next); else layerList.append(row);
  if (service.id.startsWith('custom-')) {
    const tools = document.createElement('div'); tools.className = 'layer-tools';
    const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'layer-edit'; edit.textContent = 'Edit';
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'layer-remove'; remove.textContent = 'Remove';
    edit.addEventListener('click', () => { closeUnderlayMenu(); openCustomLayerDialog(service.id); });
    remove.addEventListener('click', () => {
      if (remove.dataset.armed !== 'true') { remove.dataset.armed = 'true'; remove.textContent = 'Remove? Tap again'; return; }
      dropCustomService(service.id);
      saveCustomLayers(customLayers().filter(layer => layer.id !== service.id));
      void forgetStoredUnderlaysOf(service.id).catch(() => undefined);
      announce(`${service.title} removed.`);
    });
    tools.append(edit, remove); range.after(tools);
  }
  if (service.kind === 'xyz' && service.local) {
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'layer-remove'; remove.textContent = 'Remove map file';
    remove.addEventListener('click', () => {
      if (remove.dataset.armed !== 'true') { remove.dataset.armed = 'true'; remove.textContent = 'Remove? Tap again'; return; }
      setMapLayer(service.id, false);
      void removeLocalMap(service.id).then(() => {
        UNDERLAY_SERVICES.splice(UNDERLAY_SERVICES.indexOf(service), 1); mapLayers.delete(service.id); row.remove();
        announce(`${service.title} removed from this device.`); void showStorageUse();
      });
    });
    range.after(remove);
  }
  toggle.addEventListener('click', () => setMapLayer(service.id, !mapLayers.get(service.id)!.on));
  input.addEventListener('input', () => {
    mapLayers.get(service.id)!.opacity = Number(input.value) / 100;
    output.value = `${input.value}%`;
    surfaceScene.setLayerOpacity(service.id, Number(input.value) / 100);
    rememberModelLayers();
  });
}
/** The main map layers, or the other ones (Scene → Surface → Other map layers…); an other layer that is on shows in both. */
let menuMode: 'main' | 'other' = 'main';
function syncUnderlayMenu() {
  const other = menuMode === 'other';
  document.querySelector('#map-caption')!.textContent = other ? 'Other map layers' : 'Over the LOX image';
  document.querySelector<HTMLElement>('#map-add')!.hidden = other;
  document.querySelector<HTMLElement>('#map-custom-add')!.hidden = other;
  if (other) document.querySelector<HTMLElement>('#map-storage')!.hidden = true;
  for (const row of Array.from(layerList.querySelectorAll<HTMLElement>('.map-layer'))) {
    const state = mapLayers.get(row.dataset.layer!)!;
    const listed = UNDERLAY_SERVICES.find(service => service.id === row.dataset.layer)?.other === true;
    row.hidden = other ? !listed : listed && !state.on;
    row.querySelector('button')!.setAttribute('aria-checked', String(state.on));
    const range = row.querySelector<HTMLElement>('.menu-range')!; range.hidden = !state.on;
    const status = row.querySelector<HTMLElement>('.layer-status')!; status.hidden = !state.on || !status.textContent;
    const percent = String(Math.round(state.opacity * 100));
    row.querySelector('input')!.value = percent; row.querySelector('output')!.value = `${percent}%`;
  }
  underlayToggle.classList.toggle('on', [...mapLayers.values()].some(state => state.on));
}
underlayToggle.addEventListener('click', () => {
  menuMode = 'main'; syncUnderlayMenu(); underlayMenu.hidden = !underlayMenu.hidden;
  if (!underlayMenu.hidden) void showStorageUse();
  underlayToggle.setAttribute('aria-expanded', String(!underlayMenu.hidden));
});
const closeUnderlayMenu = () => { underlayMenu.hidden = true; underlayToggle.setAttribute('aria-expanded', 'false'); };
document.addEventListener('pointerdown', event => {
  if (!underlayMenu.hidden && !underlayMenu.contains(event.target as Node) && !underlayToggle.contains(event.target as Node)
    && !(event.target as Element).closest?.('dialog')) closeUnderlayMenu();
});
// Map files (MBTiles) from the device: copied into the app, indexed, then a layer like the others.
const mapFileInput = document.querySelector<HTMLInputElement>('#map-file')!;
if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) mapFileInput.removeAttribute('accept');
document.querySelector<HTMLButtonElement>('#map-add')!.addEventListener('click', () => mapFileInput.click());
mapFileInput.addEventListener('change', async () => {
  const file = mapFileInput.files?.[0]; mapFileInput.value = '';
  if (!file) return;
  closeUnderlayMenu();
  const megabytes = (bytes: number) => Math.round(bytes / 1e6).toLocaleString();
  try {
    const { map, kept } = await addLocalMap(file, (stage, done, total) => {
      importing = { text: stage === 'copy' ? `Copying ${file.name} to this device: ${megabytes(done)} / ${megabytes(total)} MB` : `Indexing ${file.name}: ${Math.floor(done / total * 100)} %`, fraction: total ? done / total : 0 };
      showMapProgress();
    });
    const service = localService(map);
    UNDERLAY_SERVICES.splice(UNDERLAY_SERVICES.findIndex(item => item.id === 'geology'), 0, service);
    mapLayers.set(service.id, { on: false, opacity: service.opacity });
    addLayerRow(service); reorderLayers();
    announce(`${map.title} added (zoom ${map.minZoom}–${map.maxZoom}, ${map.format.toUpperCase()})${kept ? '' : ' for this session only: the browser could not keep a copy'}.`);
    if (mapsUsable(true)) setMapLayer(service.id, true);
  } catch (error) { announce(`${file.name}: ${exceptionMessage(error)}`, true); }
  finally { importing = undefined; showMapProgress(); }
});

// Map layers of the user's own (WMS, WMTS or tile URLs): kept in this browser, shared as a file.
const customDialog = document.querySelector<HTMLDialogElement>('#custom-layer-dialog')!;
const customField = <T extends HTMLElement>(name: string) => document.querySelector<T>(`#custom-layer-${name}`)!;
const customType = customField<HTMLSelectElement>('type'), customUrl = customField<HTMLInputElement>('url'), customList = customField<HTMLElement>('list');
const customTitle = customField<HTMLInputElement>('title'), customAttribution = customField<HTMLInputElement>('attribution'), customRole = customField<HTMLSelectElement>('role');
const customMin = customField<HTMLInputElement>('min'), customMax = customField<HTMLInputElement>('max'), customOffline = customField<HTMLInputElement>('offline');
const customStatus = customField<HTMLElement>('status'), customSave = customField<HTMLButtonElement>('save'), customLoad = customField<HTMLButtonElement>('load');
/** The layer being edited, what the service offers (after Load layers), and whether a failed check was shown (Add anyway). */
let customEditing: CustomLayer | undefined;
let customFound: { type: CustomLayerType; address: string; wms?: { choices: WmsLayerChoice[]; formats: string[]; srs?: string }; wmts?: WmtsLayerChoice[] } | undefined;
let customWarned = false, customAutoTitle = '';
/** A changed form is checked again before it is added. */
function customChanged() { customWarned = false; customSave.textContent = customEditing ? 'Save' : 'Add'; }
function customSay(message: string, tone: '' | 'problem' | 'fine' = '') { customStatus.textContent = message; customStatus.className = `custom-layer-status${tone ? ` ${tone}` : ''}`; }
function syncCustomForm() {
  const tiles = customType.value === 'xyz';
  customLoad.hidden = tiles;
  customField<HTMLElement>('zoom-field').hidden = !tiles;
  customUrl.placeholder = tiles ? 'https://…/{z}/{x}/{y}.png' : customType.value === 'wmts' ? 'https://…/WMTSCapabilities.xml' : 'https://…/wms';
  if (customFound && customFound.type !== customType.value) { customFound = undefined; customList.hidden = true; customList.replaceChildren(); }
}
function openCustomLayerDialog(id?: string) {
  customEditing = id ? customLayers().find(layer => layer.id === id) : undefined;
  const layer = customEditing;
  customField<HTMLElement>('heading').textContent = layer ? 'Edit map layer' : 'Add map layer';
  customType.value = layer?.type ?? 'wms';
  customUrl.value = layer ? (layer.type === 'wmts' ? layer.layers?.split('\n')[1] ?? layer.url : layer.url) : '';
  customTitle.value = layer?.title ?? ''; customAttribution.value = layer?.attribution ?? '';
  customRole.value = layer?.role ?? 'base'; customOffline.checked = layer?.offline ?? false;
  customMin.value = String(layer?.minZoom ?? 0); customMax.value = String(layer?.maxZoom ?? 19);
  customFound = undefined; customList.hidden = true; customList.replaceChildren(); customWarned = false; customAutoTitle = '';
  customSave.textContent = layer ? 'Save' : 'Add';
  customSay(layer || customLayers().length ? '' : 'Paste the address of a WMS or WMTS service, or a tile URL. The service must allow use from other sites (CORS).');
  syncCustomForm();
  customDialog.showModal();
  if (layer && layer.type !== 'xyz') void loadCustomChoices();
}
document.querySelector<HTMLButtonElement>('#map-custom-add')!.addEventListener('click', () => { closeUnderlayMenu(); openCustomLayerDialog(); });
customType.addEventListener('change', syncCustomForm);
customUrl.addEventListener('change', () => {
  const guess = guessType(customUrl.value);
  if (guess !== 'wms' && guess !== customType.value) { customType.value = guess; syncCustomForm(); }
  customChanged();
});
for (const field of [customType, customRole, customMin, customMax]) field.addEventListener('change', customChanged);
customLoad.addEventListener('click', () => void loadCustomChoices());
/** The capabilities of the WMS or WMTS at the address: its layers to choose from. */
async function loadCustomChoices() {
  const type = customType.value as CustomLayerType, raw = customUrl.value.trim();
  if (!/^https?:\/\//i.test(raw)) { customSay('Enter the address of the service (https://…).', 'problem'); return; }
  const address = type === 'wmts' && /\.xml(\?|$)|request=getcapabilities/i.test(raw) ? raw : serviceAddress(raw);
  const url = type === 'wmts' && address === raw && /\.xml(\?|$)|request=getcapabilities/i.test(raw) ? raw
    : withQuery(address, type === 'wmts' ? { SERVICE: 'WMTS', REQUEST: 'GetCapabilities', VERSION: '1.0.0' } : { SERVICE: 'WMS', REQUEST: 'GetCapabilities', VERSION: '1.1.1' });
  customSay('Reading the service…'); customLoad.disabled = true;
  let xml: string;
  try {
    const response = await fetch(url, { mode: 'cors', referrerPolicy: 'strict-origin-when-cross-origin' });
    if (!response.ok) throw new Error(`The service answered ${response.status}.`);
    xml = await response.text();
  } catch (error) {
    customLoad.disabled = false;
    customSay(error instanceof TypeError ? 'The service did not answer, or does not allow use from other sites (CORS): its maps cannot be shown in this app.' : exceptionMessage(error), 'problem');
    return;
  } finally { customLoad.disabled = false; }
  const chosen = new Set((customEditing?.layers ?? '').split('\n')[0].split(',').filter(Boolean));
  const option = (kind: 'checkbox' | 'radio', value: string, title: string, detail: string, checked: boolean) => {
    const label = document.createElement('label'), input = document.createElement('input');
    input.type = kind; input.name = 'custom-layer-choice'; input.value = value; input.checked = checked;
    const words = document.createElement('span'); words.textContent = title;
    if (detail && detail !== title) { const small = document.createElement('small'); small.textContent = detail; words.append(small); }
    label.append(input, words); return label;
  };
  try {
    if (type === 'wms') {
      const capabilities = parseWmsCapabilities(xml);
      customFound = { type, address, wms: { choices: capabilities.layers, formats: capabilities.formats, srs: wmsSrs(capabilities, xml) } };
      const single = capabilities.layers.length === 1;
      customList.replaceChildren(...capabilities.layers.map(layer => option('checkbox', layer.name, layer.title, layer.name, single || chosen.has(layer.name))));
      if (!customAttribution.value && capabilities.attribution) customAttribution.value = capabilities.attribution;
      if (!customTitle.value && capabilities.title) { customTitle.value = capabilities.title; customAutoTitle = capabilities.title; }
      if (!capabilities.srs) customSay('This WMS offers neither Web Mercator (EPSG:3857) nor WGS 84 (EPSG:4326), so the app cannot place its maps.', 'problem');
      else customSay(`${capabilities.layers.length} layers. Tick the ones to show (drawn bottom to top in this order).`);
    } else {
      const capabilities = parseWmtsCapabilities(xml, address);
      customFound = { type, address, wmts: capabilities.layers };
      const current = customEditing?.layers?.split('\n')[0];
      customList.replaceChildren(...capabilities.layers.map((layer, i) => option('radio', String(i), layer.title, `${layer.id} · zoom ${layer.minZoom}–${layer.maxZoom}`, layer.id === current || capabilities.layers.length === 1)));
      if (!customTitle.value && capabilities.title) { customTitle.value = capabilities.title; customAutoTitle = capabilities.title; }
      customSay(capabilities.layers.length ? `${capabilities.layers.length} layers in Web Mercator tiles${capabilities.skipped ? ` (${capabilities.skipped} others in other coordinate systems left out)` : ''}. Choose one.`
        : 'This WMTS has no layer in Web Mercator tiles (EPSG:3857); add it as WMS if the provider offers one.', capabilities.layers.length ? '' : 'problem');
    }
  } catch (error) { customFound = undefined; customList.hidden = true; customSay(exceptionMessage(error), 'problem'); return; }
  customList.hidden = !customList.childElementCount;
}
// The name follows the chosen layers until it is typed by hand.
customList.addEventListener('change', () => {
  customChanged();
  if (customTitle.value && customTitle.value !== customAutoTitle) return;
  const titles = Array.from(customList.querySelectorAll<HTMLInputElement>('input:checked')).map(input => input.closest('label')!.querySelector('span')!.firstChild!.textContent ?? '');
  customAutoTitle = titles.slice(0, 3).join(', ') + (titles.length > 3 ? '…' : '');
  customTitle.value = customAutoTitle;
});
customTitle.addEventListener('input', () => { customAutoTitle = ''; });
/** The layer as the form describes it, or why it cannot be one yet. */
function customFromForm(): CustomLayer | string {
  const type = customType.value as CustomLayerType, url = customUrl.value.trim(), overlay = customRole.value === 'overlay';
  if (!/^https?:\/\//i.test(url)) return 'Enter the address of the service (https://…).';
  const base = { id: customEditing?.id ?? newLayerId(), title: customTitle.value.trim(), type, attribution: customAttribution.value.trim(), role: overlay ? 'overlay' as const : 'base' as const, offline: customOffline.checked };
  if (type === 'xyz') {
    if (!/\{z\}/i.test(url) || !/\{x\}/i.test(url) || !/\{-?y\}/i.test(url)) return 'A tile URL needs {z}, {x} and {y} in it.';
    const low = Math.max(0, Math.min(24, Math.round(Number(customMin.value) || 0))), high = Math.max(low, Math.min(24, Math.round(Number(customMax.value) || 19)));
    return { ...base, title: base.title || new URL(url.replace(/\{[^}]*\}/g, '0')).hostname, url, minZoom: low, maxZoom: high, tileSize: 256 };
  }
  if (!customFound || customFound.type !== type) return 'Load the layers of the service first.';
  const picked = Array.from(customList.querySelectorAll<HTMLInputElement>('input:checked')).map(input => input.value);
  if (!picked.length) return 'Choose a layer of the service.';
  if (type === 'wms') {
    const found = customFound.wms!;
    if (!found.srs) return 'This WMS offers neither Web Mercator (EPSG:3857) nor WGS 84 (EPSG:4326), so the app cannot place its maps.';
    // Layers bottom first, in the order the service lists them.
    const names = found.choices.map(choice => choice.name).filter(name => picked.includes(name));
    return { ...base, title: base.title || names.join(', '), url: customFound.address, layers: names.join(','), format: pickFormat(found.formats, overlay), srs: found.srs, minZoom: 0, maxZoom: 20, tileSize: 256 };
  }
  const choice = customFound.wmts![Number(picked[0])];
  // The capabilities address is kept with the layer, so editing can read the service again.
  return { ...base, title: base.title || choice.title, url: choice.url, layers: `${choice.id}\n${url}`, format: choice.format, minZoom: choice.minZoom, maxZoom: choice.maxZoom, tileSize: choice.tileSize, zoomIds: choice.zoomIds };
}
/** One image of the layer where the model is, to tell a working service from one that is not. */
async function checkCustomLayer(service: UnderlayService) {
  const extent = mapsUsable(true) ? surfaceScene.extent() : undefined;
  if (!extent) return undefined;
  const east = (extent[0] + extent[2]) / 2, north = (extent[1] + extent[3]) / 2;
  let url: string;
  if (service.kind === 'wms') url = getMapUrl(service, service.layers, [east - 250, north - 250, east + 250, north + 250], 256, 256);
  else {
    const [latitude, longitude] = sjtskToWgs84(east, north), zoom = Math.max(service.minZoom ?? 0, Math.min(service.maxZoom, 15));
    const [x, y] = mercatorPixel(latitude, longitude, zoom, 1);
    url = tileUrl(service, zoom, Math.floor(x), Math.floor(y));
  }
  try {
    const response = await fetch(url, { mode: 'cors', referrerPolicy: 'strict-origin-when-cross-origin' });
    const type = response.headers.get('content-type') ?? '';
    if (response.ok && type.startsWith('image/')) return undefined;
    const text = await response.text().catch(() => '');
    const reason = /<(?:ows:)?(?:ServiceException|ExceptionText)[^>]*>([\s\S]*?)<\//.exec(text)?.[1]?.trim();
    return { blocked: false, message: reason ? `The service says: ${reason.slice(0, 160)}` : `The service answered ${response.status}${type ? ` (${type.split(';')[0]})` : ''} instead of a map image where the model is.` };
  } catch { return { blocked: true, message: 'The service did not answer, or does not allow use from other sites (CORS): its maps cannot be shown in this app.' }; }
}
function dropCustomService(id: string) {
  const index = UNDERLAY_SERVICES.findIndex(item => item.id === id);
  if (index < 0) return;
  if (mapLayers.get(id)?.on) setMapLayer(id, false);
  UNDERLAY_SERVICES.splice(index, 1); mapLayers.delete(id);
  layerList.querySelector(`.map-layer[data-layer="${id}"]`)?.remove();
  reorderLayers();
}
/** Layers shown keep their drawing order after a layer joins or leaves the list (overlays over base maps). */
function reorderLayers() {
  UNDERLAY_SERVICES.forEach((service, order) => { const state = mapLayers.get(service.id); if (state?.on) surfaceScene.setLayer(service.id, order, state.opacity); });
}
function addCustomService(layer: CustomLayer) {
  const service = customService(layer);
  insertService(service); mapLayers.set(service.id, { on: false, opacity: service.opacity }); addLayerRow(service);
  reorderLayers();
  return service;
}
customSave.addEventListener('click', async () => {
  const layer = customFromForm();
  if (typeof layer === 'string') { customSay(layer, 'problem'); return; }
  const service = customService(layer);
  if (!customWarned) {
    customSave.disabled = true; customSay('Checking the service…');
    const problem = await checkCustomLayer(service).finally(() => { customSave.disabled = false; });
    if (problem) {
      customSay(problem.message + (problem.blocked ? '' : ' Tap Add anyway to keep it.'), 'problem');
      if (!problem.blocked) { customWarned = true; customSave.textContent = 'Add anyway'; }
      return;
    }
  }
  const all = customLayers(), old = customEditing;
  const changed = old && (old.url !== layer.url || old.layers !== layer.layers || old.format !== layer.format || old.srs !== layer.srs || old.role !== layer.role);
  if (old) { dropCustomService(old.id); if (changed) void forgetStoredUnderlaysOf(old.id).catch(() => undefined); }
  const kept = saveCustomLayers(old ? all.map(item => item.id === old.id ? layer : item) : [...all, layer]);
  addCustomService(layer);
  customDialog.close();
  announce(`${layer.title} ${old ? 'saved' : 'added to the map layers'}${kept ? '' : ' for this session only: the browser could not keep it'}.`);
  if (mapsUsable(true)) setMapLayer(layer.id, true);
});
customField<HTMLButtonElement>('export').addEventListener('click', () => {
  const layers = customLayers();
  if (!layers.length) { customSay('No map layers of your own yet.', 'problem'); return; }
  download('loch-map-layers.json', layersFile(layers), 'application/json');
  customSay(`${layers.length} map layer${layers.length === 1 ? '' : 's'} exported: open the file in loch.js on another device (Import…) to add them there.`, 'fine');
});
const customFile = customField<HTMLInputElement>('file');
customField<HTMLButtonElement>('import').addEventListener('click', () => customFile.click());
customFile.addEventListener('change', async () => {
  const file = customFile.files?.[0]; customFile.value = '';
  if (!file) return;
  try {
    const all = customLayers(), added = readLayersFile(await file.text(), all);
    saveCustomLayers([...all, ...added]);
    for (const layer of added) addCustomService(layer);
    customSay(added.length ? `${added.length} map layer${added.length === 1 ? '' : 's'} added: ${added.map(layer => layer.title).join(', ')}.` : 'All layers in this file are here already.', 'fine');
  } catch (error) { customSay(`${file.name}: ${exceptionMessage(error)}`, 'problem'); }
});

for (const [button, mode] of [['#surface-maps', 'main'], ['#surface-other-maps', 'other']] as const) document.querySelector<HTMLButtonElement>(button)!.addEventListener('click', () => {
  document.querySelectorAll<HTMLDetailsElement>('#menus details').forEach(group => { group.open = false; });
  menuMode = mode; syncUnderlayMenu(); underlayMenu.hidden = false; underlayToggle.setAttribute('aria-expanded', 'true');
  if (mode === 'main') void showStorageUse();
});

// Terrain from a GeoTIFF (DMR 5.0 from ZBGIS): replaces the LOX surface of this model, kept on the device for it.
/** The model's own surfaces (from the LOX), shown when it has no terrain of its own. */
let loxSurfaces: Surface[] = [];
let terrain: Dmr | undefined;
/** The model's own box, before a terrain widened it. */
let boxWithoutTerrain: THREE.Box3 | undefined;
const dmrDialog = document.querySelector<HTMLDialogElement>('#dmr-dialog')!;
const dmrInput = document.querySelector<HTMLInputElement>('#dmr-file')!;
function syncTerrainMenu() {
  document.querySelector<HTMLButtonElement>('#surface-dmr-export')!.hidden = !terrain;
  document.querySelector<HTMLButtonElement>('#file-dmr-export')!.hidden = !terrain;
  document.querySelector<HTMLButtonElement>('#file-dmr-lox')!.hidden = !terrain;
  document.querySelector<HTMLButtonElement>('#surface-dmr-lox')!.hidden = !terrain;
  document.querySelector<HTMLButtonElement>('#surface-dmr-remove')!.hidden = !terrain;
}
/** Shows the terrain or the LOX surfaces, with the map layers that were on laid over again. */
function showSurfaces() {
  const on = [...mapLayers].filter(([, state]) => state.on).map(([id]) => id);
  for (const id of on) setMapLayer(id, false, true);
  surfaceScene.clear();
  for (const surface of terrain ? [dmrSurface(terrain)] : loxSurfaces) surfaceScene.add(surface, worldOrigin);
  // The model's box takes in the terrain (as it does a LOX surface), so the view reaches all of it.
  boxWithoutTerrain ??= activeBox.clone();
  activeBox = boxWithoutTerrain.clone();
  if (terrain) {
    const surface = dmrSurface(terrain), [x0, y0, step] = surface.calibration;
    let low = Infinity, high = -Infinity;
    for (const h of terrain.heights) if (h === h) { if (h < low) low = h; if (h > high) high = h; }
    activeBox.expandByPoint(new THREE.Vector3(x0, y0, low).sub(worldOrigin));
    activeBox.expandByPoint(new THREE.Vector3(x0 + (terrain.width - 1) * step, y0 + (terrain.height - 1) * step, high).sub(worldOrigin));
  }
  boundingBox.box.copy(activeBox);
  const radius = activeBox.getBoundingSphere(new THREE.Sphere()).radius;
  if (camera.far < radius * 100) { camera.far = radius * 100; camera.updateProjectionMatrix(); }
  for (const id of on) setMapLayer(id, true, true);
  syncTerrainMenu(); deviceLocation.update(); invalidateView();
}
async function restoreTerrain() {
  const key = modelKey;
  const kept = await loadDmr(key).catch(() => undefined);
  if (!kept || key !== modelKey) return;
  terrain = kept; showSurfaces();
  if (kept.image) return;
  // Kept by an older version without its relief image: shaded from the kept grid now (from the
  // GeoTIFF again for the full detail).
  try {
    const plan = imagePlan(kept, imageDevice());
    kept.image = await reliefImage(kept, { ...plan, upscale: plan.upscale / plan.factor });
    if (terrain !== kept) return;
    showSurfaces(); void saveDmr(key, kept).catch(() => undefined);
    announce('Relief image added from the terrain grid; open the GeoTIFF again for the full detail.');
  } catch (error) { console.warn('Relief image not made:', error); }
}
/** The model's centre as S-JTSK east, north. */
function modelCentre(): [number, number] {
  const centre = activeBox.isEmpty() ? new THREE.Vector3() : activeBox.getCenter(new THREE.Vector3());
  return [worldOrigin.x + centre.x, worldOrigin.y + centre.y];
}
document.querySelector<HTMLButtonElement>('#surface-dmr-get')!.addEventListener('click', () => {
  const [east, north] = modelCentre();
  const [latitude, longitude] = hasModel && looksLikeSJTSK(east, north) ? sjtskToWgs84(east, north) : [48.7, 19.5];
  // MAPKA, theme Terrain, export: draw the area (up to 400 km²) and download it as GeoTIFF.
  window.open(`https://zbgis.skgeodesy.sk/mapka/sk/teren/export?c=${longitude.toFixed(5)},${latitude.toFixed(5)}&z=14`, '_blank', 'noopener');
  announce('In MAPKA, choose the area round the cave and export DMR 5.0 as GeoTIFF; then open the downloaded ZIP or .tif with “Open terrain (GeoTIFF)…”.');
});
/**
 * A terrain goes under an open S-JTSK model; with no model, or one in other coordinates (the
 * sample), it becomes the whole scene on its own, e.g. just to make a Therion surface.
 */
const underModel = () => hasModel && !terrainOnly && looksLikeSJTSK(...modelCentre());
for (const button of ['#surface-dmr-open', '#import-tif']) document.querySelector<HTMLButtonElement>(button)!.addEventListener('click', () => dmrInput.click());
/** A GeoTIFF or ZIP dropped on the app or picked with Open…. */
function openTerrain(file: File) { void importTerrain(file); }
/** The terrain alone: an empty scene centred on it, kept on the device and reopened at the next start. */
let terrainOnly = false;
const LAST_TERRAIN = 'loch.js-last-terrain';
function showTerrainOnly(dmr: Dmr, key: string) {
  newScene();
  modelKey = key; terrainOnly = true; hasModel = true; sessionGuard.track(modelKey);
  restoreAltitudeRange();
  const step = dmr.step, x0 = dmr.origin[0] + dmr.shift[0], y0 = dmr.origin[1] + dmr.shift[1];
  let low = Infinity, high = -Infinity;
  for (const h of dmr.heights) if (h === h) { if (h < low) low = h; if (h > high) high = h; }
  worldOrigin.set(x0 + (dmr.width - 1) * step / 2, y0 + (dmr.height - 1) * step / 2, (low + high) / 2);
  activeBox = new THREE.Box3(); boxWithoutTerrain = undefined;
  terrain = dmr; showSurfaces();
  updateLegend({ minZ: low, maxZ: high });
  projectTitle.textContent = dmr.name; projectTitle.hidden = false;
  setStatusText(status, `${dmr.name} · terrain ${dmr.width} columns × ${dmr.height} rows every ${dmr.step} m`);
  setCameraView(camera, controls, activeBox, 'fit');
  try { localStorage.setItem(LAST_TERRAIN, key); } catch { /* Not reopened next time. */ }
  restoreModelLayers();
}
async function restoreTerrainOnly(key: string) {
  const id = loadId, dmr = await loadDmr(key).catch(() => undefined);
  if (!dmr || id !== loadId) return false;
  showTerrainOnly(dmr, key);
  return true;
}
dmrInput.addEventListener('change', () => { const file = dmrInput.files?.[0]; dmrInput.value = ''; if (file) void importTerrain(file); });
/**
 * Crop (optional): a rectangle of the file, dragged on a shaded preview (inside it to move it,
 * at a corner to resize it) or typed as its corners; Whole area keeps the whole file.
 */
const cropDialog = document.querySelector<HTMLDialogElement>('#crop-dialog')!;
function askCrop(tiff: GeoTiff, preview: Dmr) {
  const canvas = document.querySelector<HTMLCanvasElement>('#crop-canvas')!, context = canvas.getContext('2d')!;
  const inputs = (['west', 'south', 'east', 'north'] as const).map(side => document.querySelector<HTMLInputElement>(`#crop-${side}`)!);
  const square = document.querySelector<HTMLInputElement>('#crop-square')!, size = document.querySelector('#crop-size')!;
  // Each crop starts as a free rectangle (the browser would keep Square from the last time).
  square.checked = false;
  // The preview: north up, one pixel per preview node, cells without data dark.
  const rgba = hillshade(preview);
  for (let r = 0; r < preview.height; r++) for (let c = 0; c < preview.width; c++) {
    if (preview.heights[r * preview.width + c] === preview.heights[r * preview.width + c]) continue;
    const at = ((preview.height - 1 - r) * preview.width + c) * 4;
    rgba[at] = 19; rgba[at + 1] = 32; rgba[at + 2] = 43;
  }
  const image = new ImageData(rgba, preview.width, preview.height);
  canvas.width = preview.width; canvas.height = preview.height;
  // Shown at the preview's own proportions (so the pointer lands where it points), as large as the dialog allows.
  const view = canvas.parentElement!;
  const fit = () => {
    const room = view.clientWidth, most = Math.min(innerHeight * .52, 460);
    const scale = Math.min(room / preview.width, most / preview.height);
    canvas.style.width = `${Math.floor(preview.width * scale)}px`; canvas.style.height = `${Math.floor(preview.height * scale)}px`;
  };
  const west0 = preview.origin[0] - preview.step / 2, north0 = preview.origin[1] - preview.step / 2 + preview.height * preview.step;
  const toWorld = (x: number, y: number): [number, number] => [west0 + x * preview.step, north0 - y * preview.step];
  const toCanvas = (east: number, north: number): [number, number] => [(east - west0) / preview.step, (north0 - north) / preview.step];
  const full: [number, number, number, number] = [west0, north0 - preview.height * preview.step, west0 + preview.width * preview.step, north0];
  let rect: [number, number, number, number] = [...full], typing = false;
  const snap = (v: number) => Math.round(v);
  const draw = () => {
    context.putImageData(image, 0, 0);
    const [x0, y0] = toCanvas(rect[0], rect[3]), [x1, y1] = toCanvas(rect[2], rect[1]);
    context.fillStyle = 'rgba(9, 19, 24, .55)';
    context.beginPath(); context.rect(0, 0, canvas.width, canvas.height); context.rect(x0, y0, x1 - x0, y1 - y0); context.fill('evenodd');
    const scale = canvas.width / Math.max(1, canvas.getBoundingClientRect().width);
    context.strokeStyle = '#8ed9ff'; context.lineWidth = 2 * scale; context.strokeRect(x0, y0, x1 - x0, y1 - y0);
    context.fillStyle = '#8ed9ff';
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) context.fillRect(x - 4 * scale, y - 4 * scale, 8 * scale, 8 * scale);
    // Grips in the middle of the sides: each side drags on its own.
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    for (const [x, y, w, h] of [[mx, y0, 18, 6], [mx, y1, 18, 6], [x0, my, 6, 18], [x1, my, 6, 18]]) context.fillRect(x - w / 2 * scale, y - h / 2 * scale, w * scale, h * scale);
    if (!typing) rect.forEach((value, i) => { inputs[i].value = String(snap(value)); });
    const w = rect[2] - rect[0], h = rect[3] - rect[1];
    size.textContent = `${(w / 1000).toFixed(2)} × ${(h / 1000).toFixed(2)} km · ${(w * h / 1e6).toFixed(2)} km²`;
  };
  const normalise = () => {
    rect = [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]), Math.max(rect[1], rect[3])];
    rect = [Math.max(full[0], rect[0]), Math.max(full[1], rect[1]), Math.min(full[2], rect[2]), Math.min(full[3], rect[3])];
  };
  // Pointer: new rectangle, move, or a corner.
  // What a pointer takes: a corner (0 south-west, 1 south-east, 2 north-west, 3 north-east), a side
  // (west, south, east, north, as the rectangle's 0–3), the inside to move, or a new rectangle.
  type Grip = { corner: number } | { side: number } | 'move' | 'new';
  let mode: Grip | undefined, start: [number, number] = [0, 0], startRect = rect;
  const point = (event: PointerEvent): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return toWorld((event.clientX - box.left) / box.width * canvas.width, (event.clientY - box.top) / box.height * canvas.height);
  };
  const grip = (event: PointerEvent): Grip => {
    const p = point(event), box = canvas.getBoundingClientRect();
    const near = (event.pointerType === 'touch' ? 22 : 12) * preview.step * canvas.width / box.width;
    // While the rectangle is the whole area, dragging inside draws a new one (its sides still move).
    const whole = rect.every((value, i) => Math.abs(value - full[i]) < preview.step);
    const corners: [number, number][] = [[rect[0], rect[1]], [rect[2], rect[1]], [rect[0], rect[3]], [rect[2], rect[3]]];
    const corner = corners.findIndex(([e, n]) => Math.abs(e - p[0]) < near && Math.abs(n - p[1]) < near);
    if (corner >= 0) return { corner };
    const alongX = p[0] > rect[0] - near && p[0] < rect[2] + near, alongY = p[1] > rect[1] - near && p[1] < rect[3] + near;
    if (alongY && Math.abs(p[0] - rect[0]) < near) return { side: 0 };
    if (alongY && Math.abs(p[0] - rect[2]) < near) return { side: 2 };
    if (alongX && Math.abs(p[1] - rect[1]) < near) return { side: 1 };
    if (alongX && Math.abs(p[1] - rect[3]) < near) return { side: 3 };
    return !whole && p[0] > rect[0] && p[0] < rect[2] && p[1] > rect[1] && p[1] < rect[3] ? 'move' : 'new';
  };
  const cursorOf = (g: Grip) => g === 'move' ? 'move' : g === 'new' ? 'crosshair'
    : 'corner' in g ? (g.corner === 0 || g.corner === 3 ? 'nesw-resize' : 'nwse-resize') : g.side % 2 ? 'ns-resize' : 'ew-resize';
  const down = (event: PointerEvent) => {
    event.preventDefault(); canvas.setPointerCapture(event.pointerId);
    const p = point(event);
    mode = grip(event); start = p; startRect = [...rect];
    if (mode === 'new') rect = [p[0], p[1], p[0], p[1]];
  };
  const move = (event: PointerEvent) => {
    if (mode === undefined) { canvas.style.cursor = cursorOf(grip(event)); return; }
    const p = point(event);
    if (mode === 'move') {
      const w = startRect[2] - startRect[0], h = startRect[3] - startRect[1];
      const e = Math.min(full[2] - w, Math.max(full[0], startRect[0] + p[0] - start[0])), n = Math.min(full[3] - h, Math.max(full[1], startRect[1] + p[1] - start[1]));
      rect = [e, n, e + w, n + h];
    } else if (mode !== 'new' && 'side' in mode) {
      // One side follows the pointer; with Square the neighbouring side keeps it square.
      const side = mode.side, next: [number, number, number, number] = [...startRect];
      next[side] = Math.min(full[2 + (side % 2)] , Math.max(full[side % 2], side % 2 ? p[1] : p[0]));
      if (square.checked) {
        // The other side grows from its west or south edge, as far as the file allows; the dragged side stops there too.
        const opposite = next[(side + 2) % 4], room = side % 2 ? full[2] - next[0] : full[3] - next[1];
        const length = Math.min(Math.abs(next[side] - opposite), room);
        next[side] = opposite + Math.sign(next[side] - opposite || 1) * length;
        if (side % 2) next[2] = next[0] + length; else next[3] = next[1] + length;
      }
      rect = next; normalise();
    } else {
      // The opposite corner stays; with Square the shorter side follows the longer.
      const fixed: [number, number] = mode === 'new' ? start : [mode.corner % 2 ? startRect[0] : startRect[2], mode.corner < 2 ? startRect[3] : startRect[1]];
      let dx = p[0] - fixed[0], dy = p[1] - fixed[1];
      if (square.checked) { const side = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * side; dy = Math.sign(dy || 1) * side; }
      rect = [fixed[0], fixed[1], fixed[0] + dx, fixed[1] + dy];
      normalise();
    }
    draw();
  };
  const up = () => {
    if (mode === undefined) return;
    normalise();
    if (rect[2] - rect[0] < preview.step || rect[3] - rect[1] < preview.step) rect = [...startRect];
    mode = undefined; draw();
  };
  const typed = () => {
    const values = inputs.map(input => Number(input.value));
    if (!values.every(Number.isFinite)) return;
    rect = values as [number, number, number, number];
    if (square.checked) { const side = Math.max(rect[2] - rect[0], rect[3] - rect[1]); rect[2] = rect[0] + side; rect[3] = rect[1] + side; }
    normalise(); typing = true; draw(); typing = false;
    // Show what was kept (clipped to the file, squared) once the typing is done.
    inputs.forEach((input, i) => { if (input !== document.activeElement) input.value = String(snap(rect[i])); });
  };
  const squared = () => { if (square.checked) typed(); else draw(); };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  for (const input of inputs) input.addEventListener('change', typed);
  // Enter in a corner applies it (a form in a dialog would otherwise close with its first button, Cancel).
  const enter = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    if (inputs.includes(event.target)) typed();
  };
  cropDialog.addEventListener('keydown', enter);
  square.addEventListener('change', squared);
  addEventListener('resize', fit);
  cropDialog.returnValue = ''; cropDialog.showModal(); fit(); draw();
  cropDialog.querySelector<HTMLButtonElement>('button[value="crop"]')!.focus();
  return new Promise<{ area: CellWindow } | undefined>(resolve => cropDialog.addEventListener('close', () => {
    canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up);
    for (const input of inputs) input.removeEventListener('change', typed);
    cropDialog.removeEventListener('keydown', enter);
    square.removeEventListener('change', squared);
    removeEventListener('resize', fit);
    const value = cropDialog.returnValue;
    if (value === 'whole') resolve({ area: wholeFile(tiff) });
    else if (value === 'crop') {
      const area = cropWindow(tiff, snap(rect[0]), snap(rect[1]), snap(rect[2]), snap(rect[3]));
      resolve(area.columns && area.rows ? { area } : { area: wholeFile(tiff) });
    } else resolve(undefined);
  }, { once: true }));
}
/** The relief image chosen: cells averaged into a pixel (`factor`, any size) or drawn `upscale` times larger. */
type ImageChoice = ReturnType<typeof imagePlan>;
/** An image `width` px wide over the area's cells. */
function imageChoice(area: CellWindow, width: number): ImageChoice {
  const device = imageDevice();
  const choice = width <= area.columns ? { factor: area.columns / width, upscale: 1 } : { factor: 1, upscale: width / area.columns };
  // Exactly as chosen: no enlarging afterwards (no room given for it).
  return { ...choice, mostPixels: 0, mostSide: device.maxSide };
}
/**
 * Grid step and relief image size. Steps: the finest this device draws smoothly suggested.
 * Images: sizes from a quarter of the file's cell to eight cells a pixel, between 1 000 and 15 000 px
 * a side, with their pixel size and an estimate of the file (larger than 70 MB or than this device
 * can draw: unavailable); the size suggested for the area first, and any width typed in.
 */
function askTerrainStep(name: string, steps: ReturnType<typeof dmrSteps>, cell: number, area: CellWindow) {
  const smooth = isCoarse() ? 1.5e6 : 5e6, most = isCoarse() ? 5e6 : 2e7;
  const suggested = steps.find(step => step.nodes <= smooth) ?? steps[steps.length - 1];
  const option = (group: string, value: string, title: string, detail: string, checked: boolean, disabled = false) => {
    const label = document.createElement('label'), input = document.createElement('input');
    label.className = 'quality-option';
    input.type = 'radio'; input.name = group; input.value = value; input.checked = checked; input.disabled = disabled;
    const strong = document.createElement('strong'); strong.textContent = title;
    const small = document.createElement('small'); small.textContent = detail;
    label.append(input, strong, small);
    return label;
  };
  const stepOptions = steps.map(step => option('dmr-step', String(step.factor), `${step.step} m${step === suggested ? ' · suggested' : ''}`,
    `${step.columns.toLocaleString()} columns × ${step.rows.toLocaleString()} rows${step.nodes > most ? ': too many for this device' : step.nodes > smooth ? ': may be slow here' : ''}.`,
    step === suggested, step.nodes > most));
  // Any step typed in (metres, not finer than the file's cells): its cells averaged into each node.
  const stepCustom = option('dmr-step', 'custom', 'Other step', '', false), stepInput = document.createElement('input');
  stepCustom.querySelector('small')!.classList.add('dmr-custom');
  stepInput.type = 'number'; stepInput.min = String(cell); stepInput.step = 'any'; stepInput.value = String(suggested.step);
  const stepText = document.createElement('span'), makeButton = dmrDialog.querySelector<HTMLButtonElement>('button[value="make"]')!;
  const customStep = () => {
    const step = Number(stepInput.value);
    if (!(step >= cell - 1e-9)) return undefined;
    const factor = step / cell, columns = Math.floor(area.columns / factor + 1e-9), rows = Math.floor(area.rows / factor + 1e-9);
    return { factor, columns, rows, nodes: columns * rows };
  };
  const updateStep = () => {
    const custom = customStep();
    stepText.textContent = !custom ? ` m · at least ${cell} m (the file's cells)` : ` m · ${custom.columns.toLocaleString()} × ${custom.rows.toLocaleString()}${custom.nodes > most ? ': too many for this device' : custom.nodes > smooth ? ': may be slow here' : ''}`;
    const picked = (stepCustom.querySelector('input[type=radio]') as HTMLInputElement).checked;
    makeButton.disabled = picked && (!custom || custom.nodes > most || custom.columns < 2 || custom.rows < 2);
  };
  stepInput.addEventListener('input', () => { (stepCustom.querySelector('input[type=radio]') as HTMLInputElement).checked = true; updateStep(); });
  stepInput.addEventListener('keydown', event => { if (event.key === 'Enter') event.preventDefault(); });
  stepCustom.querySelector('small')!.append(stepInput, stepText);
  document.querySelector('#dmr-options')!.replaceChildren(...stepOptions, stepCustom);
  document.querySelector<HTMLElement>('#dmr-options')!.onchange = updateStep;
  makeButton.disabled = false; updateStep();
  // Relief image sizes.
  const device = imageDevice(), { bytesPerPixel, maxBytes, maxSide, minSide } = RELIEF_IMAGE;
  const describe = (width: number) => {
    // An image drawn larger than the cells is smoother and packs tighter (about inversely to the enlargement).
    const height = Math.round(area.rows * width / area.columns), pixels = width * height;
    const megabytes = pixels * bytesPerPixel / Math.max(1, width / area.columns) / 1e6;
    const pixel = area.columns * cell / width;
    const blocked = megabytes > maxBytes / 1e6 ? 'over 70 MB' : pixels > device.maxPixels || Math.max(width, height) > Math.min(maxSide, device.maxSide) ? 'too large for this device' : '';
    return { height, pixel, megabytes, blocked };
  };
  const plan = imagePlan({ width: area.columns, height: area.rows }, device);
  const planned = Math.round(area.columns * plan.upscale / plan.factor);
  const widths = new Set<number>([planned]);
  for (const per of [.25, .5, 1, 1.5, 2, 3, 4, 6, 8]) {
    const width = Math.round(area.columns / per), longer = Math.max(width, Math.round(area.rows / per));
    if (longer >= minSide && longer <= maxSide) widths.add(width);
  }
  const images = [...widths].sort((a, b) => b - a).map(width => {
    const { height, pixel, megabytes, blocked } = describe(width);
    return option('dmr-image', String(width), `${width.toLocaleString()} × ${height.toLocaleString()} px${width === planned ? ' · suggested' : ''}`,
      `${pixel < 1 ? pixel.toFixed(2) : pixel.toFixed(1)} m a pixel · about ${megabytes < 10 ? megabytes.toFixed(1) : Math.round(megabytes)} MB${blocked ? `: ${blocked}` : ''}.`, width === planned, Boolean(blocked));
  });
  // Any width typed in (the height follows the area).
  const custom = option('dmr-image', 'custom', 'Other width', '', false), customInput = document.createElement('input');
  custom.querySelector('small')!.classList.add('dmr-custom');
  customInput.type = 'number'; customInput.min = String(minSide); customInput.max = String(maxSide); customInput.step = '1'; customInput.value = String(planned);
  const customText = document.createElement('span');
  const updateCustom = () => {
    const width = Math.round(Number(customInput.value));
    if (!(width > 0)) { customText.textContent = ''; return; }
    const { height, pixel, megabytes, blocked } = describe(width);
    customText.textContent = `px × ${height.toLocaleString()} px · ${pixel < 1 ? pixel.toFixed(2) : pixel.toFixed(1)} m a pixel · about ${megabytes < 10 ? megabytes.toFixed(1) : Math.round(megabytes)} MB${blocked ? `: ${blocked}` : ''}`;
  };
  customInput.addEventListener('input', () => { updateCustom(); (custom.querySelector('input[type=radio]') as HTMLInputElement).checked = true; });
  customInput.addEventListener('keydown', event => { if (event.key === 'Enter') event.preventDefault(); });
  custom.querySelector('small')!.append(customInput, customText); updateCustom();
  document.querySelector('#dmr-images')!.replaceChildren(...images, custom);
  document.querySelector('#dmr-text')!.textContent = `${name}: cells of ${cell} m. Heights are averaged onto a grid of the chosen step; the shaded relief image lies over it. Both go to Therion.`;
  dmrDialog.returnValue = ''; dmrDialog.showModal();
  dmrDialog.querySelector<HTMLButtonElement>('button[value="make"]')!.focus();
  return new Promise<{ factor: number; image: ImageChoice } | undefined>(resolve => dmrDialog.addEventListener('close', () => {
    makeButton.disabled = false;
    if (dmrDialog.returnValue !== 'make') { resolve(undefined); return; }
    const pickedStep = dmrDialog.querySelector<HTMLInputElement>('input[name="dmr-step"]:checked')?.value;
    const factor = pickedStep === 'custom' ? customStep()?.factor ?? NaN : Number(pickedStep);
    const picked = dmrDialog.querySelector<HTMLInputElement>('input[name="dmr-image"]:checked')?.value;
    let width = picked === 'custom' ? Math.round(Number(customInput.value)) : Number(picked);
    if (!(width > 0)) width = planned;
    width = Math.min(Math.max(width, 100), maxSide);
    resolve(factor > 0 ? { factor, image: imageChoice(area, Math.round(width)) } : undefined);
  }, { once: true }));
}
/**
 * The relief image's style (the step after its size): previews of the cropped terrain in seven
 * styles, multidirectional chosen beforehand, with contour lines at chosen intervals over any of them.
 */
const styleDialog = document.querySelector<HTMLDialogElement>('#style-dialog')!;
const CONTOUR_STORE = 'loch.js-contours';
function askReliefStyle(preview: Dmr, range: [number, number]) {
  const styles: [ReliefStyle, string, string][] = [
    ['classic', 'Classic hillshade', 'One light from the north-west, 45° high.'],
    ['multidirectional', 'Multidirectional', 'Light from four directions (as gdaldem -multidirectional): every slope readable.'],
    ['altitude', 'Altitude colours', 'Low ground blue, through green, yellow and brown, to white heights, over the shading.'],
    ['slope', 'Slope', 'White flat ground to dark slopes of 55° and more: rock steps and edges.'],
    ['sky', 'Sky-view factor', 'How much sky each place sees within 15 m: hollows, shafts and gullies dark whatever the light.'],
    ['swiss', 'Swiss', 'Light from the north-west in warm tones, bluish shadows, ground lighter with height.'],
    ['composite', 'Composite', 'Sky-view factor, slope and multidirectional shading together: the most detail.'],
  ];

  // Previews about 320 px wide, from the preview grid.
  const shrink = Math.max(1, Math.ceil(preview.width / 320));
  const small = shrink > 1 ? { ...preview, width: Math.floor(preview.width / shrink), height: Math.floor(preview.height / shrink), step: preview.step * shrink,
    heights: Float32Array.from({ length: Math.floor(preview.width / shrink) * Math.floor(preview.height / shrink) }, (_, i) => {
      const w = Math.floor(preview.width / shrink), c = i % w, r = (i - c) / w;
      return preview.heights[r * shrink * preview.width + c * shrink];
    }) } : preview;
  // Contour lines over any style, at the intervals last used.
  const contourBox = document.querySelector<HTMLInputElement>('#relief-contours')!;
  const majorInput = document.querySelector<HTMLInputElement>('#contour-major')!, minorInput = document.querySelector<HTMLInputElement>('#contour-minor')!;
  try {
    const kept = JSON.parse(localStorage.getItem(CONTOUR_STORE) ?? 'null') as { on: boolean; major: number; minor: number } | null;
    if (kept) { contourBox.checked = kept.on; majorInput.value = String(kept.major); minorInput.value = String(kept.minor); }
  } catch { /* The defaults. */ }
  const contours = (): Contours | undefined => {
    const major = majorInput.valueAsNumber, minor = minorInput.valueAsNumber;
    return contourBox.checked && major > 0 ? { major, minor: minor > 0 ? minor : 0 } : undefined;
  };
  const canvases: [HTMLCanvasElement, ReliefStyle][] = [];
  const drawPreviews = () => {
    majorInput.disabled = minorInput.disabled = !contourBox.checked;
    for (const [canvas, style] of canvases)
      canvas.getContext('2d')!.putImageData(new ImageData(hillshade(small, 45, 1, 0, small.height, style, range, contours()) as Uint8ClampedArray<ArrayBuffer>, small.width, small.height), 0, 0);
  };
  let previewTimer = 0;
  contourBox.onchange = drawPreviews;
  majorInput.oninput = minorInput.oninput = () => { clearTimeout(previewTimer); previewTimer = window.setTimeout(drawPreviews, 250); };
  document.querySelector('#style-options')!.replaceChildren(...styles.map(([style, title, text]) => {
    const label = document.createElement('label'), input = document.createElement('input');
    label.className = 'quality-option';
    input.type = 'radio'; input.name = 'relief-style'; input.value = style; input.checked = style === 'multidirectional';
    const canvas = document.createElement('canvas'); canvas.width = small.width; canvas.height = small.height;
    canvases.push([canvas, style]);
    const strong = document.createElement('strong'); strong.textContent = title + (style === 'multidirectional' ? ' · default' : '');
    const detail = document.createElement('small'); detail.textContent = text;
    label.append(input, canvas, strong, detail);
    return label;
  }));
  drawPreviews();
  styleDialog.returnValue = ''; styleDialog.showModal();
  styleDialog.querySelector<HTMLButtonElement>('button[value="make"]')!.focus();
  return new Promise<{ style: ReliefStyle; contours?: Contours } | undefined>(resolve => styleDialog.addEventListener('close', () => {
    clearTimeout(previewTimer);
    if (styleDialog.returnValue !== 'make') { resolve(undefined); return; }
    try { localStorage.setItem(CONTOUR_STORE, JSON.stringify({ on: contourBox.checked, major: majorInput.valueAsNumber || 50, minor: minorInput.valueAsNumber || 0 })); } catch { /* Not kept. */ }
    resolve({ style: styleDialog.querySelector<HTMLInputElement>('input[name="relief-style"]:checked')?.value as ReliefStyle ?? 'multidirectional', contours: contours() });
  }, { once: true }));
}
/** Lowest and highest height of a grid. */
function heightRange(grid: Pick<Dmr, 'heights'>): [number, number] {
  let low = Infinity, high = -Infinity;
  for (const h of grid.heights) if (h === h) { if (h < low) low = h; if (h > high) high = h; }
  return low <= high ? [low, high] : [0, 1];
}
async function importTerrain(picked: File) {
  const id = loadId, alone = !underModel(), key = alone ? `${picked.name}|${picked.size}|terrain` : modelKey;
  try {
    setStatusText(status, `${picked.name} · Reading terrain…`); setStatusProgress(status, 0);
    const { name, blob } = /\.zip$/i.test(picked.name) ? await tiffFromZip(picked) : { name: picked.name, blob: picked as Blob };
    const { tiff, epsg } = await inspectDmr(blob);
    // First (optional) step: a rectangle of the file, on a quick shaded preview.
    const preview = await resampleDmr(blob, tiff, epsg, Math.max(1, Math.ceil(Math.max(tiff.width, tiff.height) / 900)), name, (done, total) => {
      setStatusText(status, `${name} · Preview · ${Math.round(done / total * 100)}%`); setStatusProgress(status, done / total);
    });
    setStatusProgress(status); setStatusText(status, '');
    if (id !== loadId) return;
    const crop = await askCrop(tiff, preview);
    if (!crop || id !== loadId) return;
    const { area } = crop;
    // The part of the crop that holds data (from the preview): what the grid and image will cover.
    const corners = windowCorners(tiff, area), half = preview.step / 2;
    const data = cropWindow(tiff, Math.max(corners[0], preview.origin[0] - half), Math.max(corners[1], preview.origin[1] - half),
      Math.min(corners[2], preview.origin[0] - half + preview.width * preview.step), Math.min(corners[3], preview.origin[1] - half + preview.height * preview.step));
    const held = data.columns && data.rows ? data : area;
    const chosen = await askTerrainStep(name, dmrSteps(tiff, held), tiff.pixelWidth, held);
    if (!chosen || id !== loadId) { setStatusText(status, ''); return; }
    const { factor } = chosen;
    // Previews and the altitude colours of the cropped part only, read again from the file at
    // about 320 px when the crop is much finer than the whole-file preview.
    const fine = Math.max(1, Math.ceil(Math.max(held.columns, held.rows) / 320));
    const cropped = fine < Math.max(1, Math.ceil(Math.max(tiff.width, tiff.height) / 900)) / 1.5
      ? await resampleDmr(blob, tiff, epsg, fine, name, undefined, undefined, held)
      : cropGrid(preview, windowCorners(tiff, held));
    if (id !== loadId) return;
    const range = heightRange(cropped), look = await askReliefStyle(cropped, range);
    if (!look || id !== loadId) { setStatusText(status, ''); return; }
    const { style, contours } = look;
    const { jtsk03Shift } = await import('./jtsk03');
    const dmr = await resampleDmr(blob, tiff, epsg, factor, name, (done, total) => {
      setStatusText(status, `${name} · Making terrain · ${Math.round(done / total * 100)}%`); setStatusProgress(status, done / total);
    }, jtsk03Shift, area);
    if (id !== loadId) return;
    // The shaded relief image, sized to the area; smaller again if this browser runs out of memory
    // for it, and the terrain shaded without one if even that fails.
    let plan = chosen.image;
    for (let attempt = 0; ; attempt++) {
      const pixels = held.columns * held.rows / plan.factor ** 2 * plan.upscale ** 2;
      try {
        // Shaded from the file's own cells, then reduced to the chosen size (no pattern from averaging).
        const relief = await reliefFromFile(blob, tiff, held, plan.factor, (done, total) => {
          setStatusText(status, `${name} · Shading relief · ${Math.round(done / total * 100)}%`); setStatusProgress(status, done / total);
        }, style, range, undefined, contours);
        if (id !== loadId) return;
        setStatusText(status, `${name} · Encoding relief image (${Math.round(pixels / 1e6)} million pixels)…`);
        dmr.image = await encodeRelief(relief, plan); dmr.style = style; dmr.contours = contours;
        break;
      } catch (error) {
        if (id !== loadId) return;
        if (attempt < 3 && pixels > 8e6) {
          console.warn('Relief image too large here, trying smaller:', error);
          // Half the pixels.
          plan = plan.upscale > 1.42 ? { ...plan, upscale: plan.upscale / Math.SQRT2, mostPixels: 0 } : { ...plan, factor: plan.factor * Math.SQRT2 / plan.upscale, upscale: 1, mostPixels: 0 };
          announce('The relief image was too large for this browser; making it smaller.', true);
          continue;
        }
        announce(`The relief image could not be made here (${error instanceof Error ? error.message : String(error)}); the terrain is shaded instead.`, true);
        break;
      }
    }
    setStatusProgress(status); setStatusText(status, '');
    void saveDmr(key, dmr).catch(() => announce('The terrain is shown, but there was no room to keep it on this device.', true));
    const moved = epsg === 8353 ? `, moved ${Math.hypot(...dmr.shift).toFixed(2)} m from JTSK03 into JTSK` : '';
    if (alone) {
      showTerrainOnly(dmr, key);
      void forgetLastModel().catch(() => undefined);
      announce(`Terrain opened on its own: ${dmr.width} columns × ${dmr.height} rows every ${dmr.step} m${moved}. Export it with File → Export terrain to Therion.`);
      return;
    }
    terrain = dmr; showSurfaces();
    // How far it lies from the cave, if apart.
    const [east, north] = modelCentre(), x0 = dmr.origin[0] + dmr.shift[0], y0 = dmr.origin[1] + dmr.shift[1];
    const gap = Math.hypot(Math.max(0, x0 - east, east - (x0 + dmr.width * dmr.step)), Math.max(0, y0 - north, north - (y0 + dmr.height * dmr.step)));
    announce(gap > 100 ? `Terrain loaded, but it lies ${(gap / 1000).toFixed(1)} km from the cave.` : `Terrain loaded: ${dmr.width} columns × ${dmr.height} rows every ${dmr.step} m${moved}.`, gap > 100);
  } catch (error) {
    setStatusProgress(status); setStatusText(status, '');
    announce(error instanceof Error ? error.message : String(error), true);
  }
}
function saveBlob(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
/**
 * A name for what is saved from the terrain (the Therion export or the LOX): no diacritics or
 * characters files cannot have; the suggestion comes from the model or the GeoTIFF.
 */
const nameDialog = document.querySelector<HTMLDialogElement>('#lox-dialog')!, nameInput = document.querySelector<HTMLInputElement>('#lox-name')!;
/** A name as it is saved: no diacritics, every space and character files cannot have an underscore. */
function plainFileName(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s\\/:*?"<>|]/g, '_').replace(/[^\x20-\x7e]/g, '_');
}
// Enter saves (a form in a dialog would otherwise close with its first button, Cancel).
nameInput.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); nameDialog.close('save'); } });
function askTerrainName(heading: string, text: string) {
  nameDialog.querySelector('h2')!.textContent = heading;
  nameDialog.querySelector('p')!.textContent = text;
  nameInput.value = plainFileName((modelKey.split('|')[0] || terrain?.name || 'terrain').replace(/\.[^.]+$/, '') + (terrainOnly ? '' : '-terrain'));
  nameDialog.returnValue = ''; nameDialog.showModal(); nameInput.select();
  return new Promise<string | undefined>(resolve => nameDialog.addEventListener('close', () => {
    if (nameDialog.returnValue !== 'save') { resolve(undefined); return; }
    const name = nameInput.value.trim().replace(/\.(lox|th|zip)$/i, '') || 'terrain';
    // Without diacritics, and every space (or character files cannot have) an underscore.
    resolve(plainFileName(name));
  }, { once: true }));
}
// For Therion: a folder <name> with <name>.th, <name>.jpg and a thconfig that makes <name>.lox, zipped.
for (const button of ['#surface-dmr-export', '#file-dmr-export']) document.querySelector<HTMLButtonElement>(button)!.addEventListener('click', async () => {
  if (!terrain) return;
  const name = await askTerrainName('Export terrain to Therion', 'A ZIP with a folder of this name: the surface (.th), its relief image (.jpg) and a thconfig; run therion in the folder to make the LOX.');
  if (!name || !terrain) return;
  const encode = (text: string) => new TextEncoder().encode(text);
  const files = [
    { name: `${name}/${name}.th`, data: encode(dmrTherion(terrain, terrain.image ? `${name}.jpg` : undefined)) },
    ...(terrain.image ? [{ name: `${name}/${name}.jpg`, data: terrain.image.data }] : []),
    { name: `${name}/thconfig`, data: encode(dmrThconfig(name)) },
  ];
  saveBlob(createZip(files), `${name}.zip`);
});
// The terrain as a LOX file under a chosen name (to open later here or in Loch).
for (const button of ['#surface-dmr-lox', '#file-dmr-lox']) document.querySelector<HTMLButtonElement>(button)!.addEventListener('click', async () => {
  if (!terrain) return;
  const name = await askTerrainName('Save terrain as LOX', 'A LOX file of the terrain and its relief image (as Therion makes it from the exported surface), to open later here or in Loch. The name is also its title.');
  if (name && terrain) saveBlob(dmrLox(terrain, name), `${name}.lox`);
});
/** What this device can draw: phones (Safari above all) keep canvases to about 16 million pixels. */
const imageDevice = () => {
  if (isCoarse()) return { maxPixels: 16e6, maxSide: 8192 };
  // A computer: about 22 million pixels a gigabyte of memory (sums, counts and the canvas take
  // some 9 bytes a pixel), as far as the browser tells it (8 GB or more: the 70 MB limit decides).
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return { maxPixels: memory * 22e6, maxSide: Infinity };
};
/**
 * The shaded relief of a grid as JPEG: drawn in strips (no full copy of the pixels besides the
 * canvas), enlarged smoothly when `upscale` > 1, and encoded again at lower quality if it would
 * pass 50 MB.
 */
/** Shaded relief pixels to encode: their size, rows (north first) as RGBA, outer south-west corner and pixel size. */
type ReliefSource = { width: number; height: number; rows(first: number, count: number): Uint8ClampedArray; west: number; south: number; pixel: number };
/** The relief of a grid (a terrain kept without its image). */
function reliefImage(grid: Pick<Dmr, 'origin' | 'step' | 'width' | 'height' | 'heights' | 'style' | 'contours'>, plan: ReturnType<typeof imagePlan>) {
  const range = heightRange(grid);
  return encodeRelief({
    width: grid.width, height: grid.height, rows: (first, count) => hillshade(grid, 45, 1, first, count, grid.style ?? 'multidirectional', range, grid.contours),
    west: grid.origin[0] - grid.step / 2, south: grid.origin[1] - grid.step / 2, pixel: grid.step,
  }, plan);
}
async function encodeRelief(source: ReliefSource, plan: ReturnType<typeof imagePlan>) {
  const native = new OffscreenCanvas(source.width, source.height), context = native.getContext('2d')!;
  const STRIP = 256;
  for (let row = 0; row < source.height; row += STRIP) {
    const rows = Math.min(STRIP, source.height - row);
    context.putImageData(new ImageData(source.rows(row, rows) as Uint8ClampedArray<ArrayBuffer>, source.width, rows), 0, row);
  }
  const encode = async (upscale: number) => {
    const size = imageSize(source, upscale);
    let canvas = native;
    if (size.width !== source.width) {
      canvas = new OffscreenCanvas(size.width, size.height);
      const large = canvas.getContext('2d')!;
      large.imageSmoothingEnabled = true; large.imageSmoothingQuality = 'high';
      large.drawImage(native, 0, 0, size.width, size.height);
    }
    let blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: RELIEF_IMAGE.quality });
    for (const quality of [.94, .9, .85]) {
      if (blob.size <= RELIEF_IMAGE.maxBytes) break;
      blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
    }
    return { size, blob };
  };
  let { size, blob } = await encode(plan.upscale);
  // Smooth ground (or an enlarged image) packs tighter than estimated: below 3 MB (the suggested
  // size only), drawn larger as the shortfall asks, within the pixel and side limits.
  const longer = Math.max(source.width, source.height);
  const most = Math.min(Math.sqrt(plan.mostPixels / (source.width * source.height)), plan.mostSide / longer);
  let upscale = plan.upscale;
  for (let attempt = 0; attempt < 3 && blob.size < RELIEF_IMAGE.minBytes && upscale < most * .99; attempt++) {
    upscale = Math.min(most, upscale * Math.sqrt(RELIEF_IMAGE.minBytes * 1.1 / blob.size));
    ({ size, blob } = await encode(upscale));
  }
  // Pixels fill the source exactly, also where rounding left them a little taller than wide.
  const pixel = source.pixel * source.width / size.width, pixelY = source.pixel * source.height / size.height;
  return { west: source.west, south: source.south, pixel, ...(Math.abs(pixelY - pixel) > 1e-9 ? { pixelY } : {}), width: size.width, height: size.height, data: new Uint8Array(await blob.arrayBuffer()) };
}
document.querySelector<HTMLButtonElement>('#surface-dmr-remove')!.addEventListener('click', () => {
  if (!terrain) return;
  void forgetDmr(modelKey).catch(() => undefined);
  if (terrainOnly) { try { localStorage.removeItem(LAST_TERRAIN); } catch { /* Nothing kept. */ } newScene(); announce('Terrain removed.'); return; }
  terrain = undefined;
  showSurfaces(); announce('Terrain removed; the surface from the model file is shown again.');
});

const downloadDialog = document.querySelector<HTMLDialogElement>('#download-dialog')!;
/** On mobile data (or when the phone does not tell), ask before a download; true goes ahead. */
/** Downloads above this ask first on any device (with the size); smaller ones only on mobile data. */
const ASK_ABOVE = 25e6;
function confirmDownload(title: string, bytes: number, tiles?: number) {
  const connection = (navigator as Navigator & { connection?: { type?: string; saveData?: boolean } }).connection;
  const known = connection?.type && connection.type !== 'unknown';
  const mobile = connection?.type === 'cellular' || connection?.saveData === true || (!known && matchMedia('(pointer: coarse)').matches);
  if (!mobile && bytes <= ASK_ABOVE) return Promise.resolve(true);
  const megabytes = bytes / 1e6;
  document.querySelector<HTMLElement>('#download-text')!.textContent =
    `${title} needs about ${megabytes >= 1000 ? `${(megabytes / 1000).toFixed(1)} GB` : `${megabytes < 10 ? megabytes.toFixed(1) : Math.round(megabytes)} MB`} of map images${tiles ? ` (${tiles.toLocaleString()} tiles)` : ''}${connection?.type === 'cellular' ? ' over mobile data' : ''}. They are kept on this device for use without a signal.`;
  downloadDialog.returnValue = '';
  downloadDialog.showModal();
  return new Promise<boolean>(resolve => downloadDialog.addEventListener('close', () => resolve(downloadDialog.returnValue === 'download'), { once: true }));
}

/** How much of a map with a choice (ZBGIS orthophoto) is saved: remembered per map in this browser. */
type MapQuality = 'optimal' | 'max' | 'online';
const MAP_QUALITY = 'loch.js-map-quality';
function mapQuality(id: string): MapQuality {
  try { return (JSON.parse(localStorage.getItem(MAP_QUALITY) ?? '{}') as Record<string, MapQuality>)[id] ?? 'optimal'; } catch { return 'optimal'; }
}
function setMapQuality(id: string, quality: MapQuality) {
  try { localStorage.setItem(MAP_QUALITY, JSON.stringify({ ...JSON.parse(localStorage.getItem(MAP_QUALITY) ?? '{}') as object, [id]: quality })); } catch { /* This session only. */ }
}
const qualityDialog = document.querySelector<HTMLDialogElement>('#quality-dialog')!;
const formatBytes = (bytes: number) => bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${bytes < 1e7 ? (bytes / 1e6).toFixed(1) : Math.round(bytes / 1e6)} MB`;
/** Optimal or Max, each with what it still has to download; the last choice is marked. */
type OfflinePlan = ReturnType<typeof offlineTiles>;
async function askQuality(service: XyzService, optimal: OfflinePlan, max: OfflinePlan) {
  const kept = await storedKeys(`${service.id}|t|`).catch(() => new Set<string>());
  const describe = (tiles: [number, number, number][], what: string) => {
    const missing = tiles.filter(t => !kept.has(`${service.id}|t|${t.join('/')}`)).length;
    return `${what} ${missing ? `About ${formatBytes(missing * (service.tileBytes ?? 30_000))} to download (${missing.toLocaleString()} of ${tiles.length.toLocaleString()} tiles).` : `All ${tiles.length.toLocaleString()} tiles already saved.`}`;
  };
  const [latitude] = (() => { const e = surfaceScene.extent()!; return sjtskToWgs84((e[0] + e[2]) / 2, (e[1] + e[3]) / 2); })();
  let near = 0;
  for (const zoom of optimal.highest.values()) near = Math.max(near, zoom);
  const ground = (zoom: number) => tileGround(latitude, tileTemplate(service).size, zoom).toFixed(1);
  const stations = stationPoints().length > 0;
  document.querySelector('#quality-optimal')!.textContent = describe(optimal.tiles, stations
    ? `About ${OFFLINE_BASE} m/px over the whole surface, sharper near the survey stations (${ground(near)} m/px within 100 m).`
    : `About ${OFFLINE_BASE} m/px over the whole surface (no survey stations to be sharper near).`);
  document.querySelector('#quality-max')!.textContent = describe(max.tiles, `About ${ground(service.maxZoom)} m/px over the whole surface.`);
  const connection = (navigator as Navigator & { connection?: { type?: string } }).connection;
  document.querySelector('#quality-text')!.textContent = `How much of ${service.title} to keep on this device for use without a signal${connection?.type === 'cellular' ? ' (you are on mobile data)' : ''}? The map is shown either way${service.apiKey ? '; Online only loads it as sharp as the view needs, each tile counting against your Mapy.com credits' : ', online as sharp as the view needs'}. Tiles not saved yet are checked and downloaded when you switch the map on.`;
  const last = mapQuality(service.id);
  qualityDialog.querySelectorAll<HTMLButtonElement>('.quality-option').forEach(button => button.classList.toggle('last', button.value === last));
  qualityDialog.returnValue = '';
  qualityDialog.showModal();
  return new Promise<MapQuality | 'cancel'>(resolve => qualityDialog.addEventListener('close', () => {
    const value = qualityDialog.returnValue;
    resolve(value === 'optimal' || value === 'max' || value === 'online' ? value : 'cancel');
  }, { once: true }));
}

const isCoarse = () => matchMedia('(pointer: coarse)').matches;
// Mapy.com tiles need the user's own (free) API key; it stays in this browser.
const MAPY_KEY = 'loch.js-mapy-key';
let keyAskedAgain = false;
const mapyKey = () => { try { return localStorage.getItem(MAPY_KEY) ?? ''; } catch { return ''; } };
const keyDialog = document.querySelector<HTMLDialogElement>('#mapy-key-dialog')!;
const keyInput = document.querySelector<HTMLInputElement>('#mapy-key')!;
function askMapyKey() {
  keyInput.value = mapyKey(); keyDialog.returnValue = '';
  keyDialog.showModal(); keyInput.focus();
  return new Promise<string>(resolve => keyDialog.addEventListener('close', () => {
    const key = keyInput.value.trim();
    if (keyDialog.returnValue !== 'save') { resolve(''); return; }
    try { if (key) localStorage.setItem(MAPY_KEY, key); else localStorage.removeItem(MAPY_KEY); } catch { /* Kept for this session only. */ }
    resolve(key);
  }, { once: true }));
}
document.querySelector<HTMLButtonElement>('#underlay-mapy-key')!.addEventListener('click', () => {
  document.querySelectorAll<HTMLDetailsElement>('#menus details').forEach(group => { group.open = false; });
  void askMapyKey();
});

function mapTexture(image: ImageBitmap | HTMLCanvasElement) {
  const texture = image instanceof HTMLCanvasElement ? new THREE.CanvasTexture(image) : new THREE.Texture(image);
  texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; texture.needsUpdate = true;
  return texture;
}
const toBlob = (canvas: HTMLCanvasElement, type: string) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, .88));
const mapsUsable = (quiet = false) => {
  if (surfaceScene.extent() && looksLikeSJTSK(worldOrigin.x, worldOrigin.y)) return true;
  if (!quiet) announce('Map layers need a model with a surface in S-JTSK.', true);
  return false;
};
// Map layers are remembered for each model (by file name and size) and come back when it opens again.
const MODEL_LAYERS = 'loch.js-model-layers';
let modelKey = '';
function rememberModelLayers() {
  if (!modelKey) return;
  try {
    const all = JSON.parse(localStorage.getItem(MODEL_LAYERS) ?? '{}') as Record<string, Record<string, number>>;
    const on = Object.fromEntries([...mapLayers].filter(([, state]) => state.on).map(([id, state]) => [id, state.opacity]));
    if (Object.keys(on).length) all[modelKey] = on; else delete all[modelKey];
    localStorage.setItem(MODEL_LAYERS, JSON.stringify(all));
  } catch { /* Not remembered (private mode). */ }
}
function restoreModelLayers() {
  let layers: Record<string, number> | undefined;
  try { layers = (JSON.parse(localStorage.getItem(MODEL_LAYERS) ?? '{}') as Record<string, Record<string, number>>)[modelKey]; } catch { return; }
  if (!layers || !mapsUsable(true)) return;
  for (const service of UNDERLAY_SERVICES) {
    const opacity = layers[service.id];
    if (opacity === undefined || mapLayers.get(service.id)!.on) continue;
    mapLayers.get(service.id)!.opacity = opacity;
    setMapLayer(service.id, true, true);
  }
}
// Pieces saved by earlier versions (before the tiles themselves were kept) are not used any more.
for (const service of ['mapy-aerial', 'mapy-outdoor']) void storedKeys(`${service}|`).then(keys => {
  void forgetStored([...keys].filter(key => !key.startsWith(`${service}|t|`))).catch(() => undefined);
}).catch(() => undefined);

/**
 * Progress of map work, at the map while it lasts: tiles being saved for use without a
 * signal (per layer, with a bar) and pieces of the view still loading.
 */
const mapProgress = document.querySelector<HTMLElement>('#map-progress')!;
const savingProgress = new Map<string, { title: string; done: number; total: number; failed: number }>();
let viewLoading = 0, progressFrame = 0;
let importing: { text: string; fraction: number } | undefined;
function showMapProgress() {
  if (progressFrame) return;
  progressFrame = requestAnimationFrame(() => {
    progressFrame = 0;
    const rows: HTMLElement[] = [];
    for (const [id, saving] of savingProgress) {
      const row = document.createElement('div'); row.className = 'map-progress-row';
      const percent = saving.total ? Math.floor(saving.done / saving.total * 100) : 0;
      const label = document.createElement('span');
      label.textContent = `Saving ${saving.title}: ${saving.done.toLocaleString()} / ${saving.total.toLocaleString()} tiles (${percent} %)${saving.failed ? ` · ${saving.failed} missing` : ''}`;
      const bar = document.createElement('progress'); bar.max = saving.total || 1; bar.value = saving.done;
      row.append(label, bar); rows.push(row);
      const status = layerList.querySelector<HTMLElement>(`.map-layer[data-layer="${id}"] .layer-status`);
      if (status) { status.textContent = `Saving ${percent} % (${saving.done.toLocaleString()} / ${saving.total.toLocaleString()} tiles)`; status.hidden = false; }
    }
    if (importing) {
      const row = document.createElement('div'); row.className = 'map-progress-row';
      const label = document.createElement('span'); label.textContent = importing.text;
      const bar = document.createElement('progress'); bar.max = 1; bar.value = importing.fraction;
      row.append(label, bar); rows.push(row);
    }
    if (viewLoading > 0) {
      const row = document.createElement('div'); row.className = 'map-progress-row';
      row.textContent = `Loading map for the view… ${viewLoading} ${viewLoading === 1 ? 'piece' : 'pieces'}`;
      rows.push(row);
    }
    mapProgress.replaceChildren(...rows); mapProgress.hidden = !rows.length;
  });
}
function layerStatus(id: string, text: string) {
  const status = layerList.querySelector<HTMLElement>(`.map-layer[data-layer="${id}"] .layer-status`);
  if (status) { status.textContent = text; status.hidden = !text; }
}
/** What the saved maps take on this device, shown in the map menu. */
async function showStorageUse() {
  const line = document.querySelector<HTMLElement>('#map-storage')!;
  const estimate = await globalThis.navigator?.storage?.estimate?.().catch(() => undefined);
  if (!estimate?.usage) { line.hidden = true; return; }
  const counts = await Promise.all(['mapy-aerial', 'mapy-outdoor'].map(id => storedKeys(`${id}|t|`).then(keys => keys.size).catch(() => 0)));
  const files = localMaps();
  line.textContent = `Saved on this device: ${Math.round(estimate.usage / 1e6).toLocaleString()} MB${estimate.quota ? ` of ${Math.round(estimate.quota / 1e6).toLocaleString()} MB available` : ''} · Mapy.com tiles: ${counts[0].toLocaleString()} aerial, ${counts[1].toLocaleString()} outdoor${files.length ? ` · map files: ${files.length} (${Math.round(files.reduce((sum, map) => sum + map.bytes, 0) / 1e6).toLocaleString()} MB)` : ''}`;
  line.hidden = false;
}

/** Tiles of offline layers: the copy on the device first, else the service (and the copy is kept). */
const tilesInFlight = new Map<string, Promise<Blob>>();
function savedTiles(id: string): TileSource {
  return async (url, zoom, x, y, signal) => {
    const key = `${id}|t|${zoom}/${x}/${y}`;
    const saved = await loadStoredTile(key).catch(() => undefined);
    if (saved) return createImageBitmap(saved.blob);
    let blob = tilesInFlight.get(key);
    if (!blob) {
      blob = loadBlob(url, signal).finally(() => tilesInFlight.delete(key));
      tilesInFlight.set(key, blob);
      void blob.then(data => storeTile(key, data)).catch(() => undefined);
    }
    try { return await createImageBitmap(await blob); }
    catch (error) {
      if ((error as Error).name === 'AbortError') throw error;
      // Without a signal: the part of a coarser saved tile that covers this one, enlarged.
      for (let up = 1; up <= 6 && zoom - up >= 0; up++) {
        const parent = await loadStoredTile(`${id}|t|${zoom - up}/${x >> up}/${y >> up}`).catch(() => undefined);
        if (!parent) continue;
        const image = await createImageBitmap(parent.blob), part = image.width / 2 ** up;
        const size = image.width;
        const crop = await createImageBitmap(image, (x % 2 ** up) * part, (y % 2 ** up) * part, part, part, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high' });
        image.close();
        return markStandIn(crop);
      }
      throw error;
    }
  };
}
/**
 * Saves an offline layer's tiles for the whole surface (sharpest near the survey stations),
 * lowest zooms first, so the map works without a signal; tiles already kept are skipped.
 */
async function saveOfflineTiles(id: string, service: XyzService, tiles: [number, number, number][], request: AbortController, apiKey: string, asked = false) {
  layerStatus(id, 'Checking saved tiles…');
  const kept = await storedKeys(`${id}|t|`).catch(() => new Set<string>());
  const missing = tiles.filter(t => !kept.has(`${id}|t|${t.join('/')}`));
  if (request.signal.aborted) return;
  if (!missing.length) { layerStatus(id, `All ${tiles.length.toLocaleString()} tiles saved on this device`); return; }
  if (!asked && !await confirmDownload(service.title, missing.length * (service.tileBytes ?? 30_000), missing.length)) {
    layerStatus(id, `Online only · ${(tiles.length - missing.length).toLocaleString()} of ${tiles.length.toLocaleString()} tiles saved`);
    announce(`${service.title}: shown online only (not saved for use without a signal).`); return;
  }
  const progress = { title: service.title, done: 0, total: missing.length, failed: 0 };
  savingProgress.set(id, progress); showMapProgress();
  request.signal.addEventListener('abort', () => { savingProgress.delete(id); showMapProgress(); });
  let done = 0, failed = 0;
  const report = (final = false) => {
    if (request.signal.aborted) return;
    progress.done = done; progress.failed = failed;
    if (!final) { showMapProgress(); return; }
    savingProgress.delete(id); showMapProgress();
    layerStatus(id, failed ? `${(tiles.length - failed).toLocaleString()} of ${tiles.length.toLocaleString()} tiles saved on this device · ${failed} missing (switch the map on again to finish)` : `All ${tiles.length.toLocaleString()} tiles saved on this device`);
    announce(`${service.title}: ${done - failed} tiles saved for use without a signal${failed ? `, ${failed} missing` : ''}.`);
  };
  // A few at a time, lowest zooms first (tens of thousands of tiles for a whole surface at the sharpest zoom).
  let next = 0, full = false;
  const failedTiles: [number, number, number][] = [];
  const worker = async () => {
    while (next < missing.length && !request.signal.aborted && !full) {
      const [zoom, x, y] = missing[next++];
      const key = `${id}|t|${zoom}/${x}/${y}`;
      try {
        // The view may have fetched (and kept) it meanwhile.
        if (await loadStoredTile(key).catch(() => undefined)) continue;
        let blob = tilesInFlight.get(key);
        if (!blob) { blob = loadBlob(tileUrl(service, zoom, x, y, apiKey), request.signal, true).finally(() => tilesInFlight.delete(key)); tilesInFlight.set(key, blob); }
        await storeTile(key, await blob);
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
        if ((error as Error).name === 'QuotaExceededError') full = true;
        failed++; failedTiles.push([zoom, x, y]);
      }
      finally { done++; report(); }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  // Tiles that did not come (a busy service, a moment without signal) are asked again, twice, after a pause.
  for (let round = 1; round <= 2 && failedTiles.length && !full && !request.signal.aborted; round++) {
    try { await new Promise<void>((resolve, reject) => { const timer = setTimeout(resolve, 5000 * round); request.signal.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Cancelled', 'AbortError')); }, { once: true }); }); }
    catch { return; }
    const again = failedTiles.splice(0);
    failed -= again.length; done -= again.length; missing.push(...again);
    await Promise.all(Array.from({ length: 4 }, worker));
  }
  if (full && !request.signal.aborted) {
    savingProgress.delete(id); showMapProgress();
    layerStatus(id, `Device storage full · ${(done - failed).toLocaleString()} of ${missing.length.toLocaleString()} new tiles saved`);
    announce(`${service.title}: the device storage is full; ${(done - failed).toLocaleString()} tiles saved, the rest shown online only.`, true);
    return;
  }
  if (!request.signal.aborted) {
    report(true);
    // The view shows the saved tiles where it had to make do with coarser ones.
    const state = mapLayers.get(id);
    for (const piece of state?.shown?.values() ?? []) if (piece.missing) piece.retries = 0;
    refreshOnDemand(id);
  }
}
/** Distance from a piece to the nearest survey station (file coordinates): maps are sharpest over the caves. */
function stationPoints() {
  const stations = centreline.stationDetails.filter(station => !temporaryStation(station));
  const points = new Float64Array(stations.length * 2);
  stations.forEach((station, i) => { points[i * 2] = station.position[0]; points[i * 2 + 1] = station.position[1]; });
  return points;
}
function caveGap() {
  const points = stationPoints();
  return points.length ? nearestPointGap(points) : undefined;
}

/** Switch a map layer on (loading it: saved copies first, then the service) or off. */
/** Attribution of the layers shown, at the map (with links, as the map services ask). */
const attribution = document.querySelector<HTMLElement>('#map-attribution')!;
function syncAttribution() {
  const shown = UNDERLAY_SERVICES.filter(service => mapLayers.get(service.id)?.on);
  attribution.replaceChildren(...shown.flatMap(service => service.credits).flatMap((credit, i) => {
    const item = credit.href ? Object.assign(document.createElement('a'), { href: credit.href, target: '_blank', rel: 'noopener', textContent: credit.text }) : document.createTextNode(credit.text);
    return i ? [document.createTextNode(' · '), item] : [item];
  }));
  attribution.hidden = !shown.length;
  fitCredits();
}
/** On phones the credits lie under the dock, which moves up by their height (one or two lines). */
function fitCredits() {
  document.body.style.setProperty('--credits', attribution.hidden ? '0px' : `${attribution.offsetHeight + 2}px`);
}
addEventListener('resize', fitCredits);

/**
 * On-demand layers (Freemap): each piece the view shows gets the zoom that matches how large it
 * appears on screen, nearest pieces first, once the view rests; nothing is loaded for pieces out
 * of view and nothing is stored beyond the browser's HTTP cache, as the service asks.
 */
/** A piece of an on-demand layer: its zoom, texture size, the load under way, and the map it shows. */
type ShownPiece = { zoom: number; pixels: number; loading?: AbortController; canvas?: HTMLCanvasElement; missing?: number; retries?: number };
/** The ground size of an on-demand layer's tiles at the model, and the pixels a piece takes at a zoom. */
function onDemandGeometry(service: XyzService) {
  const extent = surfaceScene.extent();
  if (!extent) return undefined;
  const [latitude] = sjtskToWgs84((extent[0] + extent[2]) / 2, (extent[1] + extent[3]) / 2);
  const tile = tileTemplate(service).size;
  const size = (piece: { extent: [number, number, number, number] }, zoom: number) => {
    const ground = tileGround(latitude, tile, zoom);
    return { width: Math.max(16, Math.round((piece.extent[2] - piece.extent[0]) / ground)), height: Math.max(16, Math.round((piece.extent[3] - piece.extent[1]) / ground)) };
  };
  return { latitude, tile, size };
}
/**
 * The pieces of an on-demand layer the cameras see and the zoom each needs: the sharpest any of them
 * needs (height: the picture's height in pixels, density: texture pixels per one of them), within
 * the memory budget, the farthest coarser first.
 */
function planOnDemand(id: string, cameras: THREE.Camera[], height: number, density: number, film = false): PlannedPiece[] {
  const state = mapLayers.get(id)!, service = UNDERLAY_SERVICES.find(item => item.id === id)!;
  if (service.kind !== 'xyz') return [];
  const geometry = onDemandGeometry(service);
  if (!geometry || !height) return [];
  const { latitude, tile, size } = geometry, minZoom = service.minZoom ?? 1;
  // A film holds the map of all its shots at once, so on a computer it may take four times the view's memory.
  const maxSide = Math.min(renderer.capabilities.maxTextureSize, isCoarse() ? 2048 : 4096), budget = isCoarse() ? 12e6 : film ? 160e6 : 40e6;
  const planned = new Map<string, PlannedPiece>();
  for (const view of cameras) {
    view.updateMatrixWorld();
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
    const perspective = view instanceof THREE.PerspectiveCamera;
    for (const piece of surfaceScene.pieceBoxes()) {
      if (!frustum.intersectsBox(piece.box)) continue;
      const distance = Math.max(1, piece.box.distanceToPoint(view.position));
      const screen = perspective ? distance * 2 * Math.tan(THREE.MathUtils.degToRad((view as THREE.PerspectiveCamera).getEffectiveFOV()) / 2) / height
        : ((view as THREE.OrthographicCamera).top - (view as THREE.OrthographicCamera).bottom) / (view as THREE.OrthographicCamera).zoom / height;
      let zoom = Math.max(minZoom, Math.min(service.maxZoom, Math.ceil(Math.log2(tileGround(latitude, tile, 0) / (screen / density)) - .05)));
      // Offline layers stay within the zooms kept on the device: always for Mapy.com (its tiles cost
      // credits), for the free ZBGIS only without a signal (online it loads sharper as the view needs).
      if (state.highest && (service.apiKey || globalThis.navigator?.onLine === false)) zoom = Math.max(state.low ?? minZoom, Math.min(zoom, state.highest.get(piece.key) ?? zoom));
      while (zoom > minZoom && Math.max(size(piece, zoom).width, size(piece, zoom).height) > maxSide) zoom--;
      const kept = planned.get(piece.key);
      if (!kept) planned.set(piece.key, { key: piece.key, extent: piece.extent, distance, zoom });
      else { kept.zoom = Math.max(kept.zoom, zoom); kept.distance = Math.min(kept.distance, distance); }
    }
  }
  const wanted = [...planned.values()].sort((a, b) => a.distance - b.distance);
  // Within the memory budget: the piece taking the most memory gets coarser first (the farther of
  // two alike), so a few sharp pieces near the camera do not leave the far edges with almost no map.
  const pixels = (piece: PlannedPiece) => { const s = size(piece, piece.zoom); return s.width * s.height; };
  let total = wanted.reduce((sum, piece) => sum + pixels(piece), 0);
  for (let guard = 0; total > budget && guard < 20000; guard++) {
    let largest: PlannedPiece | undefined, most = -1;
    for (const piece of wanted) { const taken = piece.zoom > minZoom ? pixels(piece) : -1; if (taken >= most && taken > 0) { most = taken; largest = piece; } }
    if (!largest) break;
    largest.zoom--; total += pixels(largest) - most;
  }
  return wanted;
}
function refreshOnDemand(id: string) {
  const state = mapLayers.get(id)!, service = UNDERLAY_SERVICES.find(item => item.id === id)!;
  const shown = state.shown, request = state.request;
  if (!state.on || !shown || !request || service.kind !== 'xyz') return;
  const geometry = onDemandGeometry(service);
  if (!geometry) return;
  const { size } = geometry, minZoom = service.minZoom ?? 1, budget = isCoarse() ? 12e6 : 40e6;
  // Texture pixels per screen pixel: device pixels, but not more than two per CSS pixel. A film or
  // playback keeps the pieces planned for all of it, so its map never changes on the way.
  const wanted = state.plan ?? planOnDemand(id, [camera], canvas.clientHeight, Math.min(globalThis.devicePixelRatio || 1, 2));
  if (!wanted.length && !state.plan) return;
  const visible = new Set(wanted.map(piece => piece.key));
  // Pieces out of view keep their map until memory runs short; the farthest go first.
  let held = [...shown.values()].reduce((sum, piece) => sum + piece.pixels, 0);
  for (const [key, piece] of [...shown.entries()].reverse()) {
    if (held <= budget * 1.5) break;
    if (visible.has(key)) continue;
    piece.loading?.abort(); shown.delete(key); surfaceScene.removeLayerPiece(id, key); held -= piece.pixels;
  }
  let started = 0;
  for (const piece of wanted) {
    const current = shown.get(piece.key);
    // A piece still missing tiles (or showing coarser ones in their place) is asked again, a few times.
    const loadingNow = Boolean(current?.loading && !current.loading.signal.aborted);
    if (current && current.zoom === piece.zoom && (loadingNow || (current.retries ?? 0) >= 6 || current.canvas && !current.missing)) continue;
    current?.loading?.abort();
    const loading = new AbortController(), { width, height: rows } = size(piece, piece.zoom);
    request.signal.addEventListener('abort', () => loading.abort());
    const entry: ShownPiece = { zoom: piece.zoom, pixels: current?.pixels ?? 0, loading, canvas: current?.canvas,
      retries: current && current.zoom === piece.zoom ? (current.retries ?? 0) + 1 : 0 };
    shown.set(piece.key, entry); started++;
    viewLoading++; showMapProgress();
    const source = service.offline ? savedTiles(id) : state.source;
    const show = (canvas: HTMLCanvasElement) => {
      entry.canvas = canvas; entry.pixels = canvas.width * canvas.height;
      surfaceScene.setLayerPiece(id, piece.key, mapTexture(canvas), piece.extent);
    };
    // A piece with no map yet first gets a quick coarse one (few tiles), so it is never empty while
    // the sharp one loads; tiles the sharp one lacks keep what was shown (no white squares).
    const quick = Math.max(minZoom, piece.zoom - 3);
    const first = entry.canvas || quick >= piece.zoom || service.kind !== 'xyz' ? Promise.resolve()
      : fetchMap(service, piece.extent, size(piece, quick).width, size(piece, quick).height, loading.signal, state.apiKey ?? '', quick, source)
        .then(canvas => { if (entry.loading === loading && state.on) show(canvas); }).catch(error => { if ((error as Error).name === 'AbortError') throw error; });
    void first.then(() => fetchMap(service, piece.extent, width, rows, loading.signal, state.apiKey ?? '', piece.zoom, source, entry.canvas)).then(canvas => {
      if (entry.loading !== loading || !state.on) return;
      entry.loading = undefined; state.failures = 0;
      entry.missing = missingTiles(canvas);
      show(canvas);
      if (entry.missing) retryOnDemand(id, entry.retries ?? 0);
    }).catch(error => {
      if (entry.loading !== loading) return;
      if ((error as Error).name === 'AbortError') {
        // Stopped without being asked to (a tile shared with another piece): asked again later,
        // never left waiting as if it were still loading.
        if (!loading.signal.aborted) { entry.loading = undefined; entry.missing = Math.max(1, entry.missing ?? 0); retryOnDemand(id, entry.retries ?? 0); }
        return;
      }
      shown.delete(piece.key);
      // A service that refuses everything (no CORS, no answer) is switched off with the reason.
      if ((state.failures = (state.failures ?? 0) + 1) >= 3 && state.on) {
        // A refused Mapy.com key: ask for it once more and start again.
        if (service.apiKey && /API key/.test(exceptionMessage(error)) && !keyAskedAgain) {
          keyAskedAgain = true; setMapLayer(id, false);
          void askMapyKey().then(key => { if (key) setMapLayer(id, true); });
          return;
        }
        announce(`${service.title}: ${exceptionMessage(error)}`, true); setMapLayer(id, false);
      }
    }).finally(() => { viewLoading--; showMapProgress(); });
  }
  if (started && !state.announced) { state.announced = true; announce(`${service.title} ${service.attribution} · loaded for the view as it rests`); }
}
/** Pieces with missing tiles are asked again after a pause that grows with each try. */
const retryTimers = new Map<string, number>();
function retryOnDemand(id: string, tries: number) {
  if (tries >= 6 || retryTimers.has(id)) return;
  retryTimers.set(id, window.setTimeout(() => { retryTimers.delete(id); refreshOnDemand(id); }, 3000 * 2 ** Math.min(tries, 4)));
}
let onDemandTimer: number | undefined;
// After the view rests a moment, on-demand layers load what it now shows.
controls.addEventListener('change', () => {
  clearTimeout(onDemandTimer);
  onDemandTimer = window.setTimeout(() => { for (const [id, state] of mapLayers) if (state.on && state.shown) refreshOnDemand(id); }, 400);
});

function setMapLayer(id: string, on: boolean, quiet = false) {
  const state = mapLayers.get(id)!, service = UNDERLAY_SERVICES.find(item => item.id === id)!;
  state.request?.abort(); state.request = undefined;
  for (const piece of state.shown?.values() ?? []) piece.loading?.abort();
  state.shown = undefined; state.highest = undefined; state.low = undefined;
  layerStatus(id, '');
  surfaceScene.removeLayer(id);
  state.on = on && mapsUsable(quiet);
  if (!quiet && !on) rememberModelLayers();
  syncAttribution();
  // One imagery or outdoor map at a time (the geological map can lie over it).
  if (state.on && service.kind === 'xyz' && service.exclusive) for (const other of UNDERLAY_SERVICES) if (other.id !== id && other.kind === 'xyz' && other.exclusive && mapLayers.get(other.id)!.on) setMapLayer(other.id, false);
  syncUnderlayMenu();
  if (!state.on) return;
  surfaceScene.setLayer(id, UNDERLAY_SERVICES.indexOf(service), state.opacity);
  syncAttribution();
  rememberModelLayers();
  if (service.kind === 'xyz' && service.onDemand) {
    const request = state.request = new AbortController();
    // Pieces are shown only once the layer is ready (WMS layer names known, quality chosen).
    state.failures = 0; state.announced = false;
    void (async () => {
      if (service.apiKey) {
        state.apiKey = mapyKey() || await askMapyKey();
        if (state.request !== request) return;
        if (!state.apiKey) { announce(`${service.title} needs an API key.`, true); setMapLayer(id, false); return; }
      }
      if (service.kind === 'xyz' && service.wms) {
        try { await prepareWms(service.wms, request.signal); } catch { return; }
        if (state.request !== request) return;
      }
      if (service.local) {
        const map = localMaps().find(item => item.id === id);
        try { if (!map) throw new Error('The map file is not on this device any more.'); state.source = await localTiles(map); }
        catch (error) { if (state.request === request) { announce(`${service.title}: ${exceptionMessage(error)}`, true); setMapLayer(id, false); } return; }
        if (state.request !== request) return;
      }
      let tiles: [number, number, number][] = [], quality: MapQuality = 'optimal';
      if (service.offline) {
        // From the zoom that shows the whole surface up to the sharpest near the survey stations.
        const extent = surfaceScene.extent()!, [latitude] = sjtskToWgs84((extent[0] + extent[2]) / 2, (extent[1] + extent[3]) / 2);
        const tile = tileTemplate(service).size;
        state.low = Math.max(service.minZoom ?? 1, zoomFor((extent[2] - extent[0]) / 1024, latitude, tile, service.maxZoom) - 1);
        const plan = offlineTiles(service, surfaceScene.pieces(), stationPoints(), state.low, latitude);
        if (service.offlineMax) {
          // Optimal (as Mapy.com) or Max (the sharpest zoom everywhere): asked when switched on, remembered for restoring.
          const max = offlineTiles(service, surfaceScene.pieces(), stationPoints(), state.low, latitude, true);
          const choice = quiet ? mapQuality(id) : await askQuality(service, plan, max);
          if (state.request !== request) return;
          if (choice === 'cancel') { setMapLayer(id, false); return; }
          quality = choice; setMapQuality(id, choice);
          if (choice === 'max') { state.highest = max.highest; tiles = max.tiles; }
          else if (choice === 'optimal') { state.highest = plan.highest; tiles = plan.tiles; }
          else state.highest = undefined; // online only: any zoom the view needs
        } else { state.highest = plan.highest; tiles = plan.tiles; }
      }
      state.shown = new Map();
      refreshOnDemand(id);
      if (service.offline && quality !== 'online') void saveOfflineTiles(id, service, tiles, request, state.apiKey ?? '', service.offlineMax && !quiet);
      else if (service.offline) layerStatus(id, 'Online only · nothing saved for use without a signal');
    })();
    return;
  }
  const request = state.request = new AbortController();
  const current = () => state.request === request;
  const back = (message: string) => {
    if (!current()) return;
    announce(message, true); state.request = undefined; state.on = false;
    surfaceScene.removeLayer(id); syncUnderlayMenu();
  };
  const extent = surfaceScene.extent()!, cave = caveGap();
  const maxSide = Math.min(renderer.capabilities.maxTextureSize, isCoarse() ? 2048 : 4096);
  // Each layer within 40 megapixels on a computer and 12 on a phone (graphics memory).
  const plan = service.levels
    ? planPieces(surfaceScene.pieces(), cave, service.levels, isCoarse() ? 12e6 : 40e6, maxSide)
    : planPieces([{ key: 'all', extent }], undefined, [1, 1, 1], Infinity, maxSide);
  const store = service.storeAs ?? service.id;
  const keys = plan.map(piece => underlayKey(store, piece.extent, piece.width));
  const show = (piece: (typeof plan)[number], texture: THREE.Texture) => {
    if (service.levels) surfaceScene.setLayerPiece(id, piece.key, texture, piece.extent);
    else surfaceScene.setLayerImage(id, texture, piece.extent);
  };
  void (async () => {
    // Copies kept on the device first (they work offline), then the service for the rest.
    const stored = await Promise.all(keys.map(key => loadStoredUnderlay(key).catch(() => undefined)));
    if (!current()) return;
    let apiKey = '';
    if (service.kind === 'xyz' && service.apiKey && stored.some(copy => !copy)) {
      apiKey = mapyKey() || await askMapyKey();
      if (!current()) return;
      if (!apiKey) { back(`${service.title} needs an API key.`); return; }
    }
    // The caves' surroundings first: they are the sharpest and the most looked at.
    const gaps = new Map(plan.map(piece => [piece.key, cave ? cave(piece.extent) : 0]));
    const missing = plan.filter((_, i) => !stored[i]).sort((x, y) => gaps.get(x.key)! - gaps.get(y.key)!);
    if (missing.length && !await confirmDownload(service.title, downloadEstimate(service, missing))) { back(`${service.title}: download cancelled.`); return; }
    if (!current()) return;
    for (let i = 0; i < plan.length; i++) {
      const copy = stored[i];
      if (copy) show(plan[i], mapTexture(await createImageBitmap(copy.blob, { imageOrientation: 'none', premultiplyAlpha: 'none' })));
      if (!current()) return;
    }
    let done = 0, failed = 0, succeeded = 0, partial = 0, lastError: unknown;
    const report = () => { if (current()) announce(`Loading ${service.title}… ${done}/${missing.length}`); };
    // A piece that came with parts missing is shown, not kept, and asked again later (a few times).
    const askAgain = (piece: (typeof plan)[number], attempt: number) => window.setTimeout(() => void (async () => {
      if (!current()) return;
      try {
        const canvas = await fetchMap(service, piece.extent, piece.width, piece.height, request.signal, apiKey);
        if (!current()) return;
        show(piece, mapTexture(canvas));
        if (missingTiles(canvas)) { if (attempt < 3) askAgain(piece, attempt + 1); return; }
        const blob = await toBlob(canvas, service.kind === 'wms' && service.format === 'image/png' ? 'image/png' : 'image/jpeg');
        if (blob) void storeUnderlay(underlayKey(store, piece.extent, piece.width), { blob, width: piece.width, height: piece.height, saved: new Date().toISOString() }).catch(() => undefined);
        announce(`${service.title}: the missing parts have loaded.`);
      } catch (error) { if ((error as Error).name !== 'AbortError' && attempt < 3) askAgain(piece, attempt + 1); }
    })(), 20000 * attempt);
    if (missing.length) report();
    await Promise.all(missing.map(async piece => {
      try {
        const canvas = await fetchMap(service, piece.extent, piece.width, piece.height, request.signal, apiKey);
        if (!current()) return;
        if (missingTiles(canvas)) { show(piece, mapTexture(canvas)); succeeded++; partial++; askAgain(piece, 1); return; }
        const blob = await toBlob(canvas, service.kind === 'wms' && service.format === 'image/png' ? 'image/png' : 'image/jpeg');
        if (blob) void storeUnderlay(underlayKey(store, piece.extent, piece.width), { blob, width: piece.width, height: piece.height, saved: new Date().toISOString() }).catch(() => undefined);
        if (!current()) return;
        show(piece, mapTexture(canvas)); succeeded++;
      } catch (error) {
        if ((error as Error).name === 'AbortError') throw error;
        failed++; lastError = error;
        if (failed === 1) console.warn(error);
        // A service that refuses everything (no CORS, wrong key) is not asked for every piece.
        if (!succeeded && failed >= 2 && current()) {
          // A refused Mapy.com key: ask for it once more and start again.
          if (service.kind === 'xyz' && service.apiKey && /API key/.test(exceptionMessage(error)) && !keyAskedAgain) {
            keyAskedAgain = true; request.abort(); state.request = undefined;
            void askMapyKey().then(key => { if (key) setMapLayer(id, true); else { state.on = false; surfaceScene.removeLayer(id); syncUnderlayMenu(); } });
            return;
          }
          back(`${service.title}: ${exceptionMessage(error)}`); request.abort();
        }
      } finally { done++; report(); }
    }));
    if (!current()) return;
    if (failed === plan.length) { back(`${service.title}: ${lastError ? exceptionMessage(lastError) : 'the map service did not answer.'}`); return; }
    const saved = plan.length - missing.length;
    announce(`${service.title} ${service.attribution}${failed ? ` · ${failed} pieces missing (no answer)` : ''}${partial ? ' · some parts did not come; they are asked again shortly' : ''}${saved ? ` · ${saved === plan.length ? 'saved copy' : `${saved} pieces from the saved copy`}` : ' · saved for offline use'}`);
  })().catch(error => { if ((error as Error).name !== 'AbortError') back(`${service.title}: ${exceptionMessage(error)}`); });
}
syncUnderlayMenu();

// Picking an object position: same tap-to-pick as the rotation centre, without moving the view.
let resolveObjectPick: ((point: THREE.Vector3 | undefined) => void) | undefined;
const objectPicker = new RotationCentrePicker({
  canvas, controls, getCamera: () => camera, getRoots: () => [walls, surfaceGroup, lines], recenter: false,
  onModeChange: active => {
    pivotHint.textContent = `Tap the model where the object is${surfaceGroup.visible && surfaceGroup.children.length ? ' (switch the surface off to pick in the cave)' : ''} · Esc cancels`;
    pivotHint.hidden = !active;
    // The picker leaves pick mode just before reporting the point, so a cancel is only certain afterwards.
    if (!active) queueMicrotask(() => { const resolve = resolveObjectPick; resolveObjectPick = undefined; resolve?.(undefined); });
  },
  onMiss: () => { pivotHint.textContent = 'Nothing there. Tap a wall, the surface or a centreline shot · Esc cancels'; },
  onPicked: point => { const resolve = resolveObjectPick; resolveObjectPick = undefined; resolve?.(point.clone()); },
});
function pickObjectPoint() {
  pivotPicker.enabled = false;
  return new Promise<THREE.Vector3 | undefined>(resolve => { resolveObjectPick = resolve; objectPicker.enabled = true; });
}
const locateButton = document.querySelector<HTMLButtonElement>('#locate-toggle')!;
const locationDot = document.querySelector<HTMLElement>('#location-dot')!;
const locationInfo = document.querySelector<HTMLElement>('#location-info')!;
let locationInfoTimer = 0;
function showLocationState(state: LocationState) {
  if (state.kind === 'fix') {
    updateMeasuredLocation(state.fix);
    // Turning with the phone keeps the rotation centre on the GPS position as it moves.
    if (phoneCentredOnGps && viewLocks.state.compass === 'device') setRotationCentre(camera, controls, state.fix.local);
  }
  const active = state.kind === 'waiting' || state.kind === 'fix';
  locateButton.setAttribute('aria-pressed', String(active));
  locateButton.title = active ? 'Stop showing my location' : 'Show my location (GPS)';
  locateButton.setAttribute('aria-label', locateButton.title);
  clearTimeout(locationInfoTimer);
  locationInfo.classList.toggle('error', state.kind === 'error');
  if (state.kind === 'off') locationInfo.hidden = true;
  else if (state.kind === 'waiting') { locationInfo.textContent = state.message ?? 'Waiting for GPS fix…'; locationInfo.hidden = false; }
  else if (state.kind === 'error') {
    locationInfo.textContent = state.message; locationInfo.hidden = false;
    locationInfoTimer = window.setTimeout(() => { locationInfo.hidden = true; }, 8000);
  } else {
    const text = formatFix(state.fix);
    locationInfo.replaceChildren();
    const first = document.createElement('div');
    const accuracy = document.createElement('strong'); accuracy.textContent = text.accuracy;
    first.append(accuracy, ` · ${text.height}`);
    const second = document.createElement('div'); second.textContent = text.outside || text.coordinates;
    locationInfo.append(first, second); locationInfo.hidden = false;
  }
  invalidateView();
}
const entranceToggle = document.querySelector<HTMLInputElement>('#station-entrance')!;
const entranceLabel = document.querySelector<HTMLSelectElement>('#entrance-label')!;
/** Entrances, field objects and SHP points share the dock's entrance and entrance-label buttons. */
const symbolOptions = () => ({ visible: entranceToggle.checked, label: entranceLabel.value });
function showSymbols() {
  if (entranceToggle.checked) return;
  entranceToggle.checked = true; entranceToggle.dispatchEvent(new Event('change', { bubbles: true }));
}
const fieldObjects = new FieldObjects({
  getSymbols: symbolOptions, onSaved: showSymbols,
  store: new ObjectStore(),
  heightAt: (east, north) => surfaceScene.heightAt(east, north),
  getOrigin: () => hasModel && looksLikeSJTSK(worldOrigin.x, worldOrigin.y) ? worldOrigin : undefined,
  onChange: () => invalidateView(),
  pickPoint: pickObjectPoint,
  showInModel: (local, object) => {
    focusOn(local);
    const position = object.position!;
    select({ name: object.title, east: position.east, north: position.north, z: local.z + worldOrigin.z });
  },
});
/** Packages of LiDAR candidates from AnLidar: dots with ?, !, ✓ or ✕ to check in the field. */
const lidarCandidates = new LidarCandidates({
  getSymbols: symbolOptions, showSymbols,
  getOrigin: () => hasModel && looksLikeSJTSK(worldOrigin.x, worldOrigin.y) ? worldOrigin : undefined,
  heightAt: (east, north) => surfaceScene.heightAt(east, north),
  onChange: () => invalidateView(),
  announce: (text, error) => announce(text, error),
  showPhotos: (photos, index) => fieldObjects.showPhotos(photos, index),
  recordAt: (title, note, east, north, z) => {
    infoCard.hidden = true;
    const [latitude, longitude] = sjtskToWgs84(east, north, z);
    fieldObjects.recordAt(title, note, { latitude, longitude, gpsAltitude: null, accuracy: 0, east: Math.round(east), north: Math.round(north), height: Math.round(z), heightSource: 'model', source: 'model' });
  },
});
const deviceLocation = new DeviceLocation({
  scene,
  getModel: () => hasModel ? { origin: worldOrigin, box: activeBox } : undefined,
  heightAt: (east, north) => surfaceScene.heightAt(east, north),
  onState: showLocationState,
  onFirstFix: fix => animateRotationCentre(camera, controls, fix.local),
});
// The phone's heading turns a small arrow at the location dot.
const deviceHeading = new DeviceHeading(() => { followPhone(); invalidateView(); });
const headingArrow = document.querySelector<HTMLElement>('#heading-arrow')!;
function toggleLocation() {
  if (deviceLocation.active) { deviceLocation.stop(); if (viewLocks.state.compass !== 'device') deviceHeading.stop(); }
  else { deviceHeading.start(); deviceLocation.start(); }
}
locateButton.addEventListener('click', toggleLocation);
document.querySelector<HTMLButtonElement>('#locate-menu')!.addEventListener('click', toggleLocation);
function updateLocationDot() {
  const fix = deviceLocation.state.kind === 'fix' ? deviceLocation.state.fix : undefined;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  const screen = fix && deviceLocation.active ? markerScreenPosition(fix.local, camera, width, height) : undefined;
  if (!screen) { locationDot.hidden = true; return; }
  // Keep an off-screen position visible at the edge, pointing the way to it.
  const x = Math.min(Math.max(screen.x, 10), width - 10), y = Math.min(Math.max(screen.y, 10), height - 10);
  locationDot.classList.toggle('edge', !screen.onScreen);
  locationDot.style.transform = `translate(${x}px, ${y}px)`;
  const angle = screen.onScreen && fix && deviceHeading.heading !== undefined
    ? headingScreenAngle(fix, deviceHeading.heading, camera, width, height) : undefined;
  headingArrow.hidden = angle === undefined;
  if (angle !== undefined) headingArrow.style.transform = `rotate(${angle}deg)`;
  locationDot.hidden = false;
}
canvas.addEventListener('webglcontextrestored', invalidateView);
const lockTilt = document.querySelector<HTMLInputElement>('#lock-tilt')!;
// Start unlocked even when the browser restores previous checkbox values.
lockTilt.checked = false;
lockTilt.addEventListener('change', () => setTiltLocked(controls, lockTilt.checked));
const perspective = document.querySelector<HTMLInputElement>('#perspective')!;
perspective.checked = true;
perspective.addEventListener('change', () => {
  camera = setPerspective(camera, controls, perspective.checked, activeBox);
  flashBoundingBox(); syncProjection();
});
// Dock buttons mirror menu controls, so wire them after those controls are initialized.
initializeDock();
syncProjection();
const wallsCulling = document.querySelector<HTMLInputElement>('#walls-culling')!;
wallsCulling.checked = false;
function applyWallCulling() {
  const side = wallsCulling.checked ? THREE.FrontSide : THREE.DoubleSide;
  const materials = new Set<THREE.Material>();
  for (const child of walls.children) if (child instanceof THREE.Mesh) {
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) materials.add(material);
  }
  for (const material of materials) if (material.side !== side) { material.side = side; material.needsUpdate = true; }
  largeScene?.setCulling(wallsCulling.checked);
}
wallsCulling.addEventListener('change', () => { applyWallCulling(); invalidateView(); });
const texturedWalls = document.querySelector<HTMLInputElement>('#textured-walls')!;
texturedWalls.checked = false;
texturedWalls.addEventListener('change', () => {
  setTexturedWalls(texturedWalls.checked);
  if (texturedWalls.checked) void loadWallTexture().then(invalidateView).catch(error => {
    reportLoadError(error, { phase: 'Loading wall texture', source: 'limestone wall texture' });
  });
  invalidateView();
});
const compassIndicator = document.querySelector<HTMLElement>('#compass-indicator')!;
const tiltIndicator = document.querySelector<HTMLElement>('#tilt-indicator')!;
let phoneCompass: CompassMode = 'free';
/*
 * The compass's north map and the tilt indicator's side and plan views switch to orthographic
 * projection; when the last of them ends, the projection from before comes back.
 */
let projectionBeforeMap: { perspective: boolean; walker: boolean } | undefined;
const orthoHolders = new Set<'compass' | 'tilt'>();
function holdOrtho(holder: 'compass' | 'tilt', on: boolean) {
  if (on === orthoHolders.has(holder)) return;
  const perspective = document.querySelector<HTMLInputElement>('#perspective')!;
  const setPerspective = (value: boolean) => { if (perspective.checked !== value) { perspective.checked = value; perspective.dispatchEvent(new Event('change')); } };
  if (on) {
    if (!orthoHolders.size) projectionBeforeMap = { perspective: perspective.checked, walker: walker.enabled };
    orthoHolders.add(holder);
    if (walker.enabled) setWalker(false);
    setPerspective(false);
  } else {
    orthoHolders.delete(holder);
    if (!orthoHolders.size && projectionBeforeMap) {
      setPerspective(projectionBeforeMap.perspective);
      if (walker.enabled !== projectionBeforeMap.walker) setWalker(projectionBeforeMap.walker);
      projectionBeforeMap = undefined;
    }
  }
  syncProjection();
}
const viewLocks = new ViewLocks(() => camera, controls, state => {
  compassIndicator.setAttribute('aria-pressed', String(state.north));
  tiltIndicator.setAttribute('aria-pressed', String(state.side));
  compassIndicator.dataset.mode = state.compass; tiltIndicator.dataset.mode = state.tilt;
  // North mode is an orthographic map, and so are the side and plan views of the tilt indicator.
  const sideOrPlan = state.tilt === 'side' || state.tilt === 'plan';
  if (state.compass === 'north') holdOrtho('compass', true);
  if (sideOrPlan) holdOrtho('tilt', true);
  if (state.compass !== 'north') holdOrtho('compass', false);
  if (!sideOrPlan) holdOrtho('tilt', false);
  if (state.compass === 'device' && phoneCompass !== 'device') startPhoneCompass();
  if (state.compass !== 'device' && phoneCompass === 'device') stopPhoneCompass();
  phoneCompass = state.compass;
  lockTilt.checked = state.tiltLocked;
  indicators.refresh(); invalidateView();
});
for (const [element, toggle] of [[compassIndicator, () => { viewLocks.toggleNorth(); flashBoundingBox(); }], [tiltIndicator, () => { viewLocks.toggleSide(); flashBoundingBox(); }]] as const) {
  element.addEventListener('click', toggle);
  element.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); }
  });
}
/*
 * Second compass click: the model turns with the phone, so the view looks the
 * way the phone points. It turns around the GPS position, else the selected
 * object, else a place the user double-clicks.
 */
let phoneCentreWanted = false, phoneCentredOnGps = false, phoneHeadingTimer = 0;
function startPhoneCompass() {
  deviceHeading.start();
  const fix = deviceLocation.active && deviceLocation.state.kind === 'fix' ? deviceLocation.state.fix : undefined;
  phoneCentredOnGps = Boolean(fix);
  if (fix) animateRotationCentre(camera, controls, fix.local);
  else if (selection && hasModel) animateRotationCentre(camera, controls, new THREE.Vector3(selection.east - worldOrigin.x, selection.north - worldOrigin.y, selection.z - worldOrigin.z));
  else if (hasModel) {
    phoneCentreWanted = true;
    pivotHint.textContent = 'Double-click (double-tap) the model to set the centre to turn around · Esc keeps the current one';
    pivotHint.hidden = false;
  }
  clearTimeout(phoneHeadingTimer);
  phoneHeadingTimer = window.setTimeout(() => {
    if (viewLocks.state.compass !== 'device' || deviceHeading.heading !== undefined) return;
    pivotHint.textContent = 'This device reports no compass heading, so the model cannot turn with it';
    pivotHint.hidden = false;
    window.setTimeout(() => { if (!phoneCentreWanted) pivotHint.hidden = true; }, 5000);
  }, 3000);
  followPhone();
}
// Panning while the model turns with the phone (one finger) leaves the GPS position as centre:
// the view stays where it was moved instead of jumping back at the next fix.
let panStart: THREE.Vector3 | undefined;
controls.addEventListener('start', () => { panStart = viewLocks.state.compass === 'device' ? controls.target.clone() : undefined; });
controls.addEventListener('end', () => {
  if (panStart && viewLocks.state.compass === 'device' && controls.target.distanceTo(panStart) > 1e-3) phoneCentredOnGps = false;
  panStart = undefined;
});
function stopPhoneCompass() {
  clearTimeout(phoneHeadingTimer);
  cancelAnimationFrame(phoneFrame); phoneFrame = 0; phoneShown = undefined; phoneHeadingHeld = false; phoneTarget = undefined;
  if (phoneCentreWanted) { phoneCentreWanted = false; pivotHint.hidden = true; }
  phoneCentredOnGps = false;
  if (!deviceLocation.active) deviceHeading.stop();
}
/** Grid bearing of true north (S-JTSK meridian convergence) at the GPS position or the model. */
function trueNorthBearing() {
  if (deviceLocation.state.kind === 'fix') return deviceLocation.state.fix.trueNorth;
  const east = worldOrigin.x + controls.target.x, north = worldOrigin.y + controls.target.y;
  if (!hasModel || !looksLikeSJTSK(east, north)) return 0;
  const [latitude, longitude] = sjtskToWgs84(east, north);
  const [e1, n1] = wgs84ToSJTSK(latitude, longitude), [e2, n2] = wgs84ToSJTSK(latitude + .001, longitude);
  return Math.atan2(e2 - e1, n2 - n1) * 180 / Math.PI;
}
/*
 * The view eases toward each reading (heading and, where the phone reports it, tilt: lying flat
 * looks straight down, held upright looks level the way the camera points).
 */
let phoneTarget: { bearing: number; tilt?: number } | undefined, phoneShown: { bearing: number; tilt?: number } | undefined, phoneFrame = 0;
let phoneHeadingHeld = false;
function followPhone() {
  if (phoneCentreWanted || deviceHeading.heading === undefined || viewLocks.state.compass !== 'device') { phoneShown = undefined; return; }
  const { heading, beta, gamma, screenAngle } = deviceHeading;
  const view = beta !== undefined && gamma !== undefined ? phoneView(heading, beta, gamma, screenAngle) : { bearing: heading, tilt: undefined };
  // Raised to about 85° and more the phone's compass jumps about: the heading is held until it is
  // lowered again (below about 82°, so it does not flicker at the edge).
  if (view.tilt !== undefined) phoneHeadingHeld = phoneHeadingHeld ? view.tilt > -8 : view.tilt > -5;
  else phoneHeadingHeld = false;
  const bearing = phoneHeadingHeld && phoneTarget ? phoneTarget.bearing : view.bearing + trueNorthBearing();
  phoneTarget = { bearing, tilt: view.tilt };
  if (!phoneShown) { phoneShown = { ...phoneTarget }; showPhoneView(); }
  else if (!phoneFrame) phoneFrame = requestAnimationFrame(stepPhoneView);
}
function stepPhoneView() {
  phoneFrame = 0;
  if (!phoneShown || !phoneTarget || viewLocks.state.compass !== 'device') return;
  const turn = ((phoneTarget.bearing - phoneShown.bearing) % 360 + 540) % 360 - 180;
  const lift = phoneTarget.tilt === undefined || phoneShown.tilt === undefined ? 0 : phoneTarget.tilt - phoneShown.tilt;
  phoneShown.bearing += turn * .25;
  phoneShown.tilt = phoneTarget.tilt === undefined ? undefined : (phoneShown.tilt ?? phoneTarget.tilt) + lift * .25;
  showPhoneView();
  if (Math.abs(turn) > .1 || Math.abs(lift) > .1) phoneFrame = requestAnimationFrame(stepPhoneView);
}
function showPhoneView() {
  viewLocks.face(phoneShown!.bearing, phoneShown!.tilt);
  indicators.refresh(); invalidateView();
}
const menus = initializeMenus(view => {
  viewLocks.reset();
  setCameraView(camera, controls, activeBox, view);
  lockTilt.checked = controls.minPolarAngle === controls.maxPolarAngle;
}, error => {
  loadingError = true; setStatusProgress(status);
  setStatusText(status, `Cannot change full screen: ${exceptionMessage(error)}`);
});
// On a computer the menu stays open and the dock's icons stack under it on the left.
initializeLayout(computer => { menus.pin(computer); invalidateView(); });
const c = new THREE.Color();
function altitudeColor(z: number, model: Pick<Model, 'minZ' | 'maxZ'>): THREE.Color {
  const t = altitudeFraction(z, colourRange(model));
  return c.setHSL((1 - t) * .68, .82, .54).clone();
}
function offset(p: Point, origin: THREE.Vector3): [number, number, number] { return [p[0] - origin.x, p[1] - origin.y, p[2] - origin.z]; }
function clear(g: THREE.Group) {
  const materials = new Set<THREE.Material>();
  for (const object of [...g.children]) { g.remove(object); const mesh = object as THREE.Mesh; mesh.geometry?.dispose(); if (mesh.material) materials.add(mesh.material as THREE.Material); }
  for (const material of materials) material.dispose();
}
/** The model's own height range (the legend's default). */
let naturalRange: AltitudeRange = { minZ: 0, maxZ: 0 };
function updateLegend(model: Pick<Model, 'minZ' | 'maxZ'>) {
  naturalRange = { minZ: model.minZ, maxZ: model.maxZ };
  const range = colourRange(naturalRange), custom = Boolean(customAltitudeRange());
  const low = altitudeColor(range.minZ, range).getStyle(), high = altitudeColor(range.maxZ, range).getStyle();
  legend.innerHTML = `<div class="ramp" style="--low:${low};--high:${high}"></div><span class="legend-max">${range.maxZ.toFixed(0)} m</span><span class="legend-min">${range.minZ.toFixed(0)} m</span>`;
  legend.classList.toggle('custom-range', custom);
  legend.title = `Altitude colours: ${range.minZ.toFixed(1)} m to ${range.maxZ.toFixed(1)} m${custom ? ` (set by you; the model spans ${model.minZ.toFixed(1)} to ${model.maxZ.toFixed(1)} m)` : ''}. Click to set the colour range`;
  legend.style.visibility = '';
}
/** A model opens with the colour range last set for it. */
function restoreAltitudeRange() { setCustomAltitudeRange(recallAltitudeRange(modelKey)); }
/** Recolour walls (small models keep vertex colours; large ones read the range in their shader) and centreline. */
function applyAltitudeRange() {
  const color = new THREE.Color(), range = colourRange(naturalRange);
  walls.traverse(object => {
    const geometry = (object as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    const colors = geometry?.getAttribute('color'), positions = geometry?.getAttribute('position');
    if (!colors || !positions) return;
    for (let i = 0; i < positions.count; i++) {
      color.setHSL((1 - altitudeFraction(positions.getZ(i) + worldOrigin.z, range)) * .68, .82, .54);
      colors.setXYZ(i, color.r, color.g, color.b);
    }
    colors.needsUpdate = true;
  });
  centreline.refreshColors();
  updateLegend(naturalRange);
  invalidateView();
}
const altitudePanel = document.querySelector<HTMLElement>('#altitude-panel')!;
const altitudeHigh = document.querySelector<HTMLInputElement>('#altitude-high')!;
const altitudeLow = document.querySelector<HTMLInputElement>('#altitude-low')!;
function placeAltitudePanel() {
  const box = legend.getBoundingClientRect(), width = altitudePanel.offsetWidth, height = altitudePanel.offsetHeight;
  const left = Math.max(8, Math.min(window.innerWidth - width - 8, box.left + box.width / 2 - width / 2));
  const below = box.bottom + 6, top = below + height > window.innerHeight - 8 ? Math.max(8, box.top - height - 6) : below;
  altitudePanel.style.left = `${left}px`; altitudePanel.style.top = `${top}px`;
}
function setAltitudePanel(open: boolean) {
  altitudePanel.hidden = !open; legend.setAttribute('aria-expanded', String(open));
  if (!open) return;
  const range = colourRange(naturalRange);
  altitudeHigh.value = String(+range.maxZ.toFixed(1)); altitudeLow.value = String(+range.minZ.toFixed(1));
  placeAltitudePanel();
}
function checkAltitudeInput() {
  const high = altitudeHigh.valueAsNumber, low = altitudeLow.valueAsNumber;
  const valid = Number.isFinite(high) && Number.isFinite(low) && low < high;
  altitudeHigh.setCustomValidity(valid ? '' : 'The top must be higher than the bottom');
  return valid;
}
/** Save: colour by the values entered, remembered for this model. */
function saveAltitudeRange() {
  if (!checkAltitudeInput()) { altitudeHigh.reportValidity(); return; }
  const high = altitudeHigh.valueAsNumber, low = altitudeLow.valueAsNumber;
  const natural = Math.abs(low - naturalRange.minZ) < .05 && Math.abs(high - naturalRange.maxZ) < .05;
  setCustomAltitudeRange(natural ? undefined : { minZ: low, maxZ: high });
  rememberAltitudeRange(modelKey, customAltitudeRange());
  applyAltitudeRange(); setAltitudePanel(false);
}
legend.addEventListener('click', () => setAltitudePanel(altitudePanel.hidden));
legend.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setAltitudePanel(altitudePanel.hidden); } });
for (const input of [altitudeHigh, altitudeLow]) input.addEventListener('input', checkAltitudeInput);
altitudePanel.addEventListener('submit', event => { event.preventDefault(); saveAltitudeRange(); });
document.querySelector('#altitude-reset')!.addEventListener('click', () => {
  setCustomAltitudeRange(undefined); rememberAltitudeRange(modelKey, undefined);
  applyAltitudeRange(); setAltitudePanel(false);
});
document.addEventListener('pointerdown', event => {
  if (!altitudePanel.hidden && !altitudePanel.contains(event.target as Node) && !legend.contains(event.target as Node)) setAltitudePanel(false);
});
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !altitudePanel.hidden) setAltitudePanel(false); });
window.addEventListener('resize', () => { if (!altitudePanel.hidden) placeAltitudePanel(); });
function updateProjectTitle(title: string | undefined, filename: string) {
  projectTitle.textContent = displayProjectTitle(title, filename); projectTitle.hidden = false;
}
function draw(model: Model, label: string) {
  largeScene = undefined; largeModel = undefined; preparationPending = false;
  invalidateView();
  clear(walls); centreline.clear(); surfaceScene.clear();
  const bounds = new THREE.Box3();
  for (const p of model.stations.values()) bounds.expandByPoint(new THREE.Vector3(...p));
  for (const scrap of model.scraps) for (const p of scrap.points) bounds.expandByPoint(new THREE.Vector3(...p));
  for (const surface of model.surfaces) for (let i = 0; i < surface.heights.length; i++) {
    bounds.expandByPoint(new THREE.Vector3(...surfacePoint(surface, i, surface.heights[i])));
  }
  const origin = bounds.getCenter(new THREE.Vector3());
  const centered = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(), bounds.getSize(new THREE.Vector3()));
  activeBox = bounds.isEmpty() ? new THREE.Box3() : centered; boxWithoutTerrain = undefined;
  worldOrigin.copy(origin); hasModel = !bounds.isEmpty();
  restoreAltitudeRange();
  boundingBox.box.copy(centered);
  flashBoundingBox();
  for (const scrap of model.scraps) {
    const positions: number[] = [], colors: number[] = [], indices: number[] = [];
    for (const p of scrap.points) {
      positions.push(...offset(p, origin)); const col = altitudeColor(p[2], model); colors.push(col.r, col.g, col.b);
    }
    for (const triangle of scrap.triangles) indices.push(triangle[0], triangle[1], triangle[2]);
    if (!indices.length) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.setIndex(indices); g.computeVertexNormals();
    walls.add(new THREE.Mesh(g, wallMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .85, metalness: 0 }))));
  }
  updateProjectTitle(model.title, label);
  centreline.setModel(model, origin);
  refreshWebTopo();
  loxSurfaces = model.surfaces;
  for (const surface of model.surfaces) surfaceScene.add(surface, origin);
  updateLegend(model);
  // A terrain saved as LOX (no cave): the legend shows the terrain's heights.
  if (!model.scraps.length && !model.shots.length && model.surfaces.length) {
    let low = Infinity, high = -Infinity;
    for (const surface of model.surfaces) for (const h of surface.heights) { if (h < low) low = h; if (h > high) high = h; }
    if (low < high) updateLegend({ minZ: low, maxZ: high });
  }
  applyWallCulling();
  setStatusText(status, `${label} · ${model.scraps.length} scraps · ${model.shots.length} centerline segments`);
  setCameraView(camera, controls, activeBox, 'fit');
  deviceLocation.update();
}
async function loadFile(file: File) {
  const id = ++loadId;
  modelKey = `${file.name}|${file.size}`;
  loadGuard.start(modelKey); sessionGuard.track(modelKey);
  // A section and a map underlay belong to the model they were made for.
  applySection(undefined);
  for (const state of mapLayers.values()) { state.request?.abort(); state.request = undefined; state.on = false; }
  syncUnderlayMenu();
  loxSurfaces = []; terrain = undefined; boxWithoutTerrain = undefined; terrainOnly = false; syncTerrainMenu();
  collapseAfterRender = false;
  menus.expand();
  largeWorker?.terminate(); largeWorker = undefined;
  loadingLargeWalls = false; loadingError = false; preparationPending = false;
  surfaceScene.clear();
  invalidateView();
  setStatusText(status, `Opening ${file.name}…`); setStatusProgress(status, 0);
  let phase = 'Reading file';
  try {
    if (modelFileFormat(file.name) === 'lox' && file.size > 32 * 1024 * 1024) { loadLargeFile(file, id); return; }
    const buffer = await file.arrayBuffer();
    if (id !== loadId) return;
    phase = `Parsing ${modelFileFormat(file.name)?.toUpperCase() ?? 'survey file'}`;
    const model = parseModelFile(buffer, file.name);
    phase = 'Rendering model';
    draw(model, file.name);
    collapseAfterRender = true;
  }
  catch (e) { if (id === loadId) reportLoadError(e, { phase, file }); }
}

function loadLargeFile(file: File, id: number) {
  const worker = new Worker(new URL('./large-lox.worker.ts', import.meta.url), { type: 'module' });
  largeWorker = worker;
  loadingLargeWalls = true;
  let phase = 'Reading LOX directory';
  let material: THREE.MeshStandardMaterial | undefined;
  let modelOrigin = new THREE.Vector3();
  function stop(error?: unknown) {
    worker.terminate();
    if (largeWorker === worker) largeWorker = undefined;
    loadingLargeWalls = false;
    invalidateView();
    if (material && !walls.children.length) material.dispose();
    if (error !== undefined && id === loadId) reportLoadError(error, { phase, file });
  }
  worker.onerror = event => {
    event.preventDefault();
    if (id === loadId) stop(new Error(event.message || 'Large-file worker failed'));
  };
  worker.onmessage = (event: MessageEvent<{
    type: string; model: LargeModel; batch: GeometryBatch; surface: Surface;
    error: { name: string; message: string; stack?: string; code?: number };
  } & LoadProgress>) => {
    if (id !== loadId) return;
    const message = event.data;
    try {
      if (message.type === 'progress') {
        phase = message.phase;
        const percent = message.total ? Math.round(message.completed / message.total * 100) : 100;
        setStatusText(status, `${file.name} · ${phase} · ${percent}%`);
        setStatusProgress(status, percent / 100);
      } else if (message.type === 'ready') {
        phase = 'Preparing full-detail scene';
        const model = message.model;
        largeScene = undefined; largeModel = undefined;
        clear(walls); centreline.clear(); surfaceScene.clear();
        loadingLargeWalls = true;
        invalidateView();
        const origin = new THREE.Vector3(...model.origin); modelOrigin = origin;
        worldOrigin.copy(origin); hasModel = true;
        restoreAltitudeRange();
        activeBox = new THREE.Box3(new THREE.Vector3(...model.min).sub(origin), new THREE.Vector3(...model.max).sub(origin)); boxWithoutTerrain = undefined;
        boundingBox.box.copy(activeBox);
        flashBoundingBox();
        material = largeWallMaterial(model);
        largeScene = new LargeScene(walls, material, model);
        applyWallCulling();
        updateProjectTitle(model.title, file.name);
        centreline.setModel(model, origin);
        refreshWebTopo();
        updateLegend(model); setCameraView(camera, controls, activeBox, 'fit');
        deviceLocation.update();
        worker.postMessage({ acknowledge: true });
      } else if (message.type === 'surface') {
        phase = 'Preparing surface';
        loxSurfaces.push(message.surface);
        surfaceScene.add(message.surface, modelOrigin);
        deviceLocation.update();
        worker.postMessage({ acknowledge: true });
      } else if (message.type === 'batch') {
        phase = 'Rendering full-detail walls';
        largeScene!.add(message.batch);
        worker.postMessage({ acknowledge: true });
      } else if (message.type === 'done') {
        largeModel = { name: file.name, model: message.model, file };
        preparationPending = true;
        collapseAfterRender = true;
        stop();
      } else if (message.type === 'error') {
        stop(Object.assign(new Error(message.error.message), message.error));
      }
    } catch (error) { stop(error); }
  };
  worker.postMessage({ file });
}
function updateLargeStatus() {
  if (!largeModel || largeWorker || loadingError || (preparationPending && walls.visible)) return;
  const { name, model } = largeModel;
  setStatusText(status, `${name} · ${model.scraps} scraps · ${model.triangles.toLocaleString()} triangles · ${detail.value === 'full' ? 'full detail' : viewRefined ? 'automatic detail · stationary view complete' : 'automatic detail (moving preview)'}`);
}
function finishFileLoading() {
  if (!collapseAfterRender || loadingError || largeWorker || surfaceScene.loading || (preparationPending && walls.visible)) return;
  collapseAfterRender = false;
  loadGuard.done();
  setStatusProgress(status);
  menus.collapse();
  presentation.modelOpened();
  void restoreTerrain().finally(restoreModelLayers);
}
detail.addEventListener('change', () => { loadingError = false; invalidateView(); });
const chooser = document.querySelector<HTMLInputElement>('#file')!;
// iOS shows Photo Library / Take Photo / Browse when it cannot map every accepted
// extension to a document type (.lox, .shp…). A generic data type opens Files directly.
const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (iOS) chooser.accept = 'application/octet-stream';
chooser.addEventListener('change', () => { openFiles(Array.from(chooser.files ?? [])); });
/** A model opens as before; files with a .shp are imported as a point layer instead. */
function openFiles(files: File[]) {
  // A Loch animation (.lxa, LochPresentation XML) goes to the animation editor.
  // Opened together with a model, it waits for the model and then goes to its first view.
  const animation = files.find(file => /\.(lxa|xml)$/i.test(file.name));
  if (animation) { void openAnimation(animation); files = files.filter(file => file !== animation); if (!files.length) return; }
  // A ZIP with candidates.geojson (or a whole AnLidar export with a *_loch.zip in it) holds LiDAR candidates.
  const zip = files.find(file => /\.zip$/i.test(file.name));
  if (zip && !files.some(file => /\.tiff?$/i.test(file.name) || modelFileFormat(file.name))) {
    void zipNames(zip).then(holdsCandidates).catch(() => false)
      .then(candidates => { if (candidates) void lidarCandidates.importFile(zip); else openTerrain(zip); });
    return;
  }
  // An elevation GeoTIFF (or the ZIP with it from ZBGIS) becomes the model's terrain.
  const tiff = files.find(file => /\.(tiff?|zip)$/i.test(file.name));
  if (tiff && !files.some(file => modelFileFormat(file.name))) { openTerrain(tiff); return; }
  // Shapefiles and GPX, KML/KMZ, GeoJSON or CSV become point layers.
  if (files.some(file => file.name.toLowerCase().endsWith('.shp') || POINT_FORMATS.some(extension => file.name.toLowerCase().endsWith(extension)))) { void importLayer(files); return; }
  const model = files.find(file => modelFileFormat(file.name));
  if (!model) return;
  void loadFile(model);
  try { localStorage.removeItem(START_EMPTY); localStorage.removeItem(LAST_TERRAIN); } catch { /* Nothing kept. */ }
  // Reopened on the next start, also without a signal.
  void saveLastModel(model).catch(() => { /* No room or no storage: the sample opens next time. */ });
}
const layerStore = new LayerStore();
const layerCanvas = document.querySelector<HTMLCanvasElement>('#layer-points')!;
const candidateCanvas = document.querySelector<HTMLCanvasElement>('#candidate-points')!;
const layersVisible = document.querySelector<HTMLInputElement>('#layers-visible')!;
layersVisible.checked = true;
layersVisible.addEventListener('change', invalidateView);
let pointLayers: PointLayer[] = [];
void layerStore.list().then(layers => { pointLayers = layers; invalidateView(); }).catch(() => { /* Storage unavailable: layers last for this session. */ });
const toast = document.querySelector<HTMLElement>('#toast')!;
let toastTimer = 0;
/** Short message above the dock; the status line belongs to model loading. */
function announce(text: string, error = false, ms = 6000) {
  toast.textContent = text; toast.classList.toggle('error', error); toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { toast.hidden = true; }, ms);
}
async function importLayer(files: File[]) {
  const pointFile = files.find(file => POINT_FORMATS.some(extension => file.name.toLowerCase().endsWith(extension)));
  try {
    const { layer, summary } = files.some(file => file.name.toLowerCase().endsWith('.shp')) || !pointFile
      ? await readShapefileLayer(files, pointLayers.length) : await readPointFileLayer(pointFile, pointLayers.length);
    pointLayers = [...pointLayers, layer];
    showSymbols();
    try { await layerStore.put(layer); } catch { /* Kept for this session only. */ }
    const georeferenced = hasModel && looksLikeSJTSK(worldOrigin.x, worldOrigin.y);
    announce(georeferenced ? summary : `${summary}. Open a model in S-JTSK to see it.`);
    invalidateView();
  } catch (error) {
    announce(`Cannot import layer: ${exceptionMessage(error)}`, true);
  }
}
/** Ringed point (file coordinates): the one shown from File → SHP files or tapped last. */
let selection: MeasurePoint | null = null;
const selectionRing = document.querySelector<HTMLElement>('#selection-ring')!;
function select(point: MeasurePoint | null) { selection = point; invalidateView(); }
function updateSelectionRing() {
  const screen = selection && hasModel ? markerScreenPosition(new THREE.Vector3(selection.east - worldOrigin.x, selection.north - worldOrigin.y, selection.z - worldOrigin.z), camera, canvas.clientWidth, canvas.clientHeight) : undefined;
  selectionRing.hidden = !screen?.onScreen;
  if (screen?.onScreen) selectionRing.style.transform = `translate(${screen.x}px, ${screen.y}px)`;
  // The place being navigated to stays marked, whatever is selected or tapped, until navigation ends.
  const target = navTarget && hasModel ? markerScreenPosition(new THREE.Vector3(navTarget.east - worldOrigin.x, navTarget.north - worldOrigin.y, navTarget.z - worldOrigin.z), camera, canvas.clientWidth, canvas.clientHeight) : undefined;
  navTargetMarker.hidden = !target?.onScreen;
  if (target?.onScreen) navTargetMarker.style.transform = `translate(${target.x}px, ${target.y}px)`;
}
const navTargetMarker = document.querySelector<HTMLElement>('#nav-target')!;
/** Centre a scene point and zoom in to full-size symbols if the view is farther out. */
function focusOn(local: THREE.Vector3) {
  const height = canvas.clientHeight || 1, wanted = FULL_SIZE_METRES_PER_PIXEL * .7;
  const current = metresPerPixel(camera, controls.target, height);
  if (current > wanted) {
    if (camera instanceof THREE.PerspectiveCamera) {
      const distance = wanted * height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2));
      camera.position.sub(controls.target).setLength(distance).add(controls.target);
    } else { camera.zoom *= current / wanted; camera.updateProjectionMatrix(); }
    controls.update();
  }
  animateRotationCentre(camera, controls, local);
}
const searchDialog = document.querySelector<HTMLDialogElement>('#search-dialog')!;
const searchInput = document.querySelector<HTMLInputElement>('#search-input')!;
const searchBody = document.querySelector<HTMLElement>('#search-results')!;
const searchSummary = document.querySelector<HTMLElement>('#search-summary')!;
const KIND_TEXT: Record<SearchResult['kind'], string> = { cave: 'cave', survey: 'survey', station: 'station' };
let searchTimer = 0;
function runSearch() {
  const query = searchInput.value;
  // Stations of the searched number nearest the centre of the view come first.
  const centre: [number, number, number] = [controls.target.x + worldOrigin.x, controls.target.y + worldOrigin.y, controls.target.z + worldOrigin.z];
  const { results, total } = searchModel(query, centreline.stationDetails, 200, centre);
  searchSummary.textContent = !query.trim() ? 'Station numbers list every survey that uses them; add @survey to narrow, e.g. 12@krasna.'
    : !centreline.stationDetails.length ? 'This model has no named stations.'
    : total ? `${total} found${total > results.length ? `, first ${results.length} shown` : ''}` : 'Nothing found';
  searchBody.replaceChildren(...results.map(result => {
    const row = document.createElement('tr'); row.tabIndex = 0;
    const name = document.createElement('td'), title = document.createElement('strong'), kind = document.createElement('span');
    title.textContent = result.title; kind.className = 'kind';
    kind.textContent = result.kind === 'survey' ? `survey · ${result.count} stations`
      : `${KIND_TEXT[result.kind]}${result.distance !== undefined ? ` · ${formatDistance(result.distance)} from the view centre` : ''}`;
    name.append(title, kind);
    const survey = document.createElement('td'); survey.textContent = result.survey;
    const altitude = document.createElement('td'); altitude.textContent = `${Math.round(result.altitude)} m`;
    row.append(name, survey, altitude);
    const go = () => {
      searchDialog.close();
      focusOn(new THREE.Vector3(result.position[0] - worldOrigin.x, result.position[1] - worldOrigin.y, result.position[2] - worldOrigin.z));
      // Ring at the view centre marks the found place.
      setTimeout(() => { pivotMarker.hidden = true; void pivotMarker.offsetWidth; pivotMarker.hidden = false; }, 280);
    };
    row.addEventListener('click', go);
    row.addEventListener('keydown', event => { if (event.key === 'Enter') go(); });
    return row;
  }));
}
searchInput.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = window.setTimeout(runSearch, 150); });
document.querySelector<HTMLButtonElement>('#search-open')!.addEventListener('click', () => {
  runSearch(); searchDialog.showModal(); searchInput.focus(); searchInput.select();
});
// Dock shortcuts for File → Field objects… and File → SHP files….
document.querySelector<HTMLButtonElement>('#objects-browse')!.addEventListener('click', () => document.querySelector<HTMLButtonElement>('#objects-open')!.click());
// The dock's WebTopo button (the SHP layers stay under File → SHP layers…).
document.querySelector<HTMLButtonElement>('#webtopo-dock')!.addEventListener('click', () => {
  if (!infoCard.hidden && infoTitle.textContent === 'WebTopo surveys') { infoCard.hidden = true; return; }
  refreshWebTopo(); showWebTopo(true);
});
document.querySelector<HTMLButtonElement>('#search-close')!.addEventListener('click', () => searchDialog.close());
new LayerBrowser({
  getLayers: () => pointLayers,
  removeLayer: async id => {
    pointLayers = pointLayers.filter(layer => layer.id !== id);
    try { await layerStore.delete(id); } catch { /* Already gone. */ }
    invalidateView();
  },
  heightAt: (east, north) => surfaceScene.heightAt(east, north),
  getOrigin: () => hasModel && looksLikeSJTSK(worldOrigin.x, worldOrigin.y) ? worldOrigin : undefined,
  focus: focusOn,
  setHighlight: highlight => {
    const layer = highlight && pointLayers.find(item => item.id === highlight.layerId), point = layer?.points[highlight!.index];
    if (!point) { select(null); return; }
    showSymbols();
    select({ name: point.label, east: point.east, north: point.north, z: point.z ?? surfaceScene.heightAt(point.east, point.north) ?? worldOrigin.z });
  },
});
/**
 * Indicators, symbols, labels, field objects, SHP points and measuring over the view, for the
 * view's size (CSS px); also for an image export, whose overlays are drawn at its pixel ratio
 * (white background: dark labels).
 */
/**
 * Is terrain between the camera and a place (S-JTSK)? The way there is sampled against the
 * terrain heights (every 5 m or so, at least 64 and at most 400 points), leaving out the last few
 * metres; a place under the terrain (in the cave) or a camera under it is never hidden.
 */
function terrainHides([x, y, z]: [number, number, number]) {
  if (!surfaceGroup.visible) return false;
  const ground = surfaceScene.heightAt(x, y);
  if (ground === undefined || z < ground - 2) return false;
  const eye = camera.position.clone().add(worldOrigin), eyeGround = surfaceScene.heightAt(eye.x, eye.y);
  if (eyeGround !== undefined && eye.z < eyeGround) return false;
  const distance = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
  if (distance < 1) return false;
  const reach = 1 - Math.max(3, distance * .02) / distance, steps = Math.round(Math.min(400, Math.max(64, distance / 5)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps * reach, px = eye.x + (x - eye.x) * t, py = eye.y + (y - eye.y) * t, pz = eye.z + (z - eye.z) * t;
    const height = surfaceScene.heightAt(px, py);
    if (height !== undefined && pz < height - .5) return true;
  }
  return false;
}
/** The terrain between the camera and flowing water hides the water (tested again when the view or the surface changes). */
function waterOcclusion() {
  const p = camera.position, d = camera.getWorldDirection(new THREE.Vector3());
  return { key: `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)},${d.x.toFixed(4)},${d.y.toFixed(4)},${d.z.toFixed(4)},${surfaceGroup.visible},${worldOrigin.x}`, hides: terrainHides };
}
/** Animation labels behind a hill fade out (and in again) over 0.3 s of the animation or of the clock. */
const labelSeen = new Map<string, number>();
let labelSeenAt = 0;
function behindTerrain(labels: PositionLabel[]) {
  const now = filmSeconds ?? performance.now() / 1000, step = Math.max(0, Math.min(.25, now - labelSeenAt));
  labelSeenAt = now;
  let fading = false;
  const shown = labels.map(label => {
    if (!label.hide || label.key === undefined) return label;
    const target = terrainHides(label.position) ? 0 : 1;
    let seen = labelSeen.get(label.key) ?? target;
    seen = seen < target ? Math.min(target, seen + step / .3) : Math.max(target, seen - step / .3);
    labelSeen.set(label.key, seen);
    if (seen !== target) fading = true;
    return { ...label, alpha: (label.alpha ?? 1) * seen, appear: label.alpha ?? 1 };
  }).filter(label => (label.alpha ?? 1) > 0);
  if (fading && filmSeconds === undefined) requestAnimationFrame(() => invalidateView());
  return shown;
}
/*
 * The view's background: a grey from black (as at start) to white, kept in this browser. On a
 * light one (over 55 %) labels, station dots and an uncoloured centreline turn dark.
 */
const BACKGROUND_KEY = 'loch.js.background';
const backgroundShade = document.querySelector<HTMLInputElement>('#background-shade')!;
const backgroundValue = document.querySelector<HTMLOutputElement>('#background-shade-value')!;
let viewLight = false;
function applyBackground() {
  const shade = Math.max(0, Math.min(100, Number(backgroundShade.value) || 0)), level = Math.round(shade * 2.55);
  (scene.background as THREE.Color).setRGB(level / 255, level / 255, level / 255, THREE.SRGBColorSpace);
  viewLight = shade > 55;
  document.documentElement.style.setProperty('--view-background', `rgb(${level},${level},${level})`);
  document.body.classList.toggle('light-view', viewLight);
  backgroundValue.value = shade === 0 ? 'Black' : shade === 100 ? 'White' : `${shade}%`;
  invalidateView();
}
try { const kept = localStorage.getItem(BACKGROUND_KEY); if (kept !== null && Number.isFinite(Number(kept))) backgroundShade.value = kept; } catch { /* Black. */ }
backgroundShade.addEventListener('input', () => { applyBackground(); try { localStorage.setItem(BACKGROUND_KEY, backgroundShade.value); } catch { /* For this session. */ } });
applyBackground();
function drawOverlays(pixelRatio?: number, white = false) {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  // A white export or a light view background: dark station dots, uncoloured centreline and labels.
  white ||= viewLight;
  setAnnotationContrast(lines, white, centreline.options.color === 'default');
  // Symbol size: zoom relative to the model (whole model → 25 %, 100 m scale → 100 %),
  // then nearer than the rotation centre larger, farther smaller.
  if (height > 0 && !activeBox.isEmpty()) {
    const perDepth = camera instanceof THREE.PerspectiveCamera ? 2 * Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2) / height : undefined;
    setSymbolView(activeBox.getSize(new THREE.Vector3()).length() / height, metresPerPixel(camera, controls.target, height), perDepth);
  }
  indicators.update(height);
  // Overlapping small symbols hide behind earlier ones: entrances first, then field objects, then SHP points.
  resetSymbolSpace();
  // Animation cameras (editing) and labels (the selected view's, or as the animation plays or is filmed).
  const extra = [...webtopoOverlay.labels(), ...(presentationGuides.group.visible ? presentationGuides.labels : []), ...behindTerrain(presentation.labelsAt(filmSeconds))];
  centreline.updateLabels(camera, width, height, pixelRatio, white, extra, worldOrigin);
  fieldObjects.updateMarkers(camera, width, height);
  updateLayers();
  lidarCandidates.draw(candidateCanvas, camera, width, height);
  measureCanvas.hidden = !measuring || (!measured.length && !surfaceLink);
  if (!measureCanvas.hidden) drawMeasure(measureCanvas, measured, surfaceLink, camera, width, height, worldOrigin);
}
function updateLayers() {
  const georeferenced = hasModel && looksLikeSJTSK(worldOrigin.x, worldOrigin.y);
  const symbols = symbolOptions();
  layerCanvas.hidden = !georeferenced || !layersVisible.checked || !symbols.visible || !pointLayers.length;
  if (!layerCanvas.hidden) drawLayers(layerCanvas, pointLayers, camera, canvas.clientWidth, canvas.clientHeight, worldOrigin, (east, north) => surfaceScene.heightAt(east, north), symbols.label);
}
document.querySelector<HTMLInputElement>('#walls')!.addEventListener('change', e => { walls.visible = (e.target as HTMLInputElement).checked; invalidateView(); });
document.querySelector<HTMLInputElement>('#lines')!.addEventListener('change', e => { lines.visible = (e.target as HTMLInputElement).checked; invalidateView(); });
document.querySelector<HTMLInputElement>('#bounding-box')!.addEventListener('change', flashBoundingBox);
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => { e.preventDefault(); openFiles(Array.from(e.dataTransfer?.files ?? [])); });
/*
 * Animations (Loch-compatible .lxa): views marked in the editor, played back here and exported
 * as MP4; and the view saved as a PNG or JPG at any size (both from Stacho Mudrák's loch.js).
 */
let exportRendering = false, mapsRefreshed = 0;
/** Seconds into the animation of the film frame being drawn. */
let filmSeconds: number | undefined, labelShown = '';
/** While a label's place is being picked: called with it (S-JTSK), or undefined when cancelled. */
let labelPick: ((point?: [number, number, number]) => void) | undefined, labelPickDown: { x: number; y: number } | undefined;
function endLabelPick(point?: [number, number, number]) { const done = labelPick; labelPick = undefined; pivotHint.hidden = true; done?.(point); }
canvas.addEventListener('pointerdown', event => { if (labelPick || pathPick) labelPickDown = { x: event.clientX, y: event.clientY }; }, { capture: true });
canvas.addEventListener('click', event => {
  if (!labelPick && !pathPick) return;
  event.stopImmediatePropagation();
  // A drag turns the view; only a click picks.
  if (labelPickDown && Math.hypot(event.clientX - labelPickDown.x, event.clientY - labelPickDown.y) > 6) return;
  const hit = symbolAt(event.clientX, event.clientY, true);
  let point: [number, number, number] | undefined = hit ? [hit.position.east, hit.position.north, hit.position.z] : undefined;
  if (!point) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    const local = pickModelPoint(camera, [walls, surfaceGroup, lines], ndc, rect.height, controls.target);
    if (local) point = [local.x + worldOrigin.x, local.y + worldOrigin.y, local.z + worldOrigin.z];
  }
  if (pathPick) {
    if (performance.now() - pathDragEnded < 350) return;
    if (point) addPathPoint(point);
    else pivotHint.textContent = `Nothing there. ${pathHint(pathPick.kind)}`;
    return;
  }
  if (point) endLabelPick(point);
  else pivotHint.textContent = 'Nothing there. Click a wall, the surface, a centreline shot or a symbol · Esc cancels';
}, { capture: true });
document.addEventListener('keydown', event => { if (labelPick && event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); endLabelPick(); } }, { capture: true });

/**
 * Drawing the area of rain or the line of flowing water: clicks add points (a wall, the surface,
 * a centreline shot or a symbol), shown as they come; points can be dragged, and the line of
 * flowing water is a Bézier curve whose handles ("wings") can be dragged too, as in PreTherion.
 * Done or Enter finishes, Esc cancels.
 */
let pathPick: {
  kind: 'rain' | 'flow'; points: Vec3[]; handles: Handles; manual: boolean[]; ground: 'surface' | 'under' | undefined;
  /** Heights straight from point to point (undefined) or a Bézier curve in 3D; the point being worked on; dragging moves up and down. */
  heights: 'curve' | undefined; selected: number | undefined; vertical: boolean;
  resolve(result?: { points: Vec3[]; handles?: Handles; ground?: 'surface' | 'under' }): void;
} | undefined;
const pathBar = document.querySelector<HTMLElement>('#path-bar')!;
pathBar.addEventListener('click', event => flashButton(event.target as Element));
const pathPreview = new THREE.Group(); pathPreview.renderOrder = 20; scene.add(pathPreview);
const pathHint = (kind: 'rain' | 'flow') => kind === 'rain'
  ? 'Click the corners of the rain area; drag a corner to move it · Done or Enter finishes · Esc cancels'
  : 'Click along the water from its source downstream; drag the points and their handles to shape the curve · Done or Enter finishes · Esc cancels';
const pathMinimum = (kind: 'rain' | 'flow') => kind === 'rain' ? 3 : 2;
/** Round dots for the points (the wings stay square). */
const roundDot = (() => {
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  const context = dot.getContext('2d')!;
  context.beginPath(); context.arc(16, 16, 13, 0, Math.PI * 2); context.fillStyle = '#fff'; context.fill();
  context.lineWidth = 3; context.strokeStyle = '#13212c'; context.stroke();
  return new THREE.CanvasTexture(dot);
})();
/** The handles of the curve being drawn: those set by hand kept, the others smooth. */
function settlePathHandles() { if (pathPick) pathPick.handles = curveHandles(pathPick.points, pathPick.handles, pathPick.manual); }
const localOf = ([x, y, z]: Vec3) => new THREE.Vector3(x - worldOrigin.x, y - worldOrigin.y, z - worldOrigin.z);
function updatePathPreview() {
  for (const child of [...pathPreview.children]) { pathPreview.remove(child); const object = child as THREE.Line; object.geometry.dispose(); (object.material as THREE.Material).dispose(); }
  if (pathPick?.points.length) {
    const flow = pathPick.kind === 'flow', colour = flow ? '#3aa0ff' : '#8ed9ff';
    const material = (color: string) => new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true });
    let line: THREE.Line;
    if (flow) {
      line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(flowPath(pathPick, terrainHeight, .5).map(localOf)), material(colour));
      // The handles: a thin line through each point to its two wings.
      const wings: THREE.Vector3[] = [], tips: THREE.Vector3[] = [];
      pathPick.points.forEach((point, i) => {
        for (const offset of pathPick!.handles[i]) {
          if (Math.hypot(...offset) < 1e-6) continue;
          const tip = localOf([point[0] + offset[0], point[1] + offset[1], point[2] + offset[2]]);
          wings.push(localOf(point), tip); tips.push(tip);
        }
      });
      const wingLines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wings), new THREE.LineBasicMaterial({ color: '#8ed9ff', depthTest: false, transparent: true, opacity: .7 }));
      const wingTips = new THREE.Points(new THREE.BufferGeometry().setFromPoints(tips), new THREE.PointsMaterial({ color: '#8ed9ff', size: 7, sizeAttenuation: false, depthTest: false, transparent: true }));
      for (const object of [wingLines, wingTips]) { object.renderOrder = 20; object.frustumCulled = false; pathPreview.add(object); }
    } else {
      const geometry = new THREE.BufferGeometry().setFromPoints(pathPick.points.map(localOf));
      line = pathPick.points.length > 2 ? new THREE.LineLoop(geometry, material(colour)) : new THREE.Line(geometry, material(colour));
    }
    const dots = new THREE.Points(new THREE.BufferGeometry().setFromPoints(pathPick.points.map(localOf)), new THREE.PointsMaterial({ map: roundDot, size: 12, sizeAttenuation: false, depthTest: false, transparent: true, alphaTest: .2 }));
    line.renderOrder = dots.renderOrder = 20; line.frustumCulled = dots.frustumCulled = false;
    pathPreview.add(line, dots);
    // The point being worked on, in gold.
    const selected = pathPick.selected !== undefined ? pathPick.points[pathPick.selected] : undefined;
    if (selected) {
      const mark = new THREE.Points(new THREE.BufferGeometry().setFromPoints([localOf(selected)]), new THREE.PointsMaterial({ color: '#f2c94c', map: roundDot, size: 15, sizeAttenuation: false, depthTest: false, transparent: true, alphaTest: .2 }));
      mark.renderOrder = 21; mark.frustumCulled = false; pathPreview.add(mark);
    }
  }
  if (pathPick) {
    const count = pathPick.points.length, needed = pathMinimum(pathPick.kind);
    document.querySelector('#path-count')!.textContent = `${count} point${count === 1 ? '' : 's'}${count < needed ? ` · at least ${needed}` : ''}`;
    document.querySelector<HTMLButtonElement>('#path-done')!.disabled = count < needed;
    document.querySelector<HTMLButtonElement>('#path-undo')!.disabled = !count;
    const smooth = document.querySelector<HTMLButtonElement>('#path-smooth')!;
    smooth.hidden = pathPick.kind !== 'flow'; smooth.disabled = !pathPick.manual.some(Boolean);
    // Heights of a flow under the surface: dragging up and down, the chosen point's Z, and all downhill.
    const heights = pathPick.kind === 'flow' && pathPick.ground !== 'surface';
    const vertical = document.querySelector<HTMLButtonElement>('#path-vertical')!, zField = document.querySelector<HTMLElement>('#path-z-field')!, zInput = document.querySelector<HTMLInputElement>('#path-z')!;
    vertical.hidden = !heights; vertical.setAttribute('aria-pressed', String(pathPick.vertical)); vertical.classList.toggle('on', pathPick.vertical);
    document.querySelector<HTMLButtonElement>('#path-downhill')!.hidden = !heights;
    document.querySelector<HTMLButtonElement>('#path-downhill')!.disabled = pathPick.points.every((point, i) => !i || point[2] <= pathPick!.points[i - 1][2] + 1e-6);
    const chosen = pathPick.selected !== undefined ? pathPick.points[pathPick.selected] : undefined;
    zField.hidden = !heights || !chosen;
    if (chosen && document.activeElement !== zInput) zInput.value = chosen[2].toFixed(2);
    if (chosen) zField.querySelector('span')!.textContent = `Point ${pathPick.selected! + 1} · Z`;
    pivotHint.textContent = pathHint(pathPick.kind); pivotHint.hidden = false;
  }
  invalidateView();
}
function addPathPoint(point: Vec3) {
  if (!pathPick) return;
  pathPick.points.push(point); pathPick.manual.push(false); pathPick.handles.push([[0, 0, 0], [0, 0, 0]]);
  pathPick.selected = pathPick.points.length - 1;
  settlePathHandles(); updatePathPreview();
}
function endPathPick(finish: boolean) {
  const done = pathPick; pathPick = undefined; pathDrag = undefined;
  pathBar.hidden = true; pivotHint.hidden = true; updatePathPreview();
  if (!done || !finish || done.points.length < pathMinimum(done.kind)) { done?.resolve(); return; }
  if (done.kind === 'rain') { done.resolve({ points: done.points }); return; }
  // A new flow runs on the surface when all its points lie on the terrain.
  const ground = done.ground ?? (done.points.every(([x, y, z]) => { const height = terrainHeight(x, y); return height !== undefined && Math.abs(height - z) < 3; }) ? 'surface' : 'under');
  done.resolve({ points: done.points, handles: curveHandles(done.points, done.handles, done.manual), ground });
}
document.querySelector('#path-undo')!.addEventListener('click', () => {
  if (!pathPick) return;
  pathPick.points.pop(); pathPick.manual.pop(); pathPick.handles.pop();
  if (pathPick.selected !== undefined && pathPick.selected >= pathPick.points.length) pathPick.selected = pathPick.points.length ? pathPick.points.length - 1 : undefined;
  settlePathHandles(); updatePathPreview();
});
document.querySelector('#path-vertical')!.addEventListener('click', () => { if (pathPick) { pathPick.vertical = !pathPick.vertical; updatePathPreview(); } });
document.querySelector('#path-downhill')!.addEventListener('click', () => { if (pathPick) { pathPick.points = downhill(pathPick.points); settlePathHandles(); updatePathPreview(); } });
document.querySelector('#path-z')!.addEventListener('change', event => {
  const value = (event.target as HTMLInputElement).valueAsNumber;
  if (!pathPick || pathPick.selected === undefined || !Number.isFinite(value)) return;
  pathPick.points[pathPick.selected][2] = value; settlePathHandles(); updatePathPreview();
});
document.querySelector('#path-smooth')!.addEventListener('click', () => { if (!pathPick) return; pathPick.manual = pathPick.manual.map(() => false); settlePathHandles(); updatePathPreview(); });
document.querySelector('#path-done')!.addEventListener('click', () => endPathPick(true));
document.querySelector('#path-cancel')!.addEventListener('click', () => endPathPick(false));
document.addEventListener('keydown', event => {
  if (!pathPick || (event.target as Element | null)?.closest?.('input, textarea, select')) return;
  if (event.key === 'Escape') endPathPick(false);
  else if (event.key === 'Enter') { if (pathPick.points.length >= pathMinimum(pathPick.kind)) endPathPick(true); }
  else if (event.key === 'Backspace') document.querySelector<HTMLButtonElement>('#path-undo')!.click();
  else return;
  event.preventDefault(); event.stopImmediatePropagation();
}, { capture: true });
// A double click finishes (its second click added the same point again); it never turns the view meanwhile.
canvas.addEventListener('dblclick', event => {
  if (!pathPick && !labelPick) return;
  event.preventDefault(); event.stopImmediatePropagation();
  if (!pathPick) return;
  const points = pathPick.points, last = points[points.length - 1], before = points[points.length - 2];
  if (last && before && Math.hypot(last[0] - before[0], last[1] - before[1], last[2] - before[2]) < .01) document.querySelector<HTMLButtonElement>('#path-undo')!.click();
  if (points.length >= pathMinimum(pathPick.kind)) endPathPick(true); else updatePathPreview();
}, { capture: true });

// Dragging a point or a handle: the nearest within reach of the pointer, moved on the model (on the
// terrain for rain and flows on the surface) or in a level plane through it (upright when the view
// looks along the ground).
let pathDrag: { pointer: number; index: number; part: 'point' | 0 | 1; controls: boolean } | undefined, pathDragEnded = 0;
function pathScreen(point: Vec3) {
  const rect = canvas.getBoundingClientRect(), projected = localOf(point).project(camera);
  return projected.z > 1 ? undefined : { x: rect.left + (projected.x + 1) / 2 * rect.width, y: rect.top + (1 - projected.y) / 2 * rect.height };
}
function pathTarget(clientX: number, clientY: number) {
  if (!pathPick) return undefined;
  const reach = matchMedia('(pointer: coarse)').matches ? 22 : 12;
  let best: { index: number; part: 'point' | 0 | 1; distance: number } | undefined;
  const consider = (point: Vec3, index: number, part: 'point' | 0 | 1) => {
    const screen = pathScreen(point); if (!screen) return;
    const distance = Math.hypot(screen.x - clientX, screen.y - clientY);
    if (distance <= reach && (!best || distance < best.distance - (part === 'point' ? 2 : 0))) best = { index, part, distance };
  };
  pathPick.points.forEach((point, index) => {
    consider(point, index, 'point');
    if (pathPick!.kind === 'flow') pathPick!.handles[index].forEach((offset, side) => { if (Math.hypot(...offset) > 1e-6) consider([point[0] + offset[0], point[1] + offset[1], point[2] + offset[2]], index, side as 0 | 1); });
  });
  return best;
}
function pathPlanePoint(clientX: number, clientY: number, through: Vec3, upright = false): Vec3 | undefined {
  const rect = canvas.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), camera);
  const anchor = localOf(through), direction = ray.ray.direction;
  // Up and down: an upright plane facing the view (from straight above, across the view's own up).
  const across = new THREE.Vector3(direction.x, direction.y, 0);
  if (across.lengthSq() < 1e-6) across.set(0, 1, 0).applyQuaternion(camera.quaternion).setZ(0);
  const normal = !upright && Math.abs(direction.z) > .35 ? new THREE.Vector3(0, 0, 1) : across.normalize();
  const hit = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, anchor), new THREE.Vector3());
  return hit ? [hit.x + worldOrigin.x, hit.y + worldOrigin.y, hit.z + worldOrigin.z] : undefined;
}
function modelPointAt(clientX: number, clientY: number): Vec3 | undefined {
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  const local = pickModelPoint(camera, [walls, surfaceGroup, lines], ndc, rect.height, controls.target);
  return local ? [local.x + worldOrigin.x, local.y + worldOrigin.y, local.z + worldOrigin.z] : undefined;
}
canvas.addEventListener('pointerdown', event => {
  if (!pathPick || event.button > 0) return;
  const target = pathTarget(event.clientX, event.clientY);
  if (!target) return;
  event.preventDefault(); event.stopImmediatePropagation();
  canvas.setPointerCapture(event.pointerId);
  pathDrag = { pointer: event.pointerId, index: target.index, part: target.part, controls: controls.enabled };
  pathPick.selected = target.index; updatePathPreview();
  controls.enabled = false;
}, { capture: true });
canvas.addEventListener('pointermove', event => {
  if (!pathPick || !pathDrag || event.pointerId !== pathDrag.pointer) return;
  event.preventDefault(); event.stopImmediatePropagation();
  const { index, part } = pathDrag, point = pathPick.points[index];
  const upright = pathPick.vertical && pathPick.kind === 'flow' && pathPick.ground !== 'surface';
  if (part === 'point' && upright) {
    // Up and down only.
    const moved = pathPlanePoint(event.clientX, event.clientY, point, true);
    if (!moved) return;
    pathPick.points[index] = [point[0], point[1], moved[2]];
  } else if (part === 'point') {
    // On the model where the pointer is (the terrain for a flow on the surface); a flow under the surface moves in a plane through its point.
    const onGround = pathPick.kind === 'rain' || pathPick.ground !== 'under';
    let moved = onGround ? modelPointAt(event.clientX, event.clientY) : undefined;
    moved ??= pathPlanePoint(event.clientX, event.clientY, point);
    if (!moved) return;
    if (onGround) { const height = terrainHeight(moved[0], moved[1]); if (height !== undefined && pathPick.ground === 'surface') moved[2] = height; }
    pathPick.points[index] = moved;
  } else {
    const tip = pathPlanePoint(event.clientX, event.clientY, point, upright && pathPick.heights === 'curve');
    if (!tip) return;
    pathPick.manual[index] = true;
    const current = pathPick.handles[index][part];
    // A handle lifts the curve only for a Bézier curve in 3D; up and down it keeps its place in plan.
    const offset: Vec3 = upright && pathPick.heights === 'curve' ? [current[0], current[1], tip[2] - point[2]]
      : [tip[0] - point[0], tip[1] - point[1], pathPick.heights === 'curve' ? tip[2] - point[2] : 0];
    pathPick.handles[index] = mirrorHandle(pathPick.handles[index], part, offset);
  }
  settlePathHandles(); updatePathPreview();
}, { capture: true });
const endPathDrag = (event: PointerEvent) => {
  if (!pathDrag || event.pointerId !== pathDrag.pointer) return;
  event.stopImmediatePropagation();
  controls.enabled = pathDrag.controls; pathDrag = undefined; pathDragEnded = performance.now();
};
canvas.addEventListener('pointerup', endPathDrag, { capture: true });
canvas.addEventListener('pointercancel', endPathDrag, { capture: true });
// One speed for the autorotation (15 s a turn at 1×) and for animations played or exported.
const SPEED_KEY = 'loch.js.speed';
const speedControls = Array.from(document.querySelectorAll<HTMLInputElement>('#animation-speed, #presentation-speed'));
let speed = 1;
try { const kept = speedValue(localStorage.getItem(SPEED_KEY) ?? ''); if (kept !== undefined) speed = kept; } catch { /* 1×. */ }
function setSpeed(value: number) {
  speed = speedValue(String(value)) ?? 1;
  for (const control of speedControls) control.value = speedText(speed);
  autorotate.period = AUTOROTATE_PERIOD_SECONDS / speed;
  try { localStorage.setItem(SPEED_KEY, String(speed)); } catch { /* For this session. */ }
}
setSpeed(speed);
const presentation = initializePresentation({
  speed: () => speed,
  modelName: () => plainFileName(plainTitle() || modelKey.split('|')[0] || ''),
  pick: () => new Promise(resolve => {
    labelPick?.(); labelPick = resolve;
    pivotHint.textContent = 'Click the place for the label: a wall, the surface, a centreline shot or a symbol · Esc cancels'; pivotHint.hidden = false;
  }),
  redraw: () => redrawView(),
  layerName: id => UNDERLAY_SERVICES.find(service => service.id === id)?.title ?? id,
  layers: () => UNDERLAY_SERVICES.map(service => [service.id, service.title] as [string, string]),
  pickPath: (kind, start) => new Promise(resolve => {
    labelPick?.(); labelPick = undefined;
    if (pathPick) endPathPick(false);
    const points = start ? start.points.map(point => [...point] as Vec3) : [];
    const handles = kind === 'flow' && start?.handles?.length === points.length ? start.handles.map(pair => [[...pair[0]], [...pair[1]]] as [Vec3, Vec3]) : curveHandles(points);
    // Handles from a file count as set by hand (they are kept as they are while points move).
    pathPick = { kind, points, handles, manual: points.map(() => Boolean(start?.handles)), ground: kind === 'flow' && start ? start.ground ?? 'under' : undefined,
      heights: start?.heights, selected: undefined, vertical: false, resolve };
    pathBar.hidden = false; updatePathPreview();
  }),
  capture: () => capturePresentationCamera(camera, controls.target, worldOrigin), walker: () => walker.enabled,
  canPlay: () => !activeBox.isEmpty() && !largeWorker && !loadingLargeWalls && !preparationPending && !exportRendering,
  apply(pose: PresentationPose) {
    camera = presentationCamera(pose, worldOrigin, canvas.clientWidth / canvas.clientHeight, camera);
    controls.object = camera; controls.target.set(...pose.center).sub(worldOrigin);
    if (walker.enabled !== pose.walker) setWalker(pose.walker);
    perspective.checked = camera instanceof THREE.PerspectiveCamera; syncProjection();
    if (!presentation.player.playing) {
      controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI; controls.update(); setTiltLocked(controls, lockTilt.checked);
    }
    invalidateView();
  },
  playing(active) {
    if (active) {
      const checkbox = document.querySelector<HTMLInputElement>('#autorotate')!;
      if (checkbox.checked) { checkbox.checked = false; checkbox.dispatchEvent(new Event('change')); }
      controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI;
      // The map for the whole animation at once (loading while it plays), so it does not change on the way.
      const timeline = presentation.timeline(), aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      if (timeline.views.length && [...mapLayers.values()].some(state => state.on && state.shown)) {
        const count = Math.max(1, Math.ceil(timeline.duration * 4));
        planMaps(sampledCameras(count, index => presentationCamera(timeline.sample(index / 4), worldOrigin, aspect, camera)), canvas.clientHeight, Math.min(globalThis.devicePixelRatio || 1, 2));
      }
    } else { endSceneFades(); endMapPlans(); controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI; controls.update(); setTiltLocked(controls, lockTilt.checked); }
    autorotate.resetTime();
  },
  error(error, file) { menus.expand(); showLoadError(status, error, { phase: 'Reading animation', ...(file ? { file } : { source: 'Animation' }) }); },
});
// Any drag, wheel, menu change or view button stops a playing animation.
controls.addEventListener('start', () => presentation.player.stop());
canvas.addEventListener('wheel', () => presentation.player.stop(), { passive: true });
document.querySelector('#menus')!.addEventListener('change', event => {
  if (event.isTrusted && (event.target as HTMLElement).id !== 'play-presentation') presentation.player.stop();
});
document.querySelector('#menus')!.addEventListener('click', event => {
  if ((event.target as HTMLElement).closest('[data-view]')) presentation.player.stop();
});
// Typed (a comma or a point) and applied on Enter or leaving the field; ↑ ↓ step by a tenth (0.05 below 0.1). Anything else puts the speed back.
for (const control of speedControls) {
  const apply = (value: number | undefined) => { if (value !== undefined && value !== speed) { setSpeed(value); presentation.rebuild(); } else control.value = speedText(speed); };
  control.addEventListener('change', () => apply(speedValue(control.value)));
  control.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); apply(speedValue(control.value)); control.select(); }
    else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); apply(speedStep(speed, event.key === 'ArrowUp')); control.select(); }
  });
  control.addEventListener('focus', () => control.select());
}
async function openAnimation(file: File) {
  try {
    const xml = await readPresentationXml(file);
    if (xml === undefined) throw new Error('This is not a Loch animation (LochPresentation XML).');
    await presentation.loadFile(file, xml);
  } catch (error) { menus.expand(); showLoadError(status, error, { phase: 'Reading animation', file }); }
}
/*
 * Settings an animation view keeps besides Loch's (with Scene changes): field objects, SHP layers,
 * the surface's nearest layer only and opaque underside, and the map layers with their opacity. Map layers coming on fade in over the second half of the
 * way to the view, those going off fade out over the first half, and one staying on changes its
 * opacity all the way.
 */
for (const [key, id] of [['objects', '#objects-visible'], ['shp', '#layers-visible'], ['candidates', '#candidates-visible'], ['surface-nearest', '#surface-nearest'], ['surface-opaque-underside', '#surface-opaque-underside']] as const) registerSceneControl({
  key, capture: () => String(document.querySelector<HTMLInputElement>(id)!.checked),
  apply(value) {
    const box = document.querySelector<HTMLInputElement>(id)!, on = value === 'true';
    if (box.checked !== on) { box.checked = on; box.dispatchEvent(new Event('change', { bubbles: true })); }
  },
});
const mapsOf = (value: string) => new Map(value.split(',').filter(Boolean).map(item => { const [id, opacity] = item.split(':'); return [id, Math.max(0, Math.min(1, Number(opacity) || 0))] as [string, number]; }));
function showMapLayer(id: string, opacity: number) {
  const state = mapLayers.get(id);
  if (!state) return;
  if (opacity > 0 && !state.on) setMapLayer(id, true, true);
  if (state.on) surfaceScene.setLayerOpacity(id, opacity);
}
registerSceneControl({
  key: 'surface-brightness',
  capture: () => document.querySelector<HTMLInputElement>('#surface-brightness')!.value,
  apply(value) {
    const input = document.querySelector<HTMLInputElement>('#surface-brightness')!;
    if (input.value !== value) { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); }
  },
  blend(from, to, t) { surfaceScene.setImageBrightness(Number(from) + (Number(to) - Number(from)) * t); },
});
registerSceneControl({
  key: 'maps',
  capture: () => [...mapLayers].filter(([, state]) => state.on).map(([id, state]) => `${id}:${state.opacity}`).join(','),
  apply(value) {
    const wanted = mapsOf(value);
    for (const [id, state] of mapLayers) {
      const opacity = wanted.get(id);
      if (opacity === undefined) { if (state.on) setMapLayer(id, false, true); continue; }
      state.opacity = opacity;
      const input = layerList.querySelector<HTMLInputElement>(`.map-layer[data-layer="${id}"] input[type=range]`);
      if (input) { input.value = String(Math.round(opacity * 100)); input.nextElementSibling!.textContent = `${Math.round(opacity * 100)}%`; }
      if (!state.on) setMapLayer(id, true, true); else surfaceScene.setLayerOpacity(id, opacity);
    }
  },
  blend(from, to, t) {
    const first = mapsOf(from), next = mapsOf(to);
    for (const id of new Set([...first.keys(), ...next.keys()])) {
      const a = first.get(id), b = next.get(id);
      if (a !== undefined && b !== undefined) showMapLayer(id, a + (b - a) * t);
      else if (a !== undefined) showMapLayer(id, a * Math.max(0, 1 - 2 * t));
      else if (b !== undefined && t >= .5) showMapLayer(id, b * (2 * t - 1));
    }
  },
});
/*
 * Switches that differ between two views fade while the camera travels from one to the other, as
 * the surface does: walls, the centreline and its parts, station dots and symbols, station labels,
 * indicators, field objects, SHP points and LiDAR candidates; they switch when it arrives.
 */
const checkedBox = (id: string) => document.querySelector<HTMLInputElement>(id)!.checked;
registerSceneFade({ key: 'scene-vis-walls', fade(amount) { walls.visible = amount === undefined ? checkedBox('#walls') : amount > 0; fadeObject(walls, amount); invalidateView(); } });
registerSceneFade({ key: 'scene-vis-centerline', fade(amount) { lines.visible = amount === undefined ? checkedBox('#lines') : amount > 0; centreline.fade('group', amount); } });
for (const [key, part] of [['scene-vis-centerline-cave', 'underground'], ['scene-vis-centerline-surface', 'surface'], ['scene-vis-centerline-splay', 'splay'],
  ['scene-vis-centerline-duplicate', 'duplicate'], ['scene-vis-centerline-station', 'stations'], ['scene-vis-centerline-entrance', 'entrance'], ['scene-vis-centerline-fix', 'fixed']] as const)
  registerSceneFade({ key, fade: amount => centreline.fade(part, amount) });
registerSceneFade({ key: 'scene-vis-labels', fade: (amount, on) => centreline.fade('labels', amount, (labelModeOf(on) ?? 'none') as StationLabel) });
/** Indicators fading between views (their panel in a film too). */
let indicatorFade: number | undefined;
/** An overlay switched on for its fade in, see-through as far as it has faded (the switch itself changes on arrival). */
function overlayFade(key: string, box: string, elements: () => (HTMLElement | null)[], after?: (amount: number | undefined) => void) {
  registerSceneFade({ key, fade(amount) {
    const input = document.querySelector<HTMLInputElement>(box)!;
    if (amount !== undefined && !input.checked) { input.checked = true; input.dispatchEvent(new Event('change', { bubbles: true })); }
    for (const element of elements()) if (element) element.style.opacity = amount === undefined ? '' : String(amount);
    after?.(amount); invalidateView();
  } });
}
overlayFade('scene-vis-indicators', '#indicators', () => ['#model-indicators', '#scale-indicator', '#vertical-scale'].map(id => document.querySelector<HTMLElement>(id)), amount => { indicatorFade = amount; });
overlayFade('scene-lochjs-objects', '#objects-visible', () => [document.querySelector<HTMLElement>('#object-markers')]);
overlayFade('scene-lochjs-shp', '#layers-visible', () => [layerCanvas]);
overlayFade('scene-lochjs-candidates', '#candidates-visible', () => [candidateCanvas]);
const loadsForView = (id: string) => { const service = UNDERLAY_SERVICES.find(item => item.id === id); return service?.kind === 'xyz' && Boolean(service.onDemand); };
/** Map layers that load for the view: all ready and nothing loading (or the time is up). */
async function mapsSettled(signal: AbortSignal, timeout = 20000) {
  const until = performance.now() + timeout;
  const busy = () => viewLoading > 0 || [...mapLayers].some(([id, state]) => state.on && !state.shown && loadsForView(id));
  while (busy() && performance.now() < until) { signal.throwIfAborted(); await new Promise(resolve => setTimeout(resolve, 100)); }
}
/**
 * A film or playback: every on-demand map layer gets at once the pieces and zooms all its cameras
 * need and keeps them, so the map does not change while the camera travels (sharper tiles arriving
 * mid-shot). A layer switched on by a view's scene gets its plan when it comes on.
 */
let planCameras: THREE.Camera[] | undefined, planHeight = 0, planDensity = 1, planFilm = false;
function planMaps(cameras: THREE.Camera[], height: number, density: number, film = false) {
  planCameras = cameras; planHeight = height; planDensity = density; planFilm = film;
  for (const [id, state] of mapLayers) if (state.on && state.shown) { state.plan = planOnDemand(id, cameras, height, density, film); refreshOnDemand(id); }
}
/** Planned pieces of the layers on: how many there are and how many show at their planned zoom. */
function planProgress() {
  let total = 0, done = 0;
  for (const [, state] of mapLayers) {
    if (!state.on || !state.plan || !state.shown) continue;
    for (const piece of state.plan) {
      total++;
      const shown = state.shown.get(piece.key);
      // Done: loaded at its zoom (tiles a server never gives after six tries are left as they are).
      const loading = shown?.loading && !shown.loading.signal.aborted;
      if (shown && shown.zoom === piece.zoom && !loading && (shown.canvas && !shown.missing || (shown.retries ?? 0) >= 6)) done++;
    }
  }
  return { total, done };
}
/**
 * A film waits until its whole map has loaded at the planned zooms (asking again at once for
 * pieces that failed or lack tiles), telling how far it is; Cancel stops it, and after 20 minutes
 * the film goes on with what there is.
 */
async function filmMapsReady(signal: AbortSignal, report: (done: number, total: number) => void) {
  const until = performance.now() + 20 * 60000;
  let asked = performance.now();
  for (;;) {
    signal.throwIfAborted();
    const { total, done } = planProgress();
    report(done, total);
    if (done >= total && viewLoading === 0) return;
    if (performance.now() > until) return;
    if (viewLoading === 0 && performance.now() - asked > 1500) {
      asked = performance.now();
      for (const [id, state] of mapLayers) if (state.on && state.plan && state.shown) refreshOnDemand(id);
    }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
}
/** Layers on now without a plan (switched on by a view's scene) get one; true when any did. */
function planNewMaps() {
  if (!planCameras) return false;
  let planned = false;
  for (const [id, state] of mapLayers) if (state.on && state.shown && !state.plan) { state.plan = planOnDemand(id, planCameras, planHeight, planDensity, planFilm); refreshOnDemand(id); planned = true; }
  return planned;
}
function endMapPlans() {
  planCameras = undefined;
  for (const [id, state] of mapLayers) if (state.plan) { state.plan = undefined; if (state.on && state.shown) refreshOnDemand(id); }
}
/** Up to `most` cameras of an animation, evenly over its frames. */
function sampledCameras(count: number, camera: (index: number) => THREE.Camera, most = 300) {
  const step = Math.max(1, Math.ceil(count / most)), cameras: THREE.Camera[] = [];
  for (let index = 0; index < count; index += step) cameras.push(camera(index));
  if ((count - 1) % step) cameras.push(camera(count - 1));
  return cameras;
}
/**
 * The near plane as far out as nothing can be nearer: half the way to the model's box (which takes in
 * the terrain), or a tenth of the height above the terrain when the camera is over it within the box.
 * The depth buffer then has its precision where the model is, so cave walls where they meet the
 * surface do not flicker between the two from frame to frame (a near plane at a ten-thousandth of
 * the model left a few kilometres away only about half a metre to tell them apart).
 */
const nearSphere = new THREE.Sphere();
function fitNearPlane(view: THREE.Camera) {
  if (!(view instanceof THREE.PerspectiveCamera) || activeBox.isEmpty()) return;
  const least = Math.max(activeBox.getBoundingSphere(nearSphere).radius / 10000, .001);
  let nearest = activeBox.distanceToPoint(view.position) * .5;
  if (!nearest) {
    const ground = terrainHeight(view.position.x + worldOrigin.x, view.position.y + worldOrigin.y), height = view.position.z + worldOrigin.z;
    if (ground !== undefined && height > ground) nearest = (height - ground) * .1;
  }
  const near = Math.max(least, Math.min(nearest, view.far / 1000));
  if (Math.abs(near - view.near) > near * 1e-3) { view.near = near; view.updateProjectionMatrix(); }
}
const onDemandLayers = () => [...mapLayers].filter(([, state]) => state.on && state.shown).map(([id]) => id);
const scaleIndicator = document.querySelector<HTMLElement>('#scale-indicator')!;
const saveImageButton = document.querySelector<HTMLButtonElement>('#save-image')!;
const saveAnimationButton = document.querySelector<HTMLButtonElement>('#save-animation')!;
for (const button of [saveImageButton, saveAnimationButton]) button.addEventListener('click', () => { menus.close(); resize(); });
const gl = renderer.getContext();
const imageDialog = initializeImageSizeDialog(saveImageButton, () => ({ width: canvas.width, height: canvas.height }),
  Math.min(16384, renderer.capabilities.maxTextureSize, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)), saveAnimationButton, () => false,
  () => ({ views: presentation.timeline().views.length, duration: presentation.timeline().views.length ? presentation.timeline().duration : autorotate.period }));
// The editor saves its film too (as File → Save animation).
const presentationMp4 = document.querySelector<HTMLButtonElement>('#presentation-mp4')!;
presentationMp4.addEventListener('click', () => saveAnimationButton.click());
const stationLabelCanvas = document.querySelector<HTMLCanvasElement>('#station-labels')!;
const escapeHtml = (text: string) => text.replace(/[&<>"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character]!);
/**
 * What an exported image shows over the model besides the canvases: compass, tilt and legend in a
 * panel at the top left, the scale at the top, field objects, map credits at the bottom right and
 * the model's title at the bottom (as on screen; dark on a white background).
 */
/** The model's name without a file extension (a terrain opened on its own is named after its GeoTIFF). */
const plainTitle = () => (projectTitle.textContent?.trim() ?? '').replace(/\.(tiff?|zip|lox|3d|plt)$/i, '');
function exportOverlays(size: { width: number; height: number }, white: boolean): ImageOverlay[] {
  const overlays: ImageOverlay[] = [];
  const shown = (element: HTMLElement | null): element is HTMLElement => Boolean(element && !element.hidden && element.getClientRects().length);
  if (document.querySelector<HTMLInputElement>('#indicators')!.checked) {
    const items = ['#compass-indicator', '#tilt-indicator', '#legend'].map(query => document.querySelector<HTMLElement>(query)).filter(shown);
    const rects = items.map(item => item.getBoundingClientRect()), gap = 8, pad = 8;
    const rowHeight = Math.max(0, ...rects.map(rect => rect.height)), rowWidth = rects.reduce((sum, rect) => sum + rect.width, 0) + gap * Math.max(0, items.length - 1);
    if (items.length && !white) overlays.push({ html: `<div style="opacity:${indicatorFade ?? 1};position:absolute;left:12px;top:12px;width:${rowWidth + 2 * pad}px;height:${rowHeight + 2 * pad}px;box-sizing:border-box;background:#162531e6;border:1px solid #3c5668;border-radius:10px"></div>` });
    let left = 12 + pad;
    items.forEach((item, index) => { overlays.push({ element: item, left, top: 12 + pad + (rowHeight - rects[index].height) / 2 }); left += rects[index].width + gap; });
    // A film shows the scale only in orthographic projection (in perspective it holds only at the rotation centre).
    const scale = document.querySelector<HTMLElement>('#scale-indicator');
    if (shown(scale) && (!imageDialog.animation() || camera instanceof THREE.OrthographicCamera)) { const rect = scale.getBoundingClientRect(); overlays.push({ element: scale, left: (size.width - rect.width) / 2, top: 10 }); }
    const vertical = document.querySelector<HTMLElement>('#vertical-scale');
    if (shown(vertical) && camera instanceof THREE.OrthographicCamera) { const rect = vertical.getBoundingClientRect(); overlays.push({ element: vertical, left: size.width - rect.width - 14, top: (size.height - rect.height) / 2 }); }
  }
  const markers = document.querySelector<HTMLElement>('#object-markers');
  if (shown(markers)) overlays.push(markers);
  const credits = document.querySelector<HTMLElement>('#map-attribution');
  if (shown(credits)) { const rect = credits.getBoundingClientRect(); overlays.push({ element: credits, left: size.width - rect.width - 4, top: size.height - rect.height - 4 }); }
  // A film shows the animation's caption, when it has one, instead of the model's name.
  const title = (imageDialog.animation() && presentation.caption()) || plainTitle();
  if (title) overlays.push({ html: `<div style="position:absolute;left:0;right:0;bottom:14px;text-align:center"><span style="display:inline-block;max-width:90%;padding:6px 14px;border-radius:8px;background:${white ? 'transparent' : '#162531e6'};color:${white ? '#162531' : '#eaf3ff'};font:600 16px system-ui,sans-serif">${escapeHtml(title)}</span></div>` });
  return overlays;
}
const imageExport = initializeSaveFile(imageDialog.save, async () => {
  const size = imageDialog.size(), originalCamera = camera, white = imageDialog.whiteBackground(), signal = imageDialog.signal();
  // Indicators and labels keep their proportion to the image height (100 %), or larger.
  const scale = imageDialog.overlayScale() * size.height / canvas.clientHeight;
  const overlaySize = { width: size.width / scale, height: size.height / scale };
  exportRendering = true; autorotate.resetTime(); presentation.player.resetTime();
  // Frames up to 4K are drawn straight on the view's canvas at their own size and copied on the
  // graphics card, nothing read back to the page (the canvas shows them squeezed meanwhile).
  const viewRatio = renderer.getPixelRatio(), gl = renderer.getContext(), largest = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
  const onCanvas = size.width * size.height <= 3840 * 2160 * 1.15 && size.width <= largest[0] && size.height <= largest[1];
  if (onCanvas) { renderer.setPixelRatio(1); renderer.setSize(size.width, size.height, false); }
  // The animation's cameras and path are for editing: never in an image or a film.
  const guidesVisible = presentationGuides.group.visible; presentationGuides.group.visible = false;
  const originalTarget = controls.target.clone(), timeline = presentation.timeline();
  const restoreScene = snapshotPresentationControls();
  let exportScene = -1, restoreBackground: (() => void) | undefined;
  const wakeLock = new AnimationWakeLock(); wakeLock.enabled = imageDialog.animation();
  const main = canvas.parentElement!, previousStyle = main.getAttribute('style');
  const restoreLayout = () => {
    if (previousStyle === null) main.removeAttribute('style'); else main.setAttribute('style', previousStyle);
    document.body.classList.remove('image-white-background'); setOverlayRatio(undefined);
    camera = originalCamera; controls.target.copy(originalTarget);
    drawOverlays();
  };
  // A film's map layers load for its camera about once a second of film (and at each view).
  /** A frame drawn now; its indicators come in `image` a little later (a film draws its next frame meanwhile). */
  const filmFrame = async (view: ViewCamera, target = originalTarget, sceneIndex = -1, nextIndex = sceneIndex, blend = 0): Promise<{ image: Promise<HTMLCanvasElement> }> => {
    signal.throwIfAborted();
    const changed = timeline.sceneChanges && sceneIndex >= 0 && sceneIndex !== exportScene;
    if (changed) { applySceneSettings(timeline.views[sceneIndex].scene); exportScene = sceneIndex; }
    if (timeline.sceneChanges && sceneIndex >= 0 && nextIndex !== sceneIndex) blendSceneSettings(timeline.views[sceneIndex].scene, timeline.views[nextIndex].scene, blend);
    camera = view; controls.target.copy(target);
    lighting.updateCamera(); fitNearPlane(camera); surfaceScene.updateCamera(camera.position);
    water.show(presentation.effectsAt(filmSeconds), filmSeconds ?? presentation.waterClock(performance.now() / 1000), worldOrigin, terrainHeight, waterOcclusion());
    // A film waits for its map: all of it before the first frame, a layer a view switches on before
    // that view's frames, and a piece still loading (asked again) before the frame it shows in.
    if (imageDialog.animation() && [...mapLayers.values()].some(state => state.on)) {
      const fresh = planNewMaps();
      if (fresh) await filmMapsReady(signal, () => undefined);
      else if (changed || viewLoading > 0) await mapsSettled(signal, 60000);
    }
    // As on screen: the walls the view would draw for this camera (its Detail setting), in one pass.
    // Otherwise every batch at full detail, one after another; a film keeps their geometry on the
    // graphics card between its frames (freed at the end; not on phones).
    const onScreen = imageDialog.asOnScreen() && Boolean(largeScene);
    if (onScreen) largeScene!.update(camera, detail.value === 'full');
    const rendered = await renderImage(renderer, scene, camera, size, walls.visible && largeScene && !onScreen ? largeScene : undefined, surfaceGroup, signal, imageDialog.animation() && !isCoarse(), { under: water.under, over: water.group });
    try {
      // The overlays are drawn for a view of the image's proportions, at its resolution.
      main.style.cssText += `;position:absolute;left:0;top:0;width:${overlaySize.width}px;height:${overlaySize.height}px;flex:none;`;
      document.body.classList.toggle('image-white-background', white);
      setOverlayRatio(scale); drawOverlays(scale, white);
      const composite = composeImageLater(rendered, [layerCanvas, candidateCanvas, stationLabelCanvas, measureCanvas], exportOverlays(overlaySize, white), overlaySize);
      return composite;
    } finally { rendered.width = 0; rendered.height = 0; restoreLayout(); }
  };
  const frame = async (...args: Parameters<typeof filmFrame>) => (await filmFrame(...args)).image;
  try {
    restoreBackground = applyImageBackground(scene, lines, centreline.options.color === 'default', white);
    if (imageDialog.animation()) {
      const encoding = await import('./save-animation');
      const { animationCamera } = encoding;
      // A film with water tells how it was encoded (blocks in it point at the browser's encoder).
      const encodeAnimation = async (...args: Parameters<typeof encoding.encodeAnimation>) => {
        const blob = await encoding.encodeAnimation(...args);
        if (args[4]?.water) announce(`Film encoded: ${encoding.lastFilmEncoding}.`, false, 15000);
        return blob;
      };
      const target = controls.target.clone(), direction = autorotate.direction, settings = { ...imageDialog.animationSettings(), water: presentation.hasWater() };
      if (timeline.views.length) {
        const schedule = timeline.frames(settings.fps), aspect = size.width / size.height;
        planMaps(sampledCameras(schedule.count, index => presentationCamera(timeline.sample(schedule.time(index)), worldOrigin, aspect, originalCamera)), size.height, 1, true);
        await filmMapsReady(signal, imageDialog.mapProgress);
        return await encodeAnimation(size, index => {
          const pose = timeline.sample(filmSeconds = schedule.time(index));
          return filmFrame(presentationCamera(pose, worldOrigin, size.width / size.height, originalCamera), new THREE.Vector3(...pose.center).sub(worldOrigin), pose.sceneIndex, pose.nextIndex, pose.blend);
        }, signal, imageDialog.progress, settings, schedule.count);
      }
      // No views: one turn round the rotation centre in the autorotation's direction.
      const period = autorotate.period;
      const turn = Math.max(1, Math.round(period * settings.fps));
      planMaps(sampledCameras(turn, index => animationCamera(originalCamera, target, size, index, direction, settings.fps, period)), size.height, 1, true);
      await filmMapsReady(signal, imageDialog.mapProgress);
      return await encodeAnimation(size, index => filmFrame(animationCamera(originalCamera, target, size, index, direction, settings.fps, period)), signal, imageDialog.progress, settings, turn);
    }
    const image = await frame(imageCamera(originalCamera, size));
    try { return await (imageDialog.format() === 'jpg' ? canvasJpeg(image) : canvasPng(image)); } finally { image.width = 0; image.height = 0; }
  } finally {
    presentationGuides.group.visible = guidesVisible; filmSeconds = undefined;
    if (imageDialog.animation()) for (const mesh of largeScene?.geometryBatches() ?? []) mesh.geometry.dispose();
    endSceneFades(); restoreScene(); endMapPlans(); restoreBackground?.(); restoreLayout(); wakeLock.dispose(); presentation.resetScene();
    camera = originalCamera; lighting.updateCamera(); exportRendering = false; autorotate.resetTime(); presentation.player.resetTime(); invalidateView();
    if (onCanvas) { renderer.setPixelRatio(viewRatio); resize(); }
  }
}, () => plainFileName((imageDialog.animation() && presentation.caption()) || plainTitle() || modelKey.split('|')[0] || 'loch'), error => {
  menus.expand();
  showLoadError(status, error, { phase: imageDialog.animation() ? 'Saving animation' : 'Saving image', source: 'Rendered view' });
}, imageDialog.finish, () => imageDialog.animation() ? 'mp4' : imageDialog.format());
const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); resizeCamera(camera, w / h); invalidateView(); };
new ResizeObserver(resize).observe(canvas); resize();
function frame(time = performance.now()) {
  requestAnimationFrame(frame);
  saveImageButton.disabled = imageExport.busy || activeBox.isEmpty() || Boolean(largeWorker)
    || loadingLargeWalls || preparationPending || surfaceScene.loading;
  saveAnimationButton.disabled = presentationMp4.disabled = saveImageButton.disabled;
  presentation.refresh();
  // Nor does a playing animation show it in perspective.
  scaleIndicator.classList.toggle('animation-hidden', presentation.player.playing && !(camera instanceof THREE.OrthographicCamera));
  // Labels shown while stopped follow the selected view and the editor; redraw when they change.
  const labelKey = presentation.player.playing || exportRendering ? labelShown : JSON.stringify(presentation.labelsAt());
  if (labelKey !== labelShown) { labelShown = labelKey; invalidateView(); }
  // While an image or animation is rendered, its frames own the camera.
  if (exportRendering) return;
  // Rain and flowing water move by the animation's clock while it plays, else by the wall clock.
  if (water.show(presentation.effectsAt(), presentation.player.playing ? presentation.player.time : presentation.waterClock(time / 1000), worldOrigin, terrainHeight, waterOcclusion())) redrawView();
  const suspended = Boolean(largeWorker || (preparationPending && walls.visible) || document.hidden
    || imageDialog.dialog.open || presentation.editDialog.open);
  if (presentation.player.playing) {
    presentation.player.update(time, suspended);
    // The camera moves without the controls: map layers load for it about once a second.
    if (time - mapsRefreshed > 1000) { mapsRefreshed = time; if (!planNewMaps() && !planCameras) for (const id of onDemandLayers()) refreshOnDemand(id); }
  }
  else autorotate.update(time, Boolean(largeWorker || (preparationPending && walls.visible) || document.hidden));
  if (presentationGuides.update(presentation.timeline(), worldOrigin, !presentation.player.playing && !largeWorker && !loadingLargeWalls && !activeBox.isEmpty())) invalidateView();
  if (sceneDirty) {
    surfaceScene.updateCamera(camera.position);
    updateLocationDot();
    updateSelectionRing();
    updateNavigation();
    drawOverlays();
  }
  if (preparationPending && !largeWorker && largeScene && largeModel && walls.visible && !loadingError) {
    try {
      if (!preparation) {
        lighting.updateCamera();
        preparation = new WallPreparation(renderer, scene, camera, largeScene, detail.value === 'full');
        // Paint the stage label before starting the expensive work next frame.
        renderer.render(scene, camera);
      } else {
        preparation.step();
        reportPreparation();
        if (preparation.complete) {
          preparation.dispose(); preparation = undefined; preparationPending = false;
          setStatusProgress(status); updateLargeStatus();
          finishFileLoading();
        }
      }
      sceneDirty = false;
    } catch (error) {
      reportLoadError(error, { phase: preparation?.phase ?? 'Preparing geometry', file: largeModel.file });
    }
    return;
  }
  // A still view with moving water: the model's stored picture and the water over it.
  const stillWater = water.shown && !presentation.player.playing;
  if (!sceneDirty && waterDirty) {
    waterDirty = false;
    if (stillWater && waterComposite.valid) { waterComposite.present(renderer, camera, water.under, water.group); return; }
    sceneDirty = true;
  }
  if (sceneDirty) {
    lighting.updateCamera(); fitNearPlane(camera);
    const visible = walls.visible;
    if (!loadingLargeWalls) largeScene?.update(camera, detail.value === 'full');
    if (loadingLargeWalls) walls.visible = false;
    if (stillWater) {
      waterComposite.capture(renderer, scene, camera, [water.group, water.under], surfaceGroup, water.through && surfaceScene.transparency && surfaceScene.opacity < 1, surfaceScene.opacity);
      waterComposite.present(renderer, camera, water.under, water.group);
    } else { renderer.render(scene, camera); waterComposite.valid = false; }
    walls.visible = visible; sceneDirty = false; waterDirty = false;
    finishFileLoading();
    return;
  }
  // The stationary view is refined once the water stands still (stopped, or none).
  if (largeWorker || !largeScene || !largeModel || !walls.visible || detail.value === 'full' || loadingError
    || viewRefined || performance.now() - lastViewChange < 500 || performance.now() - waterMoved < 600) return;
  try {
    progressiveView ??= new ProgressiveView(renderer, scene, camera, largeScene, surfaceGroup, undefined, { under: water.under, over: water.group });
    if (!progressiveView.complete) progressiveView.step();
    const percent = Math.round(progressiveView.progress * 100);
    setStatusText(status, `${largeModel.name} · Refining stationary view · ${percent}%`);
    setStatusProgress(status, percent / 100);
    if (progressiveView.complete) { viewRefined = true; setStatusProgress(status); updateLargeStatus(); }
  } catch (error) {
    progressiveView?.dispose(); progressiveView = undefined;
    reportLoadError(error, { phase: 'Refining stationary view', file: largeModel.file });
  }
}
frame();
/** An empty scene: no model, sample, section, terrain or map layers. */
function newScene() {
  ++loadId; modelKey = ''; terrainOnly = false; loadGuard.current = ''; sessionGuard.track('');
  applySection(undefined);
  for (const state of mapLayers.values()) { state.request?.abort(); state.request = undefined; state.on = false; }
  syncUnderlayMenu(); syncAttribution();
  largeWorker?.terminate(); largeWorker = undefined;
  loadingLargeWalls = false; loadingError = false; preparationPending = false;
  progressiveView?.dispose(); progressiveView = undefined;
  terrain = undefined; syncTerrainMenu();
  draw({ scraps: [], stations: new Map(), stationDetails: [], shots: [], minZ: 0, maxZ: 0, surfaces: [] }, 'New');
  projectTitle.hidden = true; setStatusProgress(status); setStatusText(status, '');
  legend.style.visibility = 'hidden'; // no altitudes to colour
  menus.collapse();
}
async function loadSample() {
  modelKey = ''; terrainOnly = false; sessionGuard.track('');
  const source = `${import.meta.env.BASE_URL}sample/demo.lox`;
  let phase = 'Fetching sample';
  try {
    const response = await fetch(source);
    if (!response.ok) throw new Error(`Sample request failed: HTTP ${response.status} ${response.statusText}`);
    phase = 'Reading sample';
    const buffer = await response.arrayBuffer();
    if (loadId !== 0) return;
    phase = 'Parsing LOX';
    const model = parseLox(buffer);
    phase = 'Rendering model';
    draw(model, 'Sample cave');
    menus.collapse();
  }
  catch (e) { if (loadId === 0) reportLoadError(e, { phase, source }); }
}
// The last opened model, if one is kept on the device; otherwise the sample cave.
// A new version installs itself in the background, but the open page runs the old one until it
// is reloaded: say so when it is ready, and look for one every hour and on coming back to the app.
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  // A button that stays until used (a toast is easily missed), next to the menu.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const button = document.querySelector<HTMLButtonElement>('#update-ready')!;
    button.hidden = false;
    announce('A new version of loch.js is ready: Reload to use it.', true);
  });
  document.querySelector<HTMLButtonElement>('#update-ready')!.addEventListener('click', () => location.reload());
  void navigator.serviceWorker.ready.then(registration => {
    const check = () => void registration.update().catch(() => undefined);
    setInterval(check, 3600e3);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  });
}
const startEmpty = (() => { try { return localStorage.getItem(START_EMPTY) === '1'; } catch { return false; } })();
/*
 * The last model comes back at start only on a phone or tablet (touch alone, no mouse), where the
 * app is reopened rather than files opened; on a computer (and in the desktop app) the app starts
 * with the sample or empty, and a model double-clicked in the file manager (file association)
 * opens instead.
 */
const touchDevice = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
type DesktopInvoke = (command: string) => Promise<unknown>;
const desktopInvoke = (window as Window & { __TAURI__?: { core?: { invoke?: DesktopInvoke } } }).__TAURI__?.core?.invoke;
async function launchedFile() {
  if (!desktopInvoke) return undefined;
  const name = await desktopInvoke('opened_file_name');
  if (typeof name !== 'string' || !name) return undefined;
  const bytes = await desktopInvoke('opened_file_bytes');
  return new File([bytes as ArrayBuffer], name);
}
// Installed from the browser on a computer (Chrome, Edge): the files it was opened with.
type LaunchParams = { files: FileSystemFileHandle[] };
(window as Window & { launchQueue?: { setConsumer(consumer: (params: LaunchParams) => void): void } }).launchQueue?.setConsumer(params => {
  if (!params.files?.length) return;
  void Promise.all(params.files.map(handle => handle.getFile())).then(files => openFiles(files)).catch(error => announce(exceptionMessage(error), true));
});
function startWithoutModel() {
  if (loadId !== 0) return;
  const last = touchDevice ? (() => { try { return localStorage.getItem(LAST_TERRAIN); } catch { return null; } })() : null;
  const fallback = () => { if (loadId !== 0) return; if (startEmpty) newScene(); else void loadSample(); };
  if (last) void restoreTerrainOnly(last).then(found => { if (!found) fallback(); }); else fallback();
}
// The page went down twice while opening the same model: do not try a third time.
const crashed = loadGuard.read(), crashedInUse = sessionGuard.start();
if (crashed && crashed.attempts >= 2) giveUpModel(crashed.key.split('|')[0]);
else if (crashedInUse) { loadGuard.done(); giveUpModel(crashedInUse.split('|')[0], true); }
else void launchedFile().catch(error => { announce(exceptionMessage(error), true); return undefined; }).then(file => {
  if (file) { if (loadId === 0) openFiles([file]); return; }
  if (!touchDevice) { startWithoutModel(); return; }
  void restoreLast();
});
function restoreLast() { return loadLastModel().then(file => {
  if (file && loadId === 0) void loadFile(file);
  else startWithoutModel();
}).catch(() => { if (startEmpty) newScene(); else void loadSample(); }); }
