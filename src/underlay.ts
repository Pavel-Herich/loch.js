import { sjtskToWgs84 } from './geo';

/**
 * Map layers over the LOX image. Imagery and outdoor maps are draped in pieces of about a
 * kilometre, sharper near the caves; the geological map is one image over the surface.
 * WMS services are asked in S-JTSK (EPSG:5514); Web Mercator tiles (Freemap, Mapy.com)
 * are reprojected to S-JTSK on a canvas.
 * Services must allow use from other sites (CORS) for their images to become textures.
 */
export type Extent = [number, number, number, number];
type ServiceBase = {
  id: string; title: string; attribution: string;
  /** Attribution shown at the map while the layer is on: text and links. */
  credits: { text: string; href?: string }[];
  /** Typical download size per pixel of the result (bytes), for the size estimate. */
  bytesPerPixel: number;
  /** Name for copies kept on the device, when older copies must not be used again. */
  storeAs?: string;
};
export type WmsService = ServiceBase & {
  kind: 'wms'; url: string; layers: string; format: string; transparent?: boolean;
  /** Read the layer names from the capabilities instead of using `layers` as given. */
  discover?: boolean;
};
export type XyzService = ServiceBase & {
  kind: 'xyz'; url: string; tileSize: number; maxZoom: number; minZoom?: number;
  /** Tiles for the screen's pixel ratio: {retina} in the URL becomes @2x, @3x or @4x and the tile grows with it. */
  retina?: boolean;
  /**
   * Only the tiles the current view needs, at the zoom it needs, loaded as the view comes to
   * rest; nothing downloaded ahead or kept on the device beyond the browser's HTTP cache.
   */
  onDemand?: boolean;
  /**
   * Shown on demand as well, but the tiles are first saved on the device for the whole surface
   * (a pyramid up to the zoom of `levels` for each piece), so the map works without a signal.
   */
  offline?: boolean;
  /**
   * Offers a choice when switched on: Optimal (the pyramid sharpest near the stations) or Max
   * (the sharpest zoom over the whole surface, with all zooms below).
   */
  offlineMax?: boolean;
  /** Typical size of one tile (bytes), for the download estimate. */
  tileBytes?: number;
  /** One of the imagery / outdoor maps, of which only one is shown at a time. */
  exclusive?: boolean;
  /** Tiles from a map file on the device (MBTiles): no service, missing tiles are simply empty. */
  local?: boolean;
  /** Keep the tiles' transparency (areas without map stay clear). */
  transparent?: boolean;
  /**
   * A WMS asked for map tiles: each Web Mercator tile becomes a GetMap request for its area
   * (EPSG:3857 when the service offers it, else EPSG:4326, exact enough within a tile), so
   * the WMS is shown, saved and used offline exactly like the tile maps.
   */
  wms?: { url: string; layers: string; format: string; srs?: string; transparent?: boolean };
  /** WMTS: the tile matrix identifier for each zoom, where it is not the zoom itself. */
  zoomIds?: Record<number, string>;
  /** The service needs the user's own API key, put into the URL as {apikey}. */
  apiKey?: 'mapy';
};
export type UnderlayService = (WmsService | XyzService) & {
  /**
   * Ground resolution (m/px) near the cave, around it, and far away: the map is draped in
   * pieces of the surface. Without levels it is one image over the whole surface.
   */
  levels?: [number, number, number];
  /** Opacity over the LOX image when first shown (0–1). */
  opacity: number;
  /** Listed under Other map layers (Scene → Surface), not with the main map layers. */
  other?: boolean;
};

