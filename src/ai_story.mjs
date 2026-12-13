import {
  HERO_LOOK,
  VALID_CAMS,
  VALID_ANIMS,
  VALID_FACES,
  VALID_HAIR,
  VALID_ACCESSORIES,
  VALID_THEMES,
  VALID_LIGHTING,
  VALID_GROUND,
  BUILTIN_PROPS,
  generateStory,
} from './storygen.mjs';

const VOICES = [
  'en-US-BrianMultilingualNeural',
  'en-US-GuyNeural',
  'en-US-EricNeural',
  'en-US-ChristopherNeural',
  'en-US-AndrewMultilingualNeural',
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const clamp = (v, a, b) => Math.min(b, Math.max(a, Number.isFinite(Number(v)) ? Number(v) : a));
const cleanColor = (c, fallback) => (typeof c === 'string' && HEX_RE.test(c.trim()) ? c.trim() : fallback);
const vec2 = (v, fallback = [0, 0]) =>
  Array.isArray(v) && v.length >= 2
    ? [clamp(v[0], -12, 12), clamp(v[1], -12, 12)]
    : fallback.slice();
const vec3 = (v, fallback = [0, 0, 0]) =>
  Array.isArray(v) && v.length >= 3
    ? [clamp(v[0], -14, 14), clamp(v[1], 0, 16), clamp(v[2], -14, 14)]
    : fallback.slice();

function sanitizeModels(models) {
  if (!Array.isArray(models)) return [];
  const out = [];
  for (const m of models.slice(0, 4)) {
    if (!m || typeof m.name !== 'string') continue;
    const name = m.name.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '');
    if (!name || BUILTIN_PROPS.includes(name)) continue;
    const parts = [];
    for (const p of (Array.isArray(m.parts) ? m.parts : []).slice(0, 16)) {
      if (!p || typeof p !== 'object') continue;
      const type = ['box', 'cylinder', 'sphere', 'cone', 'sign'].includes(p.type) ? p.type : 'box';
      const sz = Array.isArray(p.size) && p.size.length >= 3
        ? [clamp(p.size[0], 0.08, 6), clamp(p.size[1], 0.08, 6), clamp(p.size[2], 0.08, 6)]
        : [0.8, 0.8, 0.8];
      const at = Array.isArray(p.at) && p.at.length >= 3
        ? [clamp(p.at[0], -4, 4), clamp(p.at[1], -2, 6), clamp(p.at[2], -4, 4)]
        : [0, sz[1] / 2, 0];
      parts.push({
        type,
        size: sz,
        at,
        rot: Array.isArray(p.rot) && p.rot.length >= 3
          ? [clamp(p.rot[0], -6.3, 6.3), clamp(p.rot[1], -6.3, 6.3), clamp(p.rot[2], -6.3, 6.3)]
          : undefined,
        color: cleanColor(p.color, '#f2b632'),
        glow: !!p.glow,
        ...(type === 'sign' ? { label: String(p.label || '!').slice(0, 14) } : {}),
      });
    }
    if (parts.length) out.push({ name, parts });
  }
  return out;
}

