import { ALPHABET, KEY_STATE_PRIORITY } from './config';
import type {
  GameOutcome,
  KeyboardMap,
  KeyState,
  LetterEvaluation,
  WordleGuess,
  WordleRoundState
} from './types';

export function createEmptyKeyboard(): KeyboardMap {
  const map: Record<string, KeyState> = {};
  for (const letter of ALPHABET) {
    map[letter] = 'unused';
  }
  return map;
}

export function evaluateWordleGuess(
  guess: string,
  target: string
): readonly LetterEvaluation[] {
  const normalizedGuess = guess.toUpperCase();
  const normalizedTarget = target.toUpperCase();
  if (normalizedGuess.length !== normalizedTarget.length) {
    throw new Error('Guess and target must have identical lengths.');
  }

  const length = normalizedTarget.length;
  const evaluations: LetterEvaluation[] = new Array<LetterEvaluation>(length).fill('absent');
  const remainingCounts: Record<string, number> = {};

  for (let i = 0; i < length; i += 1) {
    const guessChar = normalizedGuess[i];
    const targetChar = normalizedTarget[i];
    if (guessChar === targetChar) {
      evaluations[i] = 'correct';
    } else {
      remainingCounts[targetChar] = (remainingCounts[targetChar] ?? 0) + 1;
    }
  }

  for (let i = 0; i < length; i += 1) {
    if (evaluations[i] === 'correct') {
      continue;
    }
    const guessChar = normalizedGuess[i];
    const available = remainingCounts[guessChar] ?? 0;
    if (available > 0) {
      evaluations[i] = 'present';
      remainingCounts[guessChar] = available - 1;
    } else {
      evaluations[i] = 'absent';
    }
  }

  return evaluations;
}

export function mergeKeyState(current: KeyState, incoming: KeyState): KeyState {
  return KEY_STATE_PRIORITY[incoming] > KEY_STATE_PRIORITY[current] ? incoming : current;
}

export function mergeWordleKeyboard(
  keyboard: KeyboardMap,
  guess: string,
  evaluations: readonly LetterEvaluation[]
): KeyboardMap {
  const normalizedGuess = guess.toUpperCase();
  const next: Record<string, KeyState> = { ...keyboard };
  for (let i = 0; i < normalizedGuess.length; i += 1) {
    const letter = normalizedGuess[i];
    const current = next[letter] ?? 'unused';
    next[letter] = mergeKeyState(current, evaluations[i]);
  }
  return next;
}

export function createWordleRound(target: string): WordleRoundState {
  return {
    mode: 'wordle',
    target: target.toUpperCase(),
    guesses: [],
    currentInput: '',
    keyboard: createEmptyKeyboard(),
    error: null,
    errorSeq: 0
  };
}

export type WordleBottomRowView =
  | { readonly kind: 'active'; readonly letters: string }
  | { readonly kind: 'evaluated'; readonly guess: WordleGuess };

export interface WordleBoardView {
  readonly historyGuesses: readonly WordleGuess[];
  readonly bottomRow: WordleBottomRowView;
}

export function deriveWordleBoardView(
  round: WordleRoundState,
  outcome: GameOutcome,
  maxHistoryRows: number
): WordleBoardView {
  if (outcome === 'playing' || round.guesses.length === 0) {
    return {
      historyGuesses: round.guesses.slice(0, maxHistoryRows),
      bottomRow: { kind: 'active', letters: round.currentInput }
    };
  }
  const splitIndex = Math.max(0, round.guesses.length - 1);
  return {
    historyGuesses: round.guesses.slice(0, Math.min(splitIndex, maxHistoryRows)),
    bottomRow: { kind: 'evaluated', guess: round.guesses[round.guesses.length - 1] }
  };
}
