/**
 * The speed of the autorotation and of animations: 0.1 to 5 by tenths, typed with a comma or a
 * point (a trailing × is allowed); undefined when the text is no number.
 */
export function speedValue(text: string) {
  const value = Number(text.trim().replace(',', '.').replace(/\s*[×x]$/i, ''));
  return text.trim() && Number.isFinite(value) ? Math.round(Math.max(.1, Math.min(5, value)) * 10) / 10 : undefined;
}