export function validateAndRepairStory(raw, seed = 7) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.shots) || raw.shots.length < 7) {
    throw new Error('AI story missing shots');
  }

  const models = sanitizeModels(raw.models);
  const customPropNames = new Set(models.map((m) => m.name));
  const validProp = (n) => BUILTIN_PROPS.includes(n) || customPropNames.has(n);

  const cast = {
    hero: { ...HERO_LOOK, face: 'grin' },
  };
  const rawCast = raw.cast && typeof raw.cast === 'object' ? raw.cast : {};
  for (const [key, def] of Object.entries(rawCast)) {
    const name = String(key).toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    if (!name || name === 'hero' || !def || typeof def !== 'object') continue;
    if (Object.keys(cast).length >= 6) break;
    cast[name] = {
      skin: cleanColor(def.skin, '#f3c9a4'),
      shirt: cleanColor(def.shirt, '#c0392b'),
      pants: cleanColor(def.pants, '#2b2f3a'),
      hair: cleanColor(def.hair, '#1f1a17'),
      hairStyle: VALID_HAIR.includes(def.hairStyle) ? def.hairStyle : 'short',
      face: VALID_FACES.includes(def.face) ? def.face : 'smile',
      height: clamp(def.height ?? 1.0, 0.45, 3.2),
      ...(def.jacket ? { jacket: cleanColor(def.jacket, '#ffcf3f') } : {}),
      ...(def.undershirt ? { undershirt: cleanColor(def.undershirt, '#f7f3e8') } : {}),
      ...(VALID_ACCESSORIES.includes(def.accessory) ? { accessory: def.accessory } : {}),
    };
  }
  if (!cast.keeper && Object.keys(cast).length < 2) {
    cast.keeper = {
      skin: '#f3d5b5',
      shirt: '#2a2a33',
      pants: '#2a2a33',
      hair: '#1f1a17',
      hairStyle: 'tophat',
      face: 'smug',
      height: 1.1,
      jacket: '#ffcf3f',
      undershirt: '#f7f3e8',
    };
  }

  const castNames = Object.keys(cast);
  const defaultSpots = {
    hero: [1.2, 3.0],
    keeper: [-1.5, -1.6],
    crowd1: [-2.4, 1.2],
    crowd2: [0.2, 1.6],
    crowd3: [2.8, 1.0],
  };
  const start = {};
  castNames.forEach((n, idx) => {
    start[n] = vec2(raw.start?.[n], defaultSpots[n] || [(idx - 1) * 1.8, 1.4]);
  });

  const env = {
    theme: VALID_THEMES.includes(raw.env?.theme) ? raw.env.theme : 'plaza',
    lighting: VALID_LIGHTING.includes(raw.env?.lighting) ? raw.env.lighting : 'morning',
    groundMode: VALID_GROUND.includes(raw.env?.groundMode) ? raw.env.groundMode : 'paving',
  };

  const camKey = (c) => [c.type, c.a || '', (c.at || []).join()].join('|');
  const shots = [];
  const rawShots = raw.shots.slice(0, 16);

  for (let i = 0; i < rawShots.length; i++) {
    const s = rawShots[i] || {};
    let line = String(s.line || '').replace(/[{}]/g, '').trim();
    if (!line) continue;
    const words = line.split(/\s+/);
    if (words.length > 14) line = words.slice(0, 14).join(' ');
    if (i === 0 && !/^in this town,/i.test(line)) {
      line = `In this town, ${line.charAt(0).toLowerCase()}${line.slice(1)}`;
    }
    if (i === rawShots.length - 1 && !/[.!?]$/.test(line)) line += '.';

    const shotCast = {};
    for (const [k, spec] of Object.entries(s.cast || {})) {
      const name = String(k).toLowerCase().replace(/[^a-z0-9_]+/g, '_');
      if (!cast[name] || !spec || typeof spec !== 'object') continue;
      shotCast[name] = {
        at: vec2(spec.at, start[name]),
        ...(spec.from ? { from: vec2(spec.from, start[name]) } : {}),
        yaw: Number.isFinite(Number(spec.yaw)) ? Number(spec.yaw) : 0,
        ...(spec.y0 !== undefined ? { y0: clamp(spec.y0, 0, 12) } : {}),
        ...(spec.yFrom !== undefined ? { yFrom: clamp(spec.yFrom, 0, 12) } : {}),
        ...(spec.scale !== undefined ? { scale: clamp(spec.scale, 0.35, 3.5) } : {}),
        ...(spec.scaleFrom !== undefined ? { scaleFrom: clamp(spec.scaleFrom, 0.35, 3.5) } : {}),
        anim: VALID_ANIMS.includes(spec.anim) ? spec.anim : 'idle',
        face: VALID_FACES.includes(spec.face) ? spec.face : cast[name].face,
        ...(spec.jump ? { jump: true } : {}),
      };
    }
    if (Object.keys(shotCast).length === 0) {
      const who = castNames[i % castNames.length];
      shotCast[who] = { at: start[who], yaw: 0, anim: 'idle', face: cast[who].face };
    }

    const rawCam = s.cam && typeof s.cam === 'object' ? s.cam : {};
    let camType = VALID_CAMS.includes(rawCam.type) ? rawCam.type : 'medium';
    const visibleActors = Object.keys(shotCast);
    let camA = rawCam.a && cast[rawCam.a] ? rawCam.a : visibleActors[0];
    if (!shotCast[camA]) {
      shotCast[camA] = { at: start[camA], yaw: 0, anim: 'idle', face: cast[camA].face };
    }
    let camB = rawCam.b && cast[rawCam.b] ? rawCam.b : undefined;
    if (camType === 'two') {
      if (!camB || camB === camA) camB = castNames.find((n) => n !== camA);
      if (!camB) camType = 'medium';
      else if (!shotCast[camB]) {
        shotCast[camB] = { at: start[camB], yaw: 0, anim: 'idle', face: cast[camB].face };
      }
    }

    const cam = {
      type: camType,
      ...(camType === 'wide'
        ? {
            at: Array.isArray(rawCam.at) ? vec3(rawCam.at, [0.8, 4.2, 9.6]) : [0.8, 4.2, 9.6],
            target: Array.isArray(rawCam.target) ? vec3(rawCam.target, [0, 2.0, -2.0]) : [0, 2.0, -2.0],
          }
        : { a: camA, ...(camB ? { b: camB } : {}) }),
      fov: clamp(rawCam.fov ?? (camType === 'wide' ? 54 : 40), 30, 68),
      ...(rawCam.shake ? { shake: true } : {}),
    };

    if (shots.length > 0 && camKey(cam) === camKey(shots[shots.length - 1].cam)) {
      cam.type = cam.type === 'close' ? 'medium' : 'close';
      delete cam.at;
      delete cam.target;
      cam.a = camA;
    }

    const shotProps = {};
    for (const [pName, pSpec] of Object.entries(s.props || {})) {
      const cleanProp = String(pName).toLowerCase().replace(/[^a-z0-9_]+/g, '_');
      if (!validProp(cleanProp) || !pSpec || typeof pSpec !== 'object') continue;
      const at = vec3(pSpec.at, [0, 0, 2]);
      shotProps[cleanProp] = {
        at,
        ...(pSpec.from ? { from: vec3(pSpec.from, at) } : {}),
        ...(pSpec.scale !== undefined ? { scale: clamp(pSpec.scale, 0.25, 4) } : {}),
        ...(pSpec.scaleFrom !== undefined ? { scaleFrom: clamp(pSpec.scaleFrom, 0.25, 4) } : {}),
        ...(pSpec.fall ? { fall: true } : {}),
        ...(pSpec.spin ? { spin: clamp(pSpec.spin, -3, 3) } : {}),
        show: pSpec.show !== false,
      };
    }

    const shotEnv = s.env && typeof s.env === 'object'
      ? {
          ...(VALID_GROUND.includes(s.env.groundMode) ? { groundMode: s.env.groundMode } : {}),
          ...(VALID_LIGHTING.includes(s.env.lighting) ? { lighting: s.env.lighting } : {}),
        }
      : undefined;

    shots.push({
      line,
      cam,
      cast: shotCast,
      ...(Object.keys(shotProps).length ? { props: shotProps } : {}),
      ...(shotEnv && Object.keys(shotEnv).length ? { env: shotEnv } : {}),
    });
  }

  if (shots.length < 7) throw new Error('Too few valid shots after repair');

  const title = String(raw.title || `In This Town Episode ${seed}`).trim().slice(0, 60);
  return {
    title,
    family: 'ai',
    env,
    models,
    seed,
    fps: 30,
    voice: {
      name: VOICES[Math.abs(seed) % VOICES.length],
      rate: '+12%',
      lead: 0.22,
      tail: 0.26,
    },
    size: { final: [1080, 1920], preview: [540, 960] },
    quality: { dof: true, shadows: true, msaa: true },
    cast,
    start,
    shots,
  };
}

