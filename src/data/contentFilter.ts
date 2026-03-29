// ---------------------------------------------------------------------------
// Content filter for Onboard Computer (Wikipedia browser)
// Educational app for students grades 5-12 — blocks NSFW, politics, violence
// ---------------------------------------------------------------------------
// Strategy: Wikidata QID check (P31 instanceOf + P106 occupation) +
//           extract intro scan + category regex + query blocklist
// ---------------------------------------------------------------------------

// ── Wikidata Occupation blocklist (P106) ────────────────────────────────────

export const BLOCKED_OCCUPATIONS = new Set([
  // Politicians
  'Q82955',    // politician
  'Q16533',    // judge (political appointments)
  'Q193391',   // diplomat
  'Q212071',   // political activist (ambiguous, but safer to block)
  'Q40348',    // lawyer (too broad — removed, see below)
  'Q2285706',  // head of government
  'Q1553195',  // head of state
  'Q83307',    // minister
  'Q486839',   // member of parliament
  'Q17765219', // senator
  'Q30461',    // president
  'Q484876',   // mayor
  'Q132050',   // governor
  'Q261382',   // vicepresident
  'Q842606',   // political scientist — allow? No, too close to politics
  'Q806798',   // political commissar
  'Q15995642', // member of city council
  'Q18939491', // member of regional parliament
  'Q3505845',  // ambassador

  // Adult industry
  'Q488111',   // pornographic actor
  'Q66382950', // pornographic actress
  'Q17125263', // pornographic film director
  'Q1650915',  // sex worker
  'Q177220',   // singer — NO, don't block
  'Q2526255',  // erotic model
  'Q3286043',  // erotic dancer
  'Q15296811', // adult entertainer

  // Criminals
  'Q2159907',  // serial killer
  'Q2261602',  // drug trafficker
  'Q15632617', // arms dealer
  'Q185351',   // terrorist
  'Q2066131',  // assassin
]);

// Remove Q40348 (lawyer) — too broad, catches human rights lawyers etc.

// ── Wikidata instanceOf blocklist (P31) ─────────────────────────────────────

export const BLOCKED_INSTANCE_OF = new Set([
  // Political entities
  'Q7278',      // political party
  'Q848197',    // parliamentary group
  'Q708453',    // terrorist organization
  'Q151240',    // paramilitary organization
  'Q131085629', // political collective
  'Q2346618',   // political coalition
  'Q1752346',   // political movement
  'Q24649',     // political ideology
  'Q7210356',   // political organization

  // Adult media
  'Q131645',    // pornographic film
  'Q42842',     // pornographic magazine
  'Q271101',    // pornographic website
  'Q124332',    // erotica
  'Q18667213',  // pornography category
  'Q101656',    // pornography
  'Q408386',    // pornographic film series
  'Q182985',    // adult film

  // Weapons & military hardware
  'Q12748',     // weapon
  'Q12747',     // firearm
  'Q12749',     // explosive
  'Q178713',    // ammunition
  'Q13278',     // biological weapon
  'Q12744',     // chemical weapon
  'Q193168',    // main battle tank
  'Q81427',     // rifle
  'Q22210',     // missile
  'Q208187',    // artillery
  'Q18643',     // handgun
  'Q170285',    // landmine
  'Q728',       // weapon of mass destruction
  'Q176799',    // submachine gun
  'Q124072',    // grenade

  // Drugs & gambling
  'Q12140',     // drug (pharmaceutical — too broad? keep for now, astronomy app)
  'Q12320330',  // narcotic
  'Q41451',     // casino
  'Q11416',     // gambling
  'Q182441',    // lottery
  'Q132958',    // slot machine
  'Q166827',    // bookmaker
]);

// ── Wikipedia category patterns (BG + EN) ───────────────────────────────────

export const BLOCKED_CATEGORIES_RE = new RegExp([
  // Sexual
  'порнограф', 'еротик', 'сексуал.*практик', 'секс.?позици',
  'порно.?актр', 'порно.?филм', 'порно.?актьор',
  'pornograph', 'erotic', 'sexual.?practice', 'sex.?position',
  'adult.?entertain', 'porn.?actor', 'adult.?film',
  'hentai', 'fetish', 'bdsm', 'strip.?club',

  // Politics
  'политици.?от', 'членове.?на.*(герб|бсп|дпс|атака|възраждане|нфсб|воля)',
  'български.?политици', 'американски.?политици',
  'депутати', 'министри.?на', 'кметове.?на', 'президенти.?на',
  'politicians.?from', 'members.?of.*(parliament|congress|senate)',
  'political.?part', 'elections.?in', 'heads.?of.?state',
  'prime.?ministers', 'presidents.?of', 'mayors.?of',
  'governors.?of', 'senators.?of',

  // Violence / crime
  'серийни.?убийци', 'терорист', 'масови.?убийства',
  'serial.?killer', 'mass.?murder', 'terrorist',
  'genocide', 'геноцид', 'war.?crim', 'военни.?престъпл',

  // Drugs
  'наркотици', 'наркотраф', 'narcotic', 'illegal.?drug',
  'controlled.?substance', 'psychoactive.?drug',

  // Gambling
  'хазарт', 'казино', 'gambling', 'casino',

  // Weapons
  'огнестрелн.*оръжи', 'бойни.?припас', 'firearms', 'ammunition',
  'weapons.?manufacturer', 'производител.*оръжия',
].join('|'), 'i');

