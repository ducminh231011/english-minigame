import { MODE_CONFIG } from './config';
import { pickNextWord } from './dictionary';
import { createHangmanRound, isHangmanSolved } from './hangman';
import { createStageState } from './stage';
import { createWordleRound, evaluateWordleGuess, mergeWordleKeyboard } from './wordle';
import type {
  ActiveRound,
  EngineDependencies,
  GameAction,
  GameMode,
  GameState,
  HangmanRoundState,
  WordleRoundState
} from './types';

export interface InitialGameOptions {
  readonly mode?: GameMode;
  readonly targetOverride?: string;
  readonly initialEventSeq?: number;
}

function selectTargetForMode(
  mode: GameMode,
  previousTarget: string | null,
  deps: EngineDependencies,
  targetOverride?: string
): string {
  if (targetOverride !== undefined) {
    return targetOverride.toUpperCase();
  }
  const pool =
    mode === 'wordle' ? deps.dictionaries.wordleTargets : deps.dictionaries.hangmanTargets;
  return pickNextWord(pool, previousTarget, deps.random);
}

function createRoundForMode(mode: GameMode, target: string): ActiveRound {
  return mode === 'wordle' ? createWordleRound(target) : createHangmanRound(target);
}

export function createInitialGameState(
  deps: EngineDependencies,
  options: InitialGameOptions = {}
): GameState {
  const mode: GameMode = options.mode ?? 'wordle';
  const target = selectTargetForMode(mode, null, deps, options.targetOverride);
  const maxWrong = MODE_CONFIG[mode].maxWrong;
  return {
    mode,
    stage: createStageState({
      wrongCount: 0,
      maxWrong,
      outcome: 'playing',
      lastEvent: 'reset',
      eventSeq: options.initialEventSeq ?? 0
    }),
    round: createRoundForMode(mode, target),
    lastTargetByMode: {
      wordle: mode === 'wordle' ? target : null,
      hangman: mode === 'hangman' ? target : null
    },
    roundEndedAt: null
  };
}

function handleWordleLetter(
  state: GameState,
  round: WordleRoundState,
  letter: string
): GameState {
  if (round.currentInput.length >= MODE_CONFIG.wordle.wordLength) {
    return state;
  }
  return {
    ...state,
    round: {
      ...round,
      currentInput: round.currentInput + letter,
      error: null
    }
  };
}

function handleWordleBackspace(state: GameState, round: WordleRoundState): GameState {
  if (round.currentInput.length === 0) {
    return state;
  }
  return {
    ...state,
    round: {
      ...round,
      currentInput: round.currentInput.slice(0, -1),
      error: null
    }
  };
}

function handleWordleClearInput(state: GameState, round: WordleRoundState): GameState {
  if (round.currentInput.length === 0) {
    return state;
  }
  return {
    ...state,
    round: {
      ...round,
      currentInput: '',
      error: null
    }
  };
}

function handleWordleSubmit(
  state: GameState,
  round: WordleRoundState,
  deps: EngineDependencies,
  now: number
): GameState {
  const guess = round.currentInput;
  if (guess.length < MODE_CONFIG.wordle.wordLength) {
    const nextErrorSeq = round.errorSeq + 1;
    return {
      ...state,
      round: {
        ...round,
        errorSeq: nextErrorSeq,
        error: {
          kind: 'too_short',
          message: 'Not enough letters',
          seq: nextErrorSeq
        }
      }
    };
  }

  if (!deps.dictionaries.wordleAllowed.has(guess)) {
    const nextErrorSeq = round.errorSeq + 1;
    return {
      ...state,
      round: {
        ...round,
        errorSeq: nextErrorSeq,
        error: {
          kind: 'not_in_list',
          message: 'Not in word list',
          seq: nextErrorSeq
        }
      }
    };
  }

  const evaluations = evaluateWordleGuess(guess, round.target);
  const nextGuesses = [...round.guesses, { word: guess, evaluations }];
  const nextKeyboard = mergeWordleKeyboard(round.keyboard, guess, evaluations);
  const nextEventSeq = state.stage.eventSeq + 1;

  if (guess === round.target) {
    return {
      ...state,
      stage: createStageState({
        wrongCount: state.stage.wrongCount,
        maxWrong: state.stage.maxWrong,
        outcome: 'win',
        lastEvent: 'win',
        eventSeq: nextEventSeq
      }),
      round: {
        ...round,
        guesses: nextGuesses,
        currentInput: '',
        keyboard: nextKeyboard,
        error: null
      },
      roundEndedAt: now
    };
  }

  const nextWrongCount = state.stage.wrongCount + 1;
  const isLoss = nextWrongCount >= state.stage.maxWrong;

  return {
    ...state,
    stage: createStageState({
      wrongCount: nextWrongCount,
      maxWrong: state.stage.maxWrong,
      outcome: isLoss ? 'lose' : 'playing',
      lastEvent: isLoss ? 'lose' : 'wrong',
      eventSeq: nextEventSeq
    }),
    round: {
      ...round,
      guesses: nextGuesses,
      currentInput: '',
      keyboard: nextKeyboard,
      error: null
    },
    roundEndedAt: isLoss ? now : null
  };
}

