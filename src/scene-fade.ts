import type * as THREE from 'three';

/**
 * Fading a part of the model in or out between animation views: its materials drawn see-through
 * with their opacity times `amount`, and put back as they were with undefined.
 */
const kept = new WeakMap<THREE.Material, { opacity: number; transparent: boolean; uniform?: number }>();
/** A shader's own opacity uniform (the preview points of large models), which the material's opacity does not reach. */
const opacityUniform = (material: THREE.Material) => (material as THREE.ShaderMaterial).uniforms?.opacity as { value: number } | undefined;
export function fadeMaterial(material: THREE.Material, amount: number | undefined) {
  const original = kept.get(material);
  if (amount === undefined) {
    if (!original) return;
    kept.delete(material);
    if (material.transparent !== original.transparent) { material.transparent = original.transparent; material.needsUpdate = true; }
    material.opacity = original.opacity;
    const uniform = opacityUniform(material); if (uniform && original.uniform !== undefined) uniform.value = original.uniform;
    return;
  }
  const base = original ?? { opacity: material.opacity, transparent: material.transparent, uniform: opacityUniform(material)?.value };
  if (!original) kept.set(material, base);
  const transparent = base.transparent || amount < 1;
  if (material.transparent !== transparent) { material.transparent = transparent; material.needsUpdate = true; }
  material.opacity = base.opacity * Math.max(0, Math.min(1, amount));
  const uniform = opacityUniform(material); if (uniform && base.uniform !== undefined) uniform.value = base.uniform * Math.max(0, Math.min(1, amount));
}
/** Every material under `root`. */
export function fadeObject(root: THREE.Object3D, amount: number | undefined) {
  root.traverse(object => {
    const material = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const item of Array.isArray(material) ? material : material ? [material] : []) fadeMaterial(item, amount);
  });
}
