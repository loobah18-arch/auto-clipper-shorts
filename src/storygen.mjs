// Invents a blocktown episode: one of four town rules, each with its own arc,
// cast, camera plan, planted details, twist and closing line. Seeded, so a run
// id always makes the same video and the next run makes a different one.

// The channel keeps one hero: same face, same cap, same colours, every episode.
export const HERO_LOOK = {
  skin: '#f1c27d',
  shirt: '#2f4a6b',
  pants: '#1e2533',
  hair: '#1f1a17',
  hairStyle: 'cap',
  height: 1.0,
};
export const HERO_NAME = 'Neo';
export const VALID_CAMS = ['wide', 'medium', 'close', 'low', 'top', 'follow', 'two', 'over', 'orbit', 'pan', 'whip', 'dolly', 'crashzoom', 'pullback'];
export const VALID_ANIMS = ['idle', 'walk', 'run', 'jump', 'point', 'shrug', 'cheer', 'cower', 'wave', 'laugh', 'cry', 'eat', 'climb', 'float', 'sit', 'collapse', 'clap', 'sneak'];
export const VALID_FACES = ['smile', 'grin', 'angry', 'shock', 'flat', 'smug', 'sweat', 'scared', 'smirk', 'deadpan'];
export const VALID_HAIR = ['spiky', 'bob', 'cap', 'bun', 'curly', 'short', 'mohawk', 'hood', 'tophat', 'crown', 'baby_curl', 'headband', 'beanie', 'headphones'];
export const VALID_ACCESSORIES = ['glasses', 'monocle', 'cape', 'backpack'];
export const VALID_THEMES = ['plaza', 'market', 'festival', 'dusk', 'tower', 'shacks'];
export const VALID_LIGHTING = ['dawn', 'morning', 'noon', 'afternoon', 'dusk', 'night', 'space', 'redalert'];
export const VALID_GROUND = ['paving', 'lava', 'water', 'gold', 'void'];
export const VALID_PLACES = [
  'plaza', 'suburb', 'city', 'park', 'school', 'diner', 'floating', 'room', 'alley',
  'vault', 'precinct', 'prison', 'museum', 'cabin', 'courtroom',
];
export const VALID_MOODS = ['sneaky', 'suspense'];
export const VALID_PALETTES = ['sunny', 'pastel', 'neon', 'autumn', 'arctic', 'retro'];
export const VALID_TOP_KINDS = ['hoodie', 'suit', 'stripes', 'vest', 'tee'];
export const BUILTIN_PROPS = [
  'tile', 'chest', 'ball', 'shack', 'mansion', 'tower_block', 'sandwich', 'money_stack', 'clock', 'cage',
  'crown', 'bottle', 'megaphone', 'phone', 'car', 'tv', 'trophy', 'balloon', 'portal', 'stopwatch',
  'robot', 'rocket', 'arcade', 'police_car', 'vault_door', 'evidence_file', 'flashlight', 'key',
  'briefcase', 'diamond', 'handcuffs', 'cctv', 'spotlight', 'caution_tape', 'magnifying_glass', 'walkie_talkie',
];
const KEEPER_NAMES = ['Gold', 'Voss', 'Pike', 'Hale', 'Flint', 'Grubb', 'Sable', 'Quill', 'Buck', 'Moss', 'Dunn'];

// Shared staging. Coordinates are [x, z] on the plaza; the roof is y 3.83.
const KEEPER_SPOT = [-1.5, -1.6];
const HERO_SPOT = [1.2, 3.0];
const CHEST_AT = [1.3, 0, 3.4];
const ROOF = 3.83;
const TAG_SPOT = [0.8, -1.2];

const gate = { type: 'wide', at: [0.8, 4.2, 9.2], target: [0, 2.1, -7.5], fov: 54 };
const crowdCam = { type: 'wide', at: [0, 5.2, 9.5], target: [0, 2.4, -8], fov: 56 };
const square = { type: 'wide', at: [0.6, 2.2, 10.4], target: [0, 1.5, -0.5], fov: 56 };
const roofCam = { type: 'wide', at: [7.9, 2.2, 10.1], target: [7.0, 3.5, 2.2], fov: 50 };
const impact = { type: 'wide', at: [9.6, 1.0, 8.0], target: [6.5, 1.9, 2.4], fov: 46, shake: true };

const closeUp = (a, extra = {}) => ({ type: 'close', a, fov: 36, ...extra });
const medium = (a, extra = {}) => ({ type: 'medium', a, fov: 40, ...extra });
const orbit = (a, extra = {}) => ({ type: 'orbit', a, dist: 3.4, from: -22, to: 16, fov: 40, ...extra });
// Two-person beats: the pair stands close and faces each other. A vertical
// frame is narrow, so a 5 m gap needs a camera so far back both turn tiny.
const facing = { type: 'two', a: 'hero', b: 'keeper', dist: 8.2, fov: 50 };
const FACING_KEEPER = { at: [-0.6, -0.4], yaw: 33 };
const FACING_HERO = { at: [0.7, 1.6], yaw: -147 };

