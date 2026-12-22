import { describe, expect, it } from 'vitest';
import {
  WORDS_4_ALLOWED,
  WORDS_5_ALLOWED,
  WORDS_5_TARGETS,
  WORDS_6_ALLOWED,
  WORDS_7_TARGETS,
  WORDS_HANGMAN_CHRISTMAS,
  WORDS_WORDLE_CHRISTMAS
} from '../../data/wordlists';
import {
  ALLOWED_4_SET,
  ALLOWED_5_SET,
  ALLOWED_6_SET,
  getAllowedWordleSet
} from '../dictionary';

const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);
const ALLOWED_SINGULAR_S_ENDINGS = new Set(['PERHAPS', 'SPECIES']);

describe('Wordlist dataset invariants', () => {
  it('provides a mainstream 5-letter target list with true base lemmas, standalone -er adjectives, and common irregulars', () => {
    expect(WORDS_5_TARGETS.length).toBeGreaterThanOrEqual(1200);
    expect(WORDS_5_TARGETS.length).toBeLessThanOrEqual(2000);
    expect(WORDS_5_TARGETS).toEqual([...WORDS_5_TARGETS].sort());
    const unique = new Set(WORDS_5_TARGETS);
    expect(unique.size).toBe(WORDS_5_TARGETS.length);

    for (const word of WORDS_5_TARGETS) {
      expect(word).toMatch(/^[A-Z]{5}$/);
      if (word.endsWith('S') && !/(SS|US|IS|AS|OS)$/.test(word)) {
        expect(ALLOWED_SINGULAR_S_ENDINGS.has(word), `unexpected -S 5-letter target ${word}`).toBe(true);
      }
    }

    for (const fixture of ['APPLE', 'LEVEL', 'SHEEP']) {
      expect(unique.has(fixture), `5-letter target fixture ${fixture}`).toBe(true);
    }

    for (const lemma of [
      'GLASS',
      'GRASS',
      'CHESS',
      'FOCUS',
      'BONUS',
      'CHAOS',
      'BASIS',
      'SPEED',
      'BLEED',
      'BRING',
      'THING',
      'WATER',
      'PAPER',
      'TIGER',
      'RIVER',
      'BAKER',
      'OWNER',
      'OLDER',
      'LOWER',
      'UPPER',
      'INNER',
      'OUTER'
    ]) {
      expect(unique.has(lemma), `5-letter base lemma ${lemma}`).toBe(true);
    }

    for (const irregular of [
      'SPOKE',
      'BROKE',
      'CHOSE',
      'FLOWN',
      'GROWN',
      'KNOWN',
      'SHOWN',
      'TAKEN',
      'WROTE',
      'WOKEN',
      'BUILT',
      'FOUND',
      'HEARD',
      'SLEPT',
      'SPENT',
      'STOOD',
      'SWEPT',
      'THREW',
      'TEETH',
      'WOMEN',
      'GEESE',
      'FUNGI'
    ]) {
      expect(unique.has(irregular), `5-letter common irregular ${irregular}`).toBe(true);
    }
  });

  it('provides WORDS_5_ALLOWED as an expansive full-dictionary superset accepting inflected guesses', () => {
    const allowedSet = new Set(WORDS_5_ALLOWED);
    const targetSet = new Set(WORDS_5_TARGETS);
    expect(allowedSet.size).toBe(WORDS_5_ALLOWED.length);
    expect(WORDS_5_ALLOWED).toEqual([...WORDS_5_ALLOWED].sort());
    expect(WORDS_5_ALLOWED.length).toBeGreaterThanOrEqual(9000);
    expect(WORDS_5_ALLOWED.length).toBeGreaterThan(WORDS_5_TARGETS.length);

    for (const word of WORDS_5_ALLOWED) {
      expect(word).toMatch(/^[A-Z]{5}$/);
    }
    for (const target of WORDS_5_TARGETS) {
      expect(allowedSet.has(target), `missing target in allowed ${target}`).toBe(true);
    }

    for (const inflectedGuess of [
      'TREES',
      'PLAYS',
      'BOXES',
      'BOOKS',
      'SAVED',
      'BAKED',
      'LIKED',
      'GOING',
      'BEING',
      'AGING',
      'OLDER',
      'NICER',
      'FINER',
      'TEETH',
      'WOMEN',
      'SPOKE',
      'BROKE',
      'FLOWN',
      'BUILT',
      'TAKEN',
      'WROTE',
      'GEESE'
    ]) {
      expect(allowedSet.has(inflectedGuess), `expected allowed guess ${inflectedGuess}`).toBe(true);
    }

    for (const excludedTarget of [
      'TREES',
      'PLAYS',
      'BOXES',
      'TRIES',
      'BOOKS',
      'BAKED',
      'SAVED',
      'LIKED',
      'ASKED',
      'NICER',
      'RARER',
      'SANER',
      'FINER',
      'LATER'
    ]) {
      expect(targetSet.has(excludedTarget), `inflected/comparative excluded from targets ${excludedTarget}`).toBe(false);
    }
  });

  it('provides a clean 7-letter Hangman target list meeting unique-letter, vowel, and strict base-lemma rules', () => {
    expect(WORDS_7_TARGETS.length).toBeGreaterThanOrEqual(900);
    expect(WORDS_7_TARGETS.length).toBeLessThanOrEqual(1400);
    expect(WORDS_7_TARGETS).toEqual([...WORDS_7_TARGETS].sort());
    const unique = new Set(WORDS_7_TARGETS);
    expect(unique.size).toBe(WORDS_7_TARGETS.length);

    for (const word of WORDS_7_TARGETS) {
      expect(word).toMatch(/^[A-Z]{7}$/);
      if (word.endsWith('S') && !/(SS|US|IS|AS)$/.test(word)) {
        expect(ALLOWED_SINGULAR_S_ENDINGS.has(word), `unexpected -S 7-letter target ${word}`).toBe(true);
      }
      const chars = Array.from(word);
      const uniqueChars = new Set(chars);
      expect(uniqueChars.size, `${word} unique count`).toBeGreaterThanOrEqual(5);
      expect(uniqueChars.size, `${word} unique count`).toBeLessThanOrEqual(6);

      const vowelCount = chars.filter((c) => VOWELS.has(c)).length;
      const distinctVowels = Array.from(uniqueChars).filter((c) => VOWELS.has(c)).length;
      expect(vowelCount, `${word} vowel count`).toBeGreaterThanOrEqual(2);
      expect(distinctVowels, `${word} distinct vowel count`).toBeGreaterThanOrEqual(2);
    }

    for (const lemma of [
      'BALANCE',
      'PROCESS',
      'COMPASS',
      'WITNESS',
      'ADDRESS',
      'TEACHER',
      'MORNING'
    ]) {
      expect(unique.has(lemma), `7-letter base lemma ${lemma}`).toBe(true);
    }
  });

  it('excludes proper-noun-only words, abbreviations, Roman numerals, slurs/profanity, and non-words from WORDS_5_ALLOWED', () => {
    const allowed5Set = new Set(WORDS_5_ALLOWED);
    const target5Set = new Set(WORDS_5_TARGETS);

    const forbidden5Allowed = [
      'CISCO',
      'ZAIRE',
      'JAMES',
      'INDIA',
      'TEXAS',
      'PARIS',
      'DORIC',
      'PUNIC',
      'COSEC',
      'COTAN',
      'NICAD',
      'PSYOP',
      'ABAMP',
      'ABOHM',
      'LORAN',
      'XVIII',
      'XXIII',
      'LXVII',
      'CLXXX',
      'POOVE',
      'SQUAW',
      'FAGOT',
      'CHINK',
      'COONS',
      'CUNTS',
      'FUCKS',
      'SHITS',
      'ZZZZZ',
      'QXJZK'
    ];
    for (const word of forbidden5Allowed) {
      expect(allowed5Set.has(word), `forbidden 5-letter allowed ${word}`).toBe(false);
      expect(target5Set.has(word), `forbidden 5-letter target ${word}`).toBe(false);
    }
  });

  it('excludes inflected forms, obscure loanwords, specialized jargon, and low-familiarity entries from target lists', () => {
    const target5Set = new Set(WORDS_5_TARGETS);
    const target7Set = new Set(WORDS_7_TARGETS);

    const excluded5Targets = [
      'ACTIN',
      'BOLUS',
      'BURKE',
      'CHEMO',
      'CHINA',
      'CLADE',
      'CONEY',
      'CRORE',
      'EDEMA',
      'FEMUR',
      'FOSSA',
      'FRANC',
      'GRAMA',
      'GULAG',
      'HAKIM',
      'HORST',
      'MATZO',
      'PINKO',
      'PONCE',
      'SAHIB',
      'SAVIN',
      'SCHMO',
      'SWAMI',
      'SWEDE',
      'SYNOD',
      'TAXON',
      'THANE',
      'TIBIA',
      'TROTH',
      'WAZOO'
    ];
    for (const word of excluded5Targets) {
      expect(target5Set.has(word), `excluded 5-letter target ${word}`).toBe(false);
    }

    const excluded7Targets = [
      'HIBACHI',
      'FONDANT',
      'ABALONE',
      'AFGHANI',
      'AGILELY',
      'ANAEMIA',
      'ANEMONE',
      'ARUGULA',
      'ATELIER',
      'BADNESS',
      'BANKSIA',
      'BELATED',
      'BELOVED',
      'BOLOGNA',
      'BRACERO',
      'BRAILLE',
      'CHUKKER',
      'CRUPPER',
      'CUCKOLD',
      'DRUNKEN',
      'GNOCCHI',
      'INGROWN',
      'JEJUNUM',
      'JUGULAR',
      'KIBBUTZ',
      'LANDLER',
      'LICENCE',
      'LOVERLY',
      'MALLEUS',
      'MAZURKA',
      'MEZUZAH',
      'NEBBISH',
      'OTTOMAN',
      'PARDNER',
      'PFENNIG',
      'PLAYING',
      'RICOTTA',
      'RISOTTO',
      'RUNNING',
      'SAMBUCA',
      'SASHIMI',
      'SCALPEL',
      'SCAPULA',
      'SEPPUKU',
      'SHIATSU',
      'SILESIA',
      'SMALLER',
      'STOPPED',
      'TALLEST',
      'TALLYHO',
      'TELECOM',
      'THEATRE',
      'TIMOTHY',
      'TOKAMAK',
      'TOSTADA',
      'TRIPOLI',
      'WORRIED',
      'WRITTEN'
    ];
    for (const word of excluded7Targets) {
      expect(target7Set.has(word), `excluded 7-letter target ${word}`).toBe(false);
    }
  });

  it('provides clean sorted 4-letter and 6-letter allowed Wordle guess pools excluding proper-noun-only, Roman numerals, abbreviations, and slurs', () => {
    const allowed4Set = new Set(WORDS_4_ALLOWED);
    const allowed6Set = new Set(WORDS_6_ALLOWED);

    expect(WORDS_4_ALLOWED.length).toBeGreaterThanOrEqual(2000);
    expect(WORDS_4_ALLOWED).toEqual([...WORDS_4_ALLOWED].sort());
    expect(allowed4Set.size).toBe(WORDS_4_ALLOWED.length);
    for (const word of WORDS_4_ALLOWED) {
      expect(word).toMatch(/^[A-Z]{4}$/);
    }

    expect(WORDS_6_ALLOWED.length).toBeGreaterThanOrEqual(7000);
    expect(WORDS_6_ALLOWED).toEqual([...WORDS_6_ALLOWED].sort());
    expect(allowed6Set.size).toBe(WORDS_6_ALLOWED.length);
    for (const word of WORDS_6_ALLOWED) {
      expect(word).toMatch(/^[A-Z]{6}$/);
    }

    for (const common4 of ['SNOW', 'TREE', 'STAR', 'GIFT', 'COLD', 'PLAY', 'TIME', 'CATS']) {
      expect(ALLOWED_4_SET.has(common4), `expected 4-letter guess ${common4}`).toBe(true);
    }
    for (const common6 of ['WINTER', 'CANDLE', 'BRIGHT', 'LIGHTS', 'PLANET', 'GARDEN', 'APPLES']) {
      expect(ALLOWED_6_SET.has(common6), `expected 6-letter guess ${common6}`).toBe(true);
    }

    for (const forbidden4 of ['ROME', 'ASIA', 'PAUL', 'MARY', 'OHIO', 'VIII', 'XIII', 'AWOL', 'FUCK', 'SHIT', 'CUNT', 'ZZZZ']) {
      expect(allowed4Set.has(forbidden4), `forbidden 4-letter allowed ${forbidden4}`).toBe(false);
    }
    for (const forbidden6 of ['LONDON', 'FRANCE', 'GOOGLE', 'FUCKED', 'SHITTY', 'NIGGER', 'FAGGOT', 'ZZZZZZ']) {
      expect(allowed6Set.has(forbidden6), `forbidden 6-letter allowed ${forbidden6}`).toBe(false);
    }

    for (const word of ['CRANE', 'APPLE', 'SANTA', 'CLAUS', 'ELVES', 'HOLLY', 'CAROL']) {
      expect(ALLOWED_5_SET.has(word), `expected ALLOWED_5_SET entry ${word}`).toBe(true);
    }
  });

  it('provides balanced 27-word 4-6 letter Noel Wordle targets that are subsets of matching ALLOWED_N_SET', () => {
    expect(WORDS_WORDLE_CHRISTMAS).toEqual([
      'ANGEL',
      'BELL',
      'CANDLE',
      'CANDY',
      'CAROL',
      'CLAUS',
      'COOKIE',
      'ELVES',
      'FROST',
      'GIFT',
      'GRINCH',
      'JINGLE',
      'JOLLY',
      'MERRY',
      'NOEL',
      'PINE',
      'RIBBON',
      'SANTA',
      'SLED',
      'SLEIGH',
      'SNOW',
      'STAR',
      'TINSEL',
      'TREE',
      'WINTER',
      'WREATH',
      'XMAS'
    ]);
    expect(WORDS_WORDLE_CHRISTMAS).toHaveLength(27);
    expect(WORDS_WORDLE_CHRISTMAS).toEqual([...WORDS_WORDLE_CHRISTMAS].sort());
    const unique = new Set(WORDS_WORDLE_CHRISTMAS);
    expect(unique.size).toBe(WORDS_WORDLE_CHRISTMAS.length);

    expect(WORDS_WORDLE_CHRISTMAS.filter((word) => word.length === 4)).toHaveLength(9);
    expect(WORDS_WORDLE_CHRISTMAS.filter((word) => word.length === 5)).toHaveLength(9);
    expect(WORDS_WORDLE_CHRISTMAS.filter((word) => word.length === 6)).toHaveLength(9);

    for (const word of WORDS_WORDLE_CHRISTMAS) {
      expect(word).toMatch(/^[A-Z]{4,6}$/);
      expect(
        getAllowedWordleSet(word.length).has(word),
        `missing Noel Wordle target in ALLOWED_${word.length}_SET: ${word}`
      ).toBe(true);
    }
  });

  it('provides 28 curated Noel Hangman targets (16 single words + 12 two-word phrases) meeting format, length, letter, and vowel rules', () => {
    expect(WORDS_HANGMAN_CHRISTMAS).toEqual([
      'CANDY CANE',
      'CHIMNEY',
      'CHRISTMAS',
      'CHRISTMAS CAROL',
      'CHRISTMAS EVE',
      'CHRISTMAS TREE',
      'FIREPLACE',
      'GINGERBREAD',
      'GRINCH',
      'JINGLE BELLS',
      'MERRY CHRISTMAS',
      'NOEL',
      'NORTH POLE',
      'ORNAMENT',
      'REINDEER',
      'RUDOLPH',
      'SANTA CLAUS',
      'SANTA HAT',
      'SECRET SANTA',
      'SILENT NIGHT',
      'SLEIGH',
      'SNOW ANGEL',
      'SNOWFLAKE',
      'SNOWMAN',
      'STOCKING',
      'TINSEL',
      'WREATH',
      'XMAS'
    ]);
    expect(WORDS_HANGMAN_CHRISTMAS).toHaveLength(28);
    expect(WORDS_HANGMAN_CHRISTMAS).toEqual([...WORDS_HANGMAN_CHRISTMAS].sort());
    const unique = new Set(WORDS_HANGMAN_CHRISTMAS);
    expect(unique.size).toBe(WORDS_HANGMAN_CHRISTMAS.length);

    const singleWords = WORDS_HANGMAN_CHRISTMAS.filter((entry) => !entry.includes(' '));
    const phrases = WORDS_HANGMAN_CHRISTMAS.filter((entry) => entry.includes(' '));
    expect(singleWords).toHaveLength(16);
    expect(phrases).toHaveLength(12);

    for (const entry of WORDS_HANGMAN_CHRISTMAS) {
      expect(entry).toMatch(/^[A-Z]+(?: [A-Z]+)?$/);
      const parts = entry.split(' ');
      expect(parts.length).toBeGreaterThanOrEqual(1);
      expect(parts.length).toBeLessThanOrEqual(2);
      for (const part of parts) {
        expect(part.length, `${entry} word part ${part} length`).toBeLessThanOrEqual(11);
      }
      if (parts.length === 1) {
        expect(parts[0].length, `${entry} single-word length`).toBeGreaterThanOrEqual(4);
      }

      const letters = Array.from(entry).filter((char) => char !== ' ');
      const uniqueLetters = new Set(letters);
      expect(uniqueLetters.size, `${entry} unique letter count`).toBeGreaterThanOrEqual(3);
      const distinctVowels = Array.from(uniqueLetters).filter((char) => VOWELS.has(char)).length;
      expect(distinctVowels, `${entry} distinct vowel count`).toBeGreaterThanOrEqual(1);
    }

    const excludedWords = [
      'YULE',
      'YULETIDE',
      'ADVENT',
      'MANGER',
      'NATIVITY',
      'POINSETTIA',
      'BAUBLE',
      'EGGNOG',
      'SCROOGE',
      'NUTCRACKER',
      'MISTLETOE',
      'HOLLY',
      'PACKAGE',
      'CONIFER',
      'CARIBOU',
      'REUNION',
      'BELOVED',
      'FLANNEL',
      'SLIPPER',
      'BISCUIT',
      'CARAMEL',
      'TRUFFLE',
      'POPCORN',
      'BLANKET',
      'BONFIRE',
      'WHITE',
      'PLAID'
    ];
    const wordleSet = new Set(WORDS_WORDLE_CHRISTMAS);
    for (const excluded of excludedWords) {
      expect(wordleSet.has(excluded), `excluded word in Wordle Noel pool: ${excluded}`).toBe(false);
      expect(unique.has(excluded), `excluded word in Hangman Noel pool: ${excluded}`).toBe(false);
    }
  });
});