function buildDirectorPrompt(seed, topic) {
  const vibeHints = [
    'gravity flips upside down every sunset',
    'your shadow steals whatever it touches',
    'every time you lie, your head grows bigger',
    'people shrink every time they get angry',
    'money rains from the sky whenever a giant laughs',
    'sleeping outdoors turns you into solid gold',
    'everyone trades voices at midnight',
    'houses float higher for every kind act',
  ];
  const hint = topic ? `Requested topic: "${topic}".` : `Seed inspiration (invent something totally fresh and punchy, not copying): ${vibeHints[Math.abs(seed) % vibeHints.length]}.`;

  return `Direct a 35-45s 3D blocky YouTube Short ("In This Town..." style).
${hint}

Return ONLY compact JSON (no markdown, omit default 0/1/false fields so JSON stays under 2000 chars):
{
  "title": "3-5 word title",
  "env": { "theme": "plaza|market|festival|dusk|tower|shacks", "lighting": "morning|noon|afternoon|dusk|night|space|redalert", "groundMode": "paving|lava|water|gold|void" },
  "cast": {
    "keeper": { "skin": "#hex", "shirt": "#hex", "pants": "#hex", "hair": "#hex", "hairStyle": "tophat|crown|spiky|bob|bun|curly|mohawk|hood|baby_curl|headband", "face": "smug|angry|smile|grin|shock|flat", "height": 1.1, "accessory": "monocle|glasses|cape|backpack" },
    "crowd1": { "skin": "#hex", "shirt": "#hex", "pants": "#hex", "hair": "#hex", "hairStyle": "spiky|bob|cap|bun|curly", "face": "shock|smile", "height": 1.0 }
  },
  "models": [
    {
      "name": "custom_prop",
      "parts": [
        { "type": "box|cylinder|sphere|cone|sign", "size": [w,h,d], "at": [x,y,z], "color": "#hex", "label": "optional sign text" }
      ]
    }
  ],
  "shots": [
    {
      "line": "In this town, ... (4-10 words)",
      "cam": { "type": "wide|medium|close|low|orbit|two|crashzoom|pullback", "a": "hero|keeper|...", "b": "only for two" },
      "env": { "groundMode": "optional mid-story change", "lighting": "optional change" },
      "cast": {
        "hero": { "at": [x,z], "anim": "idle|walk|run|jump|point|shrug|cheer|cower|wave|laugh|cry|eat|climb|float|sit|collapse|clap|sneak", "face": "grin" }
      },
      "props": {
        "custom_prop_or_builtin": { "at": [x,y,z], "from": [x,y,z], "fall": true }
      }
    }
  ]
}

Rules:
- "hero" (Neo) exists automatically; add 2-3 characters in "cast" (heights 0.5-2.8).
- Builtin props: ${BUILTIN_PROPS.join(', ')}. Also invent 1 custom blocky model in "models" (2-4 parts) for this story!
- Write 9 to 11 crisp shots. Shot 1 MUST start with "In this town, ...". Plant one detail early, let first try fail, then land a twist.
- Keep every line 4-10 words with NO double quotes inside dialogue. Never repeat the same camera angle twice in a row.
- Only include non-default fields in shots (add from/y0/scale/shake only when moving/climbing/falling). Keep coordinates in x:[-6,6], z:[-4,5], y:[0,8].`;
}