export function generateStory(seed = 7) {
  const rng = mulberry32(seed);
  const pick = (list) => list[Math.floor(rng() * list.length)];

  const heroName = HERO_NAME;
  const keeperName = `Mister ${pick(KEEPER_NAMES)}`;
  const skin = () => pick(['#f6c9a0', '#e0a97c', '#b98159', '#8d5a3b', '#f1c27d', '#c68642']);
  const shirt = () => pick(['#2f4a6b', '#c0392b', '#2e8b57', '#6b5bd2', '#e07a5f', '#118ab2', '#d62828', '#ffb703']);
  const pants = () => pick(['#1e2533', '#2b2f3a', '#264653', '#3d405b']);
  const hair = () => pick(['#3b2314', '#1f1a17', '#6b4226', '#8a5a2b', '#d9c7a7', '#e8b53a']);
  const outfit = () => ({
    skin: skin(),
    shirt: shirt(),
    topKind: pick(['hoodie', 'stripes', 'vest', 'tee']),
    pants: pants(),
    hair: hair(),
    hairStyle: pick(['spiky', 'bob', 'cap', 'bun', 'curly', 'short', 'mohawk', 'hood', 'beanie', 'headphones']),
    // a few townsfolk wear glasses or a monocle, invented per episode
    ...(rng() < 0.3 ? { accessory: pick(['glasses', 'glasses', 'monocle', 'backpack']) } : {}),
    face: pick(['smile', 'grin', 'shock', 'flat']),
  });

  const cast = {
    hero: { ...HERO_LOOK, topKind: 'hoodie', face: 'grin' },
    keeper: {
      skin: skin(),
      shirt: '#2a2a33',
      topKind: 'suit',
      pants: '#2a2a33',
      hair: '#1f1a17',
      hairStyle: 'tophat',
      face: 'smug',
      height: 1.1,
      jacket: pick(['#ffcf3f', '#c0392b', '#118ab2', '#5b8c5a', '#7d5ba6']),
      undershirt: '#f7f3e8',
      ...(rng() < 0.25 ? { accessory: 'monocle' } : {}),
    },
    crowd1: outfit(),
    crowd2: outfit(),
    crowd3: outfit(),
  };

  const family = pick([
    () => groundStory(rng, pick, { heroName, keeperName }),
    () => loudStory(rng, pick, { heroName, keeperName }),
    () => wordStory(rng, pick, { heroName, keeperName }),
    () => shareStory(rng, pick, { heroName, keeperName }),
    () => wealthStory(rng, pick, { heroName, keeperName }),
    () => lavaStory(rng, pick, { heroName, keeperName }),
    () => giantsStory(rng, pick, { heroName, keeperName }),
    () => gtaWaitStory(rng, pick, { heroName, keeperName }),
    () => towndayStory(rng, pick, { heroName, keeperName }),
  ])();

  if (family.castExtra) Object.assign(cast, family.castExtra);

  const ENV_BY_FAMILY = {
    ground: { theme: 'plaza', lighting: 'morning', groundMode: 'paving', place: 'plaza', palette: 'sunny', signText: 'IN THIS TOWN' },
    loud: { theme: 'festival', lighting: 'noon', groundMode: 'paving', place: 'city', palette: 'retro', signText: 'LOUD IS LAW' },
    word: { theme: 'dusk', lighting: 'dusk', groundMode: 'paving', place: 'suburb', palette: 'autumn', signText: 'YOUR WORD' },
    share: { theme: 'market', lighting: 'afternoon', groundMode: 'paving', place: 'suburb', palette: 'pastel', signText: 'SHARE HALF' },
    wealth: { theme: 'tower', lighting: 'morning', groundMode: 'paving', place: 'city', palette: 'sunny', signText: 'HIGH RISE' },
    lava: { theme: 'plaza', lighting: 'noon', groundMode: 'paving', place: 'plaza', palette: 'sunny', signText: 'LAVA TUESDAY' },
    giants: { theme: 'plaza', lighting: 'morning', groundMode: 'paving', place: 'park', palette: 'pastel', signText: 'GIANT ZONE' },
    trending: { theme: 'dusk', lighting: 'night', groundMode: 'paving', place: 'city', palette: 'neon', signText: 'GTA 6 WAIT' },
    townday: { theme: 'plaza', lighting: 'dawn', groundMode: 'paving', place: 'plaza', palette: 'sunny', signText: 'IN THIS TOWN' },
  };

  // Vary camera side angles and dynamic shots per seed so no two videos reuse exact framing.
  const sides = [-32, -18, 16, 28, -24, 34];
  const shots = family.shots.map((shot, idx) => {
    const cam = { ...shot.cam };
    if (['close', 'medium', 'low', 'dolly'].includes(cam.type) && cam.side === undefined) {
      cam.side = sides[(idx + Math.floor(rng() * sides.length)) % sides.length];
    }
    if (idx > 0 && cam.type === 'medium' && rng() < 0.25) cam.type = pick(['pan', 'whip', 'dolly']);
    if (cam.roll === undefined && (cam.shake || /shock|scared|angry/.test(JSON.stringify(shot.cast || {}))) && rng() < 0.35) {
      cam.roll = pick([-6, 6]);
    }
    return { ...shot, cam };
  });

  return {
    title: family.title,
    family: family.id,
    env: ENV_BY_FAMILY[family.id] || { theme: 'plaza', lighting: 'morning', groundMode: 'paving', place: 'plaza' },
    models: family.models || [],
    seed,
    fps: 30,
    voice: {
      name: 'en-US-AndrewNeural',
      rate: '+16%',
      pitch: '+6Hz',
      lead: 0.06,
      tail: 0.08,
    },
    size: { final: [1080, 1920], preview: [540, 960] },
    quality: { dof: true, shadows: true, msaa: true },
    cast,
    start: {
      hero: [10, 10],
      keeper: KEEPER_SPOT,
      crowd1: [-2.4, 1.2],
      crowd2: [0.2, 1.6],
      crowd3: [2.8, 1.0],
    },
    shots,
  };
}

