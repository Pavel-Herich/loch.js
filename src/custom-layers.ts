import { withQuery, type UnderlayService } from './underlay';

/**
 * Map layers the user adds from any web service: WMS, WMTS or a tile URL ({z}/{x}/{y}).
 * They are kept in this browser, shown like the built-in maps, and can be shared as a small
 * file. Every service is asked in Web Mercator or WGS 84 (or S-JTSK when that is all a WMS
 * offers), so the same layer works wherever the model can be placed on the globe.
 */
export type CustomLayerType = 'wms' | 'wmts' | 'xyz';
export type CustomLayer = {
  id: string; title: string; type: CustomLayerType;
  /** WMS: the service address; WMTS and tiles: the tile URL with {z}, {x} and {y}. */
  url: string;
  /** WMS: comma-separated layer names; WMTS: the layer identifier (for showing it again). */
  layers?: string;
  /** WMS: image format and the coordinate system asked. */
  format?: string; srs?: string;
  /** Base map (one shown at a time, opaque) or overlay (transparent, over the base maps). */
  role: 'base' | 'overlay';
  attribution: string;
  /** Tiles are saved on the device for use without a signal (only where the provider allows it). */
  offline: boolean;
  minZoom: number; maxZoom: number; tileSize: number;
  /** WMTS: the tile matrix identifier for each zoom, where it is not the zoom itself. */
  zoomIds?: Record<number, string>;
};

const LIST = 'loch.js-custom-layers';
export function customLayers(): CustomLayer[] {
  try {
    const layers = JSON.parse(localStorage.getItem(LIST) ?? '[]') as unknown;
    return Array.isArray(layers) ? layers.filter(validLayer) : [];
  } catch { return []; }
}
export function saveCustomLayers(layers: CustomLayer[]) {
  try { localStorage.setItem(LIST, JSON.stringify(layers)); return true; } catch { return false; }
}
let made = 0;
export const newLayerId = () => `custom-${Date.now().toString(36)}${(made++).toString(36)}`;

function validLayer(value: unknown): value is CustomLayer {
  const layer = value as CustomLayer;
  return Boolean(layer) && typeof layer.id === 'string' && typeof layer.url === 'string' && /^https?:\/\//i.test(layer.url)
    && ['wms', 'wmts', 'xyz'].includes(layer.type) && typeof layer.title === 'string';
}

/** A custom layer as a map service like the built-in ones. */
export function customService(layer: CustomLayer): UnderlayService {
  const overlay = layer.role === 'overlay', attribution = layer.attribution.trim();
  const common = {
    id: layer.id, title: layer.title || 'Map layer', attribution, credits: [{ text: attribution || layer.title || 'Map layer' }],
    opacity: overlay ? .6 : 1, storeAs: layer.id,
  };
  // A WMS that only knows S-JTSK: one image over the surface, like the geological map.
  if (layer.type === 'wms' && layer.srs === 'EPSG:5514') return {
    ...common, kind: 'wms', url: layer.url, layers: layer.layers ?? '', format: layer.format ?? 'image/png', transparent: overlay, bytesPerPixel: .3,
  };
  return {
    ...common, kind: 'xyz', url: layer.type === 'wms' ? '' : layer.url, tileSize: layer.tileSize || 256,
    minZoom: layer.minZoom, maxZoom: layer.maxZoom, onDemand: true, offline: layer.offline, offlineMax: layer.offline,
    tileBytes: overlay ? 20_000 : 40_000, bytesPerPixel: overlay ? .25 : .4, levels: [.4, 1.6, 6.5],
    exclusive: !overlay, transparent: overlay, zoomIds: layer.zoomIds,
    wms: layer.type === 'wms' ? { url: layer.url, layers: layer.layers ?? '', format: layer.format ?? 'image/png', srs: layer.srs ?? 'EPSG:4326', transparent: overlay } : undefined,
  };
}

/** The service address without its own GetCapabilities or GetMap parameters. */
export function serviceAddress(url: string) {
  const [base, query = ''] = url.trim().split('?');
  const kept = query.split('&').filter(part => part && !/^(service|request|version|layers?|styles?|srs|crs|bbox|width|height|format|transparent|tilematrixset|tilematrix|tilerow|tilecol)=/i.test(part));
  return kept.length ? `${base}?${kept.join('&')}` : base;
}
/** What kind of service an address looks like. */
export function guessType(url: string): CustomLayerType {
  if (/\{z\}|\{TileMatrix\}/i.test(url)) return 'xyz';
  if (/wmts/i.test(url)) return 'wmts';
  return 'wms';
}

const children = (element: Element, name: string) => (Array.from(element.childNodes) as Element[]).filter(child => child.nodeType === 1 && child.localName === name);
const text = (element: Element | undefined, name: string) => (element && children(element, name)[0]?.textContent?.trim()) ?? '';

