// Turns a story + measured narration into a flat, absolute timeline.
// Pure function: no I/O, so it can be unit tested.

const DEFAULT_TAIL = 0.32;
const DEFAULT_LEAD = 0.22;

export function chunkWords(words, maxWords = 3, maxChars = 17) {
  const chunks = [];
  let cur = [];
  let chars = 0;
  const flush = () => {
    if (cur.length) {
      chunks.push(cur);
      cur = [];
      chars = 0;
    }
  };
  for (const w of words) {
    const len = w.text.length;
    if (cur.length && (cur.length >= maxWords || chars + len > maxChars)) flush();
    cur.push(w);
    chars += len;
    // a full stop or a comma is where a caption is allowed to break
    if (w.hard || w.soft) flush();
  }
  flush();
  // a lone word on screen reads badly; fold it into the chunk next to it
  if (chunks.length > 1 && chunks[0].length === 1) chunks[1].unshift(...chunks.shift());
  for (let i = chunks.length - 1; i > 0; i--) {
    if (chunks[i].length === 1) chunks[i - 1].push(...chunks.splice(i, 1)[0]);
  }
  return chunks;
}

function estimateWords(line, duration) {
  const raw = line.split(/\s+/).filter(Boolean);
  const step = duration / Math.max(1, raw.length);
  return raw.map((text, i) => ({ text, start: i * step, end: (i + 1) * step }));
}

function captionsFor(words) {
  const caps = chunkWords(words).map((chunk) => ({
    start: chunk[0].start,
    end: chunk[chunk.length - 1].end + 0.12,
    words: chunk.map((w) => ({ text: w.text, start: w.start, end: w.end })),
  }));
  // keep the caption up until the next one arrives, so nothing flickers
  caps.forEach((cap, i) => {
    if (i < caps.length - 1) cap.end = Math.max(cap.end, caps[i + 1].start - 0.02);
  });
  return caps;
}

// A cut inside a long line needs a different angle, or it looks like a glitch.
function altCam(cam, partIdx = 1) {
  if (cam.at && cam.target) {
    const [ax, ay, az] = cam.at;
    const [tx, ty, tz] = cam.target;
    return {
      ...cam,
      at: [ax + (tx - ax) * 0.22, ay + (ty - ay) * 0.1, az + (tz - az) * 0.22],
      fov: Math.min(72, (cam.fov || 50) + 6),
    };
  }
  const sideFlip = (cam.side || 0) >= 0 ? -26 : 26;
  const nextType = cam.type === 'close' ? 'medium' : (partIdx % 2 ? 'close' : 'low');
  return { ...cam, type: nextType, side: sideFlip };
}

// Split [start, end] at word boundaries until no piece is longer than cutAt.
function planParts(words, start, end, cutAt) {
  let parts = [[start, end]];
  for (let guard = 0; guard < 4 && parts.some(([a, b]) => b - a > cutAt); guard++) {
    const next = [];
    for (const [a, b] of parts) {
      if (b - a <= cutAt) {
        next.push([a, b]);
        continue;
      }
      const mid = (a + b) / 2;
      let cut = null;
      let best = Infinity;
      words.forEach((w, i) => {
        // never leave a single word on either side of the cut
        if (i < 1 || i > words.length - 2) return;
        if (w.start - a < 0.8 || b - w.start < 0.8) return;
        const d = Math.abs(w.start - mid) - (w.hard || w.soft ? 0.3 : 0);
        if (d < best) {
          best = d;
          cut = w.start;
        }
      });
      if (cut === null) next.push([a, b]);
      else next.push([a, cut - 0.02], [cut - 0.02, b]);
    }
    parts = next;
  }
  return parts;
}

