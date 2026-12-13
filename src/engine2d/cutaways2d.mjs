// Universal story-driven documentary cutaway selector & renderer (works for ANY future case).

const LOCATION_MATCH_RE = /\b(boston|italy|seattle|london|alcatraz|san francisco|antwerp|germany|austria|mexico|washington|oregon|new york|jfk|paris|bay|airport|highway|flight|beach|island|tunnel|border)\b/gi;
const CCTV_RE = /\b(cctv|camera|security tape|alarm tape|surveillance|footage|recorded|monitor|guard log)\b/i;
const FORENSICS_RE = /\b(fingerprint|dna|swab|lab|badge|uniform|torn|cipher|code|note|letter|key|watch|trace|signature|hair|spoon)\b/i;
const VAULT_CASE_RE = /\b(glass|smashed|display|paintings|canvases|diamond|vault door|safe|boxes|ransom|million|bills|cash|reward|stolen|theft)\b/i;

export function selectCutawaysForTimeline(shots = [], story = {}) {
  const plan = new Map();
  let lastCutIdx = -99;
  const used = new Set();

  for (let i = 1; i < shots.length; i++) {
    const sh = shots[i];
    if (i - lastCutIdx < 3) continue; // keep alternating cleanly with live cartoon acting
    const line = String(sh.line || '');
    const propNames = Object.keys(sh.props || {});

    let kind = '';
    if (!used.has('cctv_feed') && (propNames.includes('cctv') || CCTV_RE.test(line))) {
      kind = 'cctv_feed';
    } else if (!used.has('route_map') && LOCATION_MATCH_RE.test(line)) {
      kind = 'route_map';
    } else if (!used.has('forensics_scan') && (propNames.includes('magnifying_glass') || propNames.includes('key') || FORENSICS_RE.test(line))) {
      kind = 'forensics_scan';
    } else if (!used.has('vault_case') && (propNames.includes('diamond') || propNames.includes('money_stack') || propNames.includes('vault_door') || VAULT_CASE_RE.test(line))) {
      kind = 'vault_case';
    }

    if (kind) {
      const locs = [...new Set((line.match(LOCATION_MATCH_RE) || []).map((s) => s.toUpperCase()))];
      const place = String(sh.env?.place || story.env?.place || 'SITE').toUpperCase();
      plan.set(i, {
        kind,
        label: locs[0] || place,
        secondaryLabel: locs[1] || (story.caseInfo?.year ? String(story.caseInfo.year) : 'CASE'),
        line,
      });
      used.add(kind);
      lastCutIdx = i;
      // Allow reuse after first full cycle in very long videos
      if (used.size >= 4) used.clear();
    }
  }
  return plan;
}