function handleHangmanLetter(
  state: GameState,
  round: HangmanRoundState,
  letter: string,
  now: number
): GameState {
  if (round.guessedLetters.includes(letter)) {
    const nextPulseSeq = round.duplicatePulseSeq + 1;
    return {
      ...state,
      round: {
        ...round,
        duplicatePulseSeq: nextPulseSeq,
        duplicatePulse: { letter, seq: nextPulseSeq }
      }
    };
  }

  const nextGuessedLetters = [...round.guessedLetters, letter];
  const isPresent = round.target.includes(letter);
  const nextEventSeq = state.stage.eventSeq + 1;

  if (isPresent) {
    const nextKeyboard = { ...round.keyboard, [letter]: 'correct' as const };
    const solved = isHangmanSolved(round.target, nextGuessedLetters);
    return {
      ...state,
      stage: createStageState({
        wrongCount: state.stage.wrongCount,
        maxWrong: state.stage.maxWrong,
        outcome: solved ? 'win' : 'playing',
        lastEvent: solved ? 'win' : 'correct',
        eventSeq: nextEventSeq
      }),
      round: {
        ...round,
        guessedLetters: nextGuessedLetters,
        keyboard: nextKeyboard,
        duplicatePulse: null
      },
      roundEndedAt: solved ? now : null
    };
  }

  const nextKeyboard = { ...round.keyboard, [letter]: 'absent' as const };
  const nextWrongCount = state.stage.wrongCount + 1;
  const isLoss = nextWrongCount >= state.stage.maxWrong;

  return {
    ...state,
    stage: createStageState({
      wrongCount: nextWrongCount,
      maxWrong: state.stage.maxWrong,
      outcome: isLoss ? 'lose' : 'playing',
      lastEvent: isLoss ? 'lose' : 'wrong',
      eventSeq: nextEventSeq
    }),
    round: {
      ...round,
      guessedLetters: nextGuessedLetters,
      keyboard: nextKeyboard,
      duplicatePulse: null
    },
    roundEndedAt: isLoss ? now : null
  };
}

function startFreshRound(
  state: GameState,
  mode: GameMode,
  deps: EngineDependencies,
  targetOverride?: string
): GameState {
  const target = selectTargetForMode(
    mode,
    state.lastTargetByMode[mode],
    deps,
    targetOverride
  );
  return {
    mode,
    stage: createStageState({
      wrongCount: 0,
      maxWrong: MODE_CONFIG[mode].maxWrong,
      outcome: 'playing',
      lastEvent: 'reset',
      eventSeq: state.stage.eventSeq + 1
    }),
    round: createRoundForMode(mode, target),
    lastTargetByMode: {
      ...state.lastTargetByMode,
      [mode]: target
    },
    roundEndedAt: null
  };
}

export function gameReducer(
  state: GameState,
  action: GameAction,
  deps: EngineDependencies
): GameState {
  switch (action.type) {
    case 'INPUT_LETTER': {
      if (state.stage.outcome !== 'playing') {
        return state;
      }
      const normalized = action.letter.toUpperCase();
      if (!/^[A-Z]$/.test(normalized)) {
        return state;
      }
      if (state.round.mode === 'wordle') {
        return handleWordleLetter(state, state.round, normalized);
      }
      return handleHangmanLetter(state, state.round, normalized, action.now ?? Date.now());
    }
    case 'BACKSPACE': {
      if (state.stage.outcome !== 'playing' || state.round.mode !== 'wordle') {
        return state;
      }
      return handleWordleBackspace(state, state.round);
    }
    case 'CLEAR_INPUT': {
      if (state.stage.outcome !== 'playing' || state.round.mode !== 'wordle') {
        return state;
      }
      return handleWordleClearInput(state, state.round);
    }
    case 'SUBMIT_GUESS': {
      if (state.stage.outcome !== 'playing' || state.round.mode !== 'wordle') {
        return state;
      }
      return handleWordleSubmit(state, state.round, deps, action.now ?? Date.now());
    }
    case 'NEW_ROUND': {
      return startFreshRound(state, state.mode, deps, action.targetOverride);
    }
    case 'SWITCH_MODE': {
      if (action.mode === state.mode) {
        return state;
      }
      return startFreshRound(state, action.mode, deps, action.targetOverride);
    }
    case 'CLEAR_WORDLE_ERROR': {
      if (state.round.mode !== 'wordle' || state.round.error === null) {
        return state;
      }
      return {
        ...state,
        round: {
          ...state.round,
          error: null
        }
      };
    }
  }
}
