import { loadRecentHistory } from './trends.mjs';

const BLOCKED_GORE_RE = /\b(nsfw|porn|gore|mutilat|tortur|rape|suicide|graphic violence|decapitat|dismember)\b/i;

export const REAL_CASES = [
  {
    title: '1971 Flight 305 Skyjacker Mystery',
    year: 1971,
    pov: 'female flight attendant witness (stewardess)',
    world: 'plane',
    mood: 'suspense',
    wikiTitle: 'D._B._Cooper',
    facts: 'In November 1971 a polite man in a black tie using the name Dan Cooper handed a stewardess a note claiming a briefcase bomb on Northwest Flight 305, collected 200000 dollars ransom and four parachutes in Seattle, ordered the plane south toward Mexico, and lowered the rear stairs mid-flight into dark rainy skies over Washington—leaving only a few buried bills found years later and an unsolved FBI mystery.',
  },
  {
    title: '1962 Escape From Alcatraz',
    year: 1962,
    pov: 'fellow cellblock inmate witness',
    world: 'prison',
    mood: 'sneaky',
    wikiTitle: 'June_1962_Alcatraz_escape',
    facts: 'On June 11 1962, inmates Frank Morris and brothers John and Clarence Anglin spent months carving crumbling concrete vents with sharpened spoons behind fake cardboard grilles, crafted dummy heads from soap and real hair in their bunks so night guards missed them, climbed a utility shaft to the prison roof, and paddled into San Francisco Bay on a raft glued from stolen raincoats.',
  },
  {
    title: '1990 Midnight Museum Heist',
    year: 1990,
    pov: 'museum night security guard',
    world: 'museum',
    mood: 'suspense',
    wikiTitle: 'Isabella_Stewart_Gardner_Museum_theft',
    facts: 'Early morning March 18 1990, two men disguised as Boston police officers buzzed the side door of the Isabella Stewart Gardner Museum claiming a disturbance call, cuffed the night guards in the basement, cut thirteen masterpieces worth 500 million dollars straight out of empty frames including Vermeer and Rembrandt, erased the security tape, and vanished with zero arrests.',
  },
  {
    title: '1971 Baker Street Radio Heist',
    year: 1971,
    pov: 'midnight amateur radio listener',
    world: 'vault',
    mood: 'sneaky',
    wikiTitle: 'Baker_Street_robbery',
    facts: 'In September 1971, a London ham radio hobbyist Robert Rowlands accidentally tuned into criminals talking on walkie-talkies while tunneling 40 feet underground from a leather shop straight into Lloyds Bank on Baker Street. Police thought his tape was a prank until thieves emptied 268 safety boxes using thermal lances and vanished.',
  },
  {
    title: '2003 Antwerp Diamond Vault Break-In',
    year: 2003,
    pov: 'diamond center investigator',
    world: 'vault',
    mood: 'sneaky',
    wikiTitle: 'Antwerp_diamond_heist',
    facts: 'In February 2003 a thief crew led by Leonardo Notarbartolo rented an office in the Antwerp Diamond Center for two years, bypassed infrared heat sensors with hairspray and shield foam, defeated magnetic door locks with a tiny hidden plate, used a secret duplicated vault key, and emptied over 100 safe deposit boxes—until trash left behind in the woods held a half-eaten sandwich DNA clue.',
  },
  {
    title: '2015 Hatton Garden Vault Raid',
    year: 2015,
    pov: 'London detective arriving Monday morning',
    world: 'vault',
    mood: 'suspense',
    wikiTitle: 'Hatton_Garden_safe_deposit_burglary',
    facts: 'Over Easter weekend 2015, a crew of veteran retired burglars climbed down a London jewelry district elevator shaft, jammed alarms, drilled three massive concrete holes through a reinforced wall into a basement vault with an industrial diamond drill, emptied 73 boxes, and might have escaped completely—except CCTV caught their white van and detectives cracked their getaway brag in a pub.',
  },
  {
    title: '1948 Somerton Beach Secret Code',
    year: 1948,
    pov: 'Adelaide police detective',
    world: 'precinct',
    mood: 'suspense',
    wikiTitle: 'Somerton_Man',
    facts: 'In December 1948 an unidentified well-dressed man with all clothing labels cut out was found on Somerton Beach in Australia. Inside a hidden watch pocket sat a tiny rolled scrap of paper torn from a rare book of poetry reading Taman Shud, leading detectives to a copy of the book tossed in an unlocked car containing five lines of scrambled secret code and an unlisted phone number.',
  },
  {
    title: 'Phantom Of Heilbronn Lab Mystery',
    year: 2007,
    pov: 'forensics lab investigator',
    world: 'precinct',
    mood: 'suspense',
    wikiTitle: 'Phantom_of_Heilbronn',
    facts: 'For sixteen years across Germany and Austria, detectives chased one mysterious invisible woman whose exact DNA kept turning up on forty unrelated crime scenes—burglaries, car thefts, and cold cases. Then a burned fingerprint test failed to match anyone until forensics finally tested clean factory cotton swabs straight out of the sealed box and discovered an innocent factory worker had contaminated every swab.',
  },
  {
    title: '1969 San Francisco Cipher Hunt',
    year: 1969,
    pov: 'newspaper codebreaking desk editor',
    world: 'precinct',
    mood: 'suspense',
    wikiTitle: 'Zodiac_Killer',
    facts: 'In August 1969 three San Francisco newspapers received identical envelopes containing split thirds of a 408-symbol cryptogram demanding front-page publication. Amateurs cracked the first code in a week, but a second 340-symbol cipher baffled FBI cryptanalysts for fifty-one years until three independent codebreakers solved the diagonal shift puzzle in 2020.',
  },
  {
    title: '1911 Theft Of The Mona Lisa',
    year: 1911,
    pov: 'Louvre morning museum guard',
    world: 'museum',
    mood: 'sneaky',
    wikiTitle: 'Mona_Lisa',
    facts: 'In August 1911 nobody even noticed the Mona Lisa missing from the Louvre for twenty-eight hours because guards assumed photographers took it upstairs. Former museum handyman Vincenzo Peruggia had walked in before opening, lifted the painting off four iron pegs, tucked it under his white smock, and kept it hidden in his trunk for two years before trying to sell it in Florence.',
  },
  {
    title: '2005 Fortaleza Bank Tunnel Heist',
    year: 2005,
    pov: 'bank security inspector',
    world: 'vault',
    mood: 'sneaky',
    wikiTitle: 'Banco_Central_burglary_at_Fortaleza',
    facts: 'In 2005 a crew rented a house three blocks from Brazil Banco Central pretending to run a synthetic grass business, spent three months quietly digging a 78-meter wood-lined electric-lit tunnel beneath busy city streets straight up through a concrete vault floor, and carried out 3.5 tons of cash over one weekend unnoticed.',
  },
  {
    title: '1987 Chicago TV Signal Hijack',
    year: 1987,
    pov: 'late-night broadcast station engineer',
    world: 'city',
    mood: 'suspense',
    wikiTitle: 'Max_Headroom_signal_hijacking',
    facts: 'On a cold November night in 1987, a weird masked figure wearing a rubber Max Headroom mask interrupted live Chicago news and Doctor Who broadcasts twice for ninety seconds using an illegal high-power transmitter aimed at the Sears Tower antenna, baffling FCC investigators and remaining unidentified decades later.',
  },
  {
    title: '1925 Man Who Sold The Eiffel Tower',
    year: 1925,
    pov: 'tricked Paris scrap metal buyer',
    world: 'city',
    mood: 'sneaky',
    wikiTitle: 'Victor_Lustig',
    facts: 'In 1925 smooth-talking con artist Victor Lustig invited six wealthy scrap dealers to a top-secret luxury hotel suite posing as a French government official, showed forged seal documents claiming the Eiffel Tower was too rusty to maintain, collected a massive cash bribe plus contract payment from one buyer too embarrassed to tell police—and then came back to try selling it a second time.',
  },
  {
    title: '1976 Circleville Town Mailbox Trap',
    year: 1976,
    pov: 'Ohio town sheriff',
    world: 'suburb',
    mood: 'suspense',
    wikiTitle: 'Circleville_letters',
    facts: 'Starting in 1976, hundreds of residents in Circleville Ohio began opening chilling anonymous letters written in block capitals knowing private household secrets nobody outside could guess. When the sheriff finally staked out a roadside sign attached to a booby-trapped box holding an untraceable pistol with a scratched serial number, letters kept mailing even from behind prison walls.',
  },
  {
    title: '1900 Empty Lighthouse Logbook',
    year: 1900,
    pov: 'relief boat keeper arriving on the island',
    world: 'cabin',
    mood: 'suspense',
    wikiTitle: 'Flannan_Isles_Lighthouse',
    facts: 'In December 1900 a supply boat reached a remote Scottish island lighthouse after its beacon stopped shining during storms. Nobody answered the horn, the kitchen clock had stopped, half-eaten dinner sat on the table, two coats were gone—one coat still hung on a hook—and the final logbook entry described severe calm while all three keepers had vanished.',
  },
  {
    title: '1992 Broken Porch Light House Mystery',
    year: 1992,
    pov: 'next-morning friend arriving at the house',
    world: 'suburb',
    mood: 'suspense',
    wikiTitle: 'Springfield_Three',
    facts: 'On June 7 1992 friends arrived at a Springfield house after graduation night to find every car still parked outside, the front porch glass globe shattered into dust, purses and keys lined neatly inside the door, and the barking family dog pacing alone—yet all three women inside vanished without any struggle or forced lock.',
  },
  {
    title: '1963 Great Mail Train Track Trick',
    year: 1963,
    pov: 'night mail train co-driver',
    world: 'cabin',
    mood: 'sneaky',
    wikiTitle: 'Great_Train_Robbery_(1963)',
    facts: 'At three in the morning in August 1963, thieves climbed an English railway gantry, covered the green track lamp with a glove, and wired a battery to light a fake red stop signal—halting a speeding Royal Mail train carrying 2.6 million pounds of cash in dark countryside until a Monopoly board played at their hidden farmhouse gave away their fingerprints.',
  },
  {
    title: '1978 JFK Cargo Vault Heist',
    year: 1978,
    pov: 'midnight airport cargo supervisor',
    world: 'alley',
    mood: 'sneaky',
    wikiTitle: 'Lufthansa_heist',
    facts: 'At three a.m. in December 1978, masked men pulled into JFK airport cargo bay 261 with inside knowledge of a double-door buzzer, rounded up ten night-shift workers on break, unlocked an unguarded steel vault storing millions in untraceable bills shipped from Germany, and sped off in a black van within sixty-four minutes.',
  },
  {
    title: 'Teen Forger Outrunning The FBI',
    year: 1967,
    pov: 'FBI fraud investigator',
    world: 'courtroom',
    mood: 'sneaky',
    wikiTitle: 'Frank_Abagnale',
    facts: 'In the late 1960s a charming young con man using forged checks and a Pan Am uniform bluffed airline crews, banks, and hotels across twenty-six states while staying one airport gate ahead of federal agents—until a French police officer spotted his picture and he ended up advising the very bureau that hunted him.',
  },
  {
    title: '1978 Snowy Mountain Car Mystery',
    year: 1978,
    pov: 'forest search ranger',
    world: 'cabin',
    mood: 'suspense',
    wikiTitle: 'Yuba_County_Five',
    facts: 'In February 1978 five friends driving home from a college basketball game took an unexplained fifty-mile detour up a freezing winding Sierra mountain road, left their perfectly working car with full gas and unlocked doors on a snowline, and walked straight past a locked forest trailer stocked with untouched food and firewood.',
  },
];

