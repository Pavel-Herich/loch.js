import * as THREE from 'three';
import type { LargeScene } from './large-scene';

/** Accumulate wall batches into one color/depth buffer for a stationary camera. */
export class ProgressiveView {
  private target: THREE.WebGLRenderTarget;
  private copyScene = new THREE.Scene();
  private copyCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  private copyMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private batches: THREE.Mesh[];
  private frustum = new THREE.Frustum();
  private next = 0;
  private surfaceVisible = false;
  private transparentSurface = false;

  /**
   * Rain and flowing water: drawn once, when the walls are done (water under the surface before a
   * transparent surface, the rest over it), never with each batch, which would lay it on many times.
   */
  private waterShown: boolean[] = [];
  /**
   * The rest of the scene (centreline, symbols, box…) is not drawn again with each wall batch: the
   * first pass leaves it in colour and depth, and it is drawn once more over the last batch, as it
   * ended up on top before. Only the lights stay for the batches.
   */
  private others: THREE.Object3D[] = [];
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, largeScene: LargeScene, private surface?: THREE.Group, exportSize?: THREE.Vector2,
    private water?: { under: THREE.Object3D; over: THREE.Object3D }) {
    const size = exportSize ?? renderer.getDrawingBufferSize(new THREE.Vector2());
    // Edges smoothed as on screen (multisampling): without it thin passages far away and rain
    // streaks flicker and step from frame to frame. Batches add up in the multisampled buffer, which
    // three.js keeps between renders (it discards it after resolving only in the Oculus browser,
    // where the picture stays single-sampled); 8 samples up to Full HD, 4 up to 4K.
    const pixels = size.x * size.y, keeps = !/OculusBrowser/.test(globalThis.navigator?.userAgent ?? '');
    const samples = !keeps || !renderer.capabilities?.maxSamples ? 0 : Math.min(renderer.capabilities.maxSamples, pixels <= 2.2e6 ? 8 : pixels <= 8.9e6 ? 4 : 0);
    this.target = new THREE.WebGLRenderTarget(size.x, size.y, { depthBuffer: true, samples });
    if (exportSize) this.target.texture.colorSpace = renderer.outputColorSpace;
    this.copyCamera.position.z = 1;
    this.copyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({
      map: this.target.texture, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    this.copyScene.add(this.copyMesh);
    this.batches = largeScene.refinementBatches(camera);
    const holders = new Set<THREE.Object3D>();
    for (const batch of this.batches) { let node: THREE.Object3D | null = batch; while (node && node.parent !== scene) node = node.parent; if (node) holders.add(node); }
    this.others = scene.children.filter(child => {
      if (holders.has(child)) return false;
      let light = false; child.traverse(object => { if ((object as THREE.Light).isLight) light = true; });
      return !light;
    });
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.surfaceVisible = surface?.visible ?? false;
    this.transparentSurface = Boolean(surface?.children.some(child => (child as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.transparent));
    const target = renderer.getRenderTarget(), autoClear = renderer.autoClear;
    // Blended terrain must be composited once after every wall batch.
    if (surface && this.transparentSurface && this.batches.length) surface.visible = false;
    this.hideWater();
    try {
      renderer.setRenderTarget(this.target);
      renderer.autoClear = true;
      // All large walls/points are hidden here; initialize background, lines,
      // bounding box and depth once, then retain them throughout refinement.
      renderer.render(scene, camera);
      if (!this.batches.length) this.finishWater(false);
    } finally {
      if (surface) surface.visible = this.surfaceVisible;
      this.showWater();
      renderer.setRenderTarget(target); renderer.autoClear = autoClear;
    }
  }
  private hideWater() { if (!this.water) return; const groups = [this.water.under, this.water.over]; this.waterShown = groups.map(group => group.visible); for (const group of groups) group.visible = false; }
  private showWater() { if (!this.water) return; [this.water.under, this.water.over].forEach((group, i) => { group.visible = this.waterShown[i] ?? true; }); }
  /** The water alone into the picture: under the surface first, and over it after the surface (when `surfacePass` draws it). */
  private finishWater(surfacePass: boolean, drawSurface?: () => void) {
    const renderer = this.renderer;
    const alone = (group: THREE.Object3D | undefined, shown: boolean | undefined) => {
      if (!group || !shown || !group.children.length) return;
      group.visible = true; renderer.setRenderTarget(this.target); renderer.autoClear = false; renderer.render(group, this.camera); group.visible = false;
    };
    alone(this.water?.under, this.waterShown[0]);
    if (surfacePass) drawSurface?.();
    alone(this.water?.over, this.waterShown[1]);
  }

  get complete() { return this.next >= this.batches.length; }
  get progress() { return this.batches.length ? this.next / this.batches.length : 1; }

  get imageTarget() { return this.target; }
  /** Keep each batch's geometry on the graphics card after drawing it (a film draws them all again every frame). */
  keepGeometry = false;

  step(present = true) {
    if (this.complete) return;
    const mesh = this.batches[this.next++];
    const renderer = this.renderer, target = renderer.getRenderTarget();
    const autoClear = renderer.autoClear, background = this.scene.background;
    this.hideWater();
    try {
      if (this.surface) this.surface.visible = false;
      const last = this.next >= this.batches.length;
      if (mesh && this.frustum.intersectsObject(mesh)) {
        mesh.visible = true;
        renderer.setRenderTarget(this.target);
        renderer.autoClear = false;
        // A Color background forces a clear even when autoClear is false.
        this.scene.background = null;
        const shown = this.others.map(object => object.visible);
        if (!last) for (const object of this.others) object.visible = false;
        try { renderer.render(this.scene, this.camera); }
        finally { this.others.forEach((object, i) => { object.visible = shown[i]; }); }
      } else if (last) {
        // The last batch is out of view: the rest of the scene over the finished walls all the same.
        renderer.setRenderTarget(this.target); renderer.autoClear = false; this.scene.background = null;
        renderer.render(this.scene, this.camera);
      }
      if (mesh) mesh.visible = false;
      if (this.complete) {
        const surfacePass = Boolean(this.surface && this.surfaceVisible && this.transparentSurface);
        this.finishWater(surfacePass, () => {
          this.surface!.visible = true;
          renderer.setRenderTarget(this.target); renderer.autoClear = false; this.scene.background = null;
          renderer.render(this.scene, this.camera);
        });
      }
      renderer.setRenderTarget(target);
      renderer.autoClear = true;
      if (present) renderer.render(this.copyScene, this.copyCamera);
    } finally {
      this.showWater();
      if (mesh) { mesh.visible = false; if (!this.keepGeometry) mesh.geometry.dispose(); }
      if (this.surface) this.surface.visible = this.surfaceVisible;
      this.scene.background = background;
      renderer.setRenderTarget(target); renderer.autoClear = autoClear;
    }
  }

  /** Re-present the accumulated view for export without restarting refinement. */
  present() { this.renderer.render(this.copyScene, this.copyCamera); }

  dispose() {
    this.target.dispose(); this.copyMesh.geometry.dispose(); this.copyMesh.material.dispose();
  }
}
