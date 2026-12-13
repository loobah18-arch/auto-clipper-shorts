const CLUE_RE = /\b(vault|diamond|key|clue|dna|tape|cctv|evidence|fingerprint|cipher|code|note|ransom|alcatraz|museum|guard|tunnel|stolen|missing|vanished|million|never|trapped|police|fbi|secret|locked|flashlight|walkie|briefcase)\b/i;

function formatTimecode(t = 0) {
  const safe = Math.max(0, Number(t) || 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe * 30) % 30);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export function drawDocOverlay2D(ctx, w, h, { story = {}, shot = {}, env = {}, t = 0 }) {
  const unit = w / 540;
  const pad = Math.round(w * 0.048);
  const c = story.caseInfo || {};
  const year = c.year ? String(c.year) : 'FILE';
  const place = String(env.place || story.env?.place || 'scene').toUpperCase();
  const title = String(c.title || story.title || 'CASE FILE').toUpperCase();
  const pov = String(c.pov || 'WITNESS POV').toUpperCase();
  const shotAge = Math.max(0, t - (shot.start || 0));
  const blink = Math.floor(t * 2) % 2 === 0;

  // 1. Subtle radial lens vignette
  ctx.save();
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.34, w * 0.5, h * 0.5, h * 0.68);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(6,8,15,0.44)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // 2. CCTV / Documentary viewfinder L-brackets
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = Math.max(2, 2 * unit);
  const b = 22 * unit, m = 16 * unit;
  for (const [cx, cy, sx, sy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) {
    ctx.beginPath(); ctx.moveTo(cx, cy + sy * b); ctx.lineTo(cx, cy); ctx.lineTo(cx + sx * b, cy); ctx.stroke();
  }

  // 3. Top REC pill
  const pillH = 28 * unit;
  const pillY = h * 0.035;
  ctx.font = `700 ${Math.round(12.5 * unit)}px system-ui, -apple-system, sans-serif`;
  const recText = `CASE #${year}  •  ${place}  •  ${formatTimecode(t)}`;
  const pillW = Math.min(w - pad * 2, ctx.measureText(recText).width + 44 * unit);
  ctx.fillStyle = 'rgba(11, 15, 25, 0.78)';
  ctx.beginPath(); ctx.roundRect(pad, pillY, pillW, pillH, pillH / 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.2 * unit; ctx.stroke();

  ctx.fillStyle = blink ? '#ef4444' : 'rgba(239,68,68,0.35)';
  ctx.beginPath(); ctx.arc(pad + 15 * unit, pillY + pillH / 2, 4.8 * unit, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(recText, pad + 26 * unit, pillY + pillH / 2 + 0.5);

  // 4. Hook Dossier Banner + Mini Blueprint Map Pin (shots 0-1)
  if ((shot.index || 0) <= 1 && shotAge < 5.5) {
    const e = 1 - Math.pow(1 - Math.min(1, shotAge / 0.42), 3);
    ctx.globalAlpha = Math.min(1, e * 1.15);
    const cardX = pad + (1 - e) * (-32 * unit);
    const cardY = h * 0.08;
    const cardW = w - pad * 2;
    const cardH = 84 * unit;

    ctx.fillStyle = 'rgba(15, 20, 34, 0.84)';
    ctx.beginPath(); ctx.roundRect(cardX, cardY, cardW, cardH, 10 * unit); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.3 * unit; ctx.stroke();

    // Red dossier spine
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.roundRect(cardX, cardY, 6 * unit, cardH, 3 * unit); ctx.fill();

    // Mini schematic map inset on the right of the dossier card
    const mapW = 72 * unit, mapH = 62 * unit;
    const mapX = cardX + cardW - mapW - 11 * unit;
    const mapY = cardY + 11 * unit;
    ctx.fillStyle = '#0b1324';
    ctx.beginPath(); ctx.roundRect(mapX, mapY, mapW, mapH, 6 * unit); ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)'; ctx.lineWidth = 1 * unit;
    for (let gx = mapX + 14 * unit; gx < mapX + mapW; gx += 14 * unit) {
      ctx.beginPath(); ctx.moveTo(gx, mapY); ctx.lineTo(gx, mapY + mapH); ctx.stroke();
    }
    for (let gy = mapY + 14 * unit; gy < mapY + mapH; gy += 14 * unit) {
      ctx.beginPath(); ctx.moveTo(mapX, gy); ctx.lineTo(mapX + mapW, gy); ctx.stroke();
    }
    // Red target radar pulse
    const pulseR = (6 + (t * 24) % 14) * unit;
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)'; ctx.lineWidth = 1.5 * unit;
    ctx.beginPath(); ctx.arc(mapX + mapW * 0.52, mapY + mapH * 0.5, pulseR, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(mapX + mapW * 0.52, mapY + mapH * 0.5, 4.5 * unit, 0, Math.PI * 2); ctx.fill();

    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fca5a5';
    ctx.font = `700 ${Math.round(11 * unit)}px system-ui, sans-serif`;
    ctx.fillText(`POV: ${pov}`, cardX + 18 * unit, cardY + 23 * unit);

    ctx.fillStyle = '#ffffff';
    ctx.font = `${Math.round(22 * unit)}px Anton, Impact, sans-serif`;
    const maxW = cardW - mapW - 42 * unit;
    let tStr = title;
    while (tStr.length > 10 && ctx.measureText(tStr).width > maxW) tStr = tStr.slice(0, -4) + '...';
    ctx.fillText(tStr, cardX + 18 * unit, cardY + 52 * unit);

    ctx.fillStyle = 'rgba(239,68,68,0.78)';
    ctx.fillRect(cardX + 18 * unit, cardY + cardH - 9 * unit, maxW * e, 3 * unit);
  } else {
    // 5. Tilted Evidence Polaroid Callout on Clue Shots
    const props = Object.entries(shot.props || {}).filter(([, p]) => p && p.show !== false).map(([n]) => n);
    const m = String(shot.line || '').match(CLUE_RE);
    const clue = props[0] ? props[0].replace(/_/g, ' ').toUpperCase() : (m ? m[1].toUpperCase() : '');
    if (clue) {
      const e = Math.min(1, shotAge / 0.25);
      const pw = 152 * unit, ph = 54 * unit;
      const px = w - pad - pw, py = h * 0.082;
      ctx.save();
      ctx.globalAlpha = e;
      ctx.translate(px + pw / 2, py + ph / 2);
      ctx.rotate(-0.03);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
      ctx.beginPath(); ctx.roundRect(-pw / 2, -ph / 2, pw, ph, 6 * unit); ctx.fill();
      ctx.strokeStyle = '#111827'; ctx.lineWidth = 2 * unit; ctx.stroke();

      // Red pushpin
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(0, -ph / 2 + 2 * unit, 5.5 * unit, 0, Math.PI * 2); ctx.fill();

      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#b91c1c';
      ctx.font = `800 ${Math.round(10 * unit)}px system-ui, sans-serif`;
      ctx.fillText('EVIDENCE NOTE', 0, -9 * unit);
      ctx.fillStyle = '#0f172a';
      ctx.font = `${Math.round(17 * unit)}px Anton, Impact, sans-serif`;
      ctx.fillText(clue.slice(0, 18), 0, 12 * unit);
      ctx.restore();
    }
  }
  ctx.restore();
}
