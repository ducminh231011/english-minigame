import { describe, expect, it } from 'vitest';
import {
  WORDS_5_ALLOWED,
  WORDS_5_CHRISTMAS,
  WORDS_5_TARGETS,
  WORDS_7_CHRISTMAS,
  WORDS_7_TARGETS
} from '../../data/wordlists';
import { ALLOWED_5_SET } from '../dictionary';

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

  it('provides a curated sorted 5-letter Christmas target pool that is a subset of ALLOWED_5_SET', () => {
    expect(WORDS_5_CHRISTMAS.length).toBeGreaterThanOrEqual(50);
    expect(WORDS_5_CHRISTMAS.length).toBeLessThanOrEqual(75);
    expect(WORDS_5_CHRISTMAS).toEqual([...WORDS_5_CHRISTMAS].sort());
    const unique = new Set(WORDS_5_CHRISTMAS);
    expect(unique.size).toBe(WORDS_5_CHRISTMAS.length);

    for (const word of WORDS_5_CHRISTMAS) {
      expect(word).toMatch(/^[A-Z]{5}$/);
      expect(ALLOWED_5_SET.has(word), `missing Christmas target in ALLOWED_5_SET ${word}`).toBe(true);
    }

    for (const iconic of ['ANGEL', 'BELLS', 'CAROL', 'CLAUS', 'HOLLY', 'MERRY', 'SANTA', 'SNOWY']) {
      expect(unique.has(iconic), `iconic 5-letter Noel target ${iconic}`).toBe(true);
    }
  });

  it('provides a curated sorted 7-letter Christmas target pool with 5-7 unique letters and at least 1 distinct vowel', () => {
    expect(WORDS_7_CHRISTMAS.length).toBeGreaterThanOrEqual(45);
    expect(WORDS_7_CHRISTMAS.length).toBeLessThanOrEqual(70);
    expect(WORDS_7_CHRISTMAS).toEqual([...WORDS_7_CHRISTMAS].sort());
    const unique = new Set(WORDS_7_CHRISTMAS);
    expect(unique.size).toBe(WORDS_7_CHRISTMAS.length);

    for (const word of WORDS_7_CHRISTMAS) {
      expect(word).toMatch(/^[A-Z]{7}$/);
      const uniqueChars = new Set(Array.from(word));
      expect(uniqueChars.size, `${word} unique count`).toBeGreaterThanOrEqual(5);
      expect(uniqueChars.size, `${word} unique count`).toBeLessThanOrEqual(7);
      const distinctVowels = Array.from(uniqueChars).filter((c) => VOWELS.has(c)).length;
      expect(distinctVowels, `${word} distinct vowel count`).toBeGreaterThanOrEqual(1);
    }

    for (const iconic of ['HOLIDAY', 'CHIMNEY', 'PRESENT', 'GARLAND', 'MIRACLE', 'POPCORN', 'SNOWMAN']) {
      expect(unique.has(iconic), `iconic 7-letter Noel target ${iconic}`).toBe(true);
    }
  });
});