// ---------------------------------------------------------------- the ground
// Anything that hits the ground belongs to the keeper. The town's hero lives
// on the roof until a tile slips.
function groundStory(rng, pick, { heroName, keeperName }) {
  const ending = rng() < 0.5 ? 'chest' : 'ball';
  const keeper = { at: KEEPER_SPOT, yaw: 0, face: 'smug' };
  const hero = { at: HERO_SPOT, yaw: 0, face: 'grin' };

  const opening = [
    {
      line: `In this town, anything that hits the ground belongs to ${keeperName}.`,
      cam: closeUp('keeper', { fov: 34 }),
      cast: { keeper },
    },
    {
      line: pick(['So nobody drops anything. Not once.', 'So the town never drops anything.']),
      cam: square,
      cast: { keeper: { ...keeper, anim: 'point' } },
    },
    {
      line: `He owns ${pick(['four hundred and twelve', 'two hundred and nine', 'nine hundred and six'])} shoes.`,
      cam: medium('keeper'),
      cast: { keeper },
    },
    {
      line: pick(['Kids tie their shoes to their wrists.', 'People glue their hats to their heads.']),
      cam: crowdCam,
      cast: {
        crowd1: { at: [-2.4, 1.2], yaw: 0, face: 'flat' },
        crowd2: { at: [0.2, 1.6], yaw: 0, face: 'flat' },
        crowd3: { at: [2.8, 1.0], yaw: 0, face: 'flat' },
      },
    },
    ending === 'ball'
      ? {
          line: pick(['He bragged he had never fallen. Not once.', 'He said he had never fallen. Not one time.']),
          cam: medium('keeper', { fov: 36 }),
          cast: { keeper: { ...keeper, face: 'smug' } },
        }
      : {
          line: pick([
            'He never lifts a finger. The ground brings it to him.',
            'He does not lift a finger. Everything falls to him.',
          ]),
          cam: medium('keeper', { fov: 34 }),
          cast: { keeper: { ...keeper, anim: 'point' } },
        },
    {
      line: pick([`And me? I live on the roof.`, `And me? I never come down.`]),
      cam: roofCam,
      cast: { hero: { at: [7.8, 1.3], y0: ROOF, yaw: 0, face: 'grin' } },
    },
    {
      line: pick(['Up here, nothing can fall.', 'Nothing falls up here.']),
      cam: closeUp('hero'),
      cast: { hero: { at: [7.8, 1.3], y0: ROOF, yaw: 0, face: 'smile' } },
    },
    {
      line: pick(['Then the tile under my foot moved.', 'Then the roof tile under my foot slipped.']),
      cam: roofCam,
      cast: { hero: { at: [7.8, 1.3], y0: ROOF, yaw: 0, face: 'shock', anim: 'cower' } },
      props: { tile: { from: [7.0, 3.95, 1.9], at: [6.9, 3.4, 2.1], spin: 0.4 } },
    },
    {
      line: pick(['It fell.', 'Down it came.']),
      cam: impact,
      cast: { hero: { at: [7.8, 1.3], y0: ROOF, yaw: 0, face: 'shock', anim: 'cower' } },
      props: { tile: { from: [7.2, 4.0, 2.1], at: [6.5, 0.35, 2.9], fall: true, spin: 2 } },
    },
    {
      line: pick(['The whole town came out to watch.', 'Everyone ran to the square.']),
      cam: crowdCam,
      cast: {
        crowd1: { from: [-2.4, 1.2], at: [-2.0, 0.2], yaw: 0, face: 'shock', anim: 'walk' },
        crowd2: { from: [0.2, 1.6], at: [0.2, 0.6], yaw: 0, face: 'shock', anim: 'walk' },
        crowd3: { from: [2.8, 1.0], at: [2.6, 0.4], yaw: 0, face: 'shock', anim: 'walk' },
      },
    },
    {
      line: `${keeperName} held out his hand.`,
      cam: facing,
      cast: { keeper: { ...FACING_KEEPER, face: 'smug' }, hero: { ...FACING_HERO, face: 'flat' } },
      props: { tile: { show: false } },
    },
    {
      line: pick(['I tried to catch it. Too late.', 'I ran for it. I was too late.']),
      cam: closeUp('hero'),
      cast: { hero: { ...hero, face: 'flat' } },
    },
  ];

  const tail =
    ending === 'chest'
      ? [
          {
            line: pick(['So I put an empty chest on the ground.', 'So I set a chest down. Right on the ground.']),
            cam: square,
            cast: { hero: { ...hero, face: 'grin' } },
            props: { chest: { from: CHEST_AT, at: CHEST_AT, show: true } },
          },
          {
            line: pick([`By his own rule, it was his.`, `The ground made it his.`]),
            cam: closeUp('keeper'),
            cast: { keeper: { ...keeper, face: 'flat' } },
            props: { chest: { show: true } },
          },
          {
            line: pick([
              'An empty chest. And he had to carry it himself.',
              'He got nothing. He had to lift it himself.',
            ]),
            cam: orbit('keeper'),
            cast: { keeper: { ...keeper, face: 'flat' } },
            props: { chest: { show: true } },
          },
          {
            line: pick(['The town kept everything else.', 'Everything was still ours.']),
            cam: gate,
            cast: {
              keeper: { from: KEEPER_SPOT, at: [-5.5, -8.5], yaw: 180, anim: 'walk' },
              hero: { ...hero, at: TAG_SPOT, face: 'smile' },
              crowd1: { at: [-2.6, 0.4], yaw: 0, face: 'smile' },
            },
            props: { chest: { show: false } },
          },
          {
            line: pick(['The rule never changed. Nobody dropped anything again.', 'So the rule stayed. So did our stuff.']),
            cam: crowdCam,
            cast: {
              hero: { ...hero, face: 'grin' },
              crowd2: { at: [0.2, 1.6], yaw: 0, face: 'smile' },
              crowd3: { at: [2.8, 1.0], yaw: 0, face: 'smile' },
            },
          },
        ]
      : [
          {
            line: pick(['So I rolled a ball across the square.', 'I had a plan. It was round.']),
            cam: square,
            cast: { hero: { ...hero, face: 'grin', anim: 'cheer' } },
            props: { ball: { from: [1.2, 0.34, 3.0], at: [-1.0, 0.34, -0.8] } },
          },
          {
            line: pick([`${keeperName} went after it.`, `And ${keeperName} came running.`]),
            cam: medium('keeper'),
            cast: { keeper: { from: KEEPER_SPOT, at: [-1.0, -3.0], yaw: 180, anim: 'run' } },
            props: { ball: { from: [-1.0, 0.34, -0.8], at: [-1.1, 0.34, -1.2] } },
          },
          {
            line: pick([`The ball stopped. He did not.`, `Then ${keeperName} hit the ground.`]),
            cam: { type: 'crashzoom', a: 'keeper', fov: 36 },
            cast: { keeper: { at: [-1.2, -2.6], yaw: 0, face: 'shock', anim: 'cower' } },
            props: { ball: { show: true } },
          },
          {
            line: pick(['Everything that falls is his. Even him.', `By his own rule, ${keeperName} was the ground's now.`]),
            cam: orbit('keeper'),
            cast: { keeper: { at: [-1.2, -2.6], yaw: 0, face: 'flat', anim: 'cower' } },
            props: { ball: { show: true } },
          },
          {
            line: pick(['The ball rolled home. He did not.', 'The town still talks about that ball.']),
            cam: gate,
            cast: { hero: { ...hero, at: TAG_SPOT, face: 'grin' }, crowd1: { at: [-2.6, 0.4], yaw: 0, face: 'smile' } },
            props: { ball: { show: false } },
          },
        ];

  return {
    id: 'ground',
    title:
      ending === 'chest'
        ? pick([`${keeperName} and the Empty Chest`, 'In This Town, Gravity Costs Money'])
        : pick(['The Ball That Broke the Rule', `${keeperName} vs a Red Ball`]),
    shots: [...opening, ...tail],
  };
}