/** All map layers lie over the LOX image, in this order (later ones on top). */
export const UNDERLAY_SERVICES: UnderlayService[] = [
  // ZBGIS orthophoto (ÚGKK SR) from its WMS, as 512 px tiles; saved like Mapy.com.
  { id: 'zbgis-ortho', kind: 'xyz', title: 'ZBGIS orthophoto', url: '', tileSize: 512, minZoom: 5, maxZoom: 18, onDemand: true, offline: true, offlineMax: true, tileBytes: 60_000,
    wms: { url: 'https://zbgisws.skgeodesy.sk/zbgis_ortofoto_wms/service.svc/get', layers: '', format: 'image/jpeg' },
    attribution: '© ÚGKK SR', bytesPerPixel: .3, levels: [.4, 1.6, 6.5], opacity: 1, exclusive: true,
    credits: [{ text: '© ÚGKK SR (ZBGIS)', href: 'https://www.geoportal.sk/' }] },
  // Mapy.com: shown on demand, with the tiles saved on the device first (for use without a signal).
  { id: 'mapy-aerial', kind: 'xyz', title: 'Mapy.com aerial', url: 'https://api.mapy.com/v1/maptiles/aerial/256/{z}/{x}/{y}?apikey={apikey}',
    tileSize: 256, minZoom: 5, maxZoom: 19, onDemand: true, offline: true, offlineMax: true, tileBytes: 25_000, apiKey: 'mapy', attribution: '© Seznam.cz a.s. and others', bytesPerPixel: .3, levels: [.4, 1.6, 6.5], opacity: 1, exclusive: true, other: true,
    credits: [{ text: '© Seznam.cz a.s. and others', href: 'https://api.mapy.com/copyright' }] },
  // Freemap's terms: zoom 5–18, tiles for the pixel ratio, no bulk or offline download, attribution at the map.
  { id: 'freemap', kind: 'xyz', title: 'Freemap outdoor map', url: 'https://outdoor.tiles.freemap.sk/{z}/{x}/{y}{retina}', tileSize: 256, retina: true,
    minZoom: 5, maxZoom: 18, onDemand: true, attribution: '© Freemap Slovakia, © OpenStreetMap contributors', bytesPerPixel: .45, levels: [1, 2.5, 6], opacity: 1, exclusive: true,
    credits: [{ text: '© Freemap Slovakia', href: 'https://www.freemap.sk/' }, { text: '© OpenStreetMap contributors', href: 'https://www.openstreetmap.org/copyright' },
      { text: 'Elevation data sources', href: 'https://www.freemap.sk/' }] },
  { id: 'mapy-outdoor', kind: 'xyz', title: 'Mapy.com outdoor map', url: 'https://api.mapy.com/v1/maptiles/outdoor/256@2x/{z}/{x}/{y}?apikey={apikey}',
    tileSize: 512, minZoom: 5, maxZoom: 19, onDemand: true, offline: true, offlineMax: true, tileBytes: 40_000, apiKey: 'mapy', attribution: '© Seznam.cz a.s. and others, © OpenStreetMap contributors', bytesPerPixel: .45, levels: [.4, 1.6, 6.5], opacity: 1, exclusive: true,
    credits: [{ text: '© Seznam.cz a.s. and others', href: 'https://api.mapy.com/copyright' }, { text: '© OpenStreetMap contributors', href: 'https://www.openstreetmap.org/copyright' }] },
  { id: 'geology', kind: 'wms', title: 'Geological map 1:50 000', url: 'https://ags.geology.sk/arcgis/services/WebServices/GM50/MapServer/WMSServer',
    layers: '0,1,2', discover: true, format: 'image/png', transparent: true, attribution: '© ŠGÚDŠ', bytesPerPixel: .25, opacity: .5,
    credits: [{ text: '© ŠGÚDŠ', href: 'https://www.geology.sk/' }] },
];

/** Tile scale for this screen: 1, 2, 3 or 4 (Freemap's @2x–@4x). */
export function retinaScale(ratio = globalThis.devicePixelRatio || 1) { return Math.max(1, Math.min(4, Math.round(ratio))); }
/** Tile size in pixels and the URL with its scale, for a service. */
export function tileTemplate(service: XyzService, scale = retinaScale()) {
  if (!service.retina) return { size: service.tileSize, url: service.url };
  return { size: service.tileSize * scale, url: service.url.replace('{retina}', scale > 1 ? `@${scale}x` : '') };
}
/** Ground size of a tile pixel at a zoom (Web Mercator at this latitude), in metres. */
export function tileGround(latitude: number, tile: number, zoom: number) {
  return 2 * Math.PI * EARTH * Math.cos(latitude * Math.PI / 180) / tile / 2 ** zoom;
}

/** The address with more query parameters (after its own, if it has some). */
export function withQuery(url: string, params: Record<string, string> | URLSearchParams) {
  const query = (params instanceof URLSearchParams ? params : new URLSearchParams(params)).toString();
  const base = url.replace(/[?&]+$/, '');
  return `${base}${base.includes('?') ? '&' : '?'}${query}`;
}
/** WMS 1.1.1 GetMap (x,y axis order for SRS, whatever the CRS definition says). */
export function getMapUrl(service: WmsService, layers: string, bbox: Extent, width: number, height: number) {
  const params = new URLSearchParams({
    SERVICE: 'WMS', VERSION: '1.1.1', REQUEST: 'GetMap', LAYERS: layers, STYLES: '', SRS: 'EPSG:5514',
    BBOX: bbox.map(v => v.toFixed(2)).join(','), WIDTH: String(width), HEIGHT: String(height), FORMAT: service.format,
    TRANSPARENT: service.transparent ? 'TRUE' : 'FALSE', BGCOLOR: '0xFFFFFF',
  });
  return withQuery(service.url, params);
}

