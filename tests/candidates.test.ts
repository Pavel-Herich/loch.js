import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { holdsCandidates, keepFieldStatus, parseCandidates, readCandidatePackage, shortName, statusCsv, statusOf, CANDIDATE_FILE } from '../src/candidates';
import { createZip, zipDirectory, zipEntry, zipNames } from '../src/zip';

const geojson = (extra: Record<string, unknown> = {}) => JSON.stringify({
  type: 'FeatureCollection', name: 'zavrtova', crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::5514' } },
  anlidar: { format: 1, app: 'AnLidar', version: 'v2.3', area: 'zavrtova.las', created: '2026-11-29T09:53:10.103Z' },
  features: [
    { type: 'Feature', id: 'zavrtova_12', geometry: { type: 'Point', coordinates: [-379899.5, -1203756.15, 1657.91] },
      properties: { id: 'zavrtova_12', name: 'zavrtova_12', kind: 'below_terrain', status: 'interesting', note: 'vchod? žľab', depth_m: 1.56, points: 53, ratio: 8.1, images: ['img/zavrtova_12_profile.jpg', 'img/missing.jpg'], ...extra } },
    { type: 'Feature', id: 'zavrtova_Z1', geometry: { type: 'Point', coordinates: [-379899.81, -1203756.75, 1658.11] },
      properties: { id: 'zavrtova_Z1', name: 'zavrtova_Z1', kind: 'tilted_sinkhole', status: 'open', depth_m: 1.7, slope_deg: 20 } },
    { type: 'Feature', geometry: { type: 'Point', coordinates: [12.5, 3.1] }, properties: { name: 'local, not S-JTSK' } },
  ],
});
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
async function pack(text = geojson()) {
  const blob = createZip([{ name: CANDIDATE_FILE, data: new TextEncoder().encode(text) }, { name: 'img/zavrtova_12_profile.jpg', data: jpeg }]);
  return Object.assign(new Blob([await blob.arrayBuffer()], { type: 'application/zip' }), { name: 'zavrtova_loch.zip' });
}

describe('LiDAR candidates from AnLidar', () => {
  it('reads candidates in EPSG:5514 with their values, ASCII only', () => {
    const list = parseCandidates(geojson(), 'zavrtova');
    expect(list.map(c => c.id)).toEqual(['zavrtova_12', 'zavrtova_Z1']);
    expect(list[0]).toMatchObject({ kind: 'below_terrain', status: 'interesting', note: 'vchod? zlab', east: -379899.5, north: -1203756.15, z: 1657.91, depth: 1.56 });
    expect(list[0].values).toContainEqual(['Depth', '1.56 m']);
    expect(list[1].values).toContainEqual(['Slope', '20°']);
  });

  it('converts WGS 84 coordinates when the package has no S-JTSK crs', () => {
    const text = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [19.5822, 49.0109, 900] }, properties: { name: 'a' } }] });
    const [candidate] = parseCandidates(text, 'x');
    expect(candidate.east).toBeLessThan(-370_000); expect(candidate.north).toBeLessThan(-1_190_000);
  });

  it('imports a package with its images, dropping missing ones', async () => {
    const file = await pack();
    expect(await zipNames(file)).toEqual([CANDIDATE_FILE, 'img/zavrtova_12_profile.jpg']);
    const { set, images } = await readCandidatePackage(file, new Date('2026-11-29T10:00:00Z'));
    expect(set).toMatchObject({ id: 'zavrtova', name: 'zavrtova', visible: true, source: 'AnLidar v2.3, zavrtova.las, 2026-11-29' });
    expect(set.candidates[0].images).toEqual(['img/zavrtova_12_profile.jpg']);
    expect([...images.keys()]).toEqual(['img/zavrtova_12_profile.jpg']);
    expect(new Uint8Array(await images.get('img/zavrtova_12_profile.jpg')!.arrayBuffer())).toEqual(jpeg);
    expect(shortName(set, set.candidates[1])).toBe('Z1');
  });

  it('keeps statuses set in the field when the same package comes again', async () => {
    const first = (await readCandidatePackage(await pack())).set;
    first.candidates[1].fieldStatus = 'excluded'; first.candidates[1].fieldDate = '2026-11-30T08:00:00.000Z'; first.visible = false;
    const again = keepFieldStatus((await readCandidatePackage(await pack())).set, first);
    expect(statusOf(again.candidates[0])).toBe('interesting');
    expect(statusOf(again.candidates[1])).toBe('excluded');
    expect(again.visible).toBe(false);
    expect(statusCsv([again]).split('\r\n')[2]).toBe('zavrtova;zavrtova_Z1;tilted_sinkhole;excluded;excluded;2026-11-30T08:00:00.000Z;-379899.81;-1203756.75;1658.11');
  });

  it('finds the package inside a whole AnLidar export (folder, .th, point clouds, *_loch.zip)', async () => {
    const inner = new Uint8Array(await (await pack()).arrayBuffer());
    const cloud = new Uint8Array(3_000_000).fill(7);
    const whole = createZip([
      { name: 'zavrtova/zavrtova.th', data: new TextEncoder().encode('survey zavrtova') },
      { name: 'zavrtova/zavrtova_12/zavrtova_12.laz', data: cloud },
      { name: 'zavrtova/zavrtova_loch.zip', data: inner },
    ]);
    const file = Object.assign(new Blob([await whole.arrayBuffer()]), { name: 'zavrtova.zip' });
    expect(holdsCandidates(await zipNames(file))).toBe(true);
    const { set, images } = await readCandidatePackage(file);
    expect(set.name).toBe('zavrtova');
    expect(set.candidates).toHaveLength(2);
    expect([...images.keys()]).toEqual(['img/zavrtova_12_profile.jpg']);
  });

  it('reads a package unpacked into a folder and zipped again', async () => {
    const zip = createZip([
      { name: 'zavrtova_loch/candidates.geojson', data: new TextEncoder().encode(geojson()) },
      { name: 'zavrtova_loch/img/zavrtova_12_profile.jpg', data: jpeg },
    ]);
    const { set, images } = await readCandidatePackage(Object.assign(new Blob([await zip.arrayBuffer()]), { name: 'zavrtova_loch.zip' }));
    expect(set.candidates[0].images).toEqual(['img/zavrtova_12_profile.jpg']);
    expect(images.size).toBe(1);
  });

  it('reads deflated entries from the end of the file only', async () => {
    const file = new Blob([readFileSync(new URL('./fixtures/dmr.zip', import.meta.url))]);
    const items = await zipDirectory(file);
    const tif = items.find(item => /\.tiff?$/i.test(item.name))!;
    expect(tif.method).toBe(8);
    const data = await zipEntry(file, tif);
    expect([data[0], data[1]]).toEqual([0x49, 0x49]);
    expect(holdsCandidates(items.map(item => item.name))).toBe(false);
  });

  it('reads a real AnLidar package (ANLIDAR_PACKAGE)', async () => {
    const zip = process.env.ANLIDAR_PACKAGE;
    if (!zip) return;
    const { set, images } = await readCandidatePackage(Object.assign(new Blob([readFileSync(zip)]), { name: zip.split('/').pop() }));
    console.log(set.name, set.candidates.length, images.size, set.candidates.map(c => `${c.id} ${c.kind} ${c.status} ${c.images.length}`));
  });

  it('rejects a ZIP without candidates', async () => {
    const blob = createZip([{ name: 'dmr.tif', data: jpeg }]);
    await expect(readCandidatePackage(Object.assign(new Blob([await blob.arrayBuffer()]), { name: 'dmr.zip' }))).rejects.toThrow(/No candidates.geojson/);
  });
});
