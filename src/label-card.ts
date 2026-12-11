/**
 * Animation labels as map callouts: a ringed anchor on the place, a thin leader up to a rounded
 * card with a coloured badge (the icon in white) and the text. On a light (white) background the
 * card is light with dark text. While a label fades in it also rises a little into place.
 */
export type CardIcon = 'none' | 'peak' | 'entrance' | 'spring' | 'sinkhole' | 'ponor' | 'point';

const ACCENT: Record<CardIcon, string> = {
  peak: '#c4573f', entrance: '#3f8f5a', spring: '#2a7fc9', sinkhole: '#8a6640', ponor: '#1c4fb8', point: '#c9971c', none: '#5f7d92',
};
const FONT = '600 14px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const HEIGHT = 30, BADGE = 22, PAD = 5, GAP = 7, LEADER = 20, ANCHOR = 4.5, MARGIN = 4;
const MAX_TEXT = 320;

export type CardBox = { left: number; top: number; right: number; bottom: number };

// The cave-entrance glyph of the dock's entrance-label button (24 × 24 units).
const ENTRANCE = 'M3.5 19.5h4.4c0-2-3-3-3-6.4 0-4 3.2-6.6 6.6-6.6 3.6 0 5.7 2.8 5.4 6.2-.3 3-1.9 4.8-3.5 6.3v.5h4.6';
let entrancePath: Path2D | undefined;

/** The icon in white, centred on x, y, inside a badge of BADGE px. */
function glyph(context: CanvasRenderingContext2D, icon: CardIcon, x: number, y: number) {
  context.fillStyle = '#ffffff'; context.strokeStyle = '#ffffff';
  context.lineJoin = 'round'; context.lineCap = 'round';
  context.beginPath();
  if (icon === 'peak') {
    // Two summits, the higher with a snow line.
    context.moveTo(x - 7.5, y + 5); context.lineTo(x - 2.5, y - 2.5); context.lineTo(x - .5, y + .3);
    context.lineTo(x + 2.5, y - 5.5); context.lineTo(x + 7.5, y + 5); context.closePath(); context.fill();
  } else if (icon === 'entrance') {
    if (typeof Path2D !== 'undefined') {
      entrancePath ??= new Path2D(ENTRANCE);
      context.save(); context.translate(x - 7.2, y - 7.6); context.scale(.6, .6);
      context.lineWidth = 3.4; context.stroke(entrancePath); context.restore();
    }
  } else if (icon === 'spring') {
    context.moveTo(x, y - 6.8);
    context.bezierCurveTo(x + 5.4, y - 1, x + 5.2, y + 5.6, x, y + 5.6);
    context.bezierCurveTo(x - 5.2, y + 5.6, x - 5.4, y - 1, x, y - 6.8); context.fill();
  } else if (icon === 'sinkhole') {
    // A funnel seen from above: two rings closing in on a dot.
    context.lineWidth = 1.6; context.arc(x, y, 6, 0, Math.PI * 2); context.stroke();
    context.beginPath(); context.arc(x, y, 3.4, 0, Math.PI * 2); context.stroke();
    context.beginPath(); context.arc(x, y, 1.3, 0, Math.PI * 2); context.fill();
  } else if (icon === 'ponor') {
    // A stream that turns down into the ground: a wave running in, an arrow going down, the ground beside it.
    context.lineWidth = 1.8;
    context.moveTo(x - 7.5, y - 3.5);
    context.quadraticCurveTo(x - 6, y - 5.6, x - 4.5, y - 3.5); context.quadraticCurveTo(x - 3, y - 1.4, x - 1.5, y - 3.5);
    context.quadraticCurveTo(x + 1.2, y - 6, x + 1.5, y - 1.5); context.lineTo(x + 1.5, y + 5.2); context.stroke();
    context.beginPath(); context.moveTo(x - 1.4, y + 2.6); context.lineTo(x + 1.5, y + 5.8); context.lineTo(x + 4.4, y + 2.6); context.stroke();
    context.beginPath(); context.lineWidth = 1.4; context.moveTo(x + 4.2, y - 1.2); context.lineTo(x + 7.4, y - 1.2); context.stroke();
  } else if (icon === 'point') {
    context.arc(x, y, 3.6, 0, Math.PI * 2); context.fill();
  }
}

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  context.beginPath();
  context.moveTo(x + r, y); context.arcTo(x + w, y, x + w, y + h, r); context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r); context.arcTo(x, y, x + w, y, r); context.closePath();
}

/** Text fitted to MAX_TEXT px with an ellipsis. */
function fitted(context: CanvasRenderingContext2D, text: string) {
  if (context.measureText(text).width <= MAX_TEXT) return text;
  let low = 0, high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (context.measureText(text.slice(0, mid) + '…').width <= MAX_TEXT) low = mid; else high = mid - 1;
  }
  return text.slice(0, low).replace(/[\uD800-\uDBFF]$/, '') + '…';
}

