// Universal procedural documentary cutaway synthesizer (works for ANY future case & story!).
import { RUN_VERB_RE } from './story_visuals.mjs';

const LOCATION_MATCH_RE = /\b(boston|italy|seattle|london|alcatraz|san francisco|antwerp|germany|austria|mexico|washington|oregon|new york|jfk|paris|bay|airport|highway|flight|beach|island|tunnel|border)\b/gi;
const SKY_RE = /\b(plane|flight|skyjacker|parachute|cockpit|stewardess|runway|airstairs|skies|jumped out)\b/i;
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

  for (let i = 0; i < shots.length; i++) {
    const sh = shots[i];
    const idx = sh.index ?? i;
    if (idx < 1 || idx - lastCutIdx < 2) continue; // keep hook on character and alternate cleanly
    const line = String(sh.line || '');
    // Always keep character visible when narrator says "I ran" / "we ran" / "sprinted"
    if (RUN_VERB_RE.test(line)) continue;
    const propNames = Object.keys(sh.props || {});

    let kind = '';
    if (propNames.includes('cctv') && !used.has('cctv_feed')) {
      kind = 'cctv_feed';
    } else {
      for (const [candidate, re] of RULES) {
        if (!used.has(candidate) && re.test(line)) {
          kind = candidate;
          break;
        }
      }
    }

    if (kind) {
      const locs = [...new Set((line.match(LOCATION_MATCH_RE) || []).map((s) => s.toUpperCase()))];
      const place = String(sh.env?.place || story.env?.place || 'SITE').toUpperCase();
      plan.set(idx, {
        kind,
        label: locs[0] || place,
        secondaryLabel: locs[1] || (story.caseInfo?.year ? String(story.caseInfo.year) : 'CASE'),
        line,
      });
      used.add(kind);
      lastCutIdx = idx;
      if (used.size >= 6) used.clear();
    }
  }
  return plan;
}