/**
 * Names of the layers to draw from a capabilities document: the named layers nearest the
 * root (all of them, bottom first), or the root itself when it is named.
 */
export function capabilityLayers(xml: string) {
  const document = new DOMParser().parseFromString(xml, 'text/xml');
  const root = document.querySelector('Capability > Layer');
  if (!root) return undefined;
  const nameOf = (layer: Element) => Array.from(layer.children).find(child => child.localName === 'Name')?.textContent?.trim();
  if (nameOf(root)) return nameOf(root);
  let level = Array.from(root.children).filter(child => child.localName === 'Layer');
  while (level.length) {
    const names = level.map(nameOf).filter(Boolean) as string[];
    if (names.length) return [...names].reverse().join(',');
    level = level.flatMap(layer => Array.from(layer.children).filter(child => child.localName === 'Layer'));
  }
  return undefined;
}

const discovered = new Map<string, Promise<string>>();
/** Layer names from the service's capabilities, asked once per session. */
function discoverLayers(service: WmsService, signal?: AbortSignal) {
  if (!service.discover) return Promise.resolve(service.layers);
  let found = discovered.get(service.id);
  if (!found) {
    found = fetch(withQuery(service.url, { SERVICE: 'WMS', VERSION: '1.1.1', REQUEST: 'GetCapabilities' }), { signal })
      .then(async response => response.ok ? capabilityLayers(await response.text()) ?? service.layers : service.layers)
      .catch(() => service.layers);
    discovered.set(service.id, found);
  }
  return found;
}

/** At most a few images load at once, so a big download does not swamp the service or the phone. */
const PARALLEL = 6;
let running = 0;
/** What the view needs goes before background saving. */
const waiting: (() => void)[] = [], background: (() => void)[] = [];
async function slot<T>(run: () => Promise<T>, later = false) {
  if (running >= PARALLEL) await new Promise<void>(resolve => (later ? background : waiting).push(resolve));
  running++;
  try { return await run(); } finally { running--; (waiting.shift() ?? background.shift())?.(); }
}

const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Cancelled', 'AbortError')); });
});
/** Did the whole image arrive? A JPEG ends with its EOI marker, a PNG with its IEND chunk. */
export function imageComplete(bytes: Uint8Array, type: string) {
  const n = bytes.length;
  if (type.includes('jpeg') || (bytes[0] === 0xff && bytes[1] === 0xd8)) {
    // Some encoders pad after the end marker; look at the last few bytes.
    for (let i = n - 2; i >= Math.max(0, n - 16); i--) if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) return true;
    return false;
  }
  if (type.includes('png') || bytes[1] === 0x50) return n >= 12 && String.fromCharCode(...bytes.subarray(n - 8, n - 4)) === 'IEND';
  return n > 0;
}
/**
 * One map image, checked to have arrived whole (a cut-off JPEG would otherwise show its
 * missing lower part as an empty band); asked again up to three times.
 */
function loadImage(url: string, signal?: AbortSignal) {
  return loadBlob(url, signal).then(blob => createImageBitmap(blob));
}
/** A map image as it came from the service (checked whole), for drawing or keeping on the device. */
export function loadBlob(url: string, signal?: AbortSignal, later = false) {
  return slot(async () => {
    let problem = 'The map service did not answer.', busy = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      // Too many requests (429): wait longer before asking again.
      if (attempt) await pause((busy ? 2000 : 500) * attempt, signal);
      let response: Response;
      // The page's address goes along as the referrer, so map services can tell where requests come from.
      try { response = await fetch(url, { signal, mode: 'cors', referrerPolicy: 'strict-origin-when-cross-origin' }); }
      catch (error) {
        if ((error as Error).name === 'AbortError') throw error;
        problem = 'The map service did not answer, or does not allow its maps in other apps (CORS).'; continue;
      }
      const type = response.headers.get('content-type') ?? '';
      if (!response.ok || !type.startsWith('image/')) {
        // WMS errors come back as XML with the reason.
        const text = await response.text().catch(() => '');
        const reason = /<ServiceException[^>]*>([\s\S]*?)<\/ServiceException>/.exec(text)?.[1]?.trim();
        console.warn('Map image refused:', url, response.status, reason ?? text.slice(0, 200));
        problem = reason ? `The map service says: ${reason.slice(0, 160)}` : `The map service answered ${response.status}.`;
        busy = response.status === 429 || response.status === 503;
        if (response.status >= 400 && response.status < 500 && response.status !== 429) break;
        continue;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!imageComplete(bytes, type)) { console.warn('Map image cut off, asking again:', url); problem = 'The map service sent incomplete images.'; continue; }
      return new Blob([bytes], { type });
    }
    throw new Error(problem);
  }, later);
}

