import fs from 'node:fs';
import path from 'node:path';

// Bright, vibrant modern 3D cinema LUT for Option C: clean whites, warm natural skin, rich blues.
export function writeDocWarmCube(outFile, size = 17) {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const lines = [
    '# Option C Clean Cinema 3D LUT (CC0)',
    `LUT_3D_SIZE ${size}`,
    'DOMAIN_MIN 0.0 0.0 0.0',
    'DOMAIN_MAX 1.0 1.0 1.0',
  ];
  const liftCurve = (x) => {
    const t = Math.max(0, Math.min(1, x));
    return Math.pow(t, 0.94) * 0.85 + (t * t * (3 - 2 * t)) * 0.15;
  };
  for (let b = 0; b < size; b++) {
    const bf = b / (size - 1);
    for (let g = 0; g < size; g++) {
      const gf = g / (size - 1);
      for (let r = 0; r < size; r++) {
        const rf = r / (size - 1);
        const luma = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;
        const ro = Math.max(0, Math.min(1, liftCurve(rf) + (rf - luma) * 0.08));
        const go = Math.max(0, Math.min(1, liftCurve(gf) + (gf - luma) * 0.06));
        const bo = Math.max(0, Math.min(1, liftCurve(bf) + (bf - luma) * 0.09));
        lines.push(`${ro.toFixed(5)} ${go.toFixed(5)} ${bo.toFixed(5)}`);
      }
    }
  }
  fs.writeFileSync(outFile, lines.join('\n') + '\n');
  return outFile;
}
