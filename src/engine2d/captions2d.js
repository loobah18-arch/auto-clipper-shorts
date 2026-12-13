const EMPHASIS_RE = /^(stolen|missing|vanished|secret|locked|vault|guard|tunnel|dna|clue|nobody|million|never|trapped|police|fbi|suspect|tape|escaped|heist|alcatraz|evidence|hidden|zero|midnight)$/i;

export function drawCaptions2D(ctx, w, h, words = [], pop = 1) {
  if (!words.length) return;
  const size = Math.round(h * 0.052);
  const gap = size * 0.25;
  const maxWidth = w * 0.86;

  ctx.save();
  ctx.font = `${size}px Anton, Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lines = [[]];
  let lineW = 0;
  for (const word of words) {
    const wt = ctx.measureText(word.text.toUpperCase()).width;
    if (lineW + wt + gap > maxWidth && lines[lines.length - 1].length) {
      lines.push([]);
      lineW = 0;
    }
    lines[lines.length - 1].push({ ...word, w: wt });
    lineW += wt + gap;
  }
  if (lines.length > 2) lines.splice(1, lines.length - 1, lines.slice(1).flat());

  const lineH = size * 1.06;
  const y0 = h * 0.79 - ((lines.length - 1) * lineH) / 2;

  if (pop !== 1) {
    ctx.translate(w / 2, y0);
    ctx.scale(pop, pop);
    ctx.translate(-w / 2, -y0);
  }

  lines.forEach((line, li) => {
    const total = line.reduce((a, b) => a + b.w, 0) + gap * (line.length - 1);
    let x = w / 2 - total / 2;
    const y = y0 + li * lineH;
    for (const word of line) {
      const clean = word.text.replace(/[^a-zA-Z0-9]/g, '');
      const hot = EMPHASIS_RE.test(clean);
      ctx.save();
      ctx.translate(x + word.w / 2, y);
      if (word.active) ctx.scale(hot ? 1.1 : 1.05, hot ? 1.1 : 1.05);
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.lineWidth = size * 0.18;
      ctx.strokeStyle = '#110d09';
      ctx.fillStyle = word.active ? (hot ? '#ff5757' : '#ffd21f') : (hot ? '#ffe3b3' : '#ffffff');
      ctx.shadowColor = word.active && hot ? 'rgba(239,68,68,0.65)' : 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = size * 0.22;
      ctx.shadowOffsetY = size * 0.05;
      const text = word.text.toUpperCase();
      ctx.strokeText(text, 0, 0);
      ctx.shadowColor = 'transparent';
      ctx.fillText(text, 0, 0);
      ctx.restore();
      x += word.w + gap;
    }
  });
  ctx.restore();
}
