// Full integration of blader/humanizer (v5.0.0) AI-prose cleanup rules.
// Protects direct quotations, names, dates, numbers, and factual accuracy while
// stripping AI tells, melodrama, forced closers, stock words, and repeated rhythm.

export const HUMANIZER_PROMPT_RULES = `
HUMANIZER v5.0 RULES (blader/humanizer — STRICT):
Start with the reader: write as a real person recounting what happened to a friend in plain spoken English.
Protect verbatim: keep every direct quote, proper name, date, number, ranking, and real fact unchanged. Never invent details.

A. Staging instead of stating:
- Cut "not just X, but Y", "less X, more Y", "rather than simply", or invented negative contrasts.
- Cut one-line moral closers and dramatic endings ("Let that sink in", "That is the real win", "the sky kept the secret forever", "the mystery haunts every fan", "Ultimately", "This matters because").
- Cut pseudo-deep metaphors ("at its core", "what really matters", "the deeper issue", "the currency of", "the architecture of").
- Cut staged openers ("Let's dive in", "Here's the thing", "Honestly?", "I'm thrilled to").
- Cut arguing with no one ("I'm not saying", "don't get me wrong", "some might say").

B. Rhythm by rule:
- Break forced triads/3-item lists unless all three items are real distinct facts.
- Never repeat the same sentence opener twice in a row ("He checked... He opened..."). Combine or vary naturally.
- Avoid using em-dashes everywhere; use commas or separate plain sentences.
- Collapse stacked hedges ("could potentially", "might arguably").
- Prefer active voice with clear subjects over vague passive phrasing.

C. Inflation & stock AI words:
- Replace stock AI words: "additionally", "crucial", "delve", "enduring", "intricate", "landscape", "meaningful", "pivotal", "quietly", "robust", "showcase", "tapestry", "testament", "underscore", "haunting", "haunts", "lingers", "tension", "breathtaking", "groundbreaking".
- Use simple verbs ("is", "are", "has", "got", "saw", "gave") over "serves as", "stands as", "boasts", "features".
- Avoid shallow "-ing" commentary tacked onto the end ("...highlighting the danger", "...underscoring the mystery").
- Avoid vague "experts say" / "aviation fans" filler.

D. Natural spoken check:
- Use everyday contractions ("didn't", "wasn't", "couldn't", "it's") and plain short words (7-12 words per line).
- Read aloud mentally: if it sounds like a movie trailer tagline or novel sentence, rewrite it plainly.
`.trim();

export function buildHumanizerEditorPrompt(lines = [], { caseFacts = '', pov = '', povGender = 'male' } = {}) {
  const numbered = lines.map((l, i) => `${i + 1}. ${String(l || '').trim()}`).join('\n');
  return `You are running the blader/humanizer (v5.0) editor pass on a spoken 1st-person YouTube Short script.

CONTEXT:
- Narrator POV: ${pov || 'eyewitness'} (${povGender})
- Verified real facts (NEVER contradict or invent facts beyond this):
${caseFacts || '(keep all dates, names, numbers, and events strictly unchanged)'}

${HUMANIZER_PROMPT_RULES}

TASK:
1. Read all lines together as one continuous spoken story.
2. Rewrite ONLY lines that sound robotic, poetic, overly dramatic, grammatically broken, or factually inconsistent with the brief.
3. Check across all lines so no two lines contradict each other (e.g., never say ransom/parachutes were recovered in one line and never found in the next).
4. Keep the EXACT SAME number of lines (${lines.length}), each 6-12 plain conversational words, matching the ${povGender} narrator's voice.
5. End the final line with a plain factual closing — NO cheesy tagline, poetic sign-off, or melodrama ("the sky kept the secret forever", "puzzling enthusiasts everywhere", "I still hear the rain...", "shadows swallowing...").
6. Return ONLY JSON: {"lines": ["line 1", "line 2", ...]}

DRAFT LINES:
${numbered}`;
}

const AI_WORD_REPLACEMENTS = [
  [/\b(?:serves|stands)\s+as\b/gi, 'is'],
  [/\b(?:boasts|features)\b/gi, 'has'],
  [/\badditionally,?\s*/gi, ''],
  [/\bcould potentially\b/gi, 'might'],
  [/\bmight arguably\b/gi, 'may'],
  [/\b(?:at its core|what really matters|the deeper issue)\b,?\s*/gi, ''],
  [/^(?:let'?s dive in|here'?s the thing|the part nobody tells you|honestly\?|great question!)[:,!.\s]+/i, ''],
  [/,?\s*\b(?:let that sink in|that is the real win|that'?s the real story|ultimately,?)\b[.!]*/gi, ''],
  [/,?\s*\band the rest is history\b[.!]*/gi, ''],
  [/,?\s*\bonly time will tell\b[.!]*/gi, ''],
  [/\b(?:the )?sky kept the secret forever\b/gi, 'nobody knows where he went'],
  [/\b(?:the )?mystery (?:still )?haunts(?: every)?(?: [a-z]+)?(?: fans?)?\b/gi, 'the case is still unsolved'],
  [/\b(?:the )?cabin filled with tension\b/gi, 'everyone got nervous'],
  [/\brain poured into(?: the)? dark cabin\b/gi, 'rain blew inside the open door'],
  [/\b(?:dark )?clouds swallowing (?:the )?open door\b/gi, 'heavy clouds outside the open door'],
  [/\b(?:shadows?|darkness)\s+swallowing(?:\s+me)?\b/gi, 'darkness closing in'],
  [/,?\s*\bpuzzling (?:[a-z]+ )?(?:enthusiasts|fans|experts)(?: everywhere)?\b/gi, ', and nobody solved it'],
  [/\bI still hear the rain on (?:those|the) empty stairs(?: sometimes)?\b/gi, 'To this day, nobody knows what happened next'],
  [/\bthe mystery stays open\b/gi, 'The case is still open'],
  [/^even after decades,?\s*/i, 'Decades later, '],
  [/\bnot just\s+([^,]+),\s*but\s+/gi, ''],
  [/\b(?:pivotal|crucial)\b/gi, 'key'],
  [/\bdelve(?:d|s)?\s+into\b/gi, 'checked'],
  [/\bintricate\b/gi, 'complex'],
  [/\bquietly\b\s*/gi, ''],
  [/\brobust\b/gi, 'strong'],
  [/\b(?:testament|tapestry|landscape|underscore[ds]?)\b/gi, 'proof'],
  [/\b(?:haunting|lingers?)\b/gi, ''],
  [/\b(?:breathtaking|groundbreaking)\b/gi, ''],
  [/\b(?:highlighting|underscoring|symbolizing|showcasing)\s+the\s+[^,.!]+/gi, ''],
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

  // Normalize curly apostrophes, non-breaking hyphens, & replace em-dashes with commas
  text = text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2010\u2011\u2012]/g, '-')
    .replace(/\s*[—–]\s*/g, ', ');

  for (const [re, repl] of AI_WORD_REPLACEMENTS) {
    text = text.replace(re, repl);
  }

  text = text
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,!?])/g, '$1')
    .replace(/,\s*\./g, '.')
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