// ----------------------------------------------------------------- the loudest
// The loudest person is always right, so the quiet kid gets the whole town to
// shout at the same time.
function loudStory(rng, pick, { heroName, keeperName }) {
  const keeper = { at: KEEPER_SPOT, yaw: 0, face: 'smug' };
  const hero = { at: HERO_SPOT, yaw: 0, face: 'flat' };
  return {
    id: 'loud',
    title: pick(['The Loudest Man in Town', 'In This Town, Volume Is Law', `${keeperName} Never Stops Talking`]),
    shots: [
      {
        line: 'In this town, the loudest person is always right.',
        cam: closeUp('keeper', { fov: 34 }),
        cast: { keeper },
      },
      {
        line: pick([`So ${keeperName} never stopped shouting.`, `So ${keeperName} shouted all day.`]),
        cam: square,
        cast: { keeper: { ...keeper, anim: 'point' } },
      },
      {
        line: pick(['He shouted over the school bell.', 'He shouted over the market bell.']),
        cam: medium('keeper'),
        cast: { keeper: { ...keeper, anim: 'point' } },
      },
      {
        line: pick(['He shouted over the rain.', 'He even shouted over the rain.']),
        cam: crowdCam,
        cast: {
          keeper: { ...keeper, anim: 'point' },
          crowd1: { at: [-2.4, 1.0], yaw: 0, face: 'shock', anim: 'cower' },
          crowd2: { at: [0.4, 1.2], yaw: 0, face: 'shock', anim: 'cower' },
        },
      },
      {
        line: pick(['He has not been quiet in eleven years.', 'He has not stopped talking for eleven years.']),
        cam: closeUp('keeper', { fov: 32 }),
        cast: { keeper: { ...keeper, face: 'smug' } },
      },
      {
        line: `I was quiet. So I was never right.`,
        cam: closeUp('hero'),
        cast: { hero },
      },
      {
        line: pick(['Nobody ever asked what I thought.', 'Nobody asked me anything.']),
        cam: crowdCam,
        cast: {
          hero: { at: [-1.0, 1.0], yaw: 0, face: 'flat' },
          crowd1: { at: [-2.4, 0.6], yaw: 0, face: 'flat' },
          crowd2: { at: [0.6, 0.4], yaw: 0, face: 'flat' },
        },
      },
      {
        line: 'I asked the town to whisper. It lasted one second.',
        cam: { type: 'wide', at: [-0.4, 2.0, 10.2], target: [0, 1.5, 0.6], fov: 52 },
        cast: {
          hero: { at: [0.2, 0.8], yaw: 0, face: 'flat', anim: 'point' },
          crowd1: { at: [-2.2, 0.4], yaw: 0, face: 'flat' },
          crowd2: { at: [0.8, 0.4], yaw: 0, face: 'flat' },
        },
      },
      {
        line: pick(['But I had one idea.', 'So I had one idea.']),
        cam: closeUp('hero', { fov: 32 }),
        cast: { hero: { ...hero, face: 'grin' } },
      },
      {
        line: 'I told everyone one sentence.',
        cam: medium('hero'),
        cast: {
          hero: { at: [0.4, 0.8], yaw: 0, face: 'grin', anim: 'point' },
          crowd1: { at: [-2.2, 0.4], yaw: 0, face: 'flat' },
          crowd2: { at: [0.1, 0.2], yaw: 0, face: 'flat' },
          crowd3: { at: [2.6, 0.5], yaw: 0, face: 'flat' },
        },
      },
      {
        line: pick(['Then I waited for noon.', 'Then we all waited for noon.']),
        cam: { type: 'wide', at: [0.2, 2.4, 11.0], target: [0, 1.6, 1.0], fov: 50 },
        cast: { hero: { ...hero, face: 'grin' } },
      },
      {
        line: 'At noon, the whole town shouted at once.',
        cam: gate,
        cast: {
          keeper: keeper,
          hero: { ...hero, face: 'grin' },
          crowd1: { at: [-2.4, 1.2], yaw: 0, face: 'shock' },
          crowd2: { at: [0.2, 1.6], yaw: 0, face: 'shock' },
          crowd3: { at: [2.8, 1.0], yaw: 0, face: 'shock' },
        },
      },
      {
        line: pick(['The ground shook.', 'Then the whole town shook.']),
        cam: { type: 'wide', at: [0, 4.6, 10.2], target: [0, 2.6, -6], fov: 58, shake: true },
        cast: {
          keeper: { ...keeper, face: 'shock' },
          crowd1: { from: [-2.4, 1.2], at: [-3.2, -2], yaw: 180, anim: 'run' },
          crowd2: { from: [0.2, 1.6], at: [0, -2.5], yaw: 180, anim: 'run' },
          crowd3: { from: [2.8, 1.0], at: [3.4, -2], yaw: 180, anim: 'run' },
        },
      },
      {
        line: pick([`${keeperName} ran out of breath.`, `Then ${keeperName} just stopped.`]),
        cam: closeUp('keeper', { fov: 34 }),
        cast: { keeper: { ...keeper, face: 'shock' } },
      },
      {
        line: pick(['Nobody had ever been louder than him.', 'It was everybody at once.']),
        cam: facing,
        cast: { keeper: { ...FACING_KEEPER, face: 'flat' }, hero: { ...FACING_HERO, face: 'grin' } },
      },
      {
        line: pick(['So the town changed the rule.', 'So the rule changed that day.']),
        cam: orbit('keeper'),
        cast: { keeper: { ...keeper, face: 'flat' } },
      },
      {
        line: 'Now the quietest person is right.',
        cam: { ...gate, type: 'pullback', a: 'hero' },
        cast: {
          hero: { ...hero, at: TAG_SPOT, face: 'grin' },
          crowd1: { at: [-2.6, 0.4], yaw: 0, face: 'smile' },
        },
      },
      {
        line: pick(['He has not spoken since.', 'Nobody has heard him speak since.']),
        cam: closeUp('keeper', { fov: 34 }),
        cast: { keeper: { ...keeper, face: 'flat' } },
      },
    ],
  };
}

// --------------------------------------------------------------- the true word
// Everything you say comes true, so the town stays silent until the kid asks
// for the one thing the keeper cannot keep.
function wordStory(rng, pick, { heroName, keeperName }) {
  const keeper = { at: KEEPER_SPOT, yaw: 0, face: 'smug' };
  const hero = { at: HERO_SPOT, yaw: 0, face: 'grin' };
  return {
    id: 'word',
    title: pick(['The Town Where Words Come True', 'In This Town, Never Say Gold', `${keeperName} Said Too Much`]),
    shots: [
      {
        line: 'In this town, everything you say comes true.',
        cam: closeUp('hero', { fov: 34 }),
        cast: { hero: { ...hero, face: 'shock' } },
      },
      {
        line: pick(['So nobody said anything. Ever.', 'So the town went quiet. All of it.']),
        cam: crowdCam,
        cast: {
          hero: { at: [-1.0, 1.0], yaw: 0, face: 'flat' },
          crowd1: { at: [-2.4, 0.6], yaw: 0, face: 'flat' },
          crowd2: { at: [0.6, 0.4], yaw: 0, face: 'flat' },
          crowd3: { at: [2.8, 0.8], yaw: 0, face: 'flat' },
        },
      },
      {
        line: pick([`Then ${keeperName} said he owned this town.`, `Then ${keeperName} said the town was his.`]),
        cam: medium('keeper'),
        cast: { keeper: { ...keeper, anim: 'point' } },
      },
      {
        line: pick(['And just like that, he did.', 'And it was. Just like that.']),
        cam: gate,
        cast: { keeper: { ...keeper, anim: 'point' } },
      },
      {
        line: pick(['He said the school was his too.', 'He said the bank and the school were his.']),
        cam: crowdCam,
        cast: {
          keeper: { ...keeper, face: 'smug' },
          crowd1: { at: [-2.4, 1.2], yaw: 0, face: 'flat' },
          crowd2: { at: [0.2, 1.6], yaw: 0, face: 'flat' },
        },
      },
      {
        line: pick(['He said his hat would never leave his head.', 'He said the hat would never come off.']),
        cam: closeUp('keeper', { fov: 32 }),
        cast: { keeper: { ...keeper, face: 'smug' } },
      },
      {
        line: `I said one small thing.`,
        cam: closeUp('hero'),
        cast: { hero: { ...hero, face: 'grin' } },
      },
      {
        line: 'A chest of gold.',
        cam: medium('hero'),
        cast: { hero },
      },
      {
        line: pick(['One fell out of the sky.', 'And one landed in front of me.']),
        cam: { type: 'wide', at: [4.4, 2.0, 8.6], target: [1.0, 2.4, 3.2], fov: 48 },
        cast: { hero: { ...hero, face: 'shock' } },
        props: { chest: { from: [1.3, 5.0, 3.4], at: CHEST_AT, fall: true } },
      },
      {
        line: pick([`${keeperName} said to hand it over.`, `Then ${keeperName} said it was his.`]),
        cam: closeUp('keeper', { fov: 34 }),
        cast: { keeper: { ...keeper, face: 'smug' } },
        props: { chest: { show: true } },
      },
      {
        line: pick(['I said: give it back. Nothing happened.', 'So I said: give it back. Nothing happened.']),
        cam: medium('hero'),
        cast: { hero: { ...hero, face: 'flat' } },
        props: { chest: { show: true } },
      },
      {
        line: pick([`So I asked for everything he owned.`, 'So I said: give me everything you own.']),
        cam: closeUp('hero', { fov: 32 }),
        cast: { hero },
        props: { chest: { show: true } },
      },
      {
        line: pick([`${keeperName}'s pockets turned inside out.`, 'His house, his hat, his pockets. All gone.']),
        cam: { type: 'wide', at: [0.4, 1.8, 10.6], target: [-0.8, 1.6, -1.6], fov: 50, shake: true },
        cast: {
          keeper: { ...keeper, face: 'shock', anim: 'cower' },
          crowd1: { at: [-2.4, 1.2], yaw: 0, face: 'shock' },
          crowd2: { at: [0.2, 1.6], yaw: 0, face: 'shock' },
        },
        props: { chest: { show: false } },
      },
      {
        line: pick(['Then I gave it all back.', 'So I gave it all back.']),
        cam: medium('hero'),
        cast: { hero: { ...hero, face: 'smile' } },
      },
      {
        line: pick(['Everything but his hat. He said it would stay.', 'The town got it all. His hat stayed. He said so.']),
        cam: gate,
        cast: {
          keeper: { ...keeper, face: 'flat' },
          crowd1: { at: [-2.4, 1.2], yaw: 0, face: 'smile', anim: 'cheer' },
          crowd2: { at: [0.2, 1.6], yaw: 0, face: 'smile', anim: 'cheer' },
          crowd3: { at: [2.8, 1.0], yaw: 0, face: 'smile', anim: 'cheer' },
        },
      },
      {
        line: pick(['He still says he owns the place. Nobody answers.', 'He still says the town is his. Nobody answers.']),
        cam: closeUp('keeper', { fov: 34 }),
        cast: { keeper: { ...keeper, face: 'flat' } },
      },
      {
        line: pick(['So the town is quiet again. Just in case.', 'Nobody says anything now. Just in case.']),
        cam: crowdCam,
        cast: {
          hero: { ...hero, at: TAG_SPOT, face: 'grin' },
          crowd1: { at: [-2.6, 0.4], yaw: 0, face: 'flat' },
          crowd2: { at: [0.4, 0.2], yaw: 0, face: 'flat' },
        },
      },
    ],
  };
}