const BODY_FONT = '400 13px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TITLE_LINE = 19, BODY_LINE = 17, PAD_TOP = 6, PAD_BOTTOM = 7, MAX_LINES = 8;
/** Lines of a label's text (Enter starts a new one), each tidied and at most MAX_LINES. */
export function labelLines(text: string) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map(line => line.replace(/\s+/g, ' ').trim());
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return lines.slice(0, MAX_LINES);
}
type Row = { text: string; font: string; line: number; colour: 'main' | 'muted' };
const cardRadius = (pill: boolean) => pill ? HEIGHT / 2 : 10;
/** Room round a card's picture for its shadow (CSS px). */
const CARD_EDGE = 16;
/** The card itself (shadow, frame, badge and lines) with its top left corner at left, top. */
function drawCardBody(context: CanvasRenderingContext2D, rows: Row[], icon: CardIcon, accent: string, light: boolean, badge: boolean, pill: boolean,
  left: number, top: number, cardWidth: number, cardHeight: number) {
  const radius = cardRadius(pill);
  // The card, with a soft shadow.
  context.save();
  context.shadowColor = light ? 'rgba(0, 0, 0, .18)' : 'rgba(0, 0, 0, .45)'; context.shadowBlur = 10; context.shadowOffsetY = 2;
  roundedRect(context, left, top, cardWidth, cardHeight, radius);
  context.fillStyle = light ? 'rgba(255, 255, 255, .95)' : 'rgba(13, 22, 31, .84)'; context.fill();
  context.restore();
  roundedRect(context, left + .5, top + .5, cardWidth - 1, cardHeight - 1, radius - .5);
  context.lineWidth = 1; context.strokeStyle = light ? 'rgba(19, 33, 44, .22)' : 'rgba(255, 255, 255, .16)'; context.stroke();

  let textLeft = left + 12;
  if (badge) {
    const cx = left + PAD + BADGE / 2, cy = top + HEIGHT / 2;
    context.beginPath(); context.arc(cx, cy, BADGE / 2, 0, Math.PI * 2); context.fillStyle = accent; context.fill();
    glyph(context, icon, cx, cy);
    textLeft = left + PAD + BADGE + GAP;
  }
  context.textBaseline = 'middle';
  let rowTop = pill ? top + (HEIGHT - TITLE_LINE) / 2 : top + PAD_TOP;
  for (const row of rows) {
    context.font = row.font;
    context.fillStyle = row.colour === 'main' ? (light ? '#13212c' : '#ffffff') : (light ? '#334856' : '#c9d8e3');
    context.fillText(row.text, textLeft, rowTop + row.line / 2 + .5);
    rowTop += row.line;
  }
}

type Picture = { canvas: HTMLCanvasElement | OffscreenCanvas; width: number; height: number };
const pictures = new Map<string, Picture>();
/** A card drawn once at the canvas's scale, kept while it looks the same (undefined where there is no canvas to draw it on). */
function cardPicture(scaleX: number, scaleY: number, cardWidth: number, cardHeight: number, key: string, draw: (context: CanvasRenderingContext2D) => void) {
  const id = `${scaleX}|${scaleY}|${cardWidth}|${cardHeight}|${key}`;
  const kept = pictures.get(id);
  if (kept) return kept;
  const width = cardWidth + CARD_EDGE * 2, height = cardHeight + CARD_EDGE * 2;
  const pixelsX = Math.ceil(width * scaleX), pixelsY = Math.ceil(height * scaleY);
  let canvas: HTMLCanvasElement | OffscreenCanvas;
  if (typeof OffscreenCanvas !== 'undefined') canvas = new OffscreenCanvas(pixelsX, pixelsY);
  else if (typeof document !== 'undefined' && typeof document.createElement === 'function') { canvas = document.createElement('canvas'); canvas.width = pixelsX; canvas.height = pixelsY; }
  else return undefined;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D | null;
  if (!context || typeof context.setTransform !== 'function') return undefined;
  context.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  draw(context);
  if (pictures.size >= 64) pictures.delete(pictures.keys().next().value!);
  const picture = { canvas, width: pixelsX / scaleX, height: pixelsY / scaleY };
  pictures.set(id, picture);
  return picture;
}
export type CardContent = {
  /** A bold heading above the text (optional). */
  title?: string;
  /** Where the card sits relative to its default place above the anchor, in CSS px (right, up). */
  offset?: [number, number];
  /** How far the label has appeared in the animation (0–1): it rises into place with this alone, not when a hill hides it. */
  appear?: number };

/**
 * Draws one label anchored at x, y (CSS px) on a view of `width` × `height`; returns the box it
 * covers (anchor, leader and card) for decluttering. One line without a heading is the pill of
 * old; a heading or more lines make a card with the heading bold and the text below it.
 */