/** Sizes of `count` equal parts of `total` pixels (the first ones a pixel larger when it does not divide). */
export function split(total: number, most: number) {
  const count = Math.ceil(total / most), base = Math.floor(total / count), extra = total - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < extra ? 1 : 0));
}

/** WMS requests of at most 1024 px, so services with small size limits still answer. */
const WMS_TILE = 1024;

/** A WMS map for an extent at the given pixel size, assembled on one canvas (north up). */
export async function fetchWms(service: WmsService, extent: Extent, width: number, height: number, signal?: AbortSignal) {
  const [minX, minY, maxX, maxY] = extent, scaleX = width / (maxX - minX), scaleY = height / (maxY - minY);
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d')!;
  if (!service.transparent) { context.fillStyle = '#ffffff'; context.fillRect(0, 0, width, height); }
  const layers = await discoverLayers(service, signal);
  // Equal, nearly square requests (no thin leftover strips).
  const parts: { url: string; x: number; y: number; w: number; h: number }[] = [];
  let y0 = 0;
  for (const h of split(height, WMS_TILE)) {
    let x0 = 0;
    for (const w of split(width, WMS_TILE)) {
      // Canvas rows run from the north edge down.
      const bbox: Extent = [minX + x0 / scaleX, maxY - (y0 + h) / scaleY, minX + (x0 + w) / scaleX, maxY - y0 / scaleY];
      parts.push({ url: getMapUrl(service, layers, bbox, w, h), x: x0, y: y0, w, h });
      x0 += w;
    }
    y0 += h;
  }
  // A few requests at a time (a map server drawing many large images at once answers some of them
  // with errors or not at all); the parts that did not come are asked again after a pause.
  let lastError: unknown, waiting = parts;
  for (let round = 0; round < 3 && waiting.length; round++) {
    if (round) await pause(4000 * round, signal);
    const failed: typeof parts = [];
    let next = 0;
    const worker = async () => {
      while (next < waiting.length) {
        const part = waiting[next++];
        try { const image = await loadImage(part.url, signal); context.drawImage(image, part.x, part.y, part.w, part.h); image.close(); }
        catch (error) { if ((error as Error).name === 'AbortError') throw error; lastError = error; failed.push(part); }
      }
    };
    await Promise.all(Array.from({ length: round ? 2 : 3 }, worker));
    waiting = failed;
  }
  if (waiting.length === parts.length) throw lastError ?? new Error('The map service did not answer.');
  incomplete.set(canvas, waiting.length);
  return canvas;
}