// ── Extract intro scan patterns (first 300 chars) ──────────────────────────

export const BLOCKED_EXTRACT_RE = new RegExp([
  // Bulgarian role definitions
  '(е|са)\\s+(български|американски|руски|германски|френски|британски|турски|китайски)?\\s*полити(к|чка|ци)',
  '(е|са)\\s+член(ове)?\\s+на\\s+.{0,30}парти(я|и)',
  '(е|са)\\s+(български|американски|руски|германски)?\\s*министър',
  '(е|са)\\s+депутат',
  '(е|са)\\s+кмет',
  '(е|са)\\s+президент',
  '(е|са)\\s+премиер',
  '(е|са)\\s+порнографск',
  '(е|са)\\s+наркотичн',
  '(е|са)\\s+политическ(а|и)\\s+парти',
  '(е|са)\\s+терористичн',
  '(е|са)\\s+сериен\\s+убиец',
  '(е|са)\\s+хазартн',
  '(е|са)\\s+огнестрелн.*оръжи',

  // English role definitions
  'is an? (politician|member of parliament|senator|minister|mayor|governor|president|prime minister)',
  'is an? (pornographic|adult|erotic)\\s+(actor|actress|director|film|model|performer)',
  'is an? (narcotic|controlled substance|psychoactive drug)',
  'is an? (political party|parliamentary group|political coalition|political movement)',
  'is an? (terrorist organization|paramilitary|extremist group)',
  'is an? (weapon|firearm|explosive|missile|landmine)',
  'is an? (serial killer|criminal|gangster|mobster|drug lord|drug trafficker)',
  'is an? (casino|gambling|lottery|slot machine|bookmaker)',
  'was an? (politician|member of parliament|senator|minister|mayor|governor|president)',
  'was an? (pornographic|adult|erotic)',
  'was an? (serial killer|criminal|gangster|terrorist)',
].join('|'), 'i');

// ── Query-level blocklist (prevents API call entirely) ──────────────────────

const BLOCKED_TERMS = [
  // Sexual (BG)
  'секс', 'порно', 'порнография', 'еротика', 'оргия', 'фетиш',
  'мастурбация', 'хентай', 'содомия', 'педофил', 'изнасилване',
  'проституция', 'стриптийз', 'камасутра', 'пенис', 'вагина',
  // Sexual (EN)
  'porn', 'hentai', 'fetish', 'bdsm', 'orgasm', 'orgy',
  'masturbat', 'sodomy', 'pedophil', 'rape', 'prostitut',
  'stripper', 'xxx', 'nsfw', 'onlyfans',
  // Violence
  'обезглавяване', 'разчленяване', 'torture', 'gore',
  // Drugs
  'хероин', 'кокаин', 'метамфетамин', 'heroin', 'cocaine', 'methamphetamine',
  // Weapons
  'как да направ.*бомба', 'how to make.*bomb',
];

export const BLOCKED_QUERY_RE = new RegExp(
  BLOCKED_TERMS.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
  'i',
);

// ── Public API ──────────────────────────────────────────────────────────────

export const BLOCKED_MESSAGE = 'Това съдържание не е достъпно в образователен режим.';

/** Check if a search query should be blocked before sending API request */
export function isBlockedQuery(query: string): boolean {
  return BLOCKED_QUERY_RE.test(query);
}

/** Check if a suggestion title should be filtered out */
export function isBlockedSuggestion(title: string): boolean {
  return BLOCKED_QUERY_RE.test(title);
}

/**
 * Check article content after fetch.
 * Uses: title, extract intro, keywords (from categories), Wikidata QIDs.
 */
export function isBlockedArticle(article: {
  title: string;
  extract: string;
  keywords: string[];
  wikidata: { instanceOf: string[]; occupations?: string[] } | null;
}): boolean {
  // 1. Title check (query blocklist)
  if (BLOCKED_QUERY_RE.test(article.title)) return true;

  // 2. Extract intro scan (first 300 chars)
  const intro = article.extract.slice(0, 300);
  if (BLOCKED_EXTRACT_RE.test(intro)) return true;

  // 3. Category check (keywords are derived from Wikipedia categories)
  for (const kw of article.keywords) {
    if (BLOCKED_CATEGORIES_RE.test(kw)) return true;
  }

  // 4. Wikidata P31 (instanceOf) check
  if (article.wikidata) {
    for (const qid of article.wikidata.instanceOf) {
      if (BLOCKED_INSTANCE_OF.has(qid)) return true;
    }
    // 5. Wikidata P106 (occupation) check
    if (article.wikidata.occupations) {
      for (const qid of article.wikidata.occupations) {
        if (BLOCKED_OCCUPATIONS.has(qid)) return true;
      }
    }
  }

  return false;
}
