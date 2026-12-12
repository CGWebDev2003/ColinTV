import { encode } from 'uqr';
import type { QrCodeData } from '../../shared/types';

/** QR-Code als SVG-Pfad: ein Rechteck pro waagrechter Folge dunkler Module, Kantenlänge `size` Module (ohne Rand). */
export function qrPath(text: string): QrCodeData {
  const { data, size } = encode(text, { ecc: 'M', border: 0 });
  const parts: string[] = [];
  data.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) {
        x++;
        continue;
      }
      let width = 1;
      while (row[x + width]) width++;
      parts.push(`M${x} ${y}h${width}v1h-${width}z`);
      x += width;
    }
  });
  return { size, path: parts.join('') };
}