export function drawCutaway2D(ctx, w, h, cutaway, shot, story = {}, t = 0) {
  const age = Math.max(0, t - (shot.start || 0));
  const dur = Math.max(0.5, shot.duration || 2);
  const p = Math.min(1, age / Math.min(1.1, dur));
  const unit = w / 540;
  const year = story.caseInfo?.year ? String(story.caseInfo.year) : 'CASE';
  const kind = cutaway.kind;

  ctx.save();
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.1, w * 0.5, h * 0.45, h * 0.65);
  bg.addColorStop(0, '#131d33');
  bg.addColorStop(1, '#060911');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1 * unit;
  for (let x = 0; x < w; x += 36 * unit) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += 36 * unit) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  const boxX = w * 0.09, boxY = h * 0.22, boxW = w * 0.82, boxH = h * 0.43;
  const cx = boxX + boxW * 0.5, cy = boxY + boxH * 0.52;

  if (kind === 'cctv_feed') {
    ctx.fillStyle = '#071812';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 5 * unit; ctx.stroke();
    ctx.fillStyle = '#0f2f23';
    ctx.fillRect(boxX + boxW * 0.36, boxY + boxH * 0.2, boxW * 0.28, boxH * 0.65);
    const walkX = boxX + boxW * (0.24 + p * 0.44);
    const feetY = boxY + boxH * 0.85;
    ctx.fillStyle = 'rgba(134, 239, 172, 0.78)';
    ctx.beginPath(); ctx.arc(walkX, feetY - 82 * unit, 18 * unit, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.roundRect(walkX - 18 * unit, feetY - 62 * unit, 36 * unit, 62 * unit, 10 * unit); ctx.fill();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.11)';
    for (let sy = boxY + 12 * unit; sy < boxY + boxH - 10 * unit; sy += 8 * unit) ctx.fillRect(boxX + 8 * unit, sy, boxW - 16 * unit, 2 * unit);
    ctx.fillStyle = Math.sin(t * 8) > 0 ? '#ef4444' : '#7f1d1d';
    ctx.beginPath(); ctx.arc(boxX + 26 * unit, boxY + 28 * unit, 6 * unit, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#86efac'; ctx.font = `700 ${Math.round(14 * unit)}px monospace`; ctx.textAlign = 'left';
    ctx.fillText(`CAM-02 // SURVEILLANCE TAPE (${year})`, boxX + 40 * unit, boxY + 32 * unit);
  } else if (kind === 'route_map') {
    ctx.fillStyle = '#0b1628';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)'; ctx.lineWidth = 3 * unit; ctx.stroke();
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
    ctx.fillStyle = '#151b2b';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3 * unit; ctx.stroke();
    // Torn navy cloth sleeve
    ctx.fillStyle = '#1e3a8a'; ctx.strokeStyle = '#090d16'; ctx.lineWidth = 4 * unit;
    ctx.beginPath();
    ctx.moveTo(cx - 110 * unit, cy - 30 * unit);
    ctx.lineTo(cx + 20 * unit, cy - 45 * unit);
    ctx.lineTo(cx + 5 * unit, cy + 48 * unit);
    ctx.lineTo(cx - 95 * unit, cy + 52 * unit);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Counterfeit gold police shield
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(cx + 45 * unit, cy - 52 * unit);
    ctx.lineTo(cx + 98 * unit, cy - 34 * unit);
    ctx.lineTo(cx + 90 * unit, cy + 32 * unit);
    ctx.lineTo(cx + 45 * unit, cy + 58 * unit);
    ctx.lineTo(cx, cy + 32 * unit);
    ctx.lineTo(cx - 8 * unit, cy - 34 * unit);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ef4444'; ctx.font = `900 ${Math.round(17 * unit)}px system-ui, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('FAKE BADGE', cx + 45 * unit, cy + 8 * unit);
    ctx.fillStyle = '#fca5a5'; ctx.font = `700 ${Math.round(14 * unit)}px monospace`;
    ctx.fillText(`RECOVERED DISGUISE (${year})`, cx, boxY + 28 * unit);
  } else if (kind === 'watch_clue') {
    ctx.fillStyle = '#14111d';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3 * unit; ctx.stroke();
    // Leather strap + stopped gold watch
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
    ctx.fillStyle = '#161b26';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 3 * unit; ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 3 * unit;
    ctx.fillRect(cx - 95 * unit, cy - 95 * unit, 190 * unit, 190 * unit);
    ctx.strokeRect(cx - 95 * unit, cy - 95 * unit, 190 * unit, 190 * unit);
    ctx.fillStyle = '#1f2937'; ctx.font = `700 ${Math.round(16 * unit)}px monospace`; ctx.textAlign = 'left';
    for (let r = 0; r < 5; r++) {
      ctx.fillText(r === 0 ? `LOG // ${year}` : 'WRGOABABD   MLIAOI', cx - 78 * unit, cy - 58 * unit + r * 30 * unit);
    }
    ctx.fillStyle = 'rgba(239,68,68,0.34)';
    ctx.fillRect(cx - 82 * unit, cy - 42 * unit, Math.round(164 * unit * p), 24 * unit);
    ctx.fillStyle = '#fde047'; ctx.font = `700 ${Math.round(14 * unit)}px monospace`; ctx.textAlign = 'center';
    ctx.fillText('DOCUMENT & LOG DISCREPANCY', cx, boxY + 28 * unit);
  } else if (kind === 'sky_escape') {
    ctx.fillStyle = '#070b18';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3 * unit; ctx.stroke();
    // Stylized airliner + descending parachute in stormy night sky
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.ellipse(cx - 35 * unit, boxY + 86 * unit, 88 * unit, 16 * unit, -0.05, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - 108 * unit, boxY + 86 * unit); ctx.lineTo(cx - 128 * unit, boxY + 46 * unit); ctx.lineTo(cx - 82 * unit, boxY + 76 * unit); ctx.fill();
    const dropY = boxY + 140 * unit + p * 85 * unit;
    const dropX = cx + 45 * unit;
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(dropX, dropY, 34 * unit, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2 * unit;
    ctx.beginPath(); ctx.moveTo(dropX - 32 * unit, dropY); ctx.lineTo(dropX, dropY + 42 * unit); ctx.lineTo(dropX + 32 * unit, dropY); ctx.stroke();
    ctx.fillStyle = '#93c5fd'; ctx.font = `700 ${Math.round(14 * unit)}px monospace`; ctx.textAlign = 'center';
    ctx.fillText(`AERIAL ESCAPE TRACK (${year})`, cx, boxY + 28 * unit);
  } else if (kind === 'prison_dig') {
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3 * unit; ctx.stroke();
    // Concrete vent hole + steel grille + sharpened spoon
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
    ctx.fillStyle = '#091522';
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
    ctx.fillStyle = '#fef08a';
    ctx.fillText(`LAB RESULT LOGGED (${year})`, cx, boxY + boxH - 22 * unit);
  } else {
    ctx.fillStyle = '#12101d';
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14 * unit); ctx.fill();
    ctx.strokeStyle = '#d4a72c'; ctx.lineWidth = 3 * unit; ctx.stroke();
    const sg = ctx.createLinearGradient(cx, boxY, cx, boxY + boxH * 0.85);
    sg.addColorStop(0, 'rgba(253, 224, 71, 0.25)'); sg.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(cx - 28 * unit, boxY + 10 * unit); ctx.lineTo(cx + 28 * unit, boxY + 10 * unit);
    ctx.lineTo(cx + 130 * unit, boxY + boxH * 0.82); ctx.lineTo(cx - 130 * unit, boxY + boxH * 0.82);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#334155'; ctx.fillRect(cx - 56 * unit, boxY + boxH * 0.58, 112 * unit, boxH * 0.26);
    ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 2.5 * unit;
    ctx.beginPath();
    ctx.moveTo(cx - 48 * unit, boxY + boxH * 0.58); ctx.lineTo(cx - 48 * unit, boxY + boxH * 0.34);
    ctx.lineTo(cx - 16 * unit, boxY + boxH * 0.46); ctx.lineTo(cx + 18 * unit, boxY + boxH * 0.30);
    ctx.lineTo(cx + 48 * unit, boxY + boxH * 0.58); ctx.stroke();
    ctx.fillStyle = '#fca5a5'; ctx.font = `700 ${Math.round(14 * unit)}px monospace`; ctx.textAlign = 'center';
    ctx.fillText(`CASE EVIDENCE • ${cutaway.label}`, cx, boxY + 28 * unit);
    ctx.fillStyle = '#fde047'; ctx.font = `800 ${Math.round(20 * unit)}px system-ui, sans-serif`;
    ctx.fillText('MISSING / STOLEN', cx, boxY + boxH - 24 * unit);
  }
  ctx.restore();
}
