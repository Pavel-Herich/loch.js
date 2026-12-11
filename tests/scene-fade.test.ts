import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { fadeMaterial, fadeObject } from '../src/scene-fade';

describe('parts of the model fading between views', () => {
  it('draws them see-through as far as they have faded and puts them back', () => {
    const material = new THREE.MeshStandardMaterial({ opacity: .8 });
    const group = new THREE.Group(); group.add(new THREE.Mesh(new THREE.BufferGeometry(), material));
    fadeObject(group, .5);
    expect(material.transparent).toBe(true); expect(material.opacity).toBeCloseTo(.4);
    fadeObject(group, .25); expect(material.opacity).toBeCloseTo(.2);
    fadeObject(group, undefined);
    expect(material.transparent).toBe(false); expect(material.opacity).toBeCloseTo(.8);
  });
  it('reaches a shader\'s own opacity', () => {
    const material = new THREE.ShaderMaterial({ uniforms: { opacity: { value: 1 } } });
    fadeMaterial(material, .3); expect(material.uniforms.opacity.value).toBeCloseTo(.3);
    fadeMaterial(material, undefined); expect(material.uniforms.opacity.value).toBe(1);
  });
});
