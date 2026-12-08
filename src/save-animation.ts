import { Vector3 } from 'three';
import type { ViewCamera } from './camera';
import { AUTOROTATE_PERIOD_SECONDS } from './autorotate';
import { imageCamera } from './render-image';
import type { AnimationQuality, AnimationSettings, ImageSize } from './image-size';

export const ANIMATION_FPS = 30;
export const ANIMATION_FRAMES = AUTOROTATE_PERIOD_SECONDS * ANIMATION_FPS;

/** Sample a full Z-up orbit without repeating the first frame at the end. */
export function animationCamera(camera: ViewCamera, target: Vector3, size: ImageSize, frame: number, direction: 1 | -1, fps = ANIMATION_FPS, period = AUTOROTATE_PERIOD_SECONDS) {
  const copy = imageCamera(camera, size);
  const offset = camera.position.clone().sub(target).applyAxisAngle(new Vector3(0, 0, 1), -direction * frame / (period * fps) * 2 * Math.PI);
  copy.position.copy(target).add(offset); copy.lookAt(target); copy.updateMatrixWorld(); return copy;
}

export function animationBitrate(size: ImageSize, fps: number, quality: AnimationQuality, water = false) {
  // Rain and flowing water change fine detail all over every frame: four times the bits, or the picture breaks into blocks.
  const factor = (quality === 'high' ? 1.5 : quality === 'low' ? .5 : 1) * (water ? 4 : 1);
  return Math.min(20_000_000 * factor, Math.max(2_000_000 * factor, size.width * size.height * fps * .1 * factor));
}

const firefox = () => typeof navigator !== 'undefined' && /firefox/i.test(navigator.userAgent);
/** How the last film was encoded: codec, rate control and the bitrate the file got. */
export let lastFilmEncoding = '';
/** The quantizer for a film with water: H.264 counts 0–51, VP9 and AV1 0–63 (lower is better). */
export function waterQuantizer(codec: string, quality: AnimationQuality) {
  const level = quality === 'high' ? 0 : quality === 'medium' ? 1 : 2;
  return codec === 'avc' ? [20, 24, 28][level] : [28, 34, 40][level];
}

export async function encodeAnimation(size: ImageSize, render: (frame: number) => Promise<HTMLCanvasElement>,
  signal: AbortSignal, progress: (completed: number, total: number) => void, settings: AnimationSettings = { fps: ANIMATION_FPS, quality: 'high' }, frames?: number): Promise<Blob> {
  signal.throwIfAborted();
  const { fps } = settings, frameCount = frames ?? AUTOROTATE_PERIOD_SECONDS * fps;
  if (!Number.isInteger(fps) || fps < 1 || fps > 120 || !['low', 'medium', 'high'].includes(settings.quality)) throw new Error('Choose FPS from 1 to 120 and a supported quality.');
  if (!Number.isSafeInteger(frameCount) || frameCount <= 0) throw new Error('Invalid animation frame count');
  if (typeof VideoEncoder === 'undefined') throw new Error('MP4 encoding is unavailable in this browser. Open loch.js in a current Chrome or Edge browser.');
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, Quality, getFirstEncodableVideoCodec } = await import('mediabunny');
  const bitrate = animationBitrate(size, fps, settings.quality, settings.water);
  const probe = new Quality({ bitrate });
  const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { ...size, quality: probe, frameRate: fps });
  signal.throwIfAborted();
  if (!codec) throw new Error(`MP4 encoding at ${size.width} × ${size.height} is unavailable. Try a smaller resolution or a current Chrome/Edge browser.`);
  // Rain and flowing water: constant quality (a quantizer, like a CRF), so frames full of drops get
  // the bits they need instead of breaking into blocks; a constant bitrate where the encoder cannot.
  // Firefox takes no quantizer from a page (it would encode coarsely): a constant bitrate there.
  const quantizer = settings.water && !firefox();
  const quality = quantizer ? new Quality({ quantizer: waterQuantizer(codec, settings.quality), bitrate, bitrateMode: 'constant' })
    : settings.water ? new Quality({ bitrate, bitrateMode: 'constant' }) : probe;
  const canvas = document.createElement('canvas'); canvas.width = size.width; canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create animation canvas');
  const target = new BufferTarget(), output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const source = new CanvasSource(canvas, { codec, quality, keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: fps });
  try {
    await output.start();
    progress(0, frameCount);
    for (let frame = 0; frame < frameCount; frame++) {
      signal.throwIfAborted();
      const image = await render(frame);
      try {
        signal.throwIfAborted();
        context.drawImage(image, 0, 0);
        await source.add(frame / fps, 1 / fps);
      } finally { image.width = 0; image.height = 0; }
      progress(frame + 1, frameCount);
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
    signal.throwIfAborted(); source.close(); await output.finalize(); signal.throwIfAborted();
    if (!target.buffer) throw new Error('MP4 encoding produced no data');
    // What the film was encoded with, and the bitrate it got (an encoder that ignores the one asked shows here).
    const actual = target.buffer.byteLength * 8 / (frameCount / fps);
    lastFilmEncoding = `${{ avc: 'H.264', vp9: 'VP9', av1: 'AV1' }[codec as string] ?? codec}, ${quantizer ? `constant quality ${waterQuantizer(codec, settings.quality)}` : `${settings.water ? 'constant ' : ''}${(bitrate / 1e6).toFixed(0)} Mb/s asked`}, ${(actual / 1e6).toFixed(1)} Mb/s in the file`;
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel();
    canvas.width = 0; canvas.height = 0;
  }
}
