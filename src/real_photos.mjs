// Fetches copyright-safe real-life historical photos from Wikipedia & Wikimedia Commons
// and matches them strictly to the spoken narration line that mentions each subject.

const UA = 'BlocktownDocShorts/1.0 (https://github.com/loobah18-arch/auto-clipper-shorts)';

const BAD_FILE_RE = /(?:^file:.*\.(?:svg|pdf|tif|tiff|webp|gif|ogg|ogv|webm|djvu)$|logo|icon|flag|symbol|wikimedia|commons-logo|ambox|padlock|edit|arrow|blank|locator|stub|map_of|coat_of_arms|seal_of|signature|diagram|chart)/i;
const SAFE_LICENSE_RE = /\b(public domain|pd[- ]|cc0|cc[- ]?by(?:[- ]?sa)?(?:[- ]?\d\.\d)?|creative commons)\b/i;
const BLOCKED_LICENSE_RE = /\b(fair use|non-free|copyrighted|all rights reserved|nc|nd)\b/i;
const RUN_VERB_RE = /\b(ran|run|running|sprint|sprinted|sprinting|dash|dashed|rushed|bolted|fled|chased|chasing)\b/i;
const BOUND_VERB_RE = /\b(bound|tied|cuffed|restrained|roped|shackled)\b/i;

const STOPWORDS = new Set([
  'file', 'from', 'with', 'that', 'this', 'have', 'been', 'were', 'what', 'when', 'where', 'which',
  'into', 'over', 'under', 'after', 'before', 'about', 'their', 'there', 'they', 'them', 'then',
  'than', 'also', 'some', 'more', 'most', 'only', 'very', 'just', 'like', 'made', 'took', 'used',
  'found', 'left', 'came', 'went', 'back', 'down', 'away', 'your', 'will', 'would', 'could', 'should',
  'image', 'photo', 'photograph', 'picture', 'view', 'cropped', 'original', 'version', 'stolen',
  'provided', 'federal', 'bureau', 'investigation', 'assist', 'case', 'page', 'commons', 'wikimedia',
  'wikipedia', 'here', 'does', 'didn', 'wasn', 'couldn', 'wouldn', 'once', 'unsolved', 'reward',
  'police', 'remains', 'mystery', 'thieves', 'suspect', 'witness', 'night', 'hours', 'years',
  'still', 'behind', 'grabbed', 'inside', 'outside', 'single', 'dark', 'cold', 'real', 'fake',
  'never', 'moved', 'empty', 'boston', 'isabella', 'stewart', 'gardner', 'crime', 'heist', 'theft',
  'said', 'told', 'knew', 'seen', 'saw', 'look', 'looked', 'room', 'hall', 'wing', 'door', 'wall',
]);

const TOPIC_SYNONYMS = [
  [/\b(empty frames?|blank frames?|cut .* out|missing paintings?|where .* hung)\b/i, ['empty', 'frames']],
  [/\bvermeer\b/i, ['vermeer', 'concert']],
  [/\brembrandt\b/i, ['rembrandt', 'galilee', 'gentleman']],
  [/\bdegas\b/i, ['degas', 'jockeys', 'sortie']],
  [/\bmona lisa\b/i, ['mona', 'lisa']],
  [/\b(boston museum|museum building|museum exterior|locked museum|gardner museum|louvre)\b/i, ['building', 'fenway', 'court', 'interior', 'museum']],
  [/\b(alcatraz|cellblock|island prison)\b/i, ['alcatraz', 'cellblock', 'island', 'prison']],
  [/\b(dummy head|fake head|papier)\b/i, ['dummy', 'head', 'heads']],
  [/\b(boeing|727|airliner|plane|flight 305|airstairs)\b/i, ['boeing', '727', 'plane', 'aircraft', 'airstairs']],
  [/\b(composite sketch|fbi sketch|sketch of)\b/i, ['sketch', 'composite']],
  [/\b(tena bar|ransom bills|buried bills|cash bills)\b/i, ['bills', 'money', 'tena', 'ransom']],
  [/\b(taman shud|rubaiyat|poetry scrap|secret code|cipher|cryptogram)\b/i, ['taman', 'shud', 'rubaiyat', 'cipher', 'cryptogram', 'zodiac']],
  [/\b(somerton beach|beach)\b/i, ['somerton', 'beach']],
  [/\b(lighthouse|flannan)\b/i, ['lighthouse', 'flannan']],
  [/\b(eiffel tower)\b/i, ['eiffel', 'tower']],
  [/\b(mail train|royal mail|locomotive)\b/i, ['train', 'locomotive', 'railway']],
];

function stripHtml(s = '') {
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
}

function tokenize(text = '') {
  return [...new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
  )];
}