export type WmsLayerChoice = { name: string; title: string };
export type WmsCapabilities = { title: string; layers: WmsLayerChoice[]; formats: string[]; srs?: 'EPSG:3857' | 'EPSG:4326' | 'EPSG:5514'; attribution: string };
/** Named layers, image formats and the best coordinate system of a WMS. */
export function parseWmsCapabilities(xml: string, sjtsk = true): WmsCapabilities {
  const document = new DOMParser().parseFromString(xml, 'text/xml');
  const root = document.getElementsByTagNameNS('*', 'Capability')[0];
  if (!root) {
    const reason = document.getElementsByTagNameNS('*', 'ServiceException')[0]?.textContent?.trim();
    throw new Error(reason ? `The service says: ${reason.slice(0, 160)}` : 'This is not a WMS capabilities document.');
  }
  const service = document.getElementsByTagNameNS('*', 'Service')[0];
  const layers: WmsLayerChoice[] = [];
  const systems = new Set<string>();
  let attribution = '';
  const walk = (layer: Element) => {
    for (const code of [...children(layer, 'SRS'), ...children(layer, 'CRS')].flatMap(element => (element.textContent ?? '').trim().split(/\s+/))) systems.add(code.toUpperCase());
    const name = text(layer, 'Name');
    if (name) layers.push({ name, title: text(layer, 'Title') || name });
    if (!attribution) attribution = text(children(layer, 'Attribution')[0], 'Title');
    for (const child of children(layer, 'Layer')) walk(child);
  };
  for (const layer of children(root, 'Layer')) walk(layer);
  const getMap = Array.from(root.getElementsByTagNameNS('*', 'GetMap'))[0];
  const formats = getMap ? children(getMap, 'Format').map(element => element.textContent?.trim() ?? '').filter(Boolean) : [];
  const srs = systems.has('EPSG:3857') || systems.has('EPSG:900913') ? 'EPSG:3857'
    : systems.has('EPSG:4326') || systems.has('CRS:84') ? 'EPSG:4326' : sjtsk && (systems.has('EPSG:5514') || systems.has('EPSG:102067')) ? 'EPSG:5514' : undefined;
  return { title: text(service, 'Title'), layers, formats, srs, attribution: attribution || text(service, 'AccessConstraints').slice(0, 80) };
}
/** The image format to ask: JPEG for a base map when offered (smaller), PNG for overlays. */
export function pickFormat(formats: string[], overlay: boolean) {
  const has = (type: string) => formats.find(format => format.toLowerCase() === type);
  return (overlay ? has('image/png') ?? has('image/png8') ?? has('image/webp') : has('image/jpeg') ?? has('image/png')) ?? formats.find(format => format.startsWith('image/')) ?? 'image/png';
}
/** The real name of the WMS layer system, for the EPSG:900913 services that do not list 3857. */
export function wmsSrs(capabilities: WmsCapabilities, xml: string) {
  return capabilities.srs === 'EPSG:3857' && !/EPSG:3857/i.test(xml) ? 'EPSG:900913' : capabilities.srs;
}

export type WmtsLayerChoice = { id: string; title: string; url: string; format: string; tileSize: number; minZoom: number; maxZoom: number; zoomIds?: Record<number, string> };
const MERCATOR_EDGE = 20037508.3428;
/**
 * The layers of a WMTS that come in Web Mercator tiles (a tile matrix set in EPSG:3857 with
 * the usual pyramid: 2^z tiles across from the world's top left corner), as tile URLs.
 */
