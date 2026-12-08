import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import * as THREE from 'three';
import { Presentation, type AnimationEffect } from '../src/presentation';
import { WaterEffects, lineLength, planArea, rainHeight } from '../src/water-effects';

beforeEach(() => { vi.stubGlobal('DOMParser', DOMParser); vi.stubGlobal('XMLSerializer', XMLSerializer); });

const camera = { facing: 0, tilt: 30, center: [0, 0, 0] as [number, number, number], distance: 100, focus: 100, perspective: true };
const rain: AnimationEffect = { kind: 'rain', points: [[0, 0, 500], [100, 0, 500], [100, 100, 520], [0, 100, 510]], from: 1, to: 2, intensity: 3, name: 'Burka' };
const flow: AnimationEffect = { kind: 'flow', points: [[0, 0, 400], [30, 40, 395], [30, 100, 390]], from: 0, to: 2, intensity: 2, width: 1.5, duration: 6, colour: 'muddy', delay: 2 };

describe('water effects in an animation', () => {
  it('keeps rain and flow in the .lxa and with their views', () => {
    const document = Presentation.create();
    for (let i = 0; i < 3; i++) document.add(camera, false, {});
    document.setEffects([rain, flow]);
    const reopened = Presentation.parse(document.xml());
    expect(reopened.effects()).toEqual([rain, flow]);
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
  });
});
