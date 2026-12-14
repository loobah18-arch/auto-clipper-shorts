// Fetches copyright-safe real-life historical photos from Wikipedia & Wikimedia Commons
// and matches them strictly to the spoken narration line that mentions each subject.

const UA = 'BlocktownDocShorts/1.0 (https://github.com/loobah18-arch/auto-clipper-shorts)';

const BAD_FILE_RE = /(?:^file:.*\.(?:svg|pdf|tif|tiff|webp|gif|ogg|ogv|webm|djvu)$|logo|icon|flag|symbol|wikimedia|commons-logo|ambox|padlock|edit|arrow|blank|locator|stub|map_of|coat_of_arms|seal_of|signature|diagram|chart|clipart|silhouette|aviacionavion)/i;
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
  'never', 'moved', 'boston', 'isabella', 'stewart', 'gardner', 'crime', 'heist', 'theft',
  'said', 'told', 'knew', 'seen', 'saw', 'look', 'looked', 'room', 'hall', 'wing', 'door', 'wall',
  'july', 'june', 'march', 'april', 'january', 'february', 'august', 'september', 'october', 'november', 'december',
]);

const TOPIC_SYNONYMS = [
  [/\b(empty frames?|blank frames?|cut .* out|missing paintings?|where .* hung)\b/i, ['empty', 'frames']],
  [/\bvermeer\b/i, ['vermeer', 'concert']],
  [/\brembrandt\b/i, ['rembrandt', 'galilee', 'gentleman']],
  [/\bdegas\b/i, ['degas', 'jockeys', 'sortie', 'soiree', 'cortege']],
  [/\bmona lisa\b/i, ['mona', 'lisa']],
  [/\b(flinck|obelisk)\b/i, ['flinck', 'obelisk', 'landscape']],
  [/\b(boston museum|museum building|museum exterior|locked museum|gardner museum|louvre|fenway|courtyard)\b/i, ['building', 'fenway', 'court', 'interior', 'museum']],
  [/\b(alcatraz|cellblock|island prison|san francisco bay)\b/i, ['alcatraz', 'cellblock', 'island', 'prison']],
  [/\b(dummy head|fake head|papier|soap head)\b/i, ['dummy', 'head', 'heads']],
  [/\b(vent|grille|grate|tunnel|utility corridor|utility shaft|shaft)\b/i, ['vent', 'corridor', 'utility', 'tunnel', 'grille']],
  [/\b(wanted|poster|fugitive|anglin|brothers)\b/i, ['wanted', 'anglin', 'clarence', 'john']],
  [/\b(boeing|727|airliner|plane|aircraft|flight 305|airstairs|rear stairs)\b/i, ['boeing', '727', 'plane', 'aircraft', 'airstair', 'airstairs', 'flight']],
  [/\b(stewardess|crew|passengers|flight crew)\b/i, ['crew', 'northwest', 'flight']],
  [/\b(composite sketch|fbi sketch|sketch of|artist sketch)\b/i, ['sketch', 'composite']],
  [/\b(tena bar|ransom bills|buried bills|cash bills|money|ransom)\b/i, ['bills', 'money', 'tena', 'ransom']],
  [/\b(ticket|boarding pass)\b/i, ['ticket', 'plane']],
  [/\b(taman shud|rubaiyat|poetry scrap|secret code|cipher|cryptogram|scrambled)\b/i, ['taman', 'shud', 'rubaiyat', 'cipher', 'cryptogram', 'zodiac', 'code']],
  [/\b(somerton beach|beach|death site)\b/i, ['somerton', 'beach', 'death', 'site']],
  [/\b(lighthouse|flannan)\b/i, ['lighthouse', 'flannan']],
  [/\b(eiffel tower)\b/i, ['eiffel', 'tower']],
  [/\b(mail train|royal mail|locomotive|railway)\b/i, ['train', 'locomotive', 'railway']],
  [/\b(vault|safe|bank|deposit|diamond|antwerp|hatton|baker street)\b/i, ['vault', 'bank', 'safe', 'diamond', 'antwerp', 'hatton', 'baker']],
  [/\b(burial|grave|cemetery)\b/i, ['burial', 'grave']],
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

const MAP_OR_DOC_RE = /\b(map|ticket|letter|note|cipher|sketch|poster|document|manifest|book|page|scrap|card|newspaper|composite|wanted|passport|check|log)\b/i;

export function extractPhotoYear(text = '') {
  const m = String(text || '').match(/\b(18\d{2}|19\d{2}|20[0-2]\d)\b/);
  return m ? m[1] : '';
}

export function cleanPhotoCaption(fileTitle = '') {
  const base = String(fileTitle || '')
    .replace(/^File:/i, '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/\s*\(cropped\)\s*/gi, '')
    .replace(/[_"]+/g, ' ')
    .replace(/\s*\(\d{6,}\)\s*/g, '')
    .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+20\d{2}\s+/gi, '')
    .replace(/\b([a-z]{4,})map\b/gi, (m, stem) => (/^(?:road|mind|heat|site|home|star|sub|re)$/i.test(stem) ? m : `${stem} Map`))
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  if (base.length <= 74) return base;
  const cut = base.slice(0, 71);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim()}...`;
}

export function isOpenLicense(licenseText = '') {
  const txt = String(licenseText || '').trim();
  if (!txt) return false;
  if (BLOCKED_LICENSE_RE.test(txt)) return false;
  return SAFE_LICENSE_RE.test(txt);
}

function parseCommonsPages(pages = {}, existingTitles = new Set(), maxPhotos = 16, startIdx = 0, leadFile = '') {
  const out = [];
  for (const p of Object.values(pages || {})) {
    const rawTitle = String(p?.title || '');
    if (!rawTitle || existingTitles.has(rawTitle.toLowerCase()) || BAD_FILE_RE.test(rawTitle)) continue;
    const rawStem = rawTitle.replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').trim();
    if (/^[a-zA-Z]{11,}$/.test(rawStem) && !/[a-z][A-Z]/.test(rawStem)) continue;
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

    const desc = stripHtml(info.extmetadata?.ImageDescription?.value || '');
    const caption = cleanPhotoCaption(rawTitle);
    const url = info.thumburl || info.url;
    if (!url) continue;

    existingTitles.add(rawTitle.toLowerCase());
    const isLead = Boolean(leadFile && rawTitle.toLowerCase().includes(leadFile.replace(/_/g, ' ')));
    const photoYear = extractPhotoYear(caption) || extractPhotoYear(desc);
    const isMapOrDoc = MAP_OR_DOC_RE.test(caption);
    out.push({
      id: `rp_${startIdx + out.length + 1}`,
      title: rawTitle,
      caption,
      credit: `Wikimedia Commons • ${license}`,
      license,
      url,
      width: w,
      height: h,
      isLead,
      isMapOrDoc,
      ...(photoYear ? { photoYear } : {}),
      titleKeywords: tokenize(caption),
      keywords: tokenize(`${caption} ${desc}`),
    });
    if (startIdx + out.length >= maxPhotos) break;
  }
  return out;
}

export async function fetchCasePhotos(caseInfo = {}, { maxPhotos = 16, allowNetwork = true } = {}) {
  if (!allowNetwork) return [];
  const wikiTitle = String(caseInfo.wikiTitle || '').trim();
  const fallbackQuery = String(caseInfo.title || wikiTitle.replace(/_/g, ' ')).trim();
  if (!wikiTitle && !fallbackQuery) return [];

  const photos = [];
  const seenTitles = new Set();

  try {
    // 1. Primary: images embedded directly inside the Wikipedia article for this real case
    if (wikiTitle) {
      const wpUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(wikiTitle)}&prop=images|pageimages&imlimit=50&pithumbsize=900&format=json`;
      const wpRes = await fetch(wpUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
      if (wpRes.ok) {
        const wpJson = await wpRes.json();
        const page = Object.values(wpJson?.query?.pages || {})[0];
        const leadFile = String(page?.pageimage || '').toLowerCase();
        const titles = (page?.images || [])
          .map((x) => String(x?.title || ''))
          .filter((t) => /\.(jpg|jpeg|png)$/i.test(t) && !BAD_FILE_RE.test(t))
          .slice(0, 35);
        if (titles.length) {
          const cmUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles.join('|'))}&prop=imageinfo&iiprop=url|extmetadata|mime|size&iiurlwidth=800&format=json`;
          const cmRes = await fetch(cmUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
          if (cmRes.ok) {
            const cmJson = await cmRes.json();
            photos.push(...parseCommonsPages(cmJson?.query?.pages, seenTitles, maxPhotos, photos.length, leadFile));
          }
        }
      }
    }

    // 2. Secondary expansion: direct Wikimedia Commons search when article yielded fewer than 8 photos
    if (photos.length < 8 && fallbackQuery) {
      const q = wikiTitle ? wikiTitle.replace(/_/g, ' ') : fallbackQuery;
      const srUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrnamespace=6&gsrlimit=18&prop=imageinfo&iiprop=url|extmetadata|mime|size&iiurlwidth=800&format=json`;
      const srRes = await fetch(srUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
      if (srRes.ok) {
        const srJson = await srRes.json();
        const extra = parseCommonsPages(srJson?.query?.pages, seenTitles, maxPhotos, photos.length);
        const queryTokens = new Set([...tokenize(q), ...tokenize(fallbackQuery), ...(caseInfo.year ? [String(caseInfo.year)] : [])]);
        // Guard against unrelated same-name towns/people in broad Commons search results
        const filtered = extra.filter((p) => {
          const allWords = new Set([...p.keywords, ...(caseInfo.year && String(p.caption).includes(String(caseInfo.year)) ? [String(caseInfo.year)] : [])]);
          let hits = 0;
          for (const qt of queryTokens) {
            if (allWords.has(qt)) hits++;
          }
          return hits >= 2;
        });
        photos.push(...filtered.slice(0, maxPhotos - photos.length));
      }
    }
  } catch (err) {
    console.warn(`[photos] fetch warning for "${fallbackQuery}": ${err?.message || err}`);
    return photos;
  }
  return photos;
}

function buildGenericCaseTokens(caseInfo = {}) {
  const raw = `${caseInfo.title || ''} ${String(caseInfo.wikiTitle || '').replace(/_/g, ' ')}`;
  return new Set(tokenize(raw).filter((w) => !['plane', 'flight', 'ticket', 'money', 'vault', 'prison', 'beach', 'tower', 'train', 'museum', 'sketch', 'radio', 'mail'].includes(w)));
}

export function scorePhotoForLine(line = '', photo = {}, caseTokens = new Set()) {
  const lowerLine = String(line || '').toLowerCase();
  const lineTokens = new Set(tokenize(line));
  const titleKw = new Set(photo.titleKeywords || tokenize(photo.caption || ''));
  const descKw = new Set(photo.keywords || []);
  let specificTitleMatch = false;
  let score = 0;

  // Direct object/subject title hits are required; generic case-name words (e.g. "cooper", "alcatraz") alone never steal a photo early.
  for (const tok of lineTokens) {
    if (titleKw.has(tok)) {
      if (caseTokens.has(tok)) {
        score += 1;
      } else {
        score += 6;
        specificTitleMatch = true;
      }
    } else if (descKw.has(tok)) {
      score += 1;
    }
  }

  const capLower = String(photo.caption || '').toLowerCase();
  for (const [lineRe, synWords] of TOPIC_SYNONYMS) {
    if (lineRe.test(lowerLine)) {
      const titleHits = synWords.filter((w) => titleKw.has(w) || capLower.includes(w));
      if (titleHits.length) {
        score += 5 + Math.min(4, titleHits.length * 2);
        specificTitleMatch = true;
      }
    }
  }
  // Never show a photo purely from unrelated description words or just repeating the case's name
  return specificTitleMatch ? score : 0;
}

export function matchPhotosToShots(shots = [], photos = [], caseInfo = {}) {
  const assigned = new Map();
  if (!Array.isArray(shots) || !Array.isArray(photos) || !photos.length) return assigned;

  const caseTokens = buildGenericCaseTokens(caseInfo);
  // Score every eligible (shot, photo) pair and assign globally best-first so
  // exact-match lines always win their photo over weaker nearby mentions.
  const candidates = [];
  for (let i = 0; i < shots.length; i++) {
    const sh = shots[i];
    const idx = sh.index ?? i;
    // Keep opening hook (0) in 3D and never cover sprinting or bound-rope shots.
    if (idx < 1) continue;
    const line = String(sh.line || '');
    if (RUN_VERB_RE.test(line) || BOUND_VERB_RE.test(line)) continue;
    for (const p of photos) {
      const sc = scorePhotoForLine(line, p, caseTokens);
      if (sc >= 4) candidates.push({ idx, photo: p, score: sc, lead: Boolean(p.isLead) });
    }
  }
  candidates.sort((a, b) => (b.score - a.score) || (Number(b.lead) - Number(a.lead)) || (a.idx - b.idx));

  const usedIds = new Set();
  const usedShots = [];
  for (const cand of candidates) {
    if (usedIds.has(cand.photo.id)) continue;
    if (usedShots.some((sIdx) => Math.abs(cand.idx - sIdx) < 2)) continue;
    assigned.set(cand.idx, cand.photo);
    usedIds.add(cand.photo.id);
    usedShots.push(cand.idx);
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
        if (!res.ok) {
          console.warn(`[photos] skipped "${photo.caption}" (HTTP ${res.status})`);
          continue;
        }
        const mime = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
        if (!/^image\/(jpeg|png)$/i.test(mime)) continue;
        const buf = Buffer.from(await res.arrayBuffer());
        if (!buf.length || buf.length > maxBytes) {
          console.warn(`[photos] skipped "${photo.caption}" (size ${buf.length} bytes)`);
          continue;
        }
        realPhotos[photo.id] = {
          dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
          caption: photo.caption,
          credit: photo.credit,
          title: photo.title,
          isMapOrDoc: Boolean(photo.isMapOrDoc),
          ...(photo.photoYear ? { photoYear: photo.photoYear } : {}),
        };
        fetchedIds.add(photo.id);
      } catch (err) {
        console.warn(`[photos] download failed for "${photo.caption}": ${err?.message || err}`);
        continue;
      }
    }
    if (realPhotos[photo.id]) {
      realPhotoByShot[shotIdx] = photo.id;
    }
  }

  return { realPhotos, realPhotoByShot };
}
