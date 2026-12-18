import { WORDS_5_ALLOWED, WORDS_5_TARGETS, WORDS_7_TARGETS } from '../data/wordlists';
import type { EngineDictionaries } from './types';

export function buildAllowedWordSet(
  targets: readonly string[],
  allowed: readonly string[]
): ReadonlySet<string> {
  const set = new Set<string>();
  for (const word of targets) {
    set.add(word.toUpperCase());
  }
  for (const word of allowed) {
    set.add(word.toUpperCase());
  }
  return set;
}

export function createDefaultDictionaries(): EngineDictionaries {
  return {
    wordleTargets: WORDS_5_TARGETS,
    wordleAllowed: buildAllowedWordSet(WORDS_5_TARGETS, WORDS_5_ALLOWED),
    hangmanTargets: WORDS_7_TARGETS
  };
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
  const pool = previousWord === null
    ? candidates
    : candidates.filter((word) => word !== previousWord);
  const effectivePool = pool.length > 0 ? pool : candidates;
  const clamped = Math.min(Math.max(random(), 0), 0.999999999999);
  const index = Math.floor(clamped * effectivePool.length);
  return effectivePool[index];
}