const EARTH = 6378137;
/** Web Mercator pixel position (at zoom z, tiles of `tile` px) of a WGS 84 point. */
export function mercatorPixel(latitude: number, longitude: number, zoom: number, tile: number): [number, number] {
  const size = tile * 2 ** zoom, phi = latitude * Math.PI / 180;
  return [(longitude + 180) / 360 * size, (1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2 * size];
}
/** The lowest zoom whose tiles are at least as sharp as `metresPerPixel` at this latitude. */
export function zoomFor(metresPerPixel: number, latitude: number, tile: number, maxZoom: number) {
  const ground = 2 * Math.PI * EARTH * Math.cos(latitude * Math.PI / 180) / tile;
  return Math.max(1, Math.min(maxZoom, Math.ceil(Math.log2(ground / metresPerPixel) - .05)));
}

/** Tiles fetched in this session, shared by neighbouring pieces. */
const tileCache = new Map<string, Promise<ImageBitmap | undefined>>();

/**
 * An XYZ (Web Mercator) map for an S-JTSK extent: the tiles covering it are fetched and
 * every output pixel is taken from where its S-JTSK position falls on them. Positions are
 * converted exactly on a coarse grid and interpolated in between (well under a pixel).
 */
/** Where tiles come from: the service by default, or the device's saved copies first. */
export type TileSource = (url: string, zoom: number, x: number, y: number, signal?: AbortSignal) => Promise<ImageBitmap>;
export async function fetchXyz(service: XyzService, extent: Extent, width: number, height: number, signal?: AbortSignal, apiKey = '', zoomAsked?: number,
  tileSource: TileSource = url => loadImage(url, signal), backdrop?: CanvasImageSource) {
  const [minX, minY, maxX, maxY] = extent;
  const [centreLat] = sjtskToWgs84((minX + maxX) / 2, (minY + maxY) / 2);
  const template = tileTemplate(service);
  const zoom = zoomAsked ?? Math.max(service.minZoom ?? 1, zoomFor((maxX - minX) / width, centreLat, template.size, service.maxZoom));
  const STEP = 32, columns = Math.ceil(width / STEP) + 1, rows = Math.ceil(height / STEP) + 1;
  const grid = new Float64Array(columns * rows * 2);
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const px = Math.min(c * STEP, width), py = Math.min(r * STEP, height);
    const [lat, lon] = sjtskToWgs84(minX + px / width * (maxX - minX), maxY - py / height * (maxY - minY));
    const [mx, my] = mercatorPixel(lat, lon, zoom, template.size);
    grid[(r * columns + c) * 2] = mx; grid[(r * columns + c) * 2 + 1] = my;
    left = Math.min(left, mx); right = Math.max(right, mx); top = Math.min(top, my); bottom = Math.max(bottom, my);
  }
  const t = template.size, tx0 = Math.floor(left / t), ty0 = Math.floor(top / t), tx1 = Math.floor(right / t), ty1 = Math.floor(bottom / t);
  const mosaic = document.createElement('canvas'); mosaic.width = (tx1 - tx0 + 1) * t; mosaic.height = (ty1 - ty0 + 1) * t;
  const context = mosaic.getContext('2d', { willReadFrequently: true })!;
  // Tiles that do not come leave the mosaic clear: there the map shown so far (a coarser zoom of
  // the same piece) shows through, or white when there is none.
  const keepShown = Boolean(backdrop) && !service.transparent;
  if (!service.transparent && !keepShown) { context.fillStyle = '#ffffff'; context.fillRect(0, 0, mosaic.width, mosaic.height); }
  const jobs: Promise<void>[] = [];
  let failed = 0, blurred = 0, total = 0;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const url = tileUrl(service, zoom, tx, ty, apiKey);
    const ask = () => {
      const asked: Promise<ImageBitmap | undefined> = tileSource(url, zoom, tx, ty, signal)
        .catch(error => { if ((error as Error).name === 'AbortError') { if (tileCache.get(url) === asked) tileCache.delete(url); throw error; } return undefined; });
      return asked;
    };
    let tile = tileCache.get(url);
    if (tile) {
      tileCache.delete(url); // Most recently used last.
      // A tile another piece asked for and then stopped asking (its view changed) is asked again
      // for this one: otherwise this piece would stop too, and stay without its map.
      const shared = tile;
      tile = shared.catch(error => {
        if ((error as Error).name !== 'AbortError' || signal?.aborted) throw error;
        const again = ask(); tileCache.set(url, again); return again;
      });
    } else tile = ask();
    tileCache.set(url, tile!);
    // Only recent tiles stay (dropped ones are freed by the browser once drawn).
    while (tileCache.size > 96) tileCache.delete(tileCache.keys().next().value!);
    total++;
    const asked = tile;
    jobs.push(tile.then(image => {
      // A tile that did not come, or came only as an enlarged coarser one, is asked again next time.
      if (!image || isStandIn(image)) { if (tileCache.get(url) === asked) tileCache.delete(url); if (image) blurred++; else failed++; }
      if (image) context.drawImage(image, (tx - tx0) * t, (ty - ty0) * t, t, t);
    }));
  }
  await Promise.all(jobs);
  // A map file simply has no tiles outside its area.
  if (failed === total && !service.local) throw new Error(await whyTileFailed(tileUrl(service, zoom, tx0, ty0, apiKey)));
  const source = context.getImageData(0, 0, mosaic.width, mosaic.height).data, sourceWidth = mosaic.width, sourceHeight = mosaic.height;
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const output = canvas.getContext('2d', { willReadFrequently: keepShown })!;
  let under: Uint8ClampedArray | undefined;
  if (keepShown) {
    output.fillStyle = '#ffffff'; output.fillRect(0, 0, width, height);
    output.imageSmoothingEnabled = true; output.drawImage(backdrop!, 0, 0, width, height);
    under = output.getImageData(0, 0, width, height).data;
  }
  const image = output.createImageData(width, height), data = image.data;
  const ox = tx0 * t, oy = ty0 * t;
  for (let y = 0; y < height; y++) {
    const r = Math.min(Math.floor(y / STEP), rows - 2), v = (y + .5 - r * STEP) / Math.min(STEP, height - r * STEP);
    for (let x = 0; x < width; x++) {
      const c = Math.min(Math.floor(x / STEP), columns - 2), u = (x + .5 - c * STEP) / Math.min(STEP, width - c * STEP);
      const i00 = (r * columns + c) * 2, i10 = i00 + 2, i01 = i00 + columns * 2, i11 = i01 + 2;
      const sx = (grid[i00] * (1 - u) + grid[i10] * u) * (1 - v) + (grid[i01] * (1 - u) + grid[i11] * u) * v - ox;
      const sy = (grid[i00 + 1] * (1 - u) + grid[i10 + 1] * u) * (1 - v) + (grid[i01 + 1] * (1 - u) + grid[i11 + 1] * u) * v - oy;
      const ix = Math.min(sourceWidth - 1, Math.max(0, Math.floor(sx))), iy = Math.min(sourceHeight - 1, Math.max(0, Math.floor(sy)));
      const from = (iy * sourceWidth + ix) * 4, to = (y * width + x) * 4;
      if (under && source[from + 3] < 128) { data[to] = under[to]; data[to + 1] = under[to + 1]; data[to + 2] = under[to + 2]; data[to + 3] = 255; continue; }
      data[to] = source[from]; data[to + 1] = source[from + 1]; data[to + 2] = source[from + 2]; data[to + 3] = service.transparent ? source[from + 3] : 255;
    }
  }
  output.putImageData(image, 0, 0);
  incomplete.set(canvas, failed + blurred);
  return canvas;
}
/** Tiles of a map that are missing or shown only enlarged from a coarser zoom (asked again later). */
const incomplete = new WeakMap<HTMLCanvasElement, number>();
export const missingTiles = (canvas: HTMLCanvasElement) => incomplete.get(canvas) ?? 0;
/** An enlarged part of a coarser tile, standing in for one that could not be loaded. */
const standIns = new WeakSet<ImageBitmap>();
export function markStandIn(image: ImageBitmap) { standIns.add(image); return image; }
const isStandIn = (image: ImageBitmap) => standIns.has(image);