export function cleanPhotoCaption(fileTitle = '') {
  const base = String(fileTitle || '')
    .replace(/^File:/i, '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/\s*\(cropped\)\s*/gi, '')
    .replace(/[_"]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (base.length <= 52) return base;
  return `${base.slice(0, 49).trim()}...`;
}

export function isOpenLicense(licenseText = '') {
  const txt = String(licenseText || '').trim();
  if (!txt) return false;
  if (BLOCKED_LICENSE_RE.test(txt)) return false;
  return SAFE_LICENSE_RE.test(txt);
}

export async function fetchCasePhotos(caseInfo = {}, { maxPhotos = 10, allowNetwork = true } = {}) {
  if (!allowNetwork) return [];
  const wikiTitle = String(caseInfo.wikiTitle || '').trim();
  if (!wikiTitle) return [];

  try {
    const wpUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(wikiTitle)}&prop=images|pageimages&imlimit=30&pithumbsize=900&format=json`;
    const wpRes = await fetch(wpUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
    if (!wpRes.ok) return [];
    const wpJson = await wpRes.json();
    const page = Object.values(wpJson?.query?.pages || {})[0];
    if (!page) return [];

    const leadFile = String(page.pageimage || '').toLowerCase();
    const titles = (page.images || [])
      .map((x) => String(x?.title || ''))
      .filter((t) => /\.(jpg|jpeg|png)$/i.test(t) && !BAD_FILE_RE.test(t))
      .slice(0, 20);
    if (!titles.length) return [];

    const cmUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles.join('|'))}&prop=imageinfo&iiprop=url|extmetadata|mime|size&iiurlwidth=800&format=json`;
    const cmRes = await fetch(cmUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
    if (!cmRes.ok) return [];
    const cmJson = await cmRes.json();

    const photos = [];
    for (const p of Object.values(cmJson?.query?.pages || {})) {
      const info = p?.imageinfo?.[0];
      if (!info) continue;
      if (!/^image\/(jpeg|png)$/i.test(info.mime || '')) continue;
      const w = Number(info.width) || 0;
      const h = Number(info.height) || 0;
      if (w < 400 || h < 300) continue;
      const ratio = w / h;
      if (ratio < 0.45 || ratio > 2.3) continue;

      const license = stripHtml(info.extmetadata?.LicenseShortName?.value || '');
      if (!isOpenLicense(license)) continue;

      const rawTitle = String(p.title || '');
      const desc = stripHtml(info.extmetadata?.ImageDescription?.value || '');
      const caption = cleanPhotoCaption(rawTitle);
      const url = info.thumburl || info.url;
      if (!url) continue;

      const isLead = Boolean(leadFile && rawTitle.toLowerCase().includes(leadFile.replace(/_/g, ' ')));
      const id = `rp_${photos.length + 1}`;
      photos.push({
        id,
        title: rawTitle,
        caption,
        credit: `Wikimedia Commons • ${license}`,
        license,
        url,
        width: w,
        height: h,
        isLead,
        titleKeywords: tokenize(caption),
        keywords: tokenize(`${caption} ${desc}`),
      });
      if (photos.length >= maxPhotos) break;
    }
    return photos;
  } catch {
    return [];
  }
}

export function scorePhotoForLine(line = '', photo = {}) {
  const lowerLine = String(line || '').toLowerCase();
  const lineTokens = new Set(tokenize(line));
  const titleKw = new Set(photo.titleKeywords || tokenize(photo.caption || ''));
  const descKw = new Set(photo.keywords || []);
  let score = 0;

  // Direct title hits are far stronger than incidental description hits
  for (const tok of lineTokens) {
    if (titleKw.has(tok)) score += 6;
    else if (descKw.has(tok)) score += 1;
  }

  for (const [lineRe, synWords] of TOPIC_SYNONYMS) {
    if (lineRe.test(lowerLine)) {
      const capLower = String(photo.caption || '').toLowerCase();
      const titleHits = synWords.filter((w) => titleKw.has(w) || capLower.includes(w));
      if (titleHits.length) score += 5 + Math.min(4, titleHits.length * 2);
    }
  }
  return score;
}

export function matchPhotosToShots(shots = [], photos = []) {
  const assigned = new Map();
  if (!Array.isArray(shots) || !Array.isArray(photos) || !photos.length) return assigned;

  const usedIds = new Set();
  let lastShotIdx = -99;

  for (let i = 0; i < shots.length; i++) {
    const sh = shots[i];
    const idx = sh.index ?? i;
    // Keep opening hook (0) in 3D, never cover sprinting or bound-rope shots, leave breathing room.
    if (idx < 1 || idx - lastShotIdx < 2) continue;
    const line = String(sh.line || '');
    if (RUN_VERB_RE.test(line) || BOUND_VERB_RE.test(line)) continue;

    let bestPhoto = null;
    let bestScore = 0;
    for (const p of photos) {
      if (usedIds.has(p.id)) continue;
      const sc = scorePhotoForLine(line, p);
      if (sc > bestScore) {
        bestScore = sc;
        bestPhoto = p;
      }
    }

    // Strict threshold: show ONLY when narration literally names what's pictured in the photo title.
    if (bestPhoto && bestScore >= 5) {
      assigned.set(idx, bestPhoto);
      usedIds.add(bestPhoto.id);
      lastShotIdx = idx;
    }
  }
  return assigned;
}

export async function downloadMatchedPhotos(shotPhotoMap = new Map(), { maxBytes = 750_000 } = {}) {
  const realPhotos = {};
  const realPhotoByShot = {};
  const fetchedIds = new Set();

  for (const [shotIdx, photo] of shotPhotoMap.entries()) {
    if (!photo?.id || !photo?.url) continue;
    if (!fetchedIds.has(photo.id)) {
      try {
        const res = await fetch(photo.url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
        if (!res.ok) continue;
        const mime = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
        if (!/^image\/(jpeg|png)$/i.test(mime)) continue;
        const buf = Buffer.from(await res.arrayBuffer());
        if (!buf.length || buf.length > maxBytes) continue;
        realPhotos[photo.id] = {
          dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
          caption: photo.caption,
          credit: photo.credit,
          title: photo.title,
        };
        fetchedIds.add(photo.id);
      } catch {
        continue;
      }
    }
    if (realPhotos[photo.id]) {
      realPhotoByShot[shotIdx] = photo.id;
    }
  }

  return { realPhotos, realPhotoByShot };
}
