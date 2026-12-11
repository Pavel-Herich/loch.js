import * as THREE from 'three';
import type { ViewCamera } from './camera';
import { resizeCamera } from './camera';
import type { LargeScene } from './large-scene';
import { ProgressiveView } from './progressive-view';
import type { ImageSize } from './image-size';

export function imageCamera(camera: ViewCamera, size: ImageSize) {
  const copy = camera.clone(); resizeCamera(copy, size.width / size.height); copy.updateMatrixWorld(); return copy;
}

/** Render into an independent framebuffer; never resize or change the live view. */
/** A pause for the page between pieces of work, without the 4 ms or more a timer waits. */
export function nextTask() {
  return new Promise<void>(resolve => { const channel = new MessageChannel(); channel.port1.onmessage = () => { channel.port1.close(); resolve(); }; channel.port2.postMessage(0); });
}
/** The frame on the view's own canvas copied to a page canvas: on the graphics card, nothing read back. */
function copyCanvas(renderer: THREE.WebGLRenderer, size: ImageSize) {
  const canvas = document.createElement('canvas'); canvas.width = size.width; canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create image canvas');
  context.drawImage(renderer.domElement, 0, 0, size.width, size.height, 0, 0, size.width, size.height);
  return canvas;
}
/**
 * The image of the view at `size`. When the view's canvas has been given exactly that size (films do), it is drawn
 * straight on it and copied on the graphics card; otherwise into a render target read back pixel by pixel.
 */
export async function renderImage(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: ViewCamera,
  size: ImageSize, largeScene?: LargeScene, surface?: THREE.Group, signal?: AbortSignal, keepGeometry = false, water?: { under: THREE.Object3D; over: THREE.Object3D }) {
  signal?.throwIfAborted();
  const previous = renderer.getRenderTarget(), autoClear = renderer.autoClear;
  const parents = new Set(largeScene?.geometryBatches().map(mesh => mesh.parent));
  const visibility = [...parents].flatMap(parent => parent?.children ?? []).map(object => [object, object.visible] as const);
  let view: ProgressiveView | undefined, target: THREE.WebGLRenderTarget | undefined;
  // (A renderer without a context of its own, as in tests, always reads back.)
  const context = typeof renderer.getContext === 'function' ? renderer.getContext() : undefined;
  const direct = Boolean(context) && context!.drawingBufferWidth === size.width && context!.drawingBufferHeight === size.height && renderer.domElement?.width === size.width && renderer.domElement?.height === size.height;
  try {
    if (largeScene) {
      view = new ProgressiveView(renderer, scene, camera, largeScene, surface, new THREE.Vector2(size.width, size.height), water);
      view.keepGeometry = keepGeometry;
      // As many wall batches as fit in about 50 ms, then a pause for the page (not one batch a
      // display frame: a large model has thousands, and a film renders each frame anew).
      while (!view.complete) {
        signal?.throwIfAborted();
        const until = performance.now() + 50;
        do view.step(false); while (!view.complete && performance.now() < until);
        await nextTask();
      }
      if (direct) { renderer.setRenderTarget(null); view.present(); return copyCanvas(renderer, size); }
      target = view.imageTarget;
    } else if (direct) {
      renderer.setRenderTarget(null); renderer.autoClear = true; renderer.render(scene, camera);
      return copyCanvas(renderer, size);
    } else {
      target = new THREE.WebGLRenderTarget(size.width, size.height, { samples: size.width * size.height <= 8 * 1024 * 1024 ? Math.min(4, renderer.capabilities.maxSamples) : 0 });
      target.texture.colorSpace = renderer.outputColorSpace;
      renderer.setRenderTarget(target); renderer.autoClear = true; renderer.render(scene, camera);
    }
    signal?.throwIfAborted();
    const pixels = new Uint8Array(size.width * size.height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, size.width, size.height, pixels);
    const canvas = document.createElement('canvas'); canvas.width = size.width; canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create image canvas');
    const image = context.createImageData(size.width, size.height), stride = size.width * 4;
    for (let row = 0; row < size.height; row++) image.data.set(pixels.subarray(row * stride, (row + 1) * stride), (size.height - row - 1) * stride);
    context.putImageData(image, 0, 0); return canvas;
  } finally {
    renderer.setRenderTarget(previous); renderer.autoClear = autoClear;
    if (view) view.dispose(); else target?.dispose();
    for (const [object, visible] of visibility ?? []) object.visible = visible;
  }
}
