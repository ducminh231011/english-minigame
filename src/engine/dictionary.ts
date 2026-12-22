import {
  WORDS_5_ALLOWED,
  WORDS_5_CHRISTMAS,
  WORDS_5_TARGETS,
  WORDS_7_CHRISTMAS,
  WORDS_7_TARGETS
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

export const ALLOWED_5_SET: ReadonlySet<string> = buildAllowedWordSet(
  WORDS_5_TARGETS,
  WORDS_5_ALLOWED,
  WORDS_5_CHRISTMAS
);

export function createDefaultDictionaries(): EngineDictionaries {
  return {
    wordleTargets: WORDS_5_TARGETS,
    wordleAllowed: ALLOWED_5_SET,
    hangmanTargets: WORDS_7_TARGETS,
    wordleNoelTargets: WORDS_5_CHRISTMAS,
    hangmanNoelTargets: WORDS_7_CHRISTMAS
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