export function buildTimeline(story, voices, { preview = false } = {}) {
  const fps = story.fps || 30;
  const size = story.size || {};
  const [width, height] = preview ? size.preview || [540, 960] : size.final || [1080, 1920];
  const lead = story.voice?.lead ?? DEFAULT_LEAD;
  const tail = story.voice?.tail ?? DEFAULT_TAIL;
  const cutAt = story.cutAt ?? 2.6;

  const pos = {};
  const yaw = {};
  const yPos = {};
  const actorScale = {};
  for (const [name, at] of Object.entries(story.start || {})) pos[name] = at.slice();
  const propState = {};
  const propScale = {};
  let curBuildingScale = story.env?.buildingScale ?? 1;

  const shots = [];
  let clock = 0;

  // Directed faces: when a shot does not name a face, read one off the beat
  // (the action first, then shock words in the line, then opening/closing).
  // Explicit story faces always win.
  const beatFace = (spec, shot, index) => {
    if (spec.face) return spec.face;
    const byAnim = { collapse: 'scared', cower: 'scared', cheer: 'grin', laugh: 'grin', cry: 'cry', point: 'intent' };
    if (byAnim[spec.anim]) return byAnim[spec.anim];
    if (/\b(fell|fall|falls|gun|fire|fired|shot|dead|slipped|tripped|ran|suddenly|snapped|shock)\b/i.test(shot.line || '')) return 'shock';
    if (index === 0) return 'intent';
    if (index === story.shots.length - 1) return 'smile';
    return undefined;
  };

  story.shots.forEach((shot, index) => {
    const v = voices[index] || { duration: 2, words: [] };
    const duration = Math.max(1.1, lead + v.duration + tail);
    const start = clock;
    clock += duration;
    const end = start + duration;

    const tokens = (shot.line || '').match(/\S+/g) || [];
    const marks = tokens.map((t) => ({
      hard: /[.!?…]["')\]]*$/.test(t),
      soft: /[,;:]["')\]]*$/.test(t),
    }));
    const voiced = v.words && v.words.length ? v.words : estimateWords(shot.line || '', v.duration);
    // the speech service drops punctuation, so align it back on from the written line
    const aligned = marks.length === voiced.length;
    const words = voiced.map((w, i) => ({
      text: w.text.replace(/[.,!?;:"]+$/g, '').replace(/^["“]+/, ''),
      start: start + lead + w.start,
      end: start + lead + w.end,
      hard: aligned ? marks[i].hard : /[.!?…]$/.test(w.text.trim()),
      soft: aligned ? marks[i].soft : /[,;:]$/.test(w.text.trim()),
    }));

    const cast = {};
    let walks = false;
    for (const [name, spec] of Object.entries(shot.cast || {})) {
      const prev = pos[name] || story.start?.[name] || [0, 0];
      const to = (spec.at || prev).slice();
      // people stand where the shot says; add `from` to walk them in
      const from = (spec.from || to).slice();
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) > 0.15) walks = true;
      const yawFrom = yaw[name] ?? deg(spec.yaw ?? 0);
      const yawTo = spec.yaw === undefined ? yawFrom : deg(spec.yaw);
      const yTo = spec.y0 ?? 0;
      const yFrom = spec.yFrom ?? (spec.y0 === undefined ? (yPos[name] ?? 0) : yTo);
      if (Math.abs(yTo - yFrom) > 0.2) walks = true;
      const sTo = spec.scale ?? 1;
      const sFrom = spec.scaleFrom ?? (spec.scale === undefined ? (actorScale[name] ?? 1) : sTo);
      if (Math.abs(sTo - sFrom) > 0.1) walks = true;
      cast[name] = {
        from,
        to,
        yawFrom,
        yawTo,
        yFrom,
        y0: yTo,
        scaleFrom: sFrom,
        scale: sTo,
        anim: spec.anim,
        face: beatFace(spec, shot, index),
        jump: !!spec.jump,
      };
      pos[name] = to;
      yaw[name] = yawTo;
      yPos[name] = yTo;
      actorScale[name] = sTo;
    }

    const props = {};
    let falls = false;
    for (const [name, spec] of Object.entries(shot.props || {})) {
      const prev = propState[name] || spec.from || spec.at || [0, 0, 0];
      const psTo = spec.scale ?? 1;
      const psFrom = spec.scaleFrom ?? (spec.scale === undefined ? (propScale[name] ?? 1) : psTo);
      props[name] = {
        from: (spec.from || prev).slice(),
        to: (spec.at || prev).slice(),
        scaleFrom: psFrom,
        scale: psTo,
        show: spec.show !== false,
        fall: !!spec.fall,
        spin: spec.spin || 0,
        rot: spec.rot,
      };
      if (props[name].fall) falls = true;
      propState[name] = props[name].to;
      propScale[name] = psTo;
    }

    // A long line gets an extra angle. Walking, falling things and a visible
    // prop keep one shot: a cut would restart the move or lose the reveal.
    const parts =
      duration > cutAt && !walks && !falls && Object.keys(props).length === 0
        ? planParts(words, start, end, cutAt)
        : [[start, end]];
    const baseCam = shot.cam || { type: 'medium' };
    const bsTo = Number.isFinite(shot.buildingScale) ? shot.buildingScale : (Number.isFinite(shot.env?.buildingScale) ? shot.env.buildingScale : curBuildingScale);
    const bsFrom = Number.isFinite(shot.buildingScaleFrom) ? shot.buildingScaleFrom : curBuildingScale;
    curBuildingScale = bsTo;

    parts.forEach(([a, b], n) => {
      const partWords = words.filter((w) => w.start >= a - 0.001 && w.start < b);
      const from = n === 0 ? start : a;
      const mergedEnv = (shot.env || shot.place)
        ? { ...(shot.env || {}), ...(shot.place ? { place: shot.place } : {}) }
        : null;
      shots.push({
        index: shots.length,
        voice: index,
        lineStart: start,
        start: from,
        duration: parts.length === 1 ? duration : b - from,
        end: b,
        cam: n === 0 ? baseCam : altCam(baseCam, n),
        env: mergedEnv,
        buildingScale: { from: n === 0 ? bsFrom : bsTo, to: bsTo },
        cast,
        props,
        sfx: shot.sfx,
        captions: captionsFor(partWords),
        line: partWords.map((w) => w.text).join(' '),
      });
    });
  });

  const sfx = [];
  const seenProps = new Set();
  shots.forEach((s, i) => {
    if (i > 0) sfx.push({ name: 'whoosh', at: Math.max(0, s.start - 0.06), gain: 0.2 });
    // only a prop that actually reaches the ground makes a sound
    if (Object.values(s.props).some((p) => p.fall && p.to[1] <= 0.6)) {
      sfx.push({ name: 'thud', at: Math.max(0, s.end - 0.16), gain: 0.6 });
    }
    for (const [pname, p] of Object.entries(s.props || {})) {
      if (p.show && !p.fall && !seenProps.has(pname)) {
        seenProps.add(pname);
        sfx.push({ name: 'pop', at: s.start + 0.08, gain: 0.25 });
      }
    }
    if (s.cam?.type === 'crashzoom') {
      sfx.push({ name: 'ding', at: s.start + 0.1, gain: 0.2 });
    }
  });

  return {
    fps,
    width,
    height,
    lead,
    duration: clock,
    frames: Math.round(clock * fps),
    shots,
    sfx,
  };
}

function deg(d) {
  return (d * Math.PI) / 180;
}
