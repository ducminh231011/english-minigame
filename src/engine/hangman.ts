import { createEmptyKeyboard } from './wordle';
import type { GameOutcome, HangmanRoundState, HangmanSlot } from './types';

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
  const guessedSet = new Set(guessedLetters);
  for (let i = 0; i < target.length; i += 1) {
    if (!guessedSet.has(target[i])) {
      return false;
    }
  }
  return true;
}

export function deriveHangmanSlots(
  target: string,
  guessedLetters: readonly string[],
  outcome: GameOutcome
): readonly HangmanSlot[] {
  const guessedSet = new Set(guessedLetters);
  return Array.from(target).map((char) => {
    if (guessedSet.has(char)) {
      return { char, status: 'revealed' };
    }
    if (outcome === 'lose') {
      return { char, status: 'missed' };
    }
    return { char: '', status: 'hidden' };
  });
}
