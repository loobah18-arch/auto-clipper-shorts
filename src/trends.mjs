import fs from 'node:fs';
import path from 'node:path';

// Curated evergreen viral/gaming/meme hooks so offline or rate-limited runs still feel fresh.
const EVERGREEN_TRENDS = [
  { topic: 'GTA 6 release hype', angle: 'everyone in town freezes until GTA 6 actually drops' },
  { topic: 'AI taking over daily jobs', angle: 'a robot replaces every person who blinks first' },
  { topic: 'Viral TikTok 24-hour challenge', angle: 'you have to say yes to every dare for one day' },
  { topic: 'Roblox Dress to Impress fashion craze', angle: 'anyone wearing the wrong color gets launched into space' },
  { topic: 'Speedrunning everything in real life', angle: 'taking more than ten seconds to finish anything shrinks your house' },
  { topic: 'Pay-to-win video game microtransactions', angle: 'even opening your front door costs one shiny coin' },
  { topic: 'Viral invisible prank trend', angle: 'everyone pretends the main kid turned completely invisible' },
  { topic: 'Minecraft hardcore one-life rule', angle: 'breaking a single rule resets your whole neighborhood' },
  { topic: 'Algorithm followers controlling life', angle: 'your floating follower number decides how tall you grow' },
  { topic: 'Mystery midnight livestream dare', angle: 'every like makes a giant prop drop from the sky' },
];

const BLOCKED_RE = /\b(nsfw|porn|murder|suicide|kill|death|rape|drug|cocaine|trump|biden|election|war|israel|gaza|ukraine|nazi|terror)\b/i;

function cleanTopic(raw) {
  return String(raw || '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[^a-zA-Z0-9 .,!?'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeTopic(text) {
  const t = cleanTopic(text);
  if (t.length < 6 || t.length > 90) return null;
  if (BLOCKED_RE.test(t)) return null;
  return t;
}

async function fetchRedditTrends() {
  const subs = ['gaming', 'roblox', 'memes'];
  const out = [];
  for (const sub of subs) {
    try {
      const res = await fetch(`https://www.reddit.com/r/${sub}/hot.json?limit=8`, {
        headers: { 'User-Agent': 'blocktown-story-bot/1.0' },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      for (const child of json?.data?.children || []) {
        const d = child?.data;
        if (!d || d.stickied || d.over_18) continue;
        const t = safeTopic(d.title);
        if (t) out.push({ source: `reddit/${sub}`, topic: t });
      }
    } catch {
      // ignore network failure
    }
  }
  return out;
}

async function fetchGoogleTrends() {
  try {
    const res = await fetch('https://trends.google.com/trending/rss?geo=US', {
      headers: { 'User-Agent': 'blocktown-story-bot/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const out = [];
    const re = /<title>(?:<!\[CDATA\[)?([^<\]]+)(?:\]\]>)?<\/title>/gi;
    let m;
    while ((m = re.exec(xml)) !== null) {
      const raw = m[1];
      if (/daily search trends/i.test(raw)) continue;
      const t = safeTopic(raw);
      if (t) out.push({ source: 'google-trends', topic: t });
    }
    return out.slice(0, 10);
  } catch {
    return [];
  }
}

export function loadRecentHistory(stateFile) {
  if (!stateFile || !fs.existsSync(stateFile)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function saveStoryHistory(stateFile, entry) {
  if (!stateFile) return;
  const hist = loadRecentHistory(stateFile);
  hist.push({ ...entry, at: new Date().toISOString() });
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(hist.slice(-30), null, 2) + '\n');
}

export async function pickDailyTrend(seed = 7, { stateFile, allowNetwork = true } = {}) {
  const recent = loadRecentHistory(stateFile);
  const recentTopics = new Set(recent.map((r) => String(r.trend || '').toLowerCase()));

  let live = [];
  if (allowNetwork) {
    const [reddit, google] = await Promise.all([fetchRedditTrends(), fetchGoogleTrends()]);
    const funGoogle = google.filter((x) => /\b(game|gaming|roblox|minecraft|gta|fortnite|movie|viral|meme|ai|robot|challenge|video|tiktok|youtube|iphone|switch)\b/i.test(x.topic));
    const pool = reddit.length ? [...reddit, ...funGoogle] : funGoogle;
    live = pool.filter((x) => !recentTopics.has(x.topic.toLowerCase()));
  }

  if (live.length > 0) {
    const pick = live[Math.abs(seed) % live.length];
    return { ...pick, mode: 'trending-live' };
  }

  const unusedEvergreen = EVERGREEN_TRENDS.filter((x) => !recentTopics.has(x.topic.toLowerCase()));
  const pool = unusedEvergreen.length ? unusedEvergreen : EVERGREEN_TRENDS;
  const chosen = pool[Math.abs(seed) % pool.length];
  return { source: 'evergreen', topic: chosen.topic, angle: chosen.angle, mode: 'trending-evergreen' };
}
