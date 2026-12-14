// Universal procedural documentary cutaway selector & viewport panel renderer (works for ANY future case).

const RUN_VERB_RE = /\b(ran|run|running|sprint|sprinted|sprinting|dash|dashed|rushed|bolted|fled|chased|chasing)\b/i;
const BOUND_VERB_RE = /\b(bound|tied|cuffed|restrained|roped|shackled)\b/i;
const LOCATION_MATCH_RE = /\b(boston|italy|seattle|london|alcatraz|san francisco|antwerp|germany|austria|mexico|washington|oregon|new york|jfk|paris|bay|airport|highway|beach|island|tunnel|border)\b/gi;
const SKY_RE = /\b(skyjacker|parachutes?|cockpit|runway|airstairs?|rear stairs|jumped out|boeing|727)\b/i;
const PRISON_DIG_RE = /\b(alcatraz|cellblock|sharpened spoon|concrete vent|dummy head|raincoats|paddled|utility shaft)\b/i;
const BADGE_TORN_RE = /\b(badge|uniform|torn piece|disguised as|fake cops|disturbance call)\b/i;
const WATCH_CLUE_RE = /\b(watch|wristwatch|pocket watch|midnight|clock)\b/i;
const CIPHER_NOTE_RE = /\b(cipher|poetry|poem|taman|shud|note|ransom note|handwriting|guard log|letter)\b/i;
const CCTV_RE = /\b(cctv|camera|security tape|alarm tape|surveillance|footage|recorded|monitor|erased the tape)\b/i;
const FORENSICS_RE = /\b(fingerprint|dna|swab|lab|pigment|microscope|forensics|restoration studio|trace)\b/i;
const VAULT_CASE_RE = /\b(glass case|smashed|display case|cut .* masterpieces|empty frames|vault door|thermal lance|diamond drill|safe deposit|safety boxes|vault)\b/i;

const RULES = [
  ['sky_escape', SKY_RE],
  ['prison_dig', PRISON_DIG_RE],
  ['cctv_feed', CCTV_RE],
  ['badge_evidence', BADGE_TORN_RE],
  ['watch_clue', WATCH_CLUE_RE],
  ['document_cipher', CIPHER_NOTE_RE],
  ['route_map', LOCATION_MATCH_RE],
  ['forensics_scan', FORENSICS_RE],
  ['vault_case', VAULT_CASE_RE],
];

