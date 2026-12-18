import { describe, expect, it } from 'vitest';
import { WORDS_5_ALLOWED, WORDS_5_TARGETS, WORDS_7_TARGETS } from '../../data/wordlists';

const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

describe('Wordlist dataset invariants', () => {
  it('provides a large, valid, deduplicated 5-letter base target list with required fixtures and true lemmas', () => {
    expect(WORDS_5_TARGETS.length).toBeGreaterThanOrEqual(1200);
    const unique = new Set(WORDS_5_TARGETS);
    expect(unique.size).toBe(WORDS_5_TARGETS.length);

    for (const word of WORDS_5_TARGETS) {
      expect(word).toMatch(/^[A-Z]{5}$/);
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
      'RIVER'
    ]) {
      expect(unique.has(lemma), `5-letter base lemma ${lemma}`).toBe(true);
    }
  });

  it('provides WORDS_5_ALLOWED as an expansive strict superset of WORDS_5_TARGETS', () => {
    const allowedSet = new Set(WORDS_5_ALLOWED);
    expect(allowedSet.size).toBe(WORDS_5_ALLOWED.length);
    expect(WORDS_5_ALLOWED.length).toBeGreaterThanOrEqual(2500);
    expect(WORDS_5_ALLOWED.length).toBeGreaterThan(WORDS_5_TARGETS.length);

    for (const word of WORDS_5_ALLOWED) {
      expect(word).toMatch(/^[A-Z]{5}$/);
    }
    for (const target of WORDS_5_TARGETS) {
      expect(allowedSet.has(target)).toBe(true);
    }
  });

  it('provides a large 7-letter target list meeting unique-letter, vowel, and true-lemma constraints', () => {
    expect(WORDS_7_TARGETS.length).toBeGreaterThanOrEqual(1500);
    const unique = new Set(WORDS_7_TARGETS);
    expect(unique.size).toBe(WORDS_7_TARGETS.length);

    for (const word of WORDS_7_TARGETS) {
      expect(word).toMatch(/^[A-Z]{7}$/);
      const chars = Array.from(word);
      const uniqueChars = new Set(chars);
      expect(uniqueChars.size, `${word} unique count`).toBeGreaterThanOrEqual(5);
      expect(uniqueChars.size, `${word} unique count`).toBeLessThanOrEqual(6);

      const vowelCount = chars.filter((c) => VOWELS.has(c)).length;
      const distinctVowels = Array.from(uniqueChars).filter((c) => VOWELS.has(c)).length;
      expect(vowelCount, `${word} vowel count`).toBeGreaterThanOrEqual(2);
      expect(distinctVowels, `${word} distinct vowel count`).toBeGreaterThanOrEqual(2);
    }

    for (const lemma of ['BALANCE', 'PROCESS', 'COMPASS', 'WITNESS', 'ADDRESS']) {
      expect(unique.has(lemma), `7-letter base lemma ${lemma}`).toBe(true);
    }
  });

  it('strictly excludes plurals, -s/-es forms, and inflected wordforms across all lists', () => {
    const allowed5Set = new Set(WORDS_5_ALLOWED);
    const target5Set = new Set(WORDS_5_TARGETS);
    const target7Set = new Set(WORDS_7_TARGETS);

    const forbidden5 = [
      'TREES',
      'PLAYS',
      'BOXES',
      'TRIES',
      'BAKED',
      'TIRED',
      'OLDER',
      'LATER',
      'GEESE',
      'TEETH',
      'WOMEN',
      'SHORTS',
      'PANTS',
      'FIXED',
      'MIXED'
    ];
    for (const word of forbidden5) {
      expect(allowed5Set.has(word), `forbidden 5-letter allowed ${word}`).toBe(false);
      expect(target5Set.has(word), `forbidden 5-letter target ${word}`).toBe(false);
    }

    const forbidden7 = [
      'APPLES',
      'PLAYED',
      'FASTER',
      'BIGGEST',
      'PLAYING',
      'RUNNING',
      'BUILDING',
      'MEETING',
      'FEELING',
      'WRITTEN',
      'CAVEMEN',
      'BESIDES',
      'TOWARDS',
      'INDOORS',
      'SMALLER',
      'TALLEST',
      'STOPPED',
      'WORRIED'
    ];
    for (const word of forbidden7) {
      expect(target7Set.has(word), `forbidden 7-letter target ${word}`).toBe(false);
      expect(allowed5Set.has(word), `forbidden in 5-letter allowed ${word}`).toBe(false);
    }
  });
});