export function drawLabelCard(context: CanvasRenderingContext2D, name: string, icon: CardIcon, x: number, y: number,
  width: number, height: number, alpha: number, light: boolean, content: CardContent = {}): CardBox {
  const accent = ACCENT[icon] ?? ACCENT.none;
  context.save();
  context.globalAlpha *= Math.max(0, Math.min(1, alpha));
  context.textBaseline = 'middle';
  const heading = (content.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  // Text alone is bold as it always was; under a heading it is the lighter body text.
  const rows: Row[] = [];
  if (heading) { context.font = FONT; rows.push({ text: fitted(context, heading), font: FONT, line: TITLE_LINE, colour: 'main' }); }
  for (const line of labelLines(name.slice(0, 1000))) {
    const font = heading ? BODY_FONT : FONT;
    context.font = font;
    rows.push({ text: fitted(context, line), font, line: heading ? BODY_LINE : TITLE_LINE, colour: heading ? 'muted' : 'main' });
  }
  const textWidth = Math.max(0, ...rows.map(row => { context.font = row.font; return context.measureText(row.text).width; }));
  const badge = icon !== 'none';
  const pill = rows.length <= 1;
  // An icon without text: the badge alone in a round card.
  const cardWidth = rows.length ? Math.ceil((badge ? PAD + BADGE + GAP : 12) + textWidth + 12) : PAD * 2 + BADGE;
  const cardHeight = pill ? HEIGHT : Math.max(HEIGHT, PAD_TOP + rows.reduce((sum, row) => sum + row.line, 0) + PAD_BOTTOM);
  const [dx, dy] = content.offset ?? [0, 0];
  const moved = Boolean(dx || dy);
  // Above the place; below it where the top of the view leaves no room (unless moved by hand). Rising into place as it fades in.
  const rise = (1 - Math.max(0, Math.min(1, content.appear ?? alpha))) * 8;
  let top = y - ANCHOR - LEADER - cardHeight + rise - dy;
  const below = !moved && top < MARGIN;
  if (below) top = y + ANCHOR + LEADER - rise;
  top = Math.max(MARGIN, Math.min(height - cardHeight - MARGIN, top));
  let left = Math.max(MARGIN, Math.min(width - cardWidth - MARGIN, x - cardWidth / 2 + dx));
  // The card is drawn once into a picture of its own and that picture placed on the view, so it moves
  // with its place by fractions of a pixel as one piece: text is drawn on whole pixels up and down
  // whatever is asked, and drawn straight here its lines would hop against the card and the place
  // (a heading and the text under it each in its own way). Without such pictures it moves a whole pixel at a time.
  const transform = typeof context.getTransform === 'function' ? context.getTransform() : undefined;
  const plain = transform && transform.a > 0 && transform.d > 0 && !transform.b && !transform.c ? transform : undefined;
  const picture = plain ? cardPicture(plain.a, plain.d, cardWidth, cardHeight, [light, icon, heading, ...rows.map(row => row.text)].join('\u0001'),
    target => drawCardBody(target, rows, icon, accent, light, badge, pill, CARD_EDGE, CARD_EDGE, cardWidth, cardHeight)) : undefined;
  if (plain && !picture) {
    left = (Math.round(left * plain.a + plain.e) - plain.e) / plain.a;
    top = (Math.round(top * plain.d + plain.f) - plain.f) / plain.d;
  }

  // Leader from the anchor to the nearest point of the card (none when the card covers the anchor).
  const radius = cardRadius(pill);
  const nearX = Math.max(left + Math.min(radius, cardWidth / 2), Math.min(left + cardWidth - Math.min(radius, cardWidth / 2), x));
  const nearY = Math.max(top, Math.min(top + cardHeight, y));
  const inside = x >= left && x <= left + cardWidth && y >= top && y <= top + cardHeight;
  const toY = y < top ? top : y > top + cardHeight ? top + cardHeight : nearY;
  const toX = y < top || y > top + cardHeight ? nearX : x < left ? left : left + cardWidth;
  if (!inside) {
    const length = Math.hypot(toX - x, toY - y) || 1;
    context.strokeStyle = light ? 'rgba(19, 33, 44, .75)' : 'rgba(255, 255, 255, .85)'; context.lineWidth = 1.5;
    context.beginPath(); context.moveTo(x + (toX - x) / length * ANCHOR, y + (toY - y) / length * ANCHOR); context.lineTo(toX, toY); context.stroke();
  }

  // Anchor: the accent colour ringed in white (dark on white).
  context.beginPath(); context.arc(x, y, ANCHOR, 0, Math.PI * 2);
  context.fillStyle = accent; context.fill();
  context.lineWidth = 2; context.strokeStyle = light ? '#13212c' : '#ffffff'; context.stroke();

  if (picture) context.drawImage(picture.canvas, left - CARD_EDGE, top - CARD_EDGE, picture.width, picture.height);
  else drawCardBody(context, rows, icon, accent, light, badge, pill, left, top, cardWidth, cardHeight);
  context.restore();
  return { left: Math.min(left, x - ANCHOR), top: Math.min(top, y - ANCHOR), right: Math.max(left + cardWidth, x + ANCHOR), bottom: Math.max(top + cardHeight, y + ANCHOR) };
}
