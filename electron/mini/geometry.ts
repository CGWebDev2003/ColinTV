import type { WindowBounds } from '../../shared/types';

export interface Size {
  width: number;
  height: number;
}

/** Bildgröße des Miniplayers beim ersten Einschalten (16:9). */
export const MINI_CONTENT: Size = { width: 400, height: 225 };
/** Kleinstes Bild: Platz für Sendername und zwei 44-px-Tasten. */
export const MINI_MIN_CONTENT: Size = { width: 256, height: 144 };
/** Abstand zum Rand des Arbeitsbereichs beim Standardplatz. */
export const MINI_MARGIN = 24;

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), Math.max(min, max));

/** Standardplatz: unten rechts im Arbeitsbereich, Bild 400 × 225 plus Fensterrahmen. */
export function defaultMiniBounds(area: WindowBounds, frame: Size): WindowBounds {
  const width = MINI_CONTENT.width + frame.width;
  const height = MINI_CONTENT.height + frame.height;
  return {
    x: area.x + area.width - MINI_MARGIN - width,
    y: area.y + area.height - MINI_MARGIN - height,
    width,
    height,
  };
}

/**
 * Passt gespeicherte Bounds in den Arbeitsbereich ein: Zu große Fenster werden verkleinert,
 * das Bild bleibt dabei 16:9. Fenster außerhalb (z. B. abgesteckter Monitor) rücken an den Rand.
 */
export function fitMiniBounds(bounds: WindowBounds, area: WindowBounds, frame: Size): WindowBounds {
  let content: Size = { width: bounds.width - frame.width, height: bounds.height - frame.height };
  const scale = Math.min(1, (area.width - frame.width) / content.width, (area.height - frame.height) / content.height);
  if (scale < 1) {
    const width = Math.floor(content.width * scale);
    content = { width, height: Math.floor((width * 9) / 16) };
  }
  const width = content.width + frame.width;
  const height = content.height + frame.height;
  return {
    x: clamp(bounds.x, area.x, area.x + area.width - width),
    y: clamp(bounds.y, area.y, area.y + area.height - height),
    width,
    height,
  };
}
