import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import * as THREE from 'three';
import { Presentation, type AnimationEffect } from '../src/presentation';
import { WaterEffects, flowPath, lineLength, planArea, rainHeight, rainSpeed } from '../src/water-effects';
import { autoHandles, curveHandles, downhill, drape, mirrorHandle, sampleCurve, sampleFlat } from '../src/water-curve';

beforeEach(() => { vi.stubGlobal('DOMParser', DOMParser); vi.stubGlobal('XMLSerializer', XMLSerializer); });

const camera = { facing: 0, tilt: 30, center: [0, 0, 0] as [number, number, number], distance: 100, focus: 100, perspective: true };
const rain: AnimationEffect = { kind: 'rain', points: [[0, 0, 500], [100, 0, 500], [100, 100, 520], [0, 100, 510]], from: 1, to: 2, intensity: 3, name: 'Burka' };
const flow: AnimationEffect = { kind: 'flow', points: [[0, 0, 400], [30, 40, 395], [30, 100, 390]], from: 0, to: 2, intensity: 2, width: 1.5, duration: 6, colour: 'muddy', delay: 2, ground: 'under',
  handles: [[[0, 0, 0], [10, 13, -1]], [[-5, -15, 1], [5, 15, -1]], [[0, -20, 1], [0, 0, 0]]] };
const drizzle: AnimationEffect = { ...rain, intensity: 0, name: undefined };