export function fetchMap(service: UnderlayService, extent: Extent, width: number, height: number, signal?: AbortSignal, apiKey?: string, zoom?: number, source?: TileSource, backdrop?: CanvasImageSource) {
  return service.kind === 'wms' ? fetchWms(service, extent, width, height, signal) : fetchXyz(service, extent, width, height, signal, apiKey, zoom, source, backdrop);
}

/** Tells a service that refuses other sites (no CORS) from one that does not answer, or refuses the key. */
async function whyTileFailed(url: string) {
  console.warn('Map tile failed:', url.replace(/apikey=[^&]+/, 'apikey=…'));
  try {
    const response = await fetch(url, { mode: 'cors', referrerPolicy: 'strict-origin-when-cross-origin' });
    if (response.status === 401 || response.status === 403) return `The map service refused the request (${response.status}); check the API key.`;
    if (!response.ok) return `The map service answered ${response.status}.`;
    return 'The map service sent tiles this browser could not read.';
  } catch {
    try {
      await fetch(url, { mode: 'no-cors' });
      return 'The map service answers, but does not allow its maps in other apps (no CORS header), so they cannot be draped on the model.';
    } catch { return 'The map service did not answer (offline, or blocked).'; }
  }
}

/** Horizontal gap between two extents (0 when they touch or overlap). */
export function extentGap(a: Extent, b: Extent) {
  return Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
}

export type PieceRequest = { key: string; extent: Extent; width: number; height: number };
/** Within this distance of the cave the sharpest level is used, within the second the middle one. */
export const NEAR = 250, AROUND = 1500;

/**
 * Pixel sizes for the surface pieces: the sharpest level near the cave (its horizontal
 * extent), a middle one around it and a coarse one far away, all made coarser together
 * when the total would exceed the pixel budget; no side longer than `maxSide`.
 */
export function planPieces(pieces: { key: string; extent: Extent }[], focus: Extent | ((extent: Extent) => number) | undefined,
  levels: [number, number, number], budget: number, maxSide: number): PieceRequest[] {
  const level = (extent: Extent) => {
    if (!focus) return levels[1];
    const gap = typeof focus === 'function' ? focus(extent) : extentGap(extent, focus);
    return gap <= NEAR ? levels[0] : gap <= AROUND ? levels[1] : levels[2];
  };
  const size = (extent: Extent, metres: number) => {
    const w = extent[2] - extent[0], h = extent[3] - extent[1];
    const scale = Math.min(1 / metres, maxSide / Math.max(w, h));
    return { width: Math.max(16, Math.round(w * scale)), height: Math.max(16, Math.round(h * scale)) };
  };
  const base = pieces.map(piece => level(piece.extent));
  let factor = 1;
  for (let i = 0; i < 20; i++) {
    const total = pieces.reduce((sum, piece, j) => { const s = size(piece.extent, base[j] * factor); return sum + s.width * s.height; }, 0);
    if (total <= budget) break;
    factor *= Math.sqrt(total / budget) * 1.01;
  }
  return pieces.map((piece, j) => ({ key: piece.key, extent: piece.extent, ...size(piece.extent, base[j] * factor) }));
}

