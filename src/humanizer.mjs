// Integrates blader/humanizer (v5.0) AI-prose cleanup rules into script generation
// and deterministic post-processing while strictly preserving facts, names, dates, and quotes.

export const HUMANIZER_PROMPT_RULES = `
HUMANIZER STYLE RULES (blader/humanizer — STRICT):
- Write like a real person talking plainly. Keep every real name, date, number, and event exact.
- NEVER use "not just X, but Y", "less X, more Y", "rather than simply", or fake negative contrasts.
- NEVER end with cheesy moral one-liners ("Let that sink in", "That is the real win", "This matters because", "Ultimately").
- NEVER use empty deep metaphors ("at its core", "what really matters", "the deeper issue", "the architecture of", "the currency of").
- NEVER open with staged hype ("Let's dive in", "Here's the thing", "Honestly?", "I'm thrilled to").
- NEVER overuse em-dashes, stacked hedges ("could potentially", "might arguably"), or forced 3-item lists.
- Replace stock AI words ("crucial", "pivotal", "delve", "enduring", "intricate", "landscape", "meaningful", "quietly", "robust", "showcase", "tapestry", "testament", "underscore", "haunting", "lingers") with concrete actions.
- Prefer "is", "are", or "has" over "serves as", "stands as", "boasts", or "features".
- Vary how consecutive sentences start instead of repeating the same opener twice in a row.
`.trim();

const AI_WORD_REPLACEMENTS = [
  [/\b(?:serves|stands)\s+as\b/gi, 'is'],
  [/\b(?:boasts|features)\b/gi, 'has'],
  [/\badditionally,?\s*/gi, ''],
  [/\bcould potentially\b/gi, 'might'],
  [/\bmight arguably\b/gi, 'may'],
  [/\b(?:at its core|what really matters|the deeper issue)\b,?\s*/gi, ''],
  [/^(?:let'?s dive in|here'?s the thing|the part nobody tells you|honestly\?)[:,!.\s]+/i, ''],
  [/,?\s*\b(?:let that sink in|that is the real win|that'?s the real story|ultimately,?)\b[.!]*/gi, ''],
  [/\bnot just\s+([^,]+),\s*but\s+/gi, ''],
  [/\b(?:pivotal|crucial)\b/gi, 'key'],
  [/\bdelve(?:d|s)?\s+into\b/gi, 'checked'],
  [/\bintricate\b/gi, 'complex'],
  [/\bquietly\b\s*/gi, ''],
  [/\brobust\b/gi, 'strong'],
  [/\b(?:testament|tapestry|landscape|underscore[ds]?)\b/gi, 'proof'],
];

export function humanizeLine(raw = '') {
  let text = String(raw || '').trim();
  if (!text) return '';

  // Protect direct quoted dialogue inside double quotes
  const quotes = [];
  text = text.replace(/"([^"]*)"/g, (_, inner) => {
    quotes.push(inner);
    return `__Q${quotes.length - 1}__`;
  });

  // Replace excessive em-dash chains with clean commas
  text = text.replace(/\s*[—–]\s*/g, ', ');

  for (const [re, repl] of AI_WORD_REPLACEMENTS) {
    text = text.replace(re, repl);
  }

  text = text
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,!?])/g, '$1')
    .replace(/^[,.\s]+/, '')
    .trim();

  if (text) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }

  // Restore exact direct quotes untouched
  text = text.replace(/__Q(\d+)__/g, (_, i) => `"${quotes[Number(i)]}"`);
  return text;
}

export function humanizeLinesSequence(lines = []) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    let cur = humanizeLine(lines[i]);
    // Break consecutive repeated sentence openers like "He ... / He ..." when possible
    if (i > 0 && out[i - 1]) {
      const prevFirst = out[i - 1].split(/\s+/)[0]?.toLowerCase();
      const curWords = cur.split(/\s+/);
      const curFirst = curWords[0]?.toLowerCase();
      if (prevFirst && curFirst === prevFirst && ['he', 'she', 'they', 'we', 'police', 'agents'].includes(curFirst) && curWords.length > 3) {
        cur = `Next, ${curFirst} ${curWords.slice(1).join(' ')}`;
      }
    }
    out.push(cur);
  }
  return out;
}