export function selectCutawaysForTimeline(shots = [], story = {}) {
  const plan = new Map();
  let lastCutIdx = -99;
  const used = new Set();
  const customNames = new Set((story.models || []).map((m) => m?.name).filter(Boolean));

  const PROP_BY_KIND = {
    badge_evidence: 'badge',
    watch_clue: 'watch',
    vault_case: 'painting',
    forensics_scan: 'magnifying_glass',
    document_cipher: 'evidence_file',
    prison_dig: 'spoon',
  };

  for (let i = 0; i < shots.length; i++) {
    const sh = shots[i];
    const idx = sh.index ?? i;
    if (idx < 1) continue;
    const line = String(sh.line || '');
    if (RUN_VERB_RE.test(line) || BOUND_VERB_RE.test(line)) continue;

    // 1. Real-life historical photo strictly matched to THIS spoken line takes priority over drawn/3D cards.
    const rpId = story.realPhotoByShot?.[idx];
    const rpMeta = rpId ? story.realPhotos?.[rpId] : null;
    if (rpId && rpMeta) {
      plan.set(idx, {
        kind: 'real_photo',
        photoId: rpId,
        caption: rpMeta.caption || 'ARCHIVE PHOTO',
        credit: rpMeta.credit || 'Wikimedia Commons',
        isMapOrDoc: Boolean(rpMeta.isMapOrDoc),
        photoYear: rpMeta.photoYear || '',
        label: String(sh.env?.place || story.env?.place || 'ARCHIVE').toUpperCase(),
        line,
      });
      lastCutIdx = idx;
      continue;
    }

    if (idx - lastCutIdx < 2) continue;
    const propNames = Object.entries(sh.props || {}).filter(([, p]) => p && p.show !== false).map(([n]) => n);
    const customProp = propNames.find((n) => customNames.has(n));

    let kind = '';
    const placeNow = String(sh.env?.place || story.env?.place || '').toLowerCase();
    if (propNames.includes('cctv') && !used.has('cctv_feed') && (CCTV_RE.test(line) || !['plane', 'room'].includes(placeNow))) {
      kind = 'cctv_feed';
    } else if (customProp && !used.has('evidence_3d')) {
      kind = 'evidence_3d';
    } else {
      for (const [candidate, re] of RULES) {
        if (candidate === 'cctv_feed' && ['plane', 'room'].includes(placeNow) && !/\b(surveillance|security tape|alarm tape)\b/i.test(line)) continue;
        if (!used.has(candidate) && re.test(line)) {
          kind = candidate;
          break;
        }
      }
    }

    if (kind) {
      const locs = [...new Set((line.match(LOCATION_MATCH_RE) || []).map((s) => s.toUpperCase()))];
      const place = String(sh.env?.place || story.env?.place || 'SITE').toUpperCase();
      const propKey = customProp || propNames[0] || PROP_BY_KIND[kind] || '';
      plan.set(idx, {
        kind,
        propKey,
        label: locs[0] || place,
        secondaryLabel: locs[1] || (story.caseInfo?.year ? String(story.caseInfo.year) : 'CASE'),
        line,
      });
      used.add(kind);
      lastCutIdx = idx;
      if (used.size >= 6) used.clear();
    } else if (sh.evidenceCard && idx % 3 === 0) {
      plan.set(idx, {
        kind: 'text_evidence',
        title: String(sh.evidenceCard.title || 'CASE FACT').toUpperCase(),
        body: String(sh.evidenceCard.body || line),
        label: String(sh.env?.place || story.env?.place || 'CASE').toUpperCase(),
        line,
      });
      lastCutIdx = idx;
    }
  }
  return plan;
}