describe('water effects in an animation', () => {
  it('keeps rain and flow in the .lxa and with their views', () => {
    const document = Presentation.create();
    for (let i = 0; i < 3; i++) document.add(camera, false, {});
    const { name: _name, ...quiet } = drizzle;
    document.setEffects([rain, flow, quiet]);
    const reopened = Presentation.parse(document.xml());
    expect(reopened.effects()).toEqual([rain, flow, quiet]);
    reopened.setEffects([rain, flow]);
    // A view added before them moves them on; removing it brings them back.
    reopened.add(camera, false, {}, -1);
    expect(reopened.effects().map(effect => [effect.from, effect.to])).toEqual([[2, 3], [1, 3]]);
    reopened.remove(0);
    expect(reopened.effects().map(effect => [effect.from, effect.to])).toEqual([[1, 2], [0, 2]]);
    reopened.move(1, 1);
    expect(reopened.effects()[0]).toMatchObject({ from: 1, to: 2 });
    expect(reopened.labels()).toEqual([]);
  });

  it('measures the area and the line', () => {
    expect(planArea(rain.points)).toBe(10_000);
    expect(lineLength(flow.points)).toBeCloseTo(Math.hypot(30, 40, 5) + Math.hypot(0, 60, 5), 6);
    expect(rainHeight(rain)).toBe(35);
    expect(rainHeight({ ...rain, height: 80 })).toBe(80);
  });

  it('draws the same drops and streaks for the same moment, on the terrain', () => {
    const origin = new THREE.Vector3(0, 0, 400), heightAt = (east: number, north: number) => 480 + east * .1 + north * 0;
    const positions = (effects: WaterEffects) => {
      const arrays: number[] = [];
      effects.group.traverse(object => { if (object instanceof THREE.LineSegments) arrays.push(...(object.geometry.attributes.position.array as Float32Array)); });
      return arrays;
    };
    const a = new WaterEffects(), b = new WaterEffects();
    expect(a.show([{ effect: rain, alpha: 1, key: '0' }, { effect: flow, alpha: .5, key: '1' }], 12.3, origin, heightAt)).toBe(true);
    b.show([{ effect: rain, alpha: 1, key: '0' }, { effect: flow, alpha: .5, key: '1' }], 12.3, origin, heightAt);
    expect(positions(a)).toEqual(positions(b));
    a.show([{ effect: rain, alpha: 1, key: '0' }, { effect: flow, alpha: .5, key: '1' }], 12.5, origin, heightAt);
    expect(positions(a)).not.toEqual(positions(b));
    // Every drop is above the ground under it and inside the area.
    const drops = a.group.children[0] as THREE.LineSegments, array = drops.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < array.length; i += 6) {
      expect(array[i + 2]).toBeGreaterThanOrEqual(80 - 1e-3);
      expect(array[i + 1]).toBeGreaterThanOrEqual(0); expect(array[i + 1]).toBeLessThanOrEqual(100);
    }
    expect(a.show([], 13, origin, heightAt)).toBe(true);
    expect(a.group.children).toHaveLength(0);
    expect(a.show([], 13, origin, heightAt)).toBe(false);
    // The same moment again (water stopped): nothing to draw again.
    b.show([{ effect: rain, alpha: 1, key: '0' }], 12.3, origin, heightAt);
    expect(b.show([{ effect: rain, alpha: 1, key: '0' }], 12.3, origin, heightAt)).toBe(false);
  });

  it('makes a smooth Bézier curve through the points, with handles that stay opposite', () => {
    const points: [number, number, number][] = [[0, 0, 0], [10, 0, 0], [20, 10, 0]];
    const smooth = autoHandles(points);
    smooth[1].flat().forEach((value, i) => expect(value).toBeCloseTo([-20 / 6, -10 / 6, 0, 20 / 6, 10 / 6, 0][i], 9));
    smooth[0][1].forEach((value, i) => expect(value).toBeCloseTo([10 / 3, 0, 0][i], 9));
    const samples = sampleCurve(points, smooth, 1);
    expect(samples[0]).toEqual(points[0]);
    expect(samples[samples.length - 1]).toEqual(points[2]);
    expect(samples.some(point => Math.hypot(point[0] - 10, point[1]) < 1e-9)).toBe(true);
    // A smooth curve about as long as the broken line through the points.
    expect(lineLength(samples)).toBeGreaterThan(10);
    expect(lineLength(samples)).toBeLessThan((10 + Math.hypot(10, 10)) * 1.05);
    // Moving a wing turns the other one opposite, keeping its length.
    const [before, after] = mirrorHandle(smooth[1], 1, [0, 4, 0]);
    expect(after).toEqual([0, 4, 0]);
    expect(before[0]).toBeCloseTo(0, 9); expect(before[1]).toBeCloseTo(-Math.hypot(20 / 6, 10 / 6), 9);
    // Handles set by hand are kept, the others follow the points.
    const kept = curveHandles(points, [[[0, 0, 0], [1, 1, 1]], [[-1, 0, 0], [1, 0, 0]], [[0, 0, 0], [0, 0, 0]]], [true, false, false]);
    expect(kept[0]).toEqual([[0, 0, 0], [1, 1, 1]]); expect(kept[1]).toEqual(autoHandles(points)[1]);
    expect(drape([[1, 2, 50]], () => 10)).toEqual([[1, 2, 10.15]]);
    expect(drape([[1, 2, 50]], () => undefined)).toEqual([[1, 2, 50]]);
  });

  it('shows a flow under the surface through the transparent terrain unless told not to', () => {
    const origin = new THREE.Vector3(0, 0, 400), order = (effect: AnimationEffect) => {
      const effects = new WaterEffects(); effects.show([{ effect, alpha: 1, key: '0' }], 1, origin, () => undefined);
      const orders: number[] = []; effects.group.traverse(object => { if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) orders.push(object.renderOrder); }); return orders;
    };
    expect(order(flow).every(value => value < 1)).toBe(true);
    expect(order({ ...flow, through: false }).every(value => value > 2)).toBe(true);
    expect(order({ ...flow, ground: 'surface' }).every(value => value > 2)).toBe(true);
    const document = Presentation.create(); document.add(camera, false, {});
    document.setEffects([{ ...flow, from: 0, to: 0, through: false }]);
    expect(Presentation.parse(document.xml()).effects()[0].through).toBe(false);
  });

  it('lays a flow on the surface on the terrain, and keeps one under it in space', () => {
    const terrain = (east: number) => 300 + east;
    const under = flowPath(flow, terrain), surface = flowPath({ ...flow, ground: 'surface' }, terrain);
    expect(under[0]).toEqual([0, 0, 400]);
    expect(surface.every(([x, , z]) => Math.abs(z - (300 + x + .15)) < 1e-9)).toBe(true);
    // Under the surface the height goes straight from point to point: never above the higher of two points.
    for (const [x, y, z] of under) expect(z).toBeLessThanOrEqual(400 + 1e-9);
    expect(under[under.length - 1]).toEqual(flow.points[2]);
    // As a Bézier curve in 3D the handles lift it too: here above both of its points.
    const lifted: AnimationEffect = { ...flow, points: [[0, 0, 400], [0, 30, 390]], handles: [[[0, 0, 0], [0, 10, 12]], [[0, -10, 12], [0, 0, 0]]] };
    expect(Math.max(...flowPath({ ...lifted, heights: 'curve' }).map(point => point[2]))).toBeGreaterThan(400);
    expect(Math.max(...flowPath(lifted).map(point => point[2]))).toBeCloseTo(400, 9);
  });

  it('hides flowing water where the terrain stands in front of it, and only when told to', () => {
    const origin = new THREE.Vector3(0, 0, 400), straight: AnimationEffect = { ...flow, ground: 'surface', points: [[0, 0, 400], [0, 100, 400]], handles: undefined, delay: undefined };
    const alphas = (effect: AnimationEffect, key = 'a') => {
      const effects = new WaterEffects(), tested: number[] = [];
      effects.show([{ effect, alpha: 1, key: '0' }], 3, origin, () => undefined, { key, hides: ([, north]) => { tested.push(north); return north > 50; } });
      const streaks = effects.group.children[0].children[1] as THREE.LineSegments, positions = streaks.geometry.attributes.position.array, colours = streaks.geometry.attributes.color.array;
      const hidden: number[] = [], shown: number[] = [];
      for (let i = 0; i < positions.length / 6; i++) (positions[i * 6 + 1] > 60 ? hidden : positions[i * 6 + 1] < 40 && positions[i * 6 + 1] > 10 ? shown : []).push(colours[i * 8 + 3]);
      return { hidden, shown, tested: tested.length };
    };
    const hiding = alphas(straight);
    expect(hiding.tested).toBeGreaterThan(10); expect(hiding.tested).toBeLessThanOrEqual(161);
    expect(Math.max(...hiding.hidden)).toBe(0);
    expect(Math.min(...hiding.shown)).toBeGreaterThan(0);
    const showing = alphas({ ...straight, hide: false });
    expect(showing.tested).toBe(0);
    expect(Math.min(...showing.hidden)).toBeGreaterThan(0);
    const document = Presentation.create(); document.add(camera, false, {});
    document.setEffects([{ ...straight, from: 0, to: 0, hide: false }]);
    expect(Presentation.parse(document.xml()).effects()[0].hide).toBe(false);
  });

  it('makes the water flow downhill', () => {
    expect(downhill([[0, 0, 10], [1, 0, 12], [2, 0, 8], [3, 0, 9]])).toEqual([[0, 0, 10], [1, 0, 10], [2, 0, 8], [3, 0, 8]]);
    const flat = sampleFlat([[0, 0, 10], [10, 0, 0], [20, 10, -5]], autoHandles([[0, 0, 10], [10, 0, 0], [20, 10, -5]]), 1);
    for (let i = 1; i < flat.length; i++) expect(flat[i][2]).toBeLessThanOrEqual(flat[i - 1][2] + 1e-9);
  });

  it('lets drizzle fall slower and finer than rain, at a speed that does not grow with the height', () => {
    const origin = new THREE.Vector3(0, 0, 400), heightAt = () => 480;
    const fall = (effect: AnimationEffect) => {
      const effects = new WaterEffects();
      const heads = (seconds: number) => { effects.show([{ effect, alpha: 1, key: '0' }], seconds, origin, heightAt); return Array.from((effects.group.children[0] as THREE.LineSegments).geometry.attributes.position.array as Float32Array).filter((_, i) => i % 6 === 2); };
      const a = heads(10), b = heads(10.05);
      // The median drop's fall in 0.05 s (some start again at the top meanwhile).
      const drops = a.map((z, i) => z - b[i]).filter(drop => drop > 0).sort((x, y) => x - y);
      return drops[Math.floor(drops.length / 2)] / .05;
    };
    const low = fall({ ...rain, height: 20 }), high = fall({ ...rain, height: 200 });
    // 100 m across: 100 / 60 times the speed of heavy rain over a small area, high or low.
    expect(rainSpeed(rain)).toBeCloseTo(9 * 100 / 60, 9);
    expect(low / rainSpeed(rain)).toBeCloseTo(1, 1); expect(high / rainSpeed(rain)).toBeCloseTo(1, 1);
    expect(fall({ ...drizzle, height: 20 }) / (3 * 100 / 60)).toBeCloseTo(1, 1);
    const small: AnimationEffect = { ...rain, points: [[0, 0, 500], [40, 0, 500], [40, 40, 500], [0, 40, 500]] };
    expect(rainSpeed(small)).toBe(9);
  });
});
