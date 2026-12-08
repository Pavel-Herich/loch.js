import * as THREE from 'three';

/**
 * Moving water over a still view without drawing the model again: the model is drawn once when
 * the view changes (its picture copied from the screen as it was shown, its depth drawn apart); each frame of the water draws that picture back, depth
 * included, and only the water over it, so rain over a large model costs no more than the water.
 * Water under the surface that shows through it is drawn against the depth of the model without
 * the surface (as the cave shows through it), the other water against the whole model's depth.
 */
export class WaterComposite {
  private colour?: THREE.FramebufferTexture;
  private full?: THREE.WebGLRenderTarget;
  private cave?: THREE.WebGLRenderTarget;
  private surfaceDepth?: THREE.WebGLRenderTarget;
  private hasCave = false;
  private surfaceOpacity = .5;
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  private scene = new THREE.Scene();
  private material = new THREE.ShaderMaterial({
    uniforms: { tColor: { value: null }, tDepth: { value: null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tColor; uniform sampler2D tDepth; varying vec2 vUv;
      void main() {
        // The picture as the screen had it (already in the screen's colours).
        gl_FragColor = texture2D(tColor, vUv);
        gl_FragDepth = texture2D(tDepth, vUv).r;
      }`,
    depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth, toneMapped: false,
  });
  /** The surface over water seen through it: the stored picture laid over that water as much as the surface covers it. */
  private veil = new THREE.ShaderMaterial({
    uniforms: { tColor: { value: null }, tFull: { value: null }, tCave: { value: null }, opacity: { value: .5 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tColor; uniform sampler2D tFull; uniform sampler2D tCave; uniform float opacity; varying vec2 vUv;
      void main() {
        // Only where the surface is in front of the model behind it (or of nothing).
        float covered = texture2D(tFull, vUv).r < texture2D(tCave, vUv).r - 1e-6 ? opacity : 0.0;
        gl_FragColor = vec4(texture2D(tColor, vUv).rgb, covered);
      }`,
    depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
  });
  private veilScene = new THREE.Scene();
  /** The stored picture belongs to the current view. */
  valid = false;
  constructor() {
    this.camera.position.z = 1;
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false; this.scene.add(quad);
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.veil);
    veil.frustumCulled = false; this.veilScene.add(veil);
  }
  private target(existing: THREE.WebGLRenderTarget | undefined, size: THREE.Vector2) {
    if (existing && existing.width === size.x && existing.height === size.y) return existing;
    existing?.dispose();
    return new THREE.WebGLRenderTarget(size.x, size.y, { depthBuffer: true, depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType) });
  }
  /**
   * Draws the model without the water on the screen and keeps that picture, with the model's depth
   * (and its depth without the surface, for water seen through it).
   */
  capture(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, water: THREE.Object3D[], surface: THREE.Object3D | undefined, through: boolean, surfaceOpacity = .5) {
    this.surfaceOpacity = surfaceOpacity;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.full = this.target(this.full, size);
    const shown = water.map(object => object.visible), surfaceShown = surface?.visible ?? false;
    const target = renderer.getRenderTarget(), autoClear = renderer.autoClear;
    try {
      for (const object of water) object.visible = false;
      renderer.autoClear = true;
      renderer.setRenderTarget(null); renderer.render(scene, camera);
      if (!this.colour || this.colour.image.width !== size.x || this.colour.image.height !== size.y) { this.colour?.dispose(); this.colour = new THREE.FramebufferTexture(size.x, size.y); }
      renderer.copyFramebufferToTexture(this.colour);
      renderer.setRenderTarget(this.full); renderer.render(scene, camera);
      this.hasCave = through && surfaceShown;
      if (this.hasCave && surface) {
        this.cave = this.target(this.cave, size);
        surface.visible = false;
        renderer.setRenderTarget(this.cave); renderer.render(scene, camera);
        // Where the surface is (a transparent one leaves no depth): the surface alone, into depth.
        surface.visible = true;
        this.surfaceDepth = this.target(this.surfaceDepth, size);
        // (Materials shared by several pieces are remembered once.)
        const depthWrites = new Map<THREE.Material, boolean>();
        surface.traverse(object => { const material = (object as THREE.Mesh).material; for (const item of Array.isArray(material) ? material : material ? [material] : []) if (!depthWrites.has(item)) { depthWrites.set(item, item.depthWrite); item.depthWrite = true; } });
        try { renderer.setRenderTarget(this.surfaceDepth); renderer.render(surface, camera); }
        finally { for (const [item, depthWrite] of depthWrites) item.depthWrite = depthWrite; }
      }
      this.valid = true;
    } finally {
      water.forEach((object, i) => { object.visible = shown[i]; });
      if (surface) surface.visible = surfaceShown;
      renderer.setRenderTarget(target); renderer.autoClear = autoClear;
    }
  }
  /** The stored picture with the water over it, on the screen. */
  present(renderer: THREE.WebGLRenderer, camera: THREE.Camera, under: THREE.Object3D, over: THREE.Object3D) {
    if (!this.full || !this.colour) return;
    const target = renderer.getRenderTarget(), autoClear = renderer.autoClear;
    try {
      renderer.setRenderTarget(null); renderer.autoClear = true;
      const uniforms = this.material.uniforms;
      uniforms.tColor.value = this.colour;
      uniforms.tDepth.value = (this.hasCave ? this.cave! : this.full).depthTexture;
      this.material.colorWrite = true;
      renderer.render(this.scene, this.camera);
      renderer.autoClear = false;
      if (this.hasCave) {
        renderer.render(under, camera);
        // Tinted by the surface over it, as the cave is.
        Object.assign(this.veil.uniforms, { tColor: { value: this.colour }, tFull: { value: this.surfaceDepth!.depthTexture }, tCave: { value: this.cave!.depthTexture }, opacity: { value: this.surfaceOpacity } });
        renderer.render(this.veilScene, this.camera);
        // Then the whole model's depth for the water over it.
        uniforms.tDepth.value = this.full.depthTexture; this.material.colorWrite = false;
        renderer.render(this.scene, this.camera);
        this.material.colorWrite = true;
      } else renderer.render(under, camera);
      renderer.render(over, camera);
    } finally { renderer.setRenderTarget(target); renderer.autoClear = autoClear; }
  }
  dispose() { this.colour?.dispose(); this.full?.dispose(); this.cave?.dispose(); this.surfaceDepth?.dispose(); this.colour = undefined; this.full = this.cave = this.surfaceDepth = undefined; this.valid = false; }
}