export function parseWmtsCapabilities(xml: string, address: string): { title: string; layers: WmtsLayerChoice[]; skipped: number } {
  const document = new DOMParser().parseFromString(xml, 'text/xml');
  const contents = document.getElementsByTagNameNS('*', 'Contents')[0];
  if (!contents) throw new Error('This is not a WMTS capabilities document.');
  // Each Web Mercator matrix set: its zooms and the identifier of each.
  const sets = new Map<string, { zoomIds: Record<number, string>; tileSize: number; minZoom: number; maxZoom: number }>();
  for (const set of children(contents, 'TileMatrixSet')) {
    const crs = text(set, 'SupportedCRS');
    if (!/3857|900913|3785|102100|GoogleMapsCompatible/i.test(`${crs} ${text(set, 'WellKnownScaleSet')}`)) continue;
    const zoomIds: Record<number, string> = {};
    let tileSize = 0;
    for (const matrix of children(set, 'TileMatrix')) {
      const across = Number(text(matrix, 'MatrixWidth')), width = Number(text(matrix, 'TileWidth'));
      const corner = text(matrix, 'TopLeftCorner').split(/\s+/).map(Number);
      const zoom = Math.log2(across);
      if (!Number.isInteger(zoom) || Math.abs(Math.abs(corner[0]) - MERCATOR_EDGE) > 10 || Math.abs(Math.abs(corner[1]) - MERCATOR_EDGE) > 10) continue;
      if (tileSize && width !== tileSize) continue;
      tileSize = width; zoomIds[zoom] = text(matrix, 'Identifier');
    }
    const zooms = Object.keys(zoomIds).map(Number);
    if (zooms.length) sets.set(text(set, 'Identifier'), { zoomIds, tileSize, minZoom: Math.min(...zooms), maxZoom: Math.max(...zooms) });
  }
  // Tiles by key-value requests when a layer has no URL template.
  const getTile = Array.from(document.getElementsByTagNameNS('*', 'Operation')).find(operation => operation.getAttribute('name') === 'GetTile');
  const kvp = getTile && Array.from(getTile.getElementsByTagNameNS('*', 'Get')).find(get => !/REST/i.test(get.textContent ?? '') || !get.getElementsByTagNameNS('*', 'Constraint').length)?.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
  const layers: WmtsLayerChoice[] = [];
  let skipped = 0;
  for (const layer of children(contents, 'Layer')) {
    const id = text(layer, 'Identifier'), title = text(layer, 'Title') || id;
    const setId = children(layer, 'TileMatrixSetLink').map(link => text(link, 'TileMatrixSet')).find(name => sets.has(name));
    if (!setId) { skipped++; continue; }
    const set = sets.get(setId)!;
    const style = children(layer, 'Style').find(element => element.getAttribute('isDefault') === 'true') ?? children(layer, 'Style')[0];
    const styleId = text(style, 'Identifier') || 'default';
    const formats = children(layer, 'Format').map(element => element.textContent?.trim() ?? '');
    const resource = children(layer, 'ResourceURL').find(element => element.getAttribute('resourceType') === 'tile');
    let url: string, format = resource?.getAttribute('format') ?? formats.find(type => /png/i.test(type)) ?? formats[0] ?? 'image/png';
    if (resource?.getAttribute('template')) {
      url = resource.getAttribute('template')!;
      // Other dimensions (time, elevation): their default value.
      for (const dimension of children(layer, 'Dimension')) url = url.replace(new RegExp(`\\{${text(dimension, 'Identifier')}\\}`, 'gi'), text(dimension, 'Default') || text(dimension, 'Value'));
      url = url.replace(/\{TileMatrixSet\}/gi, setId).replace(/\{Style\}/gi, styleId);
    } else if (kvp || address) {
      format = formats.find(type => /png/i.test(type)) ?? formats[0] ?? 'image/png';
      url = withQuery(kvp || serviceAddress(address), { SERVICE: 'WMTS', REQUEST: 'GetTile', VERSION: '1.0.0', LAYER: id, STYLE: styleId, TILEMATRIXSET: setId, FORMAT: format })
        + '&TILEMATRIX={TileMatrix}&TILEROW={TileRow}&TILECOL={TileCol}';
    } else { skipped++; continue; }
    url = url.replace(/\{TileMatrix\}/gi, '{z}').replace(/\{TileRow\}/gi, '{y}').replace(/\{TileCol\}/gi, '{x}');
    const plain = Object.entries(set.zoomIds).every(([zoom, name]) => name === zoom);
    layers.push({ id, title, url, format, tileSize: set.tileSize, minZoom: set.minZoom, maxZoom: set.maxZoom, zoomIds: plain ? undefined : set.zoomIds });
  }
  const service = document.getElementsByTagNameNS('*', 'ServiceIdentification')[0];
  return { title: text(service, 'Title'), layers, skipped };
}

const FILE_FORMAT = 'loch.js-map-layers';
/** The layers as a file to share (no ids: each device gives its own). */
export function layersFile(layers: CustomLayer[]) {
  return JSON.stringify({ format: FILE_FORMAT, version: 1, layers: layers.map(({ id: _id, ...layer }) => layer) }, null, 2);
}
/** Layers from a shared file, with new ids; the ones already here (same address and layers) are left out. */
export function readLayersFile(json: string, existing: CustomLayer[]) {
  let data: { format?: string; layers?: unknown[] };
  try { data = JSON.parse(json) as typeof data; } catch { throw new Error('This is not a map layers file.'); }
  if (data.format !== FILE_FORMAT || !Array.isArray(data.layers)) throw new Error('This is not a map layers file.');
  const same = (a: CustomLayer, b: CustomLayer) => a.url === b.url && (a.layers ?? '') === (b.layers ?? '');
  const added: CustomLayer[] = [];
  for (const item of data.layers) {
    const layer = { minZoom: 0, maxZoom: 19, tileSize: 256, attribution: '', offline: false, role: 'base', ...(item as object), id: newLayerId() } as CustomLayer;
    if (!validLayer(layer) || existing.some(other => same(other, layer)) || added.some(other => same(other, layer))) continue;
    layer.role = layer.role === 'overlay' ? 'overlay' : 'base';
    added.push(layer);
  }
  return added;
}
