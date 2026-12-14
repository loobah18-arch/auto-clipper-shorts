import fs from 'node:fs';
import path from 'node:path';

// Generates a 17x17x17 documentary 3D LUT (.cube): subtle cool shadows, clean warm mids/highlights, S-curve contrast.
export function writeDocWarmCube(outFile, size = 17) {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const lines = [
    '# Blocktown Documentary Warm 3D LUT (CC0)',
    `LUT_3D_SIZE ${size}`,
    'DOMAIN_MIN 0.0 0.0 0.0',
    'DOMAIN_MAX 1.0 1.0 1.0',
  ];
  const sCurve = (x) => {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t) * 0.24 + t * 0.76;
  };
  for (let b = 0; b < size; b++) {
    const bf = b / (size - 1);
    for (let g = 0; g < size; g++) {
      const gf = g / (size - 1);
      for (let r = 0; r < size; r++) {
        const rf = r / (size - 1);
        const luma = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;
        const shadowWeight = Math.max(0, 1 - luma * 2.2);
        const highWeight = Math.max(0, (luma - 0.35) / 0.65);

        let ro = sCurve(rf) - shadowWeight * 0.015 + highWeight * 0.025;
        let go = sCurve(gf) - shadowWeight * 0.004 + highWeight * 0.010;
        let bo = sCurve(bf) + shadowWeight * 0.028 - highWeight * 0.022;

        ro = Math.max(0, Math.min(1, ro));
        go = Math.max(0, Math.min(1, go));
        bo = Math.max(0, Math.min(1, bo));
        lines.push(`${ro.toFixed(5)} ${go.toFixed(5)} ${bo.toFixed(5)}`);
      }
    }
  }
  fs.writeFileSync(outFile, lines.join('\n') + '\n');
  return outFile;
}