// -------------------------------------------------------------------- sharing
// Everything is shared, but the keeper never shares his half, so the town comes
// to collect.
function shareStory(rng, pick, { heroName, keeperName }) {
  const keeper = { at: KEEPER_SPOT, yaw: 0, face: 'smug' };
  const hero = { at: HERO_SPOT, yaw: 0, face: 'grin' };
  const CHEST_NEAR = [0.4, 0, 1.4];
  return {
    id: 'share',
    title: pick(['In This Town, Everything Is Shared', `${keeperName} Shares Nothing`, 'The Town Collected Its Half']),
    shots: [
      {
        line: 'In this town, everything is shared. Half of it, anyway.',
        cam: gate,
        cast: { keeper: { ...keeper, anim: 'point' } },
      },
      {
        line: pick(['Everything. Food, shoes, houses.', 'Everything. Even the good stuff.']),
        cam: medium('keeper'),
        cast: { keeper: { ...keeper, anim: 'point' } },
      },
      {
        line: pick([`But ${keeperName} never shared his half.`, `${keeperName} kept his half. All of it.`]),
        cam: closeUp('keeper'),
        cast: { keeper },
      },
      {
        line: pick(['So he took ours. Every day.', 'So he helped himself to ours.']),
        cam: crowdCam,
        cast: {
          keeper: { ...keeper, face: 'smug' },
          crowd1: { at: [-2.4, 1.2], yaw: 0, face: 'flat' },
          crowd2: { at: [0.2, 1.6], yaw: 0, face: 'flat' },
        },
      },
      {
        line: pick(['Even my lunch. Even my cap.', 'Even my lunch. Every single day.']),
        cam: closeUp('hero'),
        cast: { hero: { ...hero, face: 'flat' } },
      },
      {
        line: pick([
          'On the last day of the month, the town collects its half.',
          'On the last day of the month, the town takes its half.',
        ]),
        cam: gate,
        cast: { keeper: { ...keeper, anim: 'point' } },
      },
      {
        line: pick(['So I brought him a present.', 'So I brought him something.']),
        cam: square,
        cast: { hero },
        props: { chest: { from: CHEST_NEAR, at: CHEST_NEAR, show: true } },
      },
      {
        line: pick(['A big yellow chest.', 'A chest. Big and yellow.']),
        cam: medium('hero'),
        cast: { hero },
        props: { chest: { show: true } },
      },
      {
        line: pick(['He took it. He always takes it.', 'He took it. Of course he did.']),
        cam: facing,
        cast: { keeper: { ...FACING_KEEPER, face: 'smug' }, hero: { ...FACING_HERO, face: 'grin' } },
        props: { chest: { show: true } },
      },
      {
        line: pick(['Then I asked for one small thing.', 'Then I asked for something back.']),
        cam: closeUp('hero'),
        cast: { hero },
        props: { chest: { show: true } },
      },
      {
        line: pick(['Half of everything he owned.', 'Half. That was all I asked for.']),
        cam: medium('hero'),
        cast: { hero },
        props: { chest: { show: true } },
      },
      {
        line: pick(['The whole town asked for its half too.', 'And everyone else asked for theirs.']),
        cam: { type: 'wide', at: [0.2, 2.6, 10.8], target: [-0.6, 1.6, 0.2], fov: 54 },
        cast: {
          keeper: { ...keeper, face: 'shock', anim: 'cower' },
          crowd1: { from: [-2.4, 1.2], at: [-0.4, -1.4], yaw: 180, anim: 'run' },
          crowd2: { from: [0.2, 1.6], at: [0.8, -1.2], yaw: 180, anim: 'run' },
          crowd3: { from: [2.8, 1.0], at: [2.4, -1.0], yaw: 180, anim: 'run' },
        },
        props: { chest: { show: false } },
      },
      {
        line: pick([`${keeperName} moved away that night.`, 'He left town before dinner.']),
        cam: orbit('keeper'),
        cast: { keeper: { ...keeper, face: 'flat' } },
      },
      {
        line: pick(['The town still shares everything.', 'Everything is still shared.']),
        cam: gate,
        cast: {
          crowd1: { at: [-2.4, 1.2], yaw: 0, face: 'smile' },
          crowd2: { at: [0.2, 1.6], yaw: 0, face: 'smile' },
        },
      },
      {
        line: pick(['He just is not invited.', 'Just not with him.']),
        cam: closeUp('hero'),
        cast: { hero },
      },
    ],
  };
}

