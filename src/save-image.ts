export function imageFilename(name: string) {
  const stem = name.replace(/\.(lox|3d|plt|lxa|tiff?|zip|th|txt)$/i, '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().replace(/[. ]+$/, '');
  return `${stem || 'loch'}.png`;
}

/**
 * The computed look of an element of this kind with nothing set (all: initial), to leave out of
 * frozen styles what an exported element would have anyway.
 */
const defaultStyles = new Map<string, Map<string, string>>();
function defaultStyle(element: Element) {
  const kind = `${element.namespaceURI}|${element.localName}`;
  let style = defaultStyles.get(kind);
  if (style) return style;
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:absolute;left:-10000px;top:0;visibility:hidden';
  const svg = element.namespaceURI === 'http://www.w3.org/2000/svg' && element.localName !== 'svg' ? document.createElementNS('http://www.w3.org/2000/svg', 'svg') : undefined;
  const probe = document.createElementNS(element.namespaceURI, element.localName);
  (svg ? host.appendChild(svg) : host).appendChild(probe);
  document.body.append(host);
  try { const computed = getComputedStyle(probe); style = new Map(Array.from(computed, name => [name, computed.getPropertyValue(name)])); }
  finally { host.remove(); }
  defaultStyles.set(kind, style);
  return style;
}
/**
 * Properties always written: those children inherit (so a child never takes its exported parent's
 * value where it had its own) and those that size and place a box.
 */
const ALWAYS = /^(font|text-|-webkit-text|color|caret-color|accent-color|line-height|letter-spacing|word-|white-space|tab-size|hyphens|writing-mode|direction|visibility|cursor|quotes|orphans|widows|list-style|border-collapse|border-spacing|caption-side|empty-cells|overflow-wrap|line-break|pointer-events|paint-order|fill|stroke|marker|clip-rule|color-interpolation|shape-rendering|image-rendering|dominant-baseline|text-anchor|zoom|display|box-sizing|width|height|min-|max-|padding|margin|border-[a-z-]*width|position|left|top|right|bottom|transform|translate|scale|rotate|vertical-align|flex|align-|justify-|gap|row-gap|column-gap|order)/;
/** Freeze computed styles so exported indicators match the current theme and viewport (only what differs from an element of its kind). */
const frozenStyles = new WeakMap<Element, { key: string; style: string }>();
function imageElement(element: Element): Element {
  const copy = element.cloneNode(false) as Element;
  // An element whose own markup, the page's theme and size are as in the frame before keeps its frozen style.
  const key = `${document.body.className}|${innerWidth}x${innerHeight}|${element.parentElement?.getAttribute('style') ?? ''}|${Array.from(element.attributes, attribute => `${attribute.name}=${attribute.value}`).join('|')}`;
  let style = frozenStyles.get(element)?.key === key ? frozenStyles.get(element)!.style : undefined;
  if (style === undefined) {
    const computed = getComputedStyle(element), initial = defaultStyle(element);
    style = '';
    for (const name of Array.from(computed)) {
      const value = computed.getPropertyValue(name);
      if (ALWAYS.test(name) || initial.get(name) !== value) style += `${name}:${value};`;
    }
    frozenStyles.set(element, { key, style });
  }
  copy.setAttribute('style', style);
  for (const child of Array.from(element.childNodes)) copy.append(child instanceof Element ? imageElement(child) : child.cloneNode(true));
  return copy;
}

/**
 * Something drawn over an exported image: an element where it lies in the view, an element placed
 * at a position (CSS px of the overlay; its computed look kept), or plain HTML (a panel, a title).
 */
export type ImageOverlay = HTMLElement | { element: HTMLElement; left: number; top: number } | { html: string };
/**
 * An overlay as XHTML, the same text as in the frame before when it looks the same (its markup,
 * place and the page's theme and size unchanged), without freezing its styles again.
 */
type OverlayText = { text: string } | undefined;
let overlayTexts = new Map<string, OverlayText>();
function overlayText(overlay: ImageOverlay, kept: Map<string, OverlayText>): OverlayText {
  const element = 'html' in overlay ? undefined : overlay instanceof Element ? overlay : overlay.element;
  // (Each in a picture of the whole frame: text may reach out of an element's box, as the scale's does.)
  const key = 'html' in overlay ? `html|${overlay.html}`
    : `${document.body.className}|${innerWidth}x${innerHeight}|${overlay instanceof Element ? 'here' : `${overlay.left},${overlay.top}`}|${element!.outerHTML}`;
  if (kept.has(key)) return kept.get(key);
  const made = overlayTexts.has(key) ? overlayTexts.get(key) : (() => {
    const node = overlayNode(overlay);
    return node ? { text: new XMLSerializer().serializeToString(node) } : undefined;
  })();
  kept.set(key, made);
  return made;
}
function overlayNode(overlay: ImageOverlay): Element | undefined {
  if ('html' in overlay) { const wrapper = document.createElement('div'); wrapper.innerHTML = overlay.html; return wrapper.firstElementChild ?? undefined; }
  if (overlay instanceof Element) {
    if (overlay.hidden || getComputedStyle(overlay).display === 'none') return;
    return imageElement(overlay);
  }
  const copy = imageElement(overlay.element) as HTMLElement;
  for (const [name, value] of Object.entries({ position: 'absolute', left: `${overlay.left}px`, top: `${overlay.top}px`, right: 'auto', bottom: 'auto', margin: '0', transform: 'none' })) copy.style.setProperty(name, value);
  return copy;
}

/**
 * The indicators as pictures, one an overlay, in their order: an overlay that looks as it did in the
 * frame before (a title, the legend, map credits; the compass while the view does not turn) is
 * not drawn again, so a film draws only what changes from frame to frame.
 */
let drawnOverlays = new Map<string, Promise<HTMLImageElement>>();
type Placed = { image: Promise<HTMLImageElement>; opacity: number; left: number; top: number; width: number; height: number };
/**
 * How see-through an overlay is from the elements around it (an indicator in a panel fading out
 * between animation views): applied when its picture is drawn, so the picture itself is kept. Its
 * own opacity is in its picture.
 */
function inheritedOpacity(overlay: ImageOverlay) {
  let element = 'html' in overlay ? null : (overlay instanceof Element ? overlay : overlay.element).parentElement, opacity = 1;
  for (; element; element = element.parentElement) { const own = Number(element.style?.opacity || 1); if (Number.isFinite(own)) opacity *= own; }
  return opacity;
}
function indicatorImages(overlays: ImageOverlay[], width: number, height: number): Placed[] {
  const texts = new Map<string, OverlayText>();
  const nodes = overlays.map(overlay => ({ text: overlayText(overlay, texts), opacity: inheritedOpacity(overlay) }))
    .filter((node): node is { text: NonNullable<OverlayText>; opacity: number } => Boolean(node.text) && node.opacity > 0);
  overlayTexts = texts;
  const kept = new Map<string, Promise<HTMLImageElement>>();
  const placed = nodes.map(({ text: { text: node }, opacity }) => {
    const area = { left: 0, top: 0, width, height };
    const html = `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${area.width}px;height:${area.height}px;">${node}</div>`;
    const image = kept.get(html) ?? drawnOverlays.get(html) ?? new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not render image indicators'));
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${area.width}" height="${area.height}"><foreignObject width="100%" height="100%">${html}</foreignObject></svg>`)}`;
    });
    kept.set(html, image);
    return { image, opacity, ...area };
  });
  drawnOverlays = kept;
  return placed;
}