/** Distance from an extent to the nearest of some points (x, y pairs), for planning by the survey stations. */
export function nearestPointGap(points: Float64Array) {
  return (extent: Extent) => {
    let best = Infinity;
    for (let i = 0; i < points.length; i += 2) {
      const dx = Math.max(0, extent[0] - points[i], points[i] - extent[2]), dy = Math.max(0, extent[1] - points[i + 1], points[i + 1] - extent[3]);
      const d = dx * dx + dy * dy;
      if (d < best) { best = d; if (!d) break; }
    }
    return Math.sqrt(best);
  };
}

/** The tile URL (with key) for a tile of a service. */
export function tileUrl(service: XyzService, zoom: number, x: number, y: number, apiKey = '') {
  if (service.wms) return wmsTileUrl(service.wms, service.tileSize, zoom, x, y);
  // Also the usual extras of tile URLs: {s} subdomains, {-y} rows from the south (TMS), {r} retina.
  return tileTemplate(service).url.replace('{z}', service.zoomIds?.[zoom] ?? String(zoom)).replace('{x}', String(x)).replace('{y}', String(y))
    .replace('{-y}', String(2 ** zoom - 1 - y)).replace('{s}', 'abc'[(x + y) % 3]).replace('{r}', '').replace('{apikey}', encodeURIComponent(apiKey));
}
/** WMS GetMap (1.1.1) for the area of a Web Mercator tile. */
export function wmsTileUrl(wms: NonNullable<XyzService['wms']>, size: number, zoom: number, x: number, y: number) {
  const n = 2 ** zoom, srs = wms.srs ?? 'EPSG:4326';
  let bbox: number[];
  if (srs === 'EPSG:4326') {
    const lon = (i: number) => i / n * 360 - 180, lat = (j: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * j / n))) * 180 / Math.PI;
    bbox = [lon(x), lat(y + 1), lon(x + 1), lat(y)];
  } else {
    const half = Math.PI * EARTH, step = 2 * half / n;
    bbox = [-half + x * step, half - (y + 1) * step, -half + (x + 1) * step, half - y * step];
  }
  const params = new URLSearchParams({
    SERVICE: 'WMS', VERSION: '1.1.1', REQUEST: 'GetMap', LAYERS: wms.layers, STYLES: '', SRS: srs,
    BBOX: bbox.map(v => v.toFixed(srs === 'EPSG:4326' ? 9 : 3)).join(','), WIDTH: String(size), HEIGHT: String(size), FORMAT: wms.format,
  });
  if (wms.transparent) params.set('TRANSPARENT', 'TRUE');
  return withQuery(wms.url, params);
}
/**
 * The one layer to ask an imagery WMS for: the root when it is named (the whole service),
 * else the named layer that sounds like the orthophoto (not an index of sheets or footprints),
 * else the first named layer. Several layers together could cover the imagery.
 */
export function imageryLayer(xml: string) {
  const document = new DOMParser().parseFromString(xml, 'text/xml');
  const root = document.querySelector('Capability > Layer');
  if (!root) return undefined;
  const child = (layer: Element, name: string) => Array.from(layer.children).find(item => item.localName === name)?.textContent?.trim() ?? '';
  if (child(root, 'Name')) return child(root, 'Name');
  const named = Array.from(root.getElementsByTagName('Layer')).filter(layer => child(layer, 'Name'))
    .map(layer => ({ name: child(layer, 'Name'), title: child(layer, 'Title') }));
  const label = (layer: { name: string; title: string }) => `${layer.name} ${layer.title}`;
  return (named.find(layer => /ort[oh]/i.test(label(layer)) && !/index|klad|footprint|hranic|okraj|mosaicelement|sheet|list/i.test(label(layer))) ?? named[0])?.name;
}
/**
 * Layer names and the best coordinate system from the WMS capabilities (once per session);
 * without them, the first layer and EPSG:4326.
 */