function wealthStory(rng, pick, { heroName, keeperName }) {
  const hero = { at: HERO_SPOT, yaw: 0, face: 'grin' };
  const keeper = { at: KEEPER_SPOT, yaw: 0, face: 'smug' };
  const crowd = {
    crowd1: { at: [-2.4, 1.2], yaw: 0, face: 'shock' },
    crowd2: { at: [0.2, 1.6], yaw: 0, face: 'flat' },
  };
  return {
    id: 'wealth',
    title: `High Rise ${keeperName}`,
    shots: [
      {
        line: 'In this town, the richer you are, the higher your house sits.',
        cam: gate,
        cast: { keeper: { ...keeper, anim: 'laugh' }, ...crowd },
      },
      {
        line: 'Poor kids like me live down in tiny wooden boxes.',
        cam: medium('hero'),
        cast: { hero: { ...hero, face: 'flat', anim: 'shrug' } },
        props: { shack: { from: [2.8, 0, 2.2], at: [2.8, 0, 2.2], show: true } },
      },
      {
        line: `${keeperName} kept stacking floors until his tower touched the clouds.`,
        cam: { type: 'wide', at: [-2.5, 4.5, 11.5], target: [-6.5, 9.0, -3.5], fov: 56 },
        cast: { keeper: { ...keeper, anim: 'wave' } },
        props: { tower_block: { from: [-4.2, 6.0, -2.5], at: [-4.2, 6.0, -2.5], show: true } },
      },
      {
        line: 'He laughed down at everyone from way up top.',
        cam: crashZoomOrClose(keeper, 'keeper'),
        cast: { keeper: { ...keeper, anim: 'laugh', face: 'smug' } },
      },
      {
        line: 'Then one morning, the bank checked his golden coins.',
        cam: square,
        cast: { hero: { ...hero, face: 'grin' }, ...crowd },
        props: { money_stack: { from: [0, 0.2, 1.4], at: [0, 0.2, 1.4], show: true } },
      },
      {
        line: 'He owed everyone in town twice what he owned.',
        cam: facing,
        cast: { keeper: { ...FACING_KEEPER, face: 'shock' }, hero: { ...FACING_HERO, face: 'grin' } },
      },
      {
        line: 'Suddenly, a brand new golden mansion dropped straight from the sky!',
        cam: { type: 'wide', at: [1.5, 2.5, 11.2], target: [0.5, 2.6, 1.5], fov: 56, shake: true },
        cast: { hero: { ...hero, anim: 'cheer' }, ...crowd },
        props: { mansion: { from: [0.5, 9.5, 0.8], at: [0.5, 0, 0.8], fall: true, show: true } },
      },
      {
        line: 'It landed right in front of me with my name on the gate.',
        cam: medium('hero'),
        cast: { hero: { ...hero, anim: 'clap', face: 'grin' } },
        props: { mansion: { at: [0.5, 0, 0.8], show: true } },
      },
      {
        line: `And ${keeperName} got moved straight into my old wooden shack.`,
        cam: orbit('keeper'),
        cast: { keeper: { ...keeper, face: 'cry', anim: 'cry' } },
        props: { shack: { from: [-1.5, 0, -3.4], at: [-1.5, 0, -3.4], show: true } },
      },
      {
        line: 'Now the whole town gets a fair floor.',
        cam: { type: 'pullback', a: 'hero', at: [0.8, 4.4, 9.8], target: [0, 2.1, -6.5], fov: 54 },
        cast: {
          hero: { ...hero, anim: 'cheer' },
          crowd1: { at: [-2.4, 1.2], yaw: 0, anim: 'clap', face: 'smile' },
          crowd2: { at: [0.2, 1.6], yaw: 0, anim: 'cheer', face: 'grin' },
        },
      },
      {
        line: 'Except the guy who still owes rent.',
        cam: closeUp('keeper'),
        cast: { keeper: { ...keeper, face: 'flat', anim: 'shrug' } },
      },
    ],
  };
}

function crashZoomOrClose(spec, who) {
  return { type: 'crashzoom', a: who, fov: 36 };
}

function lavaStory(rng, pick, { heroName, keeperName }) {
  const hero = { at: HERO_SPOT, yaw: 0, face: 'grin' };
  const keeper = { at: KEEPER_SPOT, yaw: 0, face: 'shock' };
  return {
    id: 'lava',
    title: 'Tuesday Lava Rule',
    shots: [
      {
        line: 'In this town, every Tuesday at noon, the floor turns into lava.',
        cam: gate,
        cast: { keeper: { ...keeper, anim: 'point', face: 'shock' }, crowd1: { at: [-2.4, 1.2], yaw: 0, anim: 'cower' } },
        props: { clock: { from: [0, 2.4, -2.4], at: [0, 2.4, -2.4], show: true } },
      },
      {
        line: 'One second before twelve, everyone climbs up onto a roof.',
        cam: roofCam,
        cast: {
          crowd1: { at: [6.8, -0.5], yFrom: 0, y0: ROOF, yaw: -20, anim: 'climb', face: 'shock' },
          crowd2: { at: [8.4, -1.2], yFrom: 0, y0: ROOF, yaw: 15, anim: 'cower', face: 'shock' },
        },
      },
      {
        line: 'BONG! The stone square instantly turns bubbling orange!',
        cam: { type: 'wide', at: [0.6, 4.2, 10.2], target: [0, 1.2, -1], fov: 56, shake: true },
        env: { groundMode: 'lava', lighting: 'redalert' },
        cast: {
          keeper: { at: [7.6, 0.2], y0: ROOF, yaw: 0, anim: 'cower', face: 'shock' },
          crowd1: { at: [6.4, -0.8], y0: ROOF, yaw: 0, anim: 'cower', face: 'shock' },
        },
      },
      {
        line: 'Nobody has touched the ground on Tuesday for ten whole years.',
        cam: closeUp('keeper'),
        env: { groundMode: 'lava', lighting: 'redalert' },
        cast: { keeper: { at: [7.6, 0.2], y0: ROOF, yaw: 0, anim: 'point', face: 'angry' } },
      },
      {
        line: 'Then I walked into town carrying a giant lunch.',
        cam: square,
        env: { groundMode: 'lava', lighting: 'redalert' },
        cast: { hero: { from: [2.8, 6.2], at: [0.4, 2.0], yaw: 0, anim: 'walk', face: 'smile' } },
        props: { sandwich: { from: [0.6, 1.4, 2.5], at: [0.6, 1.4, 2.5], show: true } },
      },
      {
        line: `${keeperName} screamed at me from the roof to run!`,
        cam: { type: 'low', a: 'keeper', fov: 44 },
        env: { groundMode: 'lava', lighting: 'redalert' },
        cast: { keeper: { at: [7.6, 0.2], y0: ROOF, yaw: -20, anim: 'wave', face: 'shock' } },
      },
      {
        line: 'Instead, I sat right down on the glowing floor and took a bite.',
        cam: medium('hero'),
        env: { groundMode: 'lava', lighting: 'redalert' },
        cast: { hero: { at: [0.4, 2.0], yaw: 0, anim: 'eat', face: 'smile' } },
        props: { sandwich: { from: [0.4, 1.4, 2.4], at: [0.4, 1.4, 2.4], show: true } },
      },
      {
        line: 'Wait. Why did nothing burn?',
        cam: crashZoomOrClose(keeper, 'keeper'),
        env: { groundMode: 'lava', lighting: 'redalert' },
        cast: { keeper: { at: [7.6, 0.2], y0: ROOF, yaw: 0, anim: 'shrug', face: 'shock' } },
      },
      {
        line: 'Because the mayor just painted the plaza orange ten years ago!',
        cam: orbit('hero'),
        env: { groundMode: 'paving', lighting: 'morning' },
        cast: { hero: { at: [0.4, 2.0], yaw: 0, anim: 'laugh', face: 'grin' } },
      },
      {
        line: 'Everyone climbed down cheering, and Tuesday became sandwich day.',
        cam: { type: 'pullback', a: 'hero', at: [0.6, 3.8, 10.4], target: [0, 1.8, -4.5], fov: 54 },
        env: { groundMode: 'paving', lighting: 'morning' },
        cast: {
          hero: { at: [0.4, 2.0], yaw: 0, anim: 'cheer', face: 'grin' },
          crowd1: { at: [-2.2, 1.5], yFrom: 2.0, y0: 0, yaw: 0, anim: 'clap', face: 'smile' },
          crowd2: { at: [2.4, 1.4], yFrom: 2.0, y0: 0, yaw: 0, anim: 'cheer', face: 'smile' },
        },
        props: { sandwich: { at: [0.4, 1.5, 2.4], scaleFrom: 1, scale: 1.8, show: true } },
      },
    ],
  };
}