function wrapTextLines(ctx, text = '', maxW = 300, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (!cur || ctx.measureText(test).width <= maxW) {
      cur = test;
    } else {
      lines.push(cur);
      if (lines.length >= maxLines) {
        const last = lines[maxLines - 1];
        lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -1).replace(/[.,;:]+$/, '')}...` : last;
        return lines;
      }
      cur = word;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

export function drawCutawayPanel(ctx, w, h, cutaway, shot, story = {}, t = 0, scultaImages = {}, realPhotoImages = {}) {
  const age = Math.max(0, t - (shot.start || 0));
  const dur = Math.max(0.5, shot.duration || 2);
  const p = Math.min(1, age / Math.min(1.1, dur));
  const zoomP = Math.min(1, age / dur);
  const unit = w / 540;
  const year = story.caseInfo?.year ? String(story.caseInfo.year) : 'CASE';
  const kind = cutaway.kind;
  const realImg = kind === 'real_photo' && cutaway.photoId && realPhotoImages ? realPhotoImages[cutaway.photoId] : null;
  const scultaImg = cutaway.propKey && scultaImages ? scultaImages[cutaway.propKey] : null;
  const specimenKinds = new Set(['evidence_3d', 'badge_evidence', 'watch_clue', 'vault_case', 'forensics_scan', 'document_cipher', 'prison_dig']);

  // Dim backdrop subtly so 3D bokeh glows softly behind documentary monitor
  ctx.save();
  ctx.fillStyle = 'rgba(6, 9, 18, 0.56)';
  ctx.fillRect(0, 0, w, h);

  const boxX = w * 0.08, boxY = h * 0.14, boxW = w * 0.84, boxH = h * 0.49;
  const cx = boxX + boxW * 0.5, cy = boxY + boxH * 0.52;

  if (realImg) {
    // Framed archival real-life evidence photograph with smooth Ken Burns zoom
    ctx.fillStyle = 'rgba(10, 14, 24, 0.96)';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#d4a72c'; ctx.lineWidth = 3 * unit; ctx.stroke();

    const pad = 10 * unit;
    const headerH = 30 * unit;
    const innerX = boxX + pad, innerY = boxY + headerH;
    const innerW = boxW - pad * 2, innerH = boxH - headerH - pad;

    // Archival header pill sits above the photo so it NEVER covers faces or FBI poster titles.
    // Only stamp a year when the photo itself has a verified historical year (avoid stamping case year on later photos).
    ctx.fillStyle = '#fde047';
    ctx.font = `700 ${Math.round(11.5 * unit)}px monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const headerLabel = cutaway.photoYear ? `ARCHIVE PHOTO • ${cutaway.photoYear}` : 'ARCHIVE PHOTO';
    ctx.fillText(headerLabel, boxX + 14 * unit, boxY + headerH * 0.52);

    ctx.save();
    ctx.beginPath(); ctx.roundRect(innerX, innerY, innerW, innerH, 9 * unit); ctx.clip();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(innerX, innerY, innerW, innerH);

    const iw = realImg.naturalWidth || realImg.width || innerW;
    const ih = realImg.naturalHeight || realImg.height || innerH;
    // Use full-frame fit (contain) for maps, tickets, sketches, and documents so edges/labels never get cropped.
    const ratio = iw / Math.max(1, ih);
    const useContain = Boolean(cutaway.isMapOrDoc) || ratio > 1.75 || ratio < 0.72;
    const depthGrid = realImg._depthBytes && realImg._depthW && realImg._depthH ? realImg : null;
    if (useContain) {
      const capBand = 48 * unit;
      const fitH = Math.max(80, innerH - capBand);
      const fitScale = Math.min(innerW / Math.max(1, iw), fitH / Math.max(1, ih)) * (1.0 + zoomP * 0.03);
      const dw = iw * fitScale, dh = ih * fitScale;
      ctx.drawImage(realImg, innerX + (innerW - dw) * 0.5, innerY + (fitH - dh) * 0.5, dw, dh);
    } else if (depthGrid) {
      // 2.5D Depth-displaced mesh grid (Depth Anything V2 / geometric map) over base fill so foreground/background
      // boundaries never show thin black seam lines during differential parallax drift.
      const cols = 12, rows = 12;
      const coverScale = Math.max(innerW / Math.max(1, iw), innerH / Math.max(1, ih)) * (1.03 + zoomP * 0.08);
      const baseX = innerX + (innerW - iw * coverScale) * 0.5;
      const baseY = innerY + (innerH - ih * coverScale) * 0.5;
      const panX = (zoomP - 0.5) * 16 * unit;
      const panY = (zoomP - 0.5) * 7 * unit;
      ctx.drawImage(realImg, baseX + panX * 0.35, baseY + panY * 0.35, iw * coverScale, ih * coverScale);
      const swTile = iw / cols, shTile = ih / rows;
      const dwTile = (iw * coverScale) / cols, dhTile = (ih * coverScale) / rows;
      const padTile = 4 * unit;
      for (let ry = 0; ry < rows; ry++) {
        for (let cxTile = 0; cxTile < cols; cxTile++) {
          const dxIdx = Math.min(depthGrid._depthW - 1, Math.floor(((cxTile + 0.5) / cols) * depthGrid._depthW));
          const dyIdx = Math.min(depthGrid._depthH - 1, Math.floor(((ry + 0.5) / rows) * depthGrid._depthH));
          const dVal = (depthGrid._depthBytes[dyIdx * depthGrid._depthW + dxIdx] || 128) / 255 - 0.5;
          const offX = panX * (0.5 + dVal * 0.95);
          const offY = panY * (0.4 + dVal * 0.8);
          ctx.drawImage(
            realImg,
            cxTile * swTile, ry * shTile, swTile + 1, shTile + 1,
            baseX + cxTile * dwTile + offX - padTile * 0.5, baseY + ry * dhTile + offY - padTile * 0.5,
            dwTile + padTile, dhTile + padTile
          );
        }
      }
    } else {
      const coverScale = Math.max(innerW / Math.max(1, iw), innerH / Math.max(1, ih)) * (1.0 + zoomP * 0.085);
      const dw = iw * coverScale, dh = ih * coverScale;
      const driftX = (zoomP - 0.5) * 14 * unit;
      ctx.drawImage(realImg, innerX + (innerW - dw) * 0.5 + driftX, innerY + (innerH - dh) * 0.5, dw, dh);
    }

    // Subtle bottom readability gradient inside the photo frame (adapts to 1-2 line caption)
    ctx.font = `800 ${Math.round(13.5 * unit)}px system-ui, sans-serif`;
    const capLines = wrapTextLines(ctx, String(cutaway.caption || ''), innerW - 28 * unit, 2);
    const barH = (capLines.length > 1 ? 0.42 : 0.34) * innerH;
    const grad = ctx.createLinearGradient(0, innerY + innerH - barH, 0, innerY + innerH);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(5,8,16,0.92)');
    ctx.fillStyle = grad;
    ctx.fillRect(innerX, innerY + innerH - barH, innerW, barH);

    // Bottom wrapped caption + open-license source credit (never slices mid-word)
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(13.5 * unit)}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const creditY = innerY + innerH - 10 * unit;
    const lineH = 16.5 * unit;
    capLines.forEach((ln, li) => {
      const yPos = creditY - 15 * unit - (capLines.length - 1 - li) * lineH;
      ctx.fillText(ln, innerX + 14 * unit, yPos);
    });
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 ${Math.round(10.5 * unit)}px monospace`;
    ctx.fillText(String(cutaway.credit || 'Wikimedia Commons').slice(0, 60), innerX + 14 * unit, creditY);

    ctx.restore();
    ctx.restore();
    return;
  }

  if (scultaImg && specimenKinds.has(kind)) {
    const TITLE_BY_KIND = {
      badge_evidence: `RECOVERED DISGUISE (${year})`,
      watch_clue: 'MISSING TIMEPIECE / WATCH CLUE',
      document_cipher: `DOCUMENT & LOG EVIDENCE (${year})`,
      prison_dig: `CELLBLOCK TOOL SPECIMEN (${year})`,
      forensics_scan: '3D FORENSICS SPECIMEN SCAN',
      vault_case: `EVIDENCE RECONSTRUCTION • ${cutaway.label}`,
      evidence_3d: `KEY EVIDENCE • ${String(cutaway.propKey || 'ARTIFACT').replace(/_/g, ' ').toUpperCase()}`,
    };
    ctx.fillStyle = 'rgba(9, 15, 29, 0.94)';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = kind === 'vault_case' || kind === 'evidence_3d' ? '#f59e0b' : '#38bdf8';
    ctx.lineWidth = 3 * unit; ctx.stroke();

    // Subtle forensic blueprint grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = Math.max(1, 1 * unit);
    for (let gx = boxX + 24 * unit; gx < boxX + boxW - 12 * unit; gx += 28 * unit) {
      ctx.beginPath(); ctx.moveTo(gx, boxY + 40 * unit); ctx.lineTo(gx, boxY + boxH - 36 * unit); ctx.stroke();
    }
    for (let gy = boxY + 44 * unit; gy < boxY + boxH - 36 * unit; gy += 28 * unit) {
      ctx.beginPath(); ctx.moveTo(boxX + 14 * unit, gy); ctx.lineTo(boxX + boxW - 14 * unit, gy); ctx.stroke();
    }

    // Center glowing reticle halo + real Sculta isometric 3D render
    const bob = Math.sin(t * 3.2) * 5 * unit;
    const drawS = Math.min(boxW, boxH) * (0.64 + Math.sin(t * 2.0) * 0.02);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.10)';
    ctx.beginPath(); ctx.arc(cx, cy, drawS * 0.48, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(scultaImg, cx - drawS * 0.5, cy - drawS * 0.52 + bob, drawS, drawS);

    // Animated scanner sweep line
    const scanY = boxY + 44 * unit + (boxH - 84 * unit) * (0.5 + 0.5 * Math.sin(t * 3.5));
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.78)'; ctx.lineWidth = 2.5 * unit;
    ctx.beginPath(); ctx.moveTo(boxX + 22 * unit, scanY); ctx.lineTo(boxX + boxW - 22 * unit, scanY); ctx.stroke();

    ctx.fillStyle = '#38bdf8'; ctx.font = `700 ${Math.round(13.5 * unit)}px monospace`; ctx.textAlign = 'center';
    ctx.fillText(TITLE_BY_KIND[kind] || 'SCULTA-3D FORENSIC SPECIMEN', cx, boxY + 26 * unit);
    ctx.fillStyle = '#fde047'; ctx.font = `800 ${Math.round(13 * unit)}px monospace`;
    ctx.fillText('3D RECONSTRUCTION • WATERTIGHT VERIFIED', cx, boxY + boxH - 16 * unit);
    ctx.restore();
    return;
  }

  if (kind === 'cctv_feed') {
    ctx.fillStyle = '#071812';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 5 * unit; ctx.stroke();
    ctx.fillStyle = '#0f2f23';
    ctx.fillRect(boxX + boxW * 0.36, boxY + boxH * 0.2, boxW * 0.28, boxH * 0.65);
    const walkX = boxX + boxW * (0.24 + p * 0.44);
    const feetY = boxY + boxH * 0.85;
    ctx.fillStyle = 'rgba(134, 239, 172, 0.80)';
    ctx.beginPath(); ctx.arc(walkX, feetY - 82 * unit, 18 * unit, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.roundRect(walkX - 18 * unit, feetY - 62 * unit, 36 * unit, 62 * unit, 10 * unit); ctx.fill();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.11)';
    for (let sy = boxY + 12 * unit; sy < boxY + boxH - 10 * unit; sy += 8 * unit) ctx.fillRect(boxX + 8 * unit, sy, boxW - 16 * unit, 2 * unit);
    ctx.fillStyle = Math.sin(t * 8) > 0 ? '#ef4444' : '#7f1d1d';
    ctx.beginPath(); ctx.arc(boxX + 26 * unit, boxY + 28 * unit, 6 * unit, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#86efac'; ctx.font = `700 ${Math.round(14 * unit)}px monospace`; ctx.textAlign = 'left';
    ctx.fillText(`CAM-02 // SURVEILLANCE TAPE (${year})`, boxX + 40 * unit, boxY + 32 * unit);
  } else if (kind === 'route_map') {
    ctx.fillStyle = 'rgba(11, 22, 40, 0.94)';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)'; ctx.lineWidth = 3 * unit; ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.ellipse(boxX + boxW * 0.28, boxY + boxH * 0.48, boxW * 0.2, boxH * 0.26, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(boxX + boxW * 0.72, boxY + boxH * 0.44, boxW * 0.22, boxH * 0.28, 0.25, 0, Math.PI * 2); ctx.fill();
    const x1 = boxX + boxW * 0.24, y1 = boxY + boxH * 0.54;
    const x2 = boxX + boxW * 0.74, y2 = boxY + boxH * 0.40;
    const arcX = (x1 + x2) * 0.5, arcY = boxY + boxH * 0.16;
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 4 * unit; ctx.setLineDash([10 * unit, 8 * unit]);
    ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(arcX, arcY, (1 - p) * (1 - p) * x1 + 2 * (1 - p) * p * arcX + p * p * x2, (1 - p) * (1 - p) * y1 + 2 * (1 - p) * p * arcY + p * p * y2);
    ctx.stroke(); ctx.setLineDash([]);
    for (const [px, py, lbl] of [[x1, y1, 'SCENE'], [x2, y2, cutaway.label]]) {
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(px, py, 7 * unit, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f8fafc'; ctx.font = `800 ${Math.round(13 * unit)}px system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(lbl.slice(0, 14), px, py + 22 * unit);
    }
    ctx.fillStyle = '#38bdf8'; ctx.font = `700 ${Math.round(13 * unit)}px monospace`; ctx.textAlign = 'left';
    ctx.fillText(`TRACKING ROUTE • ${cutaway.label}`, boxX + 20 * unit, boxY + 26 * unit);
  } else if (kind === 'badge_evidence') {
    ctx.fillStyle = 'rgba(21, 27, 43, 0.94)';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3 * unit; ctx.stroke();
    ctx.fillStyle = '#1e3a8a'; ctx.strokeStyle = '#090d16'; ctx.lineWidth = 4 * unit;
    ctx.beginPath();
    ctx.moveTo(cx - 110 * unit, cy - 30 * unit); ctx.lineTo(cx + 20 * unit, cy - 45 * unit);
    ctx.lineTo(cx + 5 * unit, cy + 48 * unit); ctx.lineTo(cx - 95 * unit, cy + 52 * unit);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(cx + 45 * unit, cy - 52 * unit); ctx.lineTo(cx + 98 * unit, cy - 34 * unit);
    ctx.lineTo(cx + 90 * unit, cy + 32 * unit); ctx.lineTo(cx + 45 * unit, cy + 58 * unit);
    ctx.lineTo(cx, cy + 32 * unit); ctx.lineTo(cx - 8 * unit, cy - 34 * unit);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ef4444'; ctx.font = `900 ${Math.round(17 * unit)}px system-ui, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('FAKE BADGE', cx + 45 * unit, cy + 8 * unit);
    ctx.fillStyle = '#fca5a5'; ctx.font = `700 ${Math.round(14 * unit)}px monospace`;
    ctx.fillText(`RECOVERED DISGUISE (${year})`, cx, boxY + 28 * unit);
  } else if (kind === 'watch_clue') {
    ctx.fillStyle = 'rgba(20, 17, 29, 0.94)';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3 * unit; ctx.stroke();
    ctx.fillStyle = '#78350f'; ctx.strokeStyle = '#090d16'; ctx.lineWidth = 3 * unit;
    ctx.fillRect(cx - 26 * unit, cy - 110 * unit, 52 * unit, 220 * unit);
    ctx.strokeRect(cx - 26 * unit, cy - 110 * unit, 52 * unit, 220 * unit);
    ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(cx, cy, 56 * unit, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fefce8'; ctx.beginPath(); ctx.arc(cx, cy, 44 * unit, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 4 * unit;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 28 * unit); ctx.moveTo(cx, cy); ctx.lineTo(cx + 22 * unit, cy + 12 * unit); ctx.stroke();
    ctx.fillStyle = '#fca5a5'; ctx.font = `700 ${Math.round(14 * unit)}px monospace`; ctx.textAlign = 'center';
    ctx.fillText('MISSING TIMEPIECE / WATCH CLUE', cx, boxY + 28 * unit);
  } else if (kind === 'document_cipher') {
    ctx.fillStyle = 'rgba(22, 27, 38, 0.94)';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 3 * unit; ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 3 * unit;
    ctx.fillRect(cx - 95 * unit, cy - 95 * unit, 190 * unit, 190 * unit);
    ctx.strokeRect(cx - 95 * unit, cy - 95 * unit, 190 * unit, 190 * unit);
    ctx.fillStyle = '#1f2937'; ctx.font = `700 ${Math.round(16 * unit)}px monospace`; ctx.textAlign = 'left';
    for (let r = 0; r < 5; r++) ctx.fillText(r === 0 ? `LOG // ${year}` : 'WRGOABABD   MLIAOI', cx - 78 * unit, cy - 58 * unit + r * 30 * unit);
    ctx.fillStyle = 'rgba(239,68,68,0.34)';
    ctx.fillRect(cx - 82 * unit, cy - 42 * unit, Math.round(164 * unit * p), 24 * unit);
    ctx.fillStyle = '#fde047'; ctx.font = `700 ${Math.round(14 * unit)}px monospace`; ctx.textAlign = 'center';
    ctx.fillText('DOCUMENT & LOG DISCREPANCY', cx, boxY + 28 * unit);
  } else if (kind === 'sky_escape') {
    ctx.fillStyle = 'rgba(7, 11, 24, 0.94)';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3 * unit; ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.ellipse(cx - 35 * unit, boxY + 86 * unit, 88 * unit, 16 * unit, -0.05, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - 108 * unit, boxY + 86 * unit); ctx.lineTo(cx - 128 * unit, boxY + 46 * unit); ctx.lineTo(cx - 82 * unit, boxY + 76 * unit); ctx.fill();
    const dropY = boxY + 140 * unit + p * 85 * unit, dropX = cx + 45 * unit;
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(dropX, dropY, 34 * unit, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2 * unit;
    ctx.beginPath(); ctx.moveTo(dropX - 32 * unit, dropY); ctx.lineTo(dropX, dropY + 42 * unit); ctx.lineTo(dropX + 32 * unit, dropY); ctx.stroke();
    ctx.fillStyle = '#93c5fd'; ctx.font = `700 ${Math.round(14 * unit)}px monospace`; ctx.textAlign = 'center';
    ctx.fillText(`AERIAL ESCAPE TRACK (${year})`, cx, boxY + 28 * unit);
  } else if (kind === 'prison_dig') {
    ctx.fillStyle = 'rgba(17, 24, 39, 0.94)';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3 * unit; ctx.stroke();
    ctx.fillStyle = '#030712'; ctx.fillRect(cx - 75 * unit, cy - 65 * unit, 150 * unit, 110 * unit);
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 5 * unit;
    for (let x = cx - 55 * unit; x <= cx + 55 * unit; x += 28 * unit) {
      ctx.beginPath(); ctx.moveTo(x, cy - 65 * unit); ctx.lineTo(x, cy + 45 * unit); ctx.stroke();
    }
    ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.ellipse(cx + 35 * unit, cy + 72 * unit, 16 * unit, 10 * unit, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 20 * unit, cy + 74 * unit, 44 * unit, 6 * unit);
    ctx.fillStyle = '#fca5a5'; ctx.font = `700 ${Math.round(14 * unit)}px monospace`; ctx.textAlign = 'center';
    ctx.fillText(`CELLBLOCK ESCAPE VENT (${year})`, cx, boxY + 28 * unit);
  } else if (kind === 'forensics_scan') {
    ctx.fillStyle = 'rgba(9, 21, 34, 0.94)';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 3 * unit; ctx.stroke();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)'; ctx.lineWidth = 3 * unit;
    for (let r = 18 * unit; r <= 88 * unit; r += 14 * unit) {
      ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.74, r, 0, 0.25, Math.PI * 1.85); ctx.stroke();
    }
    const scanY = boxY + 46 * unit + (boxH - 80 * unit) * (0.5 + 0.5 * Math.sin(t * 3.5));
    ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 3 * unit;
    ctx.beginPath(); ctx.moveTo(boxX + 34 * unit, scanY); ctx.lineTo(boxX + boxW - 34 * unit, scanY); ctx.stroke();
    ctx.fillStyle = '#38bdf8'; ctx.font = `700 ${Math.round(14 * unit)}px monospace`; ctx.textAlign = 'center';
    ctx.fillText('FORENSICS TRACE MATCH', cx, boxY + 28 * unit);
  } else if (kind === 'text_evidence') {
    ctx.fillStyle = 'rgba(13, 18, 32, 0.94)';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3 * unit; ctx.stroke();
    ctx.fillStyle = '#fde047'; ctx.font = `700 ${Math.round(13.5 * unit)}px monospace`; ctx.textAlign = 'left';
    ctx.fillText(`EVIDENCE LOG • ${year}`, boxX + 22 * unit, boxY + 32 * unit);
    ctx.fillStyle = '#f8fafc'; ctx.font = `800 ${Math.round(18 * unit)}px system-ui, sans-serif`;
    const bodyLines = wrapTextLines(ctx, String(cutaway.body || cutaway.line || ''), boxW - 44 * unit, 4);
    bodyLines.forEach((ln, li) => {
      ctx.fillText(ln, boxX + 22 * unit, boxY + 86 * unit + li * 26 * unit);
    });
  } else {
    ctx.restore();
    return;
  }
  ctx.restore();
}