export function extractJson(text) {
  const cleaned = String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  if (start === -1) throw new Error('No JSON object in AI output');
  let depth = 0;
  let inStr = false;
  let esc = false;
  let end = -1;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (esc) { esc = false; continue; }
    if (ch === '\\' && inStr) { esc = true; continue; }
    if (ch === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  const slice = (end > start ? cleaned.slice(start, end + 1) : cleaned.slice(start)).replace(/,\s*([}\]])/g, '$1');
  return JSON.parse(slice);
}

async function callGroq(key, prompt) {
  const candidates = [
    process.env.GROQ_MODEL,
    'llama-3.3-70b-versatile',
    'openai/gpt-oss-20b',
    'llama-3.1-8b-instant',
  ].filter(Boolean);
  let lastErr;
  for (const model of candidates) {
    try {
      return await callOpenAICompat('https://api.groq.com/openai/v1/chat/completions', key, model, prompt, true);
    } catch (err) {
      lastErr = err;
      if (!/404|model_not_found/i.test(err.message)) throw err;
    }
  }
  throw lastErr || new Error('No Groq model available');
}

async function callOpenAICompat(url, key, model, prompt, useJsonFormat = true) {
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  const body = {
    model,
    messages: [
      { role: 'system', content: 'You output compact strict JSON only for a 3D blocky Shorts renderer.' },
      { role: 'user', content: prompt },
    ],
    temperature: 0.85,
    max_tokens: 4096,
  };
  if (useJsonFormat) body.response_format = { type: 'json_object' };
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(55000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

async function callGemini(key, prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.9, responseMimeType: 'application/json' },
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

export async function generateStoryAsync({ seed = 7, topic = '', mode = 'auto' } = {}) {
  if (mode === 'builtin') return generateStory(seed);

  const prompt = buildDirectorPrompt(seed, topic);
  const attempts = [];
  if (process.env.GEMINI_API_KEY) {
    attempts.push(['gemini', () => callGemini(process.env.GEMINI_API_KEY, prompt)]);
  }
  if (process.env.GROQ_API_KEY) {
    attempts.push(['groq', () => callGroq(process.env.GROQ_API_KEY, prompt)]);
  }
  attempts.push([
    'pollinations',
    () => callOpenAICompat('https://text.pollinations.ai/openai', null, 'openai', prompt, true),
  ]);

  for (const [provider, run] of attempts) {
    try {
      const text = await run();
      const parsed = extractJson(text);
      const story = validateAndRepairStory(parsed, seed);
      story.aiProvider = provider;
      return story;
    } catch (err) {
      console.warn(`  ! AI director (${provider}) skipped: ${err.message}`);
    }
  }

  return generateStory(seed);
}