function giantsStory(rng, pick, { heroName, keeperName }) {
  const hero = { at: HERO_SPOT, yaw: 0, face: 'shock' };
  const keeper = { at: KEEPER_SPOT, yaw: 0, face: 'smug' };
  return {
    id: 'giants',
    title: 'The Giant Baby',
    castExtra: {
      baby: {
        skin: '#f6c9a0',
        shirt: '#60a5fa',
        pants: '#bfdbfe',
        hair: '#e8b53a',
        hairStyle: 'baby_curl',
        face: 'smile',
        height: 2.5,
      },
    },
    shots: [
      {
        line: 'In this town, every baby is born three times taller than adults.',
        cam: gate,
        cast: {
          baby: { at: [-0.2, -1.0], yaw: 0, anim: 'wave', face: 'smile' },
          crowd1: { at: [-2.8, 1.2], yaw: 20, anim: 'cower', face: 'shock' },
        },
      },
      {
        line: 'When they cry, the whole street shakes like an earthquake!',
        cam: { type: 'low', a: 'baby', fov: 46, shake: true },
        cast: { baby: { at: [-0.2, -1.0], yaw: 0, anim: 'cry', face: 'angry' } },
      },
      {
        line: `${keeperName} locked the playground because he hated the noise.`,
        cam: medium('keeper'),
        cast: { keeper: { ...keeper, anim: 'point', face: 'angry' } },
        props: { cage: { from: [1.6, 0, 1.6], at: [1.6, 0, 1.6], show: true } },
      },
      {
        line: 'That made the giant baby cry even louder!',
        cam: crashZoomOrClose({}, 'baby'),
        cast: {
          baby: { at: [-0.2, -1.0], yaw: 0, anim: 'cry', face: 'shock' },
          keeper: { ...keeper, anim: 'cower', face: 'shock' },
        },
      },
      {
        line: 'Everyone tried shouting, begging, and hiding in their houses.',
        cam: square,
        cast: {
          crowd1: { at: [-2.4, 1.4], yaw: 0, anim: 'cower', face: 'shock' },
          crowd2: { at: [2.2, 1.4], yaw: 0, anim: 'cower', face: 'shock' },
        },
      },
      {
        line: 'So I rolled out one giant bottle of warm milk.',
        cam: medium('hero'),
        cast: { hero: { from: [2.8, 4.5], at: [1.4, 2.2], yaw: -35, anim: 'walk', face: 'grin' } },
        props: { bottle: { from: [1.0, 0, 1.4], at: [1.0, 0, 1.4], scale: 1.5, show: true } },
      },
      {
        line: 'The giant baby grabbed it and started laughing immediately!',
        cam: { type: 'two', a: 'baby', b: 'hero', dist: 8.6, fov: 50 },
        cast: {
          baby: { at: [-0.5, -0.5], yaw: 20, anim: 'laugh', face: 'grin' },
          hero: { at: [1.6, 1.8], yaw: -155, anim: 'clap', face: 'grin' },
        },
        props: { bottle: { at: [0.2, 0.2, 0.2], scale: 1.4, show: true } },
      },
      {
        line: `Then the baby sneezed and blew ${keeperName} straight into the cage!`,
        cam: { type: 'wide', at: [0.5, 2.6, 10.6], target: [0, 1.8, -0.5], fov: 54, shake: true },
        cast: {
          baby: { at: [-0.5, -0.5], yaw: 0, anim: 'laugh', face: 'grin' },
          keeper: { at: [1.6, 0.4], yaw: 0, anim: 'collapse', face: 'shock' },
        },
        props: { cage: { at: [1.6, 0, 0.4], show: true } },
      },
      {
        line: 'Now the giant baby guards the town park for free.',
        cam: { type: 'pullback', a: 'baby', at: [0.8, 4.5, 11.0], target: [0, 2.2, -3.5], fov: 54 },
        cast: {
          baby: { at: [-0.5, -0.5], yaw: 0, anim: 'cheer', face: 'smile' },
          hero: { at: [2.2, 2.2], yaw: 0, anim: 'wave', face: 'grin' },
        },
      },
    ],
  };
}