/**
 * The image composed of the view, its label canvases and the indicators. The view and labels are
 * copied at once (call it right after rendering: WebGL's drawing buffer is transient); the
 * indicators, drawn by the browser as pictures, come in `image` later, so a film can draw its next
 * frame meanwhile.
 */
export function composeImageLater(view: HTMLCanvasElement, labels: HTMLCanvasElement | HTMLCanvasElement[], overlays: ImageOverlay[], size = { width: view.clientWidth, height: view.clientHeight }): { image: Promise<HTMLCanvasElement> } {
  const canvas = document.createElement('canvas'); canvas.width = view.width; canvas.height = view.height;
  const fail = (error: unknown) => { canvas.width = 0; canvas.height = 0; return Promise.reject(error); };
  try {
    if (!canvas.width || !canvas.height || !size.width || !size.height) throw new Error('The view is empty');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create image canvas');
    context.drawImage(view, 0, 0);
    for (const layer of Array.isArray(labels) ? labels : [labels]) {
      // A canvas fading between animation views is see-through as on screen.
      const opacity = Number(layer.style?.opacity || 1);
      if (layer.hidden || !layer.width || !layer.height || !(opacity > 0)) continue;
      context.globalAlpha = Math.min(1, opacity); context.drawImage(layer, 0, 0, canvas.width, canvas.height); context.globalAlpha = 1;
    }
    const placed = indicatorImages(overlays, size.width, size.height);
    const image = Promise.all(placed.map(item => item.image)).then(images => {
      const scaleX = canvas.width / size.width, scaleY = canvas.height / size.height;
      placed.forEach((item, i) => { context.globalAlpha = item.opacity; context.drawImage(images[i], item.left * scaleX, item.top * scaleY, item.width * scaleX, item.height * scaleY); });
      context.globalAlpha = 1;
      return canvas;
    }, fail);
    return { image };
  } catch (error) { const image = fail(error); image.catch(() => undefined); return { image }; }
}
/** Call immediately after rendering: WebGL's default drawing buffer is transient. */
export async function composeImage(view: HTMLCanvasElement, labels: HTMLCanvasElement | HTMLCanvasElement[], overlays: ImageOverlay[], size = { width: view.clientWidth, height: view.clientHeight }): Promise<HTMLCanvasElement> {
  return composeImageLater(view, labels, overlays, size).image;
}