async function searchWikipediaCase(query) {
  const clean = String(query || '').trim();
  if (!clean || BLOCKED_GORE_RE.test(clean)) return null;
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(clean)}&srlimit=3&format=json`;
    const sr = await fetch(searchUrl, { headers: { 'User-Agent': 'auto-clipper-shorts/1.0' }, signal: AbortSignal.timeout(6000) });
    if (!sr.ok) return null;
    const sj = await sr.json();
    const hit = sj?.query?.search?.[0];
    if (!hit?.title) return null;
    const sumUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`;
    const res = await fetch(sumUrl, { headers: { 'User-Agent': 'auto-clipper-shorts/1.0' }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const data = await res.json();
    const extract = String(data.extract || '').trim();
    if (!extract || BLOCKED_GORE_RE.test(extract)) return null;
    return { title: data.title || hit.title, extract: extract.slice(0, 750) };
  } catch {
    return null;
  }
}

export async function pickRealCase(seed = 7, { topic = '', stateFile, allowNetwork = true } = {}) {
  const recent = loadRecentHistory(stateFile);
  const recentTitles = new Set(recent.map((r) => String(r.trend || r.title || '').toLowerCase()));

  if (topic && String(topic).trim()) {
    const clean = String(topic).trim();
    const hit = REAL_CASES.find((c) => c.title.toLowerCase().includes(clean.toLowerCase()));
    const wiki = allowNetwork ? await searchWikipediaCase(hit?.wikiTitle?.replace(/_/g, ' ') || clean) : null;
    if (hit) {
      return {
        ...hit,
        facts: wiki?.extract ? `${hit.facts} Verified Wikipedia summary: ${wiki.extract}` : hit.facts,
        mode: wiki ? 'real-case-live' : 'real-case-bank',
      };
    }
    return {
      title: wiki?.title || clean,
      year: '',
      pov: 'firsthand witness or lead detective',
      world: 'precinct',
      mood: 'suspense',
      ...(wiki?.title ? { wikiTitle: wiki.title.replace(/ /g, '_') } : {}),
      facts: wiki?.extract || `Investigate the real-world criminal case / mystery: ${clean}. Focus on verified clues, timeline, and twist without graphic violence.`,
      mode: wiki ? 'real-case-live' : 'real-case-custom',
    };
  }

  const unused = REAL_CASES.filter((c) => !recentTitles.has(c.title.toLowerCase()));
  const pool = unused.length ? unused : REAL_CASES;
  const chosen = pool[Math.abs(seed) % pool.length];
  let liveFacts = chosen.facts;
  let mode = 'real-case-bank';
  if (allowNetwork && chosen.wikiTitle) {
    const wiki = await searchWikipediaCase(chosen.wikiTitle.replace(/_/g, ' '));
    if (wiki?.extract) {
      liveFacts = `${chosen.facts} Verified Wikipedia summary: ${wiki.extract}`;
      mode = 'real-case-live';
    }
  }
  return { ...chosen, facts: liveFacts, mode };
}