function gtaWaitStory(rng, pick, { heroName, keeperName }) {
  const hero = { at: HERO_SPOT, yaw: 0, face: 'grin' };
  const keeper = { at: KEEPER_SPOT, yaw: 0, face: 'smug' };
  return {
    id: 'trending',
    title: 'Waiting For GTA 6',
    shots: [
      {
        line: 'In this town, everyone froze waiting for GTA six.',
        cam: { type: 'whip', a: 'hero', from: -55, to: 18 },
        cast: {
          hero: { from: [2.8, 4.8], at: [0.4, 2.2], yaw: 0, anim: 'run', face: 'shock' },
          crowd1: { at: [-2.2, 1.0], yaw: 15, anim: 'idle', face: 'deadpan' },
          crowd2: { at: [2.4, 0.8], yaw: -20, anim: 'idle', face: 'deadpan' },
        },
        props: { phone: { from: [0.4, 1.1, 2.6], at: [0.4, 1.1, 2.6], show: true } },
      },
      {
        line: 'For three straight years, nobody blinked or moved a muscle.',
        cam: { type: 'top', a: 'crowd1' },
        cast: {
          crowd1: { at: [-2.2, 1.0], yaw: 0, anim: 'idle', face: 'deadpan' },
          crowd2: { at: [2.4, 0.8], yaw: 0, anim: 'idle', face: 'deadpan' },
        },
      },
      {
        line: 'Inside my bedroom, I checked the release countdown every night.',
        place: 'room',
        cam: { type: 'dolly', a: 'hero', side: -24 },
        env: { lighting: 'dusk', place: 'room' },
        cast: { hero: { at: [1.5, -1.8], yaw: -25, anim: 'sit', face: 'sweat' } },
        props: { tv: { at: [1.5, 0, -3.5], show: true } },
      },
      {
        line: `${keeperName} locked every gaming store and charged rent per pixel.`,
        place: 'alley',
        cam: { type: 'low', a: 'keeper', side: 24, roll: -5 },
        env: { lighting: 'night', place: 'alley' },
        cast: { keeper: { at: [-0.8, -0.8], yaw: 0, anim: 'laugh', face: 'smug' } },
        props: { money_stack: { at: [0.9, 0.1, -0.4], show: true } },
      },
      {
        line: 'He bragged that nobody could play before twenty thirty.',
        place: 'alley',
        cam: crashZoomOrClose({}, 'keeper'),
        env: { lighting: 'night', place: 'alley' },
        cast: { keeper: { at: [-0.8, -0.8], yaw: 0, anim: 'point', face: 'smirk' } },
      },
      {
        line: 'So I plugged a giant TV straight into the town square.',
        place: 'city',
        cam: { type: 'pan', a: 'hero', span: 2.6 },
        env: { lighting: 'morning', place: 'city' },
        cast: { hero: { from: [2.5, 4.2], at: [0.6, 2.0], yaw: 0, anim: 'walk', face: 'grin' } },
        props: { tv: { from: [-0.5, 6, -1], at: [-0.5, 0, -1], fall: true, show: true } },
      },
      {
        line: 'I hit play on a fake trailer with max volume.',
        place: 'city',
        cam: closeUp('hero', { side: 22 }),
        cast: { hero: { at: [0.6, 2.0], yaw: 0, anim: 'clap', face: 'grin' } },
        props: { tv: { at: [-0.5, 0, -1], show: true } },
      },
      {
        line: 'The whole town snapped awake and sprinted straight outside!',
        place: 'city',
        cam: { type: 'wide', at: [0.4, 3.6, 10.6], target: [0, 1.6, -2], fov: 56, shake: true },
        cast: {
          crowd1: { from: [-2.4, 1.2], at: [-1.4, -0.2], yaw: 0, anim: 'run', face: 'grin' },
          crowd2: { from: [2.4, 1.0], at: [1.5, -0.3], yaw: 0, anim: 'run', face: 'shock' },
          hero: { at: [0.6, 2.0], yaw: 0, anim: 'laugh', face: 'grin' },
        },
        props: { tv: { at: [-0.5, 0, -1], show: true } },
      },
      {
        line: `${keeperName} dropped his coins running to see the screen!`,
        place: 'city',
        cam: { type: 'two', a: 'hero', b: 'keeper', dist: 8.2 },
        cast: {
          keeper: { from: [-1.5, -2.0], at: [-0.8, 0.2], yaw: 15, anim: 'collapse', face: 'scared' },
          hero: { at: [1.1, 1.4], yaw: -155, anim: 'laugh', face: 'grin' },
        },
        props: { money_stack: { from: [-0.8, 2.5, 0.4], at: [-0.8, 0, 0.4], fall: true, show: true } },
      },
      {
        line: 'When he saw the delay banner, he cried for an hour.',
        place: 'city',
        cam: orbit('keeper'),
        cast: { keeper: { at: [-0.8, 0.2], yaw: 0, anim: 'cry', face: 'sweat' } },
      },
      {
        line: 'At least everybody finally remembered how to go outside.',
        place: 'city',
        cam: { type: 'pullback', a: 'hero', at: [0.8, 4.2, 9.8], target: [0, 2.0, -5], fov: 54 },
        cast: {
          hero: { at: [1.1, 1.4], yaw: 0, anim: 'cheer', face: 'grin' },
          crowd1: { at: [-1.4, -0.2], yaw: 0, anim: 'clap', face: 'smile' },
          crowd2: { at: [1.5, -0.3], yaw: 0, anim: 'wave', face: 'smile' },
        },
      },
      {
        line: 'Now we just wait for the next trailer together.',
        place: 'plaza',
        cam: closeUp('hero', { side: -20 }),
        cast: { hero: { at: [1.1, 1.4], yaw: 0, anim: 'shrug', face: 'smirk' } },
      },
    ],
  };
}

// One Day in This Town: the hand-authored template (six shots, dawn -> noon
// -> dusk -> lamplight, word-tied faces and palettes) as an automatic family.
// It mirrors the in-this-town main film's structure inside the daily factory:
// the story, voices and upload stay fully automatic, the directing is fixed.
function towndayStory(rng, pick) {
  const BAKER = [-3.4, -7.2];
  return {
    id: 'townday',
    title: pick(['One Day in This Town', "The Baker's Day", 'A Day in This Town']),
    castExtra: {
      hero: { skin: '#f1c27d', shirt: '#2f4a6b', pants: '#1e2533', hair: '#1f1a17', hairStyle: 'cap', height: 1.0, topKind: 'tee', face: 'grin' },
    },
    shots: [
      {
        line: pick(['In this town, the bakery opens before the sun.', 'In this town, dawn smells like warm bread.']),
        cam: gate,
        env: { lighting: 'dawn' },
        cast: {
          hero: { at: BAKER, yaw: 0, anim: 'wave', face: 'grin' },
          crowd1: { at: [2.5, -4], yaw: 0, face: 'smile' },
        },
      },
      {
        line: 'The baker waves at the waking street.',
        cam: closeUp('hero'),
        env: { lighting: 'dawn' },
        cast: { hero: { at: BAKER, yaw: 0, anim: 'wave', face: 'smile' } },
      },
      {
        line: 'First comes the smell of warm bread.',
        cam: medium('crowd1'),
        env: { lighting: 'dawn' },
        cast: {
          crowd1: { at: [1.8, -3], yaw: 0, face: 'smile' },
          hero: { at: BAKER, yaw: 0, face: 'grin' },
        },
      },
      {
        line: pick(['At noon, everybody hurries past his door.', 'By noon the whole street is rushing.']),
        cam: crowdCam,
        env: { lighting: 'noon' },
        cast: {
          crowd1: { from: [-6, -2.5], at: [5.5, -2.5], yaw: 90, anim: 'walk', face: 'flat' },
          crowd2: { from: [6, -1], at: [-5, -1], yaw: -90, anim: 'walk', face: 'flat' },
          hero: { at: BAKER, yaw: 0, face: 'smile' },
        },
      },
      {
        line: 'He waves at every single one of them.',
        cam: medium('hero'),
        env: { lighting: 'noon' },
        cast: { hero: { at: BAKER, yaw: 0, anim: 'wave', face: 'smile' } },
      },
      {
        line: 'By dusk, the street is empty again.',
        cam: square,
        env: { lighting: 'dusk' },
        cast: { hero: { at: BAKER, yaw: 0, face: 'deadpan' } },
      },
      {
        line: 'The lamps come on, one by one.',
        cam: medium('hero'),
        env: { lighting: 'dusk' },
        cast: { hero: { at: BAKER, yaw: 0, anim: 'point', face: 'shock' } },
      },
      {
        line: 'Then every window in town lights up.',
        cam: { type: 'wide', at: [0, 3.4, 10.8], target: [0, 2.2, -6], fov: 52 },
        env: { lighting: 'night' },
        cast: {
          hero: { at: BAKER, yaw: 0, anim: 'point', face: 'grin' },
          crowd1: { at: [2.5, -4], yaw: 0, face: 'shock' },
        },
      },
      {
        line: pick(['And he waves goodbye in the lamplight.', 'And the baker waves the day goodbye.']),
        cam: closeUp('hero'),
        env: { lighting: 'night' },
        cast: { hero: { at: BAKER, yaw: 0, anim: 'wave', face: 'smile' } },
      },
    ],
  };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
