// Distilled rules from vendored MIT/Apache-2.0/CC-BY-4.0 skills in .agents/skills/:
// - vyralcontent/content-skills (viral-youtube-shorts, viral-hooks)
// - vidmoat/skills (doc-storyteller, camera-motion, audio-ducking, caption-styling)
// - Moh4696/cinematic-skill (cinematic-film)

export const RETENTION_PROMPT_RULES = `
SHORT-FORM RETENTION & CINEMATIC DIRECTOR RULES:
1. First 3 seconds hook (viral-youtube-shorts / viral-hooks):
   - Open straight on stakes, mystery, or action — NEVER a generic greeting, logo line, or boring setup.
   - Start with concrete place/time + an immediate surprise (e.g. "On November 1971, a polite passenger handed over a bomb note.").
2. Escalation & radio-cut clarity (doc-storyteller):
   - Raise the stakes around the 5-8 second mark (demand, chase, twist, or reveal).
   - Every single narration line must make sense as audio alone (no vague "it" or "that" without naming the object).
   - Only move time forward after the opening; never jump randomly backward and forward.
3. One hero prop per line (cinematic-film):
   - Show AT MOST ONE key prop matching the exact noun spoken in that shot. Never clutter two unrelated props in the same beat.
   - NEVER invent placeholder red cones or single-primitive shapes for bags, parachutes, papers, tickets, or devices. Use built-in props (parachute, briefcase, note, ticket, money_stack, evidence_file, phone, key, badge, handcuffs, flashlight, walkie_talkie, magnifying_glass, watch, diamond) first, or omit "prop" and set "evidenceCard" instead.
4. Loop-back closing beat:
   - End on a clean, factual line that ties back to the opening hook or unanswered mystery so viewers naturally re-watch — zero cheesy taglines.
`.trim();

const ABSTRACT_OPENING_VERB_RE = /\b(demand|demanded|demanding|threaten|threatened|plan|planned|suspect|suspected|fear|feared|rumor|claimed|promised|wanted|plot|plotted)\b/i;

/**
 * Prevents auto-spawning physical floor props on Shot 0 when the opening line only mentions
 * an object abstractly (e.g. "demanding ransom" before any cash appears in the story).
 */
export function isAbstractOpeningMention(shotIndex, line = '', propName = '') {
  if (shotIndex !== 0) return false;
  if (propName === 'note' || propName === 'ticket' || propName === 'briefcase') return false;
  return ABSTRACT_OPENING_VERB_RE.test(String(line || ''));
}
