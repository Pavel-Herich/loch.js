import { DOMParser } from '@xmldom/xmldom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { customService, guessType, layersFile, parseWmsCapabilities, parseWmtsCapabilities, pickFormat, readLayersFile, serviceAddress, type CustomLayer } from '../src/custom-layers';
import { tileUrl, withQuery, wmsTileUrl, type XyzService } from '../src/underlay';

beforeEach(() => { vi.stubGlobal('DOMParser', DOMParser); });

const WMS = `<?xml version="1.0"?><WMS_Capabilities version="1.3.0" xmlns="http://www.opengis.net/wms">
<Service><Name>WMS</Name><Title>Karst map</Title></Service>
<Capability><Request><GetMap><Format>image/png</Format><Format>image/jpeg</Format></GetMap></Request>
<Layer><Title>Root</Title><CRS>EPSG:5514</CRS><CRS>EPSG:4326</CRS><CRS>EPSG:3857</CRS>
  <Layer><Name>caves</Name><Title>Caves</Title><Attribution><Title>© Karst survey</Title></Attribution></Layer>
  <Layer><Title>Group</Title><Layer><Name>sinkholes</Name><Title>Sinkholes</Title></Layer></Layer>
</Layer></Capability></WMS_Capabilities>`;

const WMTS = `<?xml version="1.0"?><Capabilities xmlns="http://www.opengis.net/wmts/1.0" xmlns:ows="http://www.opengis.net/ows/1.1" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.0.0">
<ows:ServiceIdentification><ows:Title>Basemap</ows:Title></ows:ServiceIdentification>
<Contents>
 <Layer><ows:Title>Grey map</ows:Title><ows:Identifier>grau</ows:Identifier>
  <Style isDefault="true"><ows:Identifier>normal</ows:Identifier></Style><Format>image/png</Format>
  <Dimension><ows:Identifier>Time</ows:Identifier><Default>2024</Default><Value>2024</Value></Dimension>
  <TileMatrixSetLink><TileMatrixSet>google3857</TileMatrixSet></TileMatrixSetLink>
  <ResourceURL format="image/png" resourceType="tile" template="https://maps.example.at/grau/{Style}/{Time}/{TileMatrixSet}/{TileMatrix}/{TileRow}/{TileCol}.png"/></Layer>
 <Layer><ows:Title>Local grid only</ows:Title><ows:Identifier>local</ows:Identifier><Format>image/png</Format>
  <TileMatrixSetLink><TileMatrixSet>local31287</TileMatrixSet></TileMatrixSetLink></Layer>
 <TileMatrixSet><ows:Identifier>google3857</ows:Identifier><ows:SupportedCRS>urn:ogc:def:crs:EPSG::3857</ows:SupportedCRS>
  <TileMatrix><ows:Identifier>EPSG:3857:5</ows:Identifier><ScaleDenominator>17471320.75</ScaleDenominator><TopLeftCorner>-20037508.3428 20037508.3428</TopLeftCorner><TileWidth>256</TileWidth><TileHeight>256</TileHeight><MatrixWidth>32</MatrixWidth><MatrixHeight>32</MatrixHeight></TileMatrix>
  <TileMatrix><ows:Identifier>EPSG:3857:6</ows:Identifier><ScaleDenominator>8735660.37</ScaleDenominator><TopLeftCorner>-20037508.3428 20037508.3428</TopLeftCorner><TileWidth>256</TileWidth><TileHeight>256</TileHeight><MatrixWidth>64</MatrixWidth><MatrixHeight>64</MatrixHeight></TileMatrix>
 </TileMatrixSet>
 <TileMatrixSet><ows:Identifier>local31287</ows:Identifier><ows:SupportedCRS>urn:ogc:def:crs:EPSG::31287</ows:SupportedCRS>
  <TileMatrix><ows:Identifier>0</ows:Identifier><TopLeftCorner>100000 600000</TopLeftCorner><TileWidth>256</TileWidth><MatrixWidth>2</MatrixWidth></TileMatrix>
 </TileMatrixSet>
</Contents></Capabilities>`;

