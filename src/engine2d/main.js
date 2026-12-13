import { projectWorldPoint, separateActors2D, compute2DCamera } from './camera2d.mjs';
import { drawScene2D } from './scenes2d.js';
import { drawCharacter2D } from './character2d.js';
import { drawProp2D, FLOOR_PROPS_2D, resolvePropName2D } from './props2d.js';
import { drawDocOverlay2D, selectEvidenceForTimeline } from './doc2d.js';
import { drawCaptions2D } from './captions2d.js';
import { selectCutawaysForTimeline, drawCutaway2D } from './cutaways2d.mjs';
import { resolveShotVisuals } from './story_visuals.mjs';

const S = {};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function shotAt(t) {
  const shots = S.tl.shots || [];
  for (let i = shots.length - 1; i >= 0; i--) {
    if (t >= shots[i].start) return shots[i];
  }
  return shots[0];
}

function captionAt(shot, t) {
  const caps = shot.captions || [];
  for (let i = caps.length - 1; i >= 0; i--) {
    if (t >= caps[i].start) {
      if (t < caps[i].end) return caps[i];
      break;
    }
  }
  return null;
}

window.studio = {
  async init({ story, timeline }) {
    S.story = story;
    S.tl = timeline;
    const W = (S.W = timeline.width);
    const H = (S.H = timeline.height);

    S.cutaways = selectCutawaysForTimeline(timeline.shots || [], story);
    S.evidenceNotes = selectEvidenceForTimeline(timeline.shots || [], S.cutaways);

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    document.body.appendChild(canvas);
    S.canvas = canvas;
    S.ctx = canvas.getContext('2d');

    try {
      const face = new FontFace('Anton', 'url(/assets/Anton-Regular.ttf)');
      await face.load();
      document.fonts.add(face);
    } catch (e) {
      console.warn('font failed', e);
    }

    this.frame(0);
    return true;
  },

  frame(t, format = 'jpeg') {
    const { W, H, ctx, tl, story } = S;
    const shot = shotAt(t);
    const k = clamp((t - shot.start) / Math.max(0.05, shot.duration), 0, 1);
    const e = smooth(k);
    const activeEnv = shot.env || story.env || {};
    const cutaway = S.cutaways?.get(shot.index);

    const cap = captionAt(shot, t);
    ctx.clearRect(0, 0, W, H);

    if (cutaway) {
      drawCutaway2D(ctx, W, H, cutaway, shot, story, t);
    } else {
      const names = Object.keys(shot.cast || {});
      const speaker = names.includes(shot.cam?.a) ? shot.cam.a : names[0];
      const activeWord = cap?.words.find((w) => t >= w.start - 0.05 && t <= w.end + 0.08);
      const talkProg = activeWord ? clamp((t - activeWord.start) / Math.max(0.01, activeWord.end - activeWord.start), 0, 1) : false;

      const synced = resolveShotVisuals(shot, speaker, t);
      const actorSnap = {};
      const actorStates = [];
      for (const [name, s] of Object.entries(shot.cast || {})) {
        const ov = synced.actorOverrides[name] || {};
        const fromX = ov.from ? ov.from[0] : s.from[0];
        const fromZ = ov.from ? ov.from[1] : s.from[1];
        const toX = ov.to ? ov.to[0] : s.to[0];
        const toZ = ov.to ? ov.to[1] : s.to[1];

        const x = lerp(fromX, toX, e);
        const z = lerp(fromZ, toZ, e);
        const jump = s.jump ? Math.sin(k * Math.PI) * 0.85 : 0;
        const y0 = lerp(s.yFrom ?? (s.y0 || 0), s.y0 || 0, e) + jump;
        const sc = lerp(s.scaleFrom ?? 1, s.scale ?? 1, e);
        const yaw = lerpAngle(s.yawFrom || 0, s.yawTo || 0, e);
        const def = story.cast?.[name] || {};
        const h = (def.height || 1) * sc * 2.9;

        actorSnap[name] = { x, z, y0, h, yaw };
        let ph = 0;
        for (const ch of name) ph = (ph * 31 + ch.charCodeAt(0)) % 997;

        const pt = projectWorldPoint(x, z, y0, W, H);
        actorStates.push({
          name,
          def,
          z,
          sc,
          yaw,
          moving: ov.moving,
          bound: ov.bound,
          anim: ov.anim || s.anim || 'idle',
          face: s.face || def.face || 'smile',
          talking: name === speaker ? talkProg : false,
          phase: (ph % 100) / 10,
          screenX: pt.x,
          floorY: pt.y,
          scale: pt.scale * sc,
        });
      }

      separateActors2D(actorStates, 86 * (W / 540));
      actorStates.sort((a, b) => a.z - b.z);

      const cam = compute2DCamera(shot.cam, actorSnap, k, t, W, H);

      ctx.save();
      ctx.translate(W * 0.5 + cam.shakeX, H * 0.5 + cam.shakeY);
      if (cam.roll) ctx.rotate(cam.roll);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.focusX, -cam.focusY);

      drawScene2D(ctx, W, H, activeEnv, t, shot.index || 0);

      const speakerAnchors = {};
      for (const a of actorStates) {
        const anchors = drawCharacter2D(ctx, a.def, {
          screenX: a.screenX,
          floorY: a.floorY,
          scale: a.scale,
          yaw: a.yaw,
          anim: a.anim,
          moving: a.moving,
          bound: a.bound,
          face: a.face,
          talking: a.talking,
          t,
          phase: a.phase,
        });
        if (a.name === speaker) speakerAnchors.spk = anchors;
      }

      for (const [pname, p] of Object.entries(synced.props || {})) {
        if (!p || p.show === false) continue;
        const resolved = resolvePropName2D(pname, shot.line || '');
        const dist = Math.hypot((p.from?.[0] ?? 0) - (p.to?.[0] ?? 0), (p.from?.[2] ?? 0) - (p.to?.[2] ?? 0));
        const spk = speakerAnchors.spk;
        const shouldHold = !p.fall && dist < 0.25 && spk && (p.hold || !FLOOR_PROPS_2D.has(resolved));
        if (shouldHold) {
          drawProp2D(ctx, pname, {
            x: spk.handX,
            y: spk.handY,
            scale: spk.s * (p.scale ?? 0.9),
            rot: Math.sin(t * 5) * 0.08,
            facing: spk.facing,
            t,
            stageW: W,
            stageH: H,
            line: shot.line || '',
          });
        } else {
          const tt = p.fall ? k * k : smooth(k);
          const px = lerp(p.from?.[0] ?? 1.2, p.to?.[0] ?? 1.2, tt);
          const py = lerp(p.from?.[1] ?? 0, p.to?.[1] ?? 0, tt);
          const pz = lerp(p.from?.[2] ?? 1.8, p.to?.[2] ?? 1.8, tt);
          const pt = projectWorldPoint(px, pz, py, W, H);
          drawProp2D(ctx, pname, {
            x: pt.x,
            y: pt.y - 12 * pt.scale,
            scale: pt.scale * lerp(p.scaleFrom ?? 1, p.scale ?? 1, tt),
            rot: p.spin ? k * p.spin * 4 : 0,
            facing: 1,
            t,
            stageW: W,
            stageH: H,
            line: shot.line || '',
          });
        }
      }

      ctx.restore();
    }

    if (shot.index > 0 && t - shot.start < 0.08) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.16 * (1 - (t - shot.start) / 0.08)).toFixed(2)})`;
      ctx.fillRect(0, 0, W, H);
    }

    const evidenceLabel = S.evidenceNotes?.get(shot.index) || '';
    drawDocOverlay2D(ctx, W, H, { story, shot, env: activeEnv, t, evidenceLabel });

    const pop = cap ? 1 + 0.16 * Math.exp(-(t - cap.start) * 18) : 1;
    let words = [];
    if (cap) {
      let active = 0;
      for (let i = 0; i < cap.words.length; i++) if (t >= cap.words[i].start) active = i;
      words = cap.words.map((w, i) => ({ text: w.text, active: i === active }));
    }
    drawCaptions2D(ctx, W, H, words, pop);

    void tl;
    return format === 'jpeg'
      ? S.canvas.toDataURL('image/jpeg', 0.94)
      : S.canvas.toDataURL('image/png');
  },
};
