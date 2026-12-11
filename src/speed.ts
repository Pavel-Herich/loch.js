/**
 * The speed of the autorotation and of animations: 0.05, then 0.1 to 5 by tenths, typed with a comma
 * or a point (a trailing × is allowed); undefined when the text is no number.
 */
export function speedValue(text: string) {
  const value = Number(text.trim().replace(',', '.').replace(/\s*[×x]$/i, ''));
  if (!text.trim() || !Number.isFinite(value)) return undefined;
  return value < .075 ? .05 : Math.round(Math.min(5, value) * 10) / 10;
}

/** One step up or down from a speed: by a tenth, with 0.05 below 0.1. */
export function speedStep(speed: number, up: boolean) {
  if (up) return speed < .1 ? .1 : speedValue(String(speed + .1))!;
  return speed <= .1 ? .05 : speedValue(String(speed - .1))!;
}

/** The speed as shown in its field: 0.05 with two decimals, the rest with one. */
export function speedText(speed: number) { return speed < .1 ? speed.toFixed(2) : speed.toFixed(1); }
