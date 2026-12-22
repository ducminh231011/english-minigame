import {
  WORDS_4_ALLOWED,
  WORDS_5_ALLOWED,
  WORDS_5_TARGETS,
  WORDS_6_ALLOWED,
  WORDS_7_TARGETS,
  WORDS_HANGMAN_CHRISTMAS,
  WORDS_WORDLE_CHRISTMAS
} from '../data/wordlists';
import type { EngineDictionaries, GameMode, TargetPoolKey, WordTheme } from './types';

export function buildAllowedWordSet(
  targets: readonly string[],
  allowed: readonly string[],
  ...extraLists: readonly (readonly string[])[]
): ReadonlySet<string> {
  const set = new Set<string>();
  for (const word of targets) {
    set.add(word.toUpperCase());
  }
  for (const word of allowed) {
    set.add(word.toUpperCase());
  }
  for (const list of extraLists) {
    for (const word of list) {
      set.add(word.toUpperCase());
    }
  }
  return set;
}

const WORDS_4_CHRISTMAS = WORDS_WORDLE_CHRISTMAS.filter((word) => word.length === 4);
const WORDS_5_CHRISTMAS = WORDS_WORDLE_CHRISTMAS.filter((word) => word.length === 5);
const WORDS_6_CHRISTMAS = WORDS_WORDLE_CHRISTMAS.filter((word) => word.length === 6);

export const ALLOWED_4_SET: ReadonlySet<string> = buildAllowedWordSet(
  WORDS_4_CHRISTMAS,
  WORDS_4_ALLOWED
);

export const ALLOWED_5_SET: ReadonlySet<string> = buildAllowedWordSet(
  WORDS_5_TARGETS,
  WORDS_5_ALLOWED,
  WORDS_5_CHRISTMAS
);

export const ALLOWED_6_SET: ReadonlySet<string> = buildAllowedWordSet(
  WORDS_6_CHRISTMAS,
  WORDS_6_ALLOWED
);

const EMPTY_WORD_SET: ReadonlySet<string> = new Set();

export const ALLOWED_WORDLE_BY_LENGTH: Readonly<Record<number, ReadonlySet<string>>> = {
  4: ALLOWED_4_SET,
  5: ALLOWED_5_SET,
  6: ALLOWED_6_SET
};

export function getAllowedWordleSet(length: number): ReadonlySet<string> {
  return ALLOWED_WORDLE_BY_LENGTH[length] ?? EMPTY_WORD_SET;
}

export function isAllowedWordleGuess(
  dictionaries: EngineDictionaries,
  guess: string,
  targetLength: number
): boolean {
  const normalized = guess.toUpperCase();
  const byLength = dictionaries.wordleAllowedByLength;
  if (
    byLength !== undefined &&
    !(
      targetLength === 5 &&
      byLength === ALLOWED_WORDLE_BY_LENGTH &&
      dictionaries.wordleAllowed !== ALLOWED_5_SET
    )
  ) {
    const lengthSet = byLength[targetLength];
    if (lengthSet !== undefined) {
      return lengthSet.has(normalized);
    }
  }
  return dictionaries.wordleAllowed.has(normalized);
}

export function createDefaultDictionaries(): EngineDictionaries {
  return {
    wordleTargets: WORDS_5_TARGETS,
    wordleAllowed: ALLOWED_5_SET,
    wordleAllowedByLength: ALLOWED_WORDLE_BY_LENGTH,
    hangmanTargets: WORDS_7_TARGETS,
    wordleNoelTargets: WORDS_WORDLE_CHRISTMAS,
    hangmanNoelTargets: WORDS_HANGMAN_CHRISTMAS
  };
}

export function getTargetPoolKey(mode: GameMode, wordTheme: WordTheme): TargetPoolKey {
  return `${mode}:${wordTheme}`;
}

export function getTargetPool(
  dictionaries: EngineDictionaries,
  mode: GameMode,
  wordTheme: WordTheme
): readonly string[] {
  if (mode === 'wordle') {
    return wordTheme === 'noel'
      ? (dictionaries.wordleNoelTargets ?? dictionaries.wordleTargets)
      : dictionaries.wordleTargets;
  }
  return wordTheme === 'noel'
    ? (dictionaries.hangmanNoelTargets ?? dictionaries.hangmanTargets)
    : dictionaries.hangmanTargets;
}

export function pickNextWord(
  candidates: readonly string[],
  previousWord: string | null,
  random: () => number = Math.random
): string {
  if (candidates.length === 0) {
    throw new Error('Word list must contain at least one candidate.');
  }
  if (candidates.length === 1) {
    return candidates[0];
  }
  const pool =
    previousWord === null
      ? candidates
      : candidates.filter((word) => word !== previousWord);
  const effectivePool = pool.length > 0 ? pool : candidates;
  const clamped = Math.min(Math.max(random(), 0), 0.999999999999);
  const index = Math.floor(clamped * effectivePool.length);
  return effectivePool[index];
}

export function pickNextCycledWord(
  candidates: readonly string[],
  seenInCycle: readonly string[],
  previousWord: string | null,
  random: () => number = Math.random
): { readonly target: string; readonly nextSeen: readonly string[] } {
  if (candidates.length === 0) {
    throw new Error('Word list must contain at least one candidate.');
  }
  const seenSet = new Set(seenInCycle);
  const unseen = candidates.filter((word) => !seenSet.has(word));
  if (unseen.length > 0) {
    const target = pickNextWord(unseen, previousWord, random);
    return {
      target,
      nextSeen: [...seenInCycle, target]
    };
  }
  const target = pickNextWord(candidates, previousWord, random);
  return {
    target,
    nextSeen: [target]
  };
}