export async function captureImage(view: HTMLCanvasElement, labels: HTMLCanvasElement | HTMLCanvasElement[], overlays: ImageOverlay[], size = { width: view.clientWidth, height: view.clientHeight }): Promise<Blob> {
  const canvas = await composeImage(view, labels, overlays, size);
  try { return await canvasPng(canvas); }
  finally { canvas.width = 0; canvas.height = 0; }
}
export function canvasPng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not encode PNG image')), 'image/png'));
}
/** JPEG at a high quality (smaller than PNG for shaded models and terrain). */
export function canvasJpeg(canvas: HTMLCanvasElement, quality = .92) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not encode JPEG image')), 'image/jpeg', quality));
}
export type SaveFormat = 'png' | 'jpg' | 'mp4' | 'lxa';
const FORMATS: Record<SaveFormat, { description: string; mime: string }> = {
  png: { description: 'PNG image', mime: 'image/png' }, jpg: { description: 'JPEG image', mime: 'image/jpeg' },
  mp4: { description: 'MP4 animation', mime: 'video/mp4' }, lxa: { description: 'Loch animation', mime: 'application/xml' },
};

type ImageFile = { createWritable(): Promise<{ write(blob: Blob): Promise<void>; close(): Promise<void>; abort(): Promise<void> }> };
type SaveWindow = Window & { showSaveFilePicker?: (options: {
  suggestedName: string; types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<ImageFile> };

function downloadImage(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = filename; link.hidden = true; document.body.append(link);
  try { link.click(); }
  finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 60_000); }
}

export function initializeSaveFile(button: HTMLButtonElement, capture: () => Promise<Blob>, name: () => string,
  onError: (error: unknown) => void, onFinished?: () => void, getFormat: () => SaveFormat = () => 'png') {
  let busy = false;
  button.addEventListener('click', () => {
    if (busy || button.disabled) return;
    busy = true; button.disabled = true;
    const format = getFormat(), filename = imageFilename(name()).replace(/\.png$/, `.${format}`);
    const { description, mime } = FORMATS[format];
    void (async () => {
      try {
        // Request the picker synchronously, while click activation is still valid.
        const destination = (window as SaveWindow).showSaveFilePicker?.({ suggestedName: filename,
          types: [{ description, accept: { [mime]: format === 'jpg' ? ['.jpg', '.jpeg'] : [`.${format}`] } }] });
        const file = await destination;
        const blob = await capture();
        if (file) {
          const writable = await file.createWritable();
          try { await writable.write(blob); await writable.close(); }
          catch (error) { await writable.abort().catch(() => {}); throw error; }
        } else downloadImage(blob, filename);
      } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) onError(error); }
      finally { busy = false; onFinished?.(); }
    })();
  });
  return { get busy() { return busy; } };
}

export const initializeSaveImage = initializeSaveFile;