export function drawCutaway2D(ctx, w, h, cutaway, shot, story = {}, t = 0) {
  const age = Math.max(0, t - (shot.start || 0));
  const dur = Math.max(0.5, shot.duration || 2);
  const p = Math.min(1, age / Math.min(1.1, dur));
  const unit = w / 540;
  const year = story.caseInfo?.year ? String(story.caseInfo.year) : '19XX';
  const kind = cutaway.kind;

  ctx.save();
  // Clean slate dark documentary studio background
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.1, w * 0.5, h * 0.45, h * 0.65);
  bg.addColorStop(0, '#131d33');
  bg.addColorStop(1, '#060911');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle tactical grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1 * unit;
  for (let x = 0; x < w; x += 36 * unit) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += 36 * unit) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  const boxX = w * 0.09, boxY = h * 0.22, boxW = w * 0.82, boxH = h * 0.43;

  if (kind === 'cctv_feed') {
    // Green/Noir surveillance monitor screen
    ctx.fillStyle = '#071812';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 5 * unit; ctx.stroke();

    // Doorway + shadowy creeping suspect inside monitor
    ctx.fillStyle = '#0f2f23';
    ctx.fillRect(boxX + boxW * 0.36, boxY + boxH * 0.2, boxW * 0.28, boxH * 0.65);
    const walkX = boxX + boxW * (0.24 + p * 0.42);
    const feetY = boxY + boxH * 0.85;
    ctx.fillStyle = 'rgba(134, 239, 172, 0.72)';
    ctx.beginPath(); ctx.arc(walkX, feetY - 82 * unit, 18 * unit, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.roundRect(walkX - 18 * unit, feetY - 62 * unit, 36 * unit, 62 * unit, 10 * unit); ctx.fill();

    // CRT horizontal scanlines
    ctx.fillStyle = 'rgba(16, 185, 129, 0.11)';
    for (let sy = boxY + 12 * unit; sy < boxY + boxH - 10 * unit; sy += 8 * unit) {
      ctx.fillRect(boxX + 8 * unit, sy, boxW - 16 * unit, 2 * unit);
    }
    ctx.fillStyle = Math.sin(t * 8) > 0 ? '#ef4444' : '#7f1d1d';
    ctx.beginPath(); ctx.arc(boxX + 26 * unit, boxY + 28 * unit, 6 * unit, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#86efac';
    ctx.font = `700 ${Math.round(14 * unit)}px monospace`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`CAM-02 // SURVEILLANCE TAPE (${year})`, boxX + 40 * unit, boxY + 29 * unit);
  } else if (kind === 'route_map') {
    ctx.fillStyle = '#0b1628';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)'; ctx.lineWidth = 3 * unit; ctx.stroke();

    // Stylized map continents / coastline shapes
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.ellipse(boxX + boxW * 0.28, boxY + boxH * 0.48, boxW * 0.2, boxH * 0.26, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(boxX + boxW * 0.72, boxY + boxH * 0.44, boxW * 0.22, boxH * 0.28, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Animated flight/escape dashed arc
    const x1 = boxX + boxW * 0.24, y1 = boxY + boxH * 0.54;
    const x2 = boxX + boxW * 0.74, y2 = boxY + boxH * 0.40;
    const cx = (x1 + x2) * 0.5, cy = boxY + boxH * 0.16;
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 4 * unit;
    ctx.setLineDash([10 * unit, 8 * unit]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    const curX = (1 - p) * (1 - p) * x1 + 2 * (1 - p) * p * cx + p * p * x2;
    const curY = (1 - p) * (1 - p) * y1 + 2 * (1 - p) * p * cy + p * p * y2;
    ctx.quadraticCurveTo(cx, cy, curX, curY);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const [px, py, lbl] of [[x1, y1, 'ORIGIN'], [x2, y2, cutaway.label]]) {
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(px, py, 7 * unit, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f8fafc'; ctx.font = `800 ${Math.round(13 * unit)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.fillText(lbl.slice(0, 14), px, py + 22 * unit);
    }
    ctx.fillStyle = '#38bdf8';
    ctx.font = `700 ${Math.round(13 * unit)}px monospace`;
    ctx.textAlign = 'left';
    ctx.fillText(`TRACKING TRAIL • ${cutaway.label}`, boxX + 20 * unit, boxY + 26 * unit);
  } else if (kind === 'forensics_scan') {
    ctx.fillStyle = '#091522';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 3 * unit; ctx.stroke();

    // Concentric glowing biometric fingerprint / trace rings
    const fx = boxX + boxW * 0.5, fy = boxY + boxH * 0.52;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)'; ctx.lineWidth = 3 * unit;
    for (let r = 18 * unit; r <= 88 * unit; r += 14 * unit) {
      ctx.beginPath();
      ctx.ellipse(fx, fy, r * 0.74, r, 0, 0.25, Math.PI * 1.85);
      ctx.stroke();
    }
    // Sweeping horizontal laser scan line
    const scanY = boxY + 46 * unit + (boxH - 80 * unit) * (0.5 + 0.5 * Math.sin(t * 3.5));
    ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 3 * unit;
    ctx.beginPath(); ctx.moveTo(boxX + 34 * unit, scanY); ctx.lineTo(boxX + boxW - 34 * unit, scanY); ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = `700 ${Math.round(14 * unit)}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('FORENSICS TRACE ANALYSIS', fx, boxY + 28 * unit);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(`CLUE DETECTED (${year})`, fx, boxY + boxH - 22 * unit);
  } else {
    // vault_case: illuminated stolen case pedestal / safe evidence showcase
    ctx.fillStyle = '#12101d';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#d4a72c'; ctx.lineWidth = 3 * unit; ctx.stroke();

    // Spotlight cone down onto shattered case / vault prize
    const sx = boxX + boxW * 0.5;
    const sg = ctx.createLinearGradient(sx, boxY, sx, boxY + boxH * 0.85);
    sg.addColorStop(0, 'rgba(253, 224, 71, 0.25)');
    sg.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(sx - 28 * unit, boxY + 10 * unit);
    ctx.lineTo(sx + 28 * unit, boxY + 10 * unit);
    ctx.lineTo(sx + 130 * unit, boxY + boxH * 0.82);
    ctx.lineTo(sx - 130 * unit, boxY + boxH * 0.82);
    ctx.closePath();
    ctx.fill();

    // Broken glass display pedestal + jagged glass shards
    ctx.fillStyle = '#334155';
    ctx.fillRect(sx - 56 * unit, boxY + boxH * 0.58, 112 * unit, boxH * 0.26);
    ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 2.5 * unit;
    ctx.beginPath();
    ctx.moveTo(sx - 48 * unit, boxY + boxH * 0.58);
    ctx.lineTo(sx - 48 * unit, boxY + boxH * 0.34);
    ctx.lineTo(sx - 16 * unit, boxY + boxH * 0.46);
    ctx.lineTo(sx + 18 * unit, boxY + boxH * 0.30);
    ctx.lineTo(sx + 48 * unit, boxY + boxH * 0.58);
    ctx.stroke();

    ctx.fillStyle = '#fca5a5';
    ctx.font = `700 ${Math.round(14 * unit)}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(`CASE EVIDENCE • ${cutaway.label}`, sx, boxY + 28 * unit);
    ctx.fillStyle = '#fde047';
    ctx.font = `800 ${Math.round(20 * unit)}px system-ui, sans-serif`;
    ctx.fillText('MISSING / STOLEN', sx, boxY + boxH - 24 * unit);
  }
  ctx.restore();
}
