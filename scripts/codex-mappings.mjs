// Mapping tables for merging codex-data into production JSON files.
// Used by merge-codex-data.mjs

// A. NOIRLab constellation slug → IAU 3-letter abbreviation
export const CONSTELLATION_SLUG_TO_IAU = {
  'andromeda': 'And', 'antlia': 'Ant', 'apus': 'Aps', 'aquarius': 'Aqr',
  'aquila': 'Aql', 'ara': 'Ara', 'aries': 'Ari', 'auriga': 'Aur',
  'bootes': 'Boo', 'caelum': 'Cae', 'camelopardalis': 'Cam', 'cancer': 'Cnc',
  'canes-venatici': 'CVn', 'canis-major': 'CMa', 'canis-minor': 'CMi',
  'capricornus': 'Cap', 'carina': 'Car', 'cassiopeia': 'Cas', 'centaurus': 'Cen',
  'cepheus': 'Cep', 'cetus': 'Cet', 'chamaeleon': 'Cha', 'circinus': 'Cir',
  'columba': 'Col', 'coma-berenices': 'Com', 'corona-australis': 'CrA',
  'corona-borealis': 'CrB', 'corvus': 'Crv', 'crater': 'Crt', 'crux': 'Cru',
  'cygnus': 'Cyg', 'delphinus': 'Del', 'dorado': 'Dor', 'draco': 'Dra',
  'equuleus': 'Equ', 'eridanus': 'Eri', 'fornax': 'For', 'gemini': 'Gem',
  'grus': 'Gru', 'hercules': 'Her', 'horologium': 'Hor', 'hydra': 'Hya',
  'hydrus': 'Hyi', 'indus': 'Ind', 'lacerta': 'Lac', 'leo': 'Leo',
  'leo-minor': 'LMi', 'lepus': 'Lep', 'libra': 'Lib', 'lupus': 'Lup',
  'lynx': 'Lyn', 'lyra': 'Lyr', 'mensa': 'Men', 'microscopium': 'Mic',
  'monoceros': 'Mon', 'musca': 'Mus', 'norma': 'Nor', 'octans': 'Oct',
  'ophiuchus': 'Oph', 'orion': 'Ori', 'pavo': 'Pav', 'pegasus': 'Peg',
  'perseus': 'Per', 'phoenix': 'Phe', 'pictor': 'Pic', 'pisces': 'Psc',
  'piscis-austrinus': 'PsA', 'puppis': 'Pup', 'pyxis': 'Pyx', 'reticulum': 'Ret',
  'sagitta': 'Sge', 'sagittarius': 'Sgr', 'scorpius': 'Sco', 'sculptor': 'Scl',
  'scutum': 'Sct', 'serpens': 'Ser', 'sextans': 'Sex', 'taurus': 'Tau',
  'telescopium': 'Tel', 'triangulum': 'Tri', 'triangulum-australe': 'TrA',
  'tucana': 'Tuc', 'ursa-major': 'UMa', 'ursa-minor': 'UMi', 'vela': 'Vel',
  'virgo': 'Vir', 'volans': 'Vol', 'vulpecula': 'Vul',
};

// Reverse: IAU → slug
export const IAU_TO_CONSTELLATION_SLUG = Object.fromEntries(
  Object.entries(CONSTELLATION_SLUG_TO_IAU).map(([slug, iau]) => [iau, slug])
);

// B. Spacecraft codex key → production key
export const SPACECRAFT_ALIASES = {
  'jwst': 'james-webb',
  'apollo-lunar-module': 'apollo-lunar-module',
  'apollo-soyuz': 'apollo-soyuz',
  // Direct matches (codex key = production key)
  'kepler': 'kepler',
  'insight': 'insight',
  'perseverance': 'perseverance',
  'opportunity': 'opportunity',
  'spirit': 'spirit',
  'dawn': 'dawn',
  'rosetta': 'rosetta',
  'pioneer-10': 'pioneer-10',
  'skylab': 'skylab',
};

// C. Comet codex key → production key
export const COMET_ALIASES = {
  '1p-halley': 'halley',
  '2p-encke': 'encke',
  '67p-churyumov-gerasimenko': 'churyumov-gerasimenko',
  '2i-borisov': 'borisov',
  // Direct matches
  'shoemaker-levy-9': 'shoemaker-levy-9',
  'hale-bopp': 'hale-bopp',
};

// D. Messier number → common DSO aliases
export const MESSIER_ALIASES = {
  'M1':  ['crab-nebula', 'ngc-1952'],
  'M8':  ['lagoon-nebula', 'ngc-6523'],
  'M13': ['hercules-cluster', 'ngc-6205'],
  'M16': ['eagle-nebula', 'ngc-6611'],
  'M17': ['omega-nebula', 'ngc-6618'],
  'M20': ['trifid-nebula', 'ngc-6514'],
  'M27': ['dumbbell-nebula', 'ngc-6853'],
  'M31': ['andromeda-galaxy', 'ngc-224'],
  'M33': ['triangulum-galaxy', 'ngc-598'],
  'M42': ['orion-nebula', 'ngc-1976'],
  'M45': ['pleiades'],
  'M51': ['whirlpool-galaxy', 'ngc-5194'],
  'M57': ['ring-nebula', 'ngc-6720'],
  'M63': ['sunflower-galaxy', 'ngc-5055'],
  'M64': ['black-eye-galaxy', 'ngc-4826'],
  'M81': ['bodes-galaxy', 'ngc-3031'],
  'M82': ['cigar-galaxy', 'ngc-3034'],
  'M83': ['southern-pinwheel', 'ngc-5236'],
  'M87': ['virgo-a', 'ngc-4486'],
  'M97': ['owl-nebula', 'ngc-3587'],
  'M101': ['pinwheel-galaxy', 'ngc-5457'],
  'M104': ['sombrero-galaxy', 'ngc-4594'],
};

// E. Boilerplate patterns to strip from scraped content
export const BOILERPLATE_PATTERNS = [
  /^NASA explores the unknown.*/mi,
  /^Experience Earth, our solar system.*/mi,
  /^Keep Exploring.*/mi,
  /^Discover More Topics From NASA.*/mi,
  /^Overview\s+The Messier catalog.*/mi,
  /^The Hubble Space Telescope has observed.*/mi,
  /^Page not found.*/mi,
];

// F. Content splitting keywords (for heuristic paragraph classification)
export const DISCOVERY_KEYWORDS = [
  'discovered', 'discovery', 'found by', 'observed by', 'first seen',
  'откри', 'открит', 'наблюдаван', 'забелязан', 'регистриран',
];

export const MYTHOLOGY_KEYWORDS = [
  'mythology', 'myth', 'named after', 'named for', 'Greek', 'Roman', 'god',
  'Shakespeare', 'legend', 'ancient',
  'митолог', 'кръстен', 'име', 'бог', 'легенда', 'древн',
];

export const OBSERVATION_KEYWORDS = [
  'magnitude', 'binoculars', 'telescope', 'naked eye', 'visible', 'best seen',
  'магнитуд', 'бинокъл', 'телескоп', 'просто око', 'видим', 'наблюда',
];
