import * as THREE from 'three';
import { deriveHudState, selectEvidenceForTimeline } from './doc_hud_state.mjs';
import { selectCutawaysForTimeline, drawCutawayPanel } from './cutaway_panel.mjs';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export class DocHud {
  constructor(width, height, story = {}, timeline = {}) {
    this.w = width;
    this.h = height;
    this.story = story;
    this.cutaways = selectCutawaysForTimeline(timeline.shots || [], story);
    this.evidenceNotes = selectEvidenceForTimeline(timeline.shots || [], this.cutaways);
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
    this.scultaImages = {};
    this.realPhotoImages = {};
    this.lastKey = '';
  }

  setScultaImages(imgs = {}) {
    this.scultaImages = imgs || {};
    this.lastKey = '';
  }

  setRealPhotoImages(imgs = {}) {
    this.realPhotoImages = imgs || {};
    this.lastKey = '';
  }

  draw(t, shot, activeEnv, faceZones = []) {
    const idx = shot?.index ?? 0;
    const cutaway = this.cutaways.get(idx);
    const evLabel = cutaway ? '' : (this.evidenceNotes.get(idx) || '');
    const hud = deriveHudState(this.story, shot, activeEnv, t, evLabel);
    const slideStep = Math.round(hud.dossierProgress * 12);
    const animStep = cutaway ? Math.round((t - (shot?.start || 0)) * 15) : 0;
    const key = `${hud.recLabel}|${hud.timecode}|${hud.showDossier}:${slideStep}|${hud.showClue}:${hud.clueLabel}|${cutaway?.kind || ''}:${animStep}|${hud.tenseCamera}|${hud.blinkOn}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    const { ctx, w, h } = this;
    ctx.clearRect(0, 0, w, h);

    if (cutaway) {
      drawCutawayPanel(ctx, w, h, cutaway, shot, this.story, t, this.scultaImages, this.realPhotoImages);
    }

    const pad = Math.round(w * 0.048);
    const unit = w / 540;

    if (hud.tenseCamera) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = Math.max(2, 2 * unit);
      const b = 22 * unit;
      const m = 18 * unit;
      for (const [cx, cy, sx, sy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + sy * b);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + sx * b, cy);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    const pillH = Math.round(28 * unit);
    const pillY = Math.round(h * 0.036);
    ctx.font = `700 ${Math.round(13 * unit)}px system-ui, -apple-system, sans-serif`;
    const pillLabel = `REC   ${hud.recLabel}   ${hud.timecode}`;
    const pillW = Math.min(w - pad * 2, Math.round(ctx.measureText(pillLabel).width + 34 * unit));
    ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
    roundRect(ctx, pad, pillY, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = Math.max(1, 1.2 * unit);
    ctx.stroke();

    ctx.fillStyle = hud.blinkOn ? '#ef4444' : 'rgba(239, 68, 68, 0.35)';
    ctx.beginPath();
    ctx.arc(pad + 15 * unit, pillY + pillH / 2, 4.8 * unit, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(`REC  •  ${hud.recLabel}  •  ${hud.timecode}`, pad + 26 * unit, pillY + pillH / 2 + 0.5);
    ctx.restore();

    if (hud.showDossier) {
      ctx.save();
      const e = 1 - Math.pow(1 - hud.dossierProgress, 3);
      const slideX = (1 - e) * (-36 * unit);
      ctx.globalAlpha = Math.min(1, e * 1.15);
      const cardX = pad + slideX;
      const cardY = Math.round(h * 0.082);
      const cardW = w - pad * 2;
      const cardH = Math.round(74 * unit);

      ctx.fillStyle = 'rgba(13, 17, 29, 0.80)';
      roundRect(ctx, cardX, cardY, cardW, cardH, 10 * unit);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = Math.max(1, 1.2 * unit);
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      roundRect(ctx, cardX, cardY, 6 * unit, cardH, 3 * unit);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fca5a5';
      ctx.font = `700 ${Math.round(11.5 * unit)}px system-ui, sans-serif`;
      ctx.fillText(`POV: ${hud.pov}`, cardX + 18 * unit, cardY + 21 * unit);

      ctx.fillStyle = '#ffffff';
      ctx.font = `${Math.round(23 * unit)}px Anton, Impact, sans-serif`;
      const maxTitleW = cardW - 30 * unit;
      let label = hud.title;
      while (label.length > 10 && ctx.measureText(label).width > maxTitleW) {
        label = label.slice(0, -4) + '...';
      }
      ctx.fillText(label, cardX + 18 * unit, cardY + 49 * unit);

      ctx.fillStyle = 'rgba(239, 68, 68, 0.72)';
      ctx.fillRect(cardX + 18 * unit, cardY + cardH - 8 * unit, Math.min(maxTitleW, (cardW - 44 * unit) * e), 3 * unit);
      ctx.restore();
    } else if (hud.showClue && !cutaway) {
      ctx.save();
      ctx.font = `700 ${Math.round(12.5 * unit)}px system-ui, sans-serif`;
      const tagText = `KEY CLUE  •  ${hud.clueLabel}`;
      const chipW = Math.min(w - pad * 2, Math.round(ctx.measureText(tagText).width + 32 * unit));
      const chipH = Math.round(28 * unit);
      let chipX = w - pad - chipW;
      let chipY = Math.round(h * 0.082);
      // Avoid overlapping any visible projected actor face zone
      if (Array.isArray(faceZones) && faceZones.some((fz) => fz.nx * w > chipX - 28 * unit && fz.ny * h < chipY + chipH + 45 * unit && fz.ny * h > chipY - 35 * unit)) {
        chipX = pad;
      }

      ctx.fillStyle = 'rgba(127, 29, 29, 0.80)';
      roundRect(ctx, chipX, chipY, chipW, chipH, 7 * unit);
      ctx.fill();
      ctx.strokeStyle = 'rgba(252, 165, 165, 0.65)';
      ctx.lineWidth = Math.max(1, 1.5 * unit);
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(chipX + 13 * unit, chipY + chipH / 2, 4 * unit, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagText, chipX + 23 * unit, chipY + chipH / 2 + 0.5);
      ctx.restore();
    }

    this.texture.needsUpdate = true;
  }
}