describe('custom map layers', () => {
  it('reads the named layers, formats and best coordinate system of a WMS', () => {
    const capabilities = parseWmsCapabilities(WMS);
    expect(capabilities.title).toBe('Karst map');
    expect(capabilities.layers).toEqual([{ name: 'caves', title: 'Caves' }, { name: 'sinkholes', title: 'Sinkholes' }]);
    expect(capabilities.srs).toBe('EPSG:3857');
    expect(capabilities.attribution).toBe('© Karst survey');
    expect(pickFormat(capabilities.formats, false)).toBe('image/jpeg');
    expect(pickFormat(capabilities.formats, true)).toBe('image/png');
    expect(parseWmsCapabilities(WMS.replace('<CRS>EPSG:3857</CRS>', '').replace('<CRS>EPSG:4326</CRS>', '')).srs).toBe('EPSG:5514');
    expect(parseWmsCapabilities(WMS.replace(/<CRS>[^<]*<\/CRS>/g, '')).srs).toBeUndefined();
    expect(() => parseWmsCapabilities('<ServiceExceptionReport><ServiceException>Layer not found</ServiceException></ServiceExceptionReport>')).toThrow('Layer not found');
  });

  it('turns the Web Mercator layers of a WMTS into tile URLs and leaves the others out', () => {
    const { title, layers, skipped } = parseWmtsCapabilities(WMTS, 'https://maps.example.at/WMTSCapabilities.xml');
    expect(title).toBe('Basemap');
    expect(skipped).toBe(1);
    expect(layers).toHaveLength(1);
    const [grey] = layers;
    expect(grey.url).toBe('https://maps.example.at/grau/normal/2024/google3857/{z}/{y}/{x}.png');
    expect([grey.minZoom, grey.maxZoom, grey.tileSize]).toEqual([5, 6, 256]);
    expect(grey.zoomIds).toEqual({ 5: 'EPSG:3857:5', 6: 'EPSG:3857:6' });
    const service = customService({ id: 'custom-a', title: 'Grey', type: 'wmts', url: grey.url, role: 'base', attribution: '', offline: false, minZoom: 5, maxZoom: 6, tileSize: 256, zoomIds: grey.zoomIds }) as XyzService;
    expect(tileUrl(service, 6, 35, 22)).toBe('https://maps.example.at/grau/normal/2024/google3857/EPSG:3857:6/22/35.png');
  });

  it('builds key-value tile requests for a WMTS without URL templates', () => {
    const plain = WMTS.replace(/<ResourceURL[^>]*\/>/, '').replace(/EPSG:3857:(\d)/g, '$1');
    const [grey] = parseWmtsCapabilities(plain, 'https://maps.example.at/wmts?REQUEST=GetCapabilities&SERVICE=WMTS').layers;
    expect(grey.zoomIds).toBeUndefined();
    expect(grey.url).toBe('https://maps.example.at/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=grau&STYLE=normal&TILEMATRIXSET=google3857&FORMAT=image%2Fpng&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}');
  });

  it('fills the usual extras of tile URLs', () => {
    const service = customService({ id: 'custom-b', title: 'OSM', type: 'xyz', url: 'https://{s}.tile.example.org/{z}/{x}/{-y}.png{r}', role: 'base', attribution: '© OSM', offline: false, minZoom: 0, maxZoom: 19, tileSize: 256 }) as XyzService;
    expect(tileUrl(service, 3, 4, 1)).toBe('https://c.tile.example.org/3/4/6.png');
    expect(service.exclusive).toBe(true);
    expect(service.credits).toEqual([{ text: '© OSM' }]);
  });

  it('asks a WMS for transparent Web Mercator tiles when it is an overlay', () => {
    const service = customService({ id: 'custom-c', title: 'Caves', type: 'wms', url: 'https://example.org/wms?map=karst', layers: 'caves,sinkholes', format: 'image/png', srs: 'EPSG:3857', role: 'overlay', attribution: '', offline: false, minZoom: 0, maxZoom: 20, tileSize: 256 }) as XyzService;
    expect(service.exclusive).toBe(false);
    const url = new URL(wmsTileUrl(service.wms!, 256, 1, 0, 0));
    expect(url.searchParams.get('map')).toBe('karst');
    expect(url.searchParams.get('LAYERS')).toBe('caves,sinkholes');
    expect(url.searchParams.get('SRS')).toBe('EPSG:3857');
    expect(url.searchParams.get('TRANSPARENT')).toBe('TRUE');
    expect(url.searchParams.get('BBOX')).toBe('-20037508.343,0.000,0.000,20037508.343');
    expect(customService({ ...service, type: 'wms', url: 'https://example.org/wms', layers: 'gm', srs: 'EPSG:5514', role: 'base', attribution: '', offline: false, minZoom: 0, maxZoom: 20, tileSize: 256 } as CustomLayer).kind).toBe('wms');
  });

  it('guesses the service and cleans its address', () => {
    expect(guessType('https://tile.example.org/{z}/{x}/{y}.png')).toBe('xyz');
    expect(guessType('https://example.org/wmts/1.0.0/WMTSCapabilities.xml')).toBe('wmts');
    expect(guessType('https://example.org/geoserver/ows')).toBe('wms');
    expect(serviceAddress('https://example.org/wms?map=karst&SERVICE=WMS&REQUEST=GetCapabilities')).toBe('https://example.org/wms?map=karst');
    expect(withQuery('https://example.org/wms?', { A: '1' })).toBe('https://example.org/wms?A=1');
    expect(withQuery('https://example.org/wms?map=x', { A: '1' })).toBe('https://example.org/wms?map=x&A=1');
  });

  it('shares layers as a file and adds only the new ones', () => {
    const layer: CustomLayer = { id: 'custom-x', title: 'OSM', type: 'xyz', url: 'https://tile.example.org/{z}/{x}/{y}.png', role: 'base', attribution: '© OSM', offline: false, minZoom: 0, maxZoom: 19, tileSize: 256 };
    const file = layersFile([layer]);
    expect(file).not.toContain('custom-x');
    expect(readLayersFile(file, [layer])).toEqual([]);
    const [added] = readLayersFile(file, []);
    expect(added.id).toMatch(/^custom-/);
    expect({ ...added, id: layer.id }).toEqual(layer);
    expect(() => readLayersFile('{"layers":[]}', [])).toThrow('not a map layers file');
  });
});
