import { createEmptyKeyboard } from './wordle';
import type { GameOutcome, HangmanRoundState, HangmanSlot } from './types';

const GUESSABLE_LETTER = /^[A-Z]$/;

export function isHangmanLetter(char: string): boolean {
  return GUESSABLE_LETTER.test(char);
}

export function isHangmanPhrase(target: string): boolean {
  return target.includes(' ');
}

export function countHangmanLetters(target: string): number {
  const normalized = target.toUpperCase();
  let count = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    if (isHangmanLetter(normalized[i])) {
      count += 1;
    }
  }
  return count;
}

export function countRevealedHangmanLetters(
  target: string,
  guessedLetters: readonly string[]
): number {
  const guessedSet = new Set(guessedLetters.map((letter) => letter.toUpperCase()));
  const normalized = target.toUpperCase();
  let count = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    const char = normalized[i];
    if (isHangmanLetter(char) && guessedSet.has(char)) {
      count += 1;
    }
  }
  return count;
}

export function createHangmanRound(target: string): HangmanRoundState {
  return {
    mode: 'hangman',
    target: target.toUpperCase(),
    guessedLetters: [],
    keyboard: createEmptyKeyboard(),
    duplicatePulse: null,
    duplicatePulseSeq: 0
  };
}

export function isHangmanSolved(
  target: string,
  guessedLetters: readonly string[]
): boolean {
  const guessedSet = new Set(guessedLetters.map((letter) => letter.toUpperCase()));
  const normalized = target.toUpperCase();
  let hasLetter = false;
  for (let i = 0; i < normalized.length; i += 1) {
    const char = normalized[i];
    if (!isHangmanLetter(char)) {
      continue;
    }
    hasLetter = true;
    if (!guessedSet.has(char)) {
      return false;
    }
  }
  return hasLetter;
}

export function deriveHangmanSlots(
  target: string,
  guessedLetters: readonly string[],
  outcome: GameOutcome
): readonly HangmanSlot[] {
  const guessedSet = new Set(guessedLetters.map((letter) => letter.toUpperCase()));
  return Array.from(target.toUpperCase()).map((char) => {
    if (!isHangmanLetter(char)) {
      return { char, status: 'space' };
    }
    if (guessedSet.has(char)) {
      return { char, status: 'revealed' };
    }
    if (outcome === 'lose') {
      return { char, status: 'missed' };
    }
    return { char: '', status: 'hidden' };
  });
}