export async function prepareWms(wms: NonNullable<XyzService['wms']>, signal?: AbortSignal) {
  if (wms.layers) return;
  try {
    const response = await fetch(withQuery(wms.url, { SERVICE: 'WMS', VERSION: '1.1.1', REQUEST: 'GetCapabilities' }), { signal, mode: 'cors', referrerPolicy: 'strict-origin-when-cross-origin' });
    const xml = response.ok ? await response.text() : '';
    wms.layers = imageryLayer(xml) ?? '0';
    const systems = new Set([...xml.matchAll(/<(?:SRS|CRS)>([^<]+)<\/(?:SRS|CRS)>/g)].flatMap(match => match[1].trim().split(/\s+/)).map(code => code.toUpperCase()));
    wms.srs = systems.has('EPSG:3857') ? 'EPSG:3857' : systems.has('EPSG:900913') ? 'EPSG:900913' : 'EPSG:4326';
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    wms.layers = '0'; wms.srs = 'EPSG:4326';
  }
}
/** Tiles (zoom/x/y) covering an S-JTSK extent at a zoom. */
export function tilesFor(extent: Extent, zoom: number, tile: number) {
  const corners = [[extent[0], extent[1]], [extent[2], extent[1]], [extent[0], extent[3]], [extent[2], extent[3]]].map(([e, n]) => {
    const [lat, lon] = sjtskToWgs84(e, n);
    return mercatorPixel(lat, lon, zoom, tile);
  });
  const x0 = Math.floor(Math.min(...corners.map(c => c[0])) / tile), x1 = Math.floor(Math.max(...corners.map(c => c[0])) / tile);
  const y0 = Math.floor(Math.min(...corners.map(c => c[1])) / tile), y1 = Math.floor(Math.max(...corners.map(c => c[1])) / tile);
  const tiles: [number, number, number][] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles.push([zoom, x, y]);
  return tiles;
}
/** Survey stations in cells of this size (metres), for finding the tiles near them. */
const STATION_CELL = 50;
/**
 * Sharpness kept on the device, by distance from the nearest survey station: the whole
 * surface at about 3 m/px, within 1 km at 1.6 m/px, within 250 m at 0.8 m/px and within
 * 100 m at 0.4 m/px (each the next zoom of the service's tiles).
 */
export const OFFLINE_BANDS: [metresPerPixel: number, distance: number][] = [[1.6, 1000], [.8, 250], [.4, 100]];
export const OFFLINE_BASE = 3.2;
/**
 * The tiles to keep on the device for a surface: every zoom from `low` up to the base over
 * the whole surface, and the sharper zooms only for tiles near survey stations (x, y pairs),
 * lowest zooms first, each tile once. Also the sharpest zoom kept anywhere on each piece.
 * With `whole`, the sharpest zoom over the whole surface instead (Max quality).
 */
export function offlineTiles(service: XyzService, pieces: { key: string; extent: Extent }[], stations: Float64Array, low: number, latitude: number, whole = false) {
  const tile = tileTemplate(service).size;
  const zoomOf = (metres: number) => Math.max(low, Math.min(service.maxZoom, zoomFor(metres, latitude, tile, service.maxZoom)));
  const seen = new Set<string>(), tiles: [number, number, number][] = [];
  const add = (t: [number, number, number]) => { const key = t.join('/'); if (!seen.has(key)) { seen.add(key); tiles.push(t); } };
  const base = whole ? service.maxZoom : zoomOf(OFFLINE_BASE);
  for (const piece of pieces) for (let zoom = low; zoom <= base; zoom++) tilesFor(piece.extent, zoom, tile).forEach(add);
  // Stations as occupied cells; each band takes the tiles over the cells grown by its distance.
  const cells = new Set<string>();
  for (let i = 0; i < stations.length; i += 2) cells.add(`${Math.floor(stations[i] / STATION_CELL)},${Math.floor(stations[i + 1] / STATION_CELL)}`);
  const occupied = [...cells].map(cell => cell.split(',').map(Number));
  const [minX, minY, maxX, maxY] = pieces.reduce<Extent>((all, piece) => [Math.min(all[0], piece.extent[0]), Math.min(all[1], piece.extent[1]), Math.max(all[2], piece.extent[2]), Math.max(all[3], piece.extent[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const highest = new Map(pieces.map(piece => [piece.key, base]));
  for (const [metres, distance] of OFFLINE_BANDS) {
    const zoom = zoomOf(metres);
    if (zoom <= base) continue;
    for (const [cx, cy] of occupied) {
      const area: Extent = [Math.max(minX, cx * STATION_CELL - distance), Math.max(minY, cy * STATION_CELL - distance),
        Math.min(maxX, (cx + 1) * STATION_CELL + distance), Math.min(maxY, (cy + 1) * STATION_CELL + distance)];
      if (area[0] >= area[2] || area[1] >= area[3]) continue;
      tilesFor(area, zoom, tile).forEach(add);
      for (const piece of pieces) if (extentGap(piece.extent, area) === 0 && highest.get(piece.key)! < zoom) highest.set(piece.key, zoom);
    }
  }
  return { tiles: tiles.sort((a, b) => a[0] - b[0]), highest };
}

/** Expected download for pieces of a service, in bytes. */
export function downloadEstimate(service: UnderlayService, pieces: Pick<PieceRequest, 'width' | 'height'>[]) {
  return pieces.reduce((sum, piece) => sum + piece.width * piece.height, 0) * service.bytesPerPixel;
}
