import { describe, expect, it } from 'vitest';
import { createDefaultDictionaries } from '../dictionary';
import { createInitialGameState, gameReducer } from '../gameEngine';
import {
  createEmptyKeyboard,
  deriveWordleBoardView,
  evaluateWordleGuess,
  mergeKeyState,
  mergeWordleKeyboard
} from '../wordle';

function typeAndSubmit(
  state: ReturnType<typeof createInitialGameState>,
  word: string,
  deps: { dictionaries: ReturnType<typeof createDefaultDictionaries> },
  now = 1000
) {
  let next = state;
  for (const ch of word) {
    next = gameReducer(next, { type: 'INPUT_LETTER', letter: ch, now }, deps);
  }
  return gameReducer(next, { type: 'SUBMIT_GUESS', now }, deps);
}

describe('Wordle two-pass evaluator', () => {
  it('scores PAPAL against APPLE with strict duplicate accounting', () => {
    expect(evaluateWordleGuess('PAPAL', 'APPLE')).toEqual([
      'present',
      'present',
      'correct',
      'absent',
      'present'
    ]);
  });

  it('scores PUPPY against APPLE consuming exact match quota first', () => {
    expect(evaluateWordleGuess('PUPPY', 'APPLE')).toEqual([
      'present',
      'absent',
      'correct',
      'absent',
      'absent'
    ]);
  });

  it('scores GEESE against SHEEP with repeated target and guess letters', () => {
    expect(evaluateWordleGuess('GEESE', 'SHEEP')).toEqual([
      'absent',
      'present',
      'correct',
      'present',
      'absent'
    ]);
  });

  it('scores EERIE against LEVEL without over-marking extra E occurrences', () => {
    expect(evaluateWordleGuess('EERIE', 'LEVEL')).toEqual([
      'present',
      'correct',
      'absent',
      'absent',
      'absent'
    ]);
  });

  it('scores ALGAE against APPLE mixing exact and present duplicate letters', () => {
    expect(evaluateWordleGuess('ALGAE', 'APPLE')).toEqual([
      'correct',
      'present',
      'absent',
      'absent',
      'correct'
    ]);
  });

  it('scores exact match as all correct and disjoint guess as all absent', () => {
    expect(evaluateWordleGuess('APPLE', 'APPLE')).toEqual([
      'correct',
      'correct',
      'correct',
      'correct',
      'correct'
    ]);
    expect(evaluateWordleGuess('ROBOT', 'SHEEP')).toEqual([
      'absent',
      'absent',
      'absent',
      'absent',
      'absent'
    ]);
  });
});

describe('Wordle keyboard state priority', () => {
  it('enforces correct > present > absent > unused and never downgrades', () => {
    expect(mergeKeyState('unused', 'absent')).toBe('absent');
    expect(mergeKeyState('absent', 'present')).toBe('present');
    expect(mergeKeyState('present', 'correct')).toBe('correct');
    expect(mergeKeyState('correct', 'present')).toBe('correct');
    expect(mergeKeyState('correct', 'absent')).toBe('correct');
    expect(mergeKeyState('correct', 'unused')).toBe('correct');
    expect(mergeKeyState('present', 'absent')).toBe('present');
    expect(mergeKeyState('absent', 'unused')).toBe('absent');
  });

  it('keeps highest priority within a single duplicate-letter guess and across turns', () => {
    const kb0 = createEmptyKeyboard();
    const eval1 = evaluateWordleGuess('PAPAL', 'APPLE');
    const kb1 = mergeWordleKeyboard(kb0, 'PAPAL', eval1);
    expect(kb1.P).toBe('correct');
    expect(kb1.A).toBe('present');
    expect(kb1.L).toBe('present');

    const eval2 = evaluateWordleGuess('PLANT', 'APPLE');
    const kb2 = mergeWordleKeyboard(kb1, 'PLANT', eval2);
    expect(kb2.P).toBe('correct');
    expect(kb2.A).toBe('present');
    expect(kb2.L).toBe('present');
    expect(kb2.N).toBe('absent');
    expect(kb2.T).toBe('absent');
  });
});

describe('Wordle invalid and short guess handling', () => {
  it('preserves input and leaves wrongCount and eventSeq untouched on short guess', () => {
    const deps = { dictionaries: createDefaultDictionaries() };
    let state = createInitialGameState(deps, { mode: 'wordle', targetOverride: 'APPLE' });
    const initialStage = state.stage;

    state = typeAndSubmit(state, 'APP', deps);

    expect(state.stage).toEqual(initialStage);
    expect(state.round.mode).toBe('wordle');
    if (state.round.mode === 'wordle') {
      expect(state.round.currentInput).toBe('APP');
      expect(state.round.guesses).toHaveLength(0);
      expect(state.round.error?.kind).toBe('too_short');
      expect(state.round.error?.seq).toBe(1);
    }

    state = gameReducer(state, { type: 'BACKSPACE' }, deps);
    if (state.round.mode === 'wordle') {
      expect(state.round.currentInput).toBe('AP');
      expect(state.round.error).toBeNull();
    }
  });

  it('preserves input and leaves wrongCount and eventSeq untouched on non-dictionary word', () => {
    const deps = { dictionaries: createDefaultDictionaries() };
    let state = createInitialGameState(deps, { mode: 'wordle', targetOverride: 'APPLE' });
    const initialStage = state.stage;

    state = typeAndSubmit(state, 'ZZZZZ', deps);

    expect(state.stage).toEqual(initialStage);
    if (state.round.mode === 'wordle') {
      expect(state.round.currentInput).toBe('ZZZZZ');
      expect(state.round.guesses).toHaveLength(0);
      expect(state.round.error?.kind).toBe('not_in_list');
      expect(state.round.error?.seq).toBe(1);
    }

    state = gameReducer(state, { type: 'SUBMIT_GUESS' }, deps);
    expect(state.stage).toEqual(initialStage);
    if (state.round.mode === 'wordle') {
      expect(state.round.currentInput).toBe('ZZZZZ');
      expect(state.round.error?.seq).toBe(2);
    }

    state = gameReducer(state, { type: 'BACKSPACE' }, deps);
    if (state.round.mode === 'wordle') {
      expect(state.round.currentInput).toBe('ZZZZ');
    }
  });

  it('keeps at most 5 history rows above the active or final evaluated bottom row', () => {
    const deps = { dictionaries: createDefaultDictionaries() };
    let state = createInitialGameState(deps, { mode: 'wordle', targetOverride: 'APPLE' });
    const wrongWords = ['CRANE', 'SLATE', 'ROAST', 'TRACE', 'SLEEP', 'SHEEP'];

    for (let i = 0; i < 5; i += 1) {
      state = typeAndSubmit(state, wrongWords[i], deps, 1000 + i * 100);
    }
    expect(state.stage.outcome).toBe('playing');
    if (state.round.mode === 'wordle') {
      const playingView = deriveWordleBoardView(state.round, state.stage.outcome, 5);
      expect(playingView.historyGuesses).toHaveLength(5);
      expect(playingView.bottomRow.kind).toBe('active');
    }

    state = typeAndSubmit(state, wrongWords[5], deps, 2000);
    expect(state.stage.outcome).toBe('lose');
    if (state.round.mode === 'wordle') {
      const loseView = deriveWordleBoardView(state.round, state.stage.outcome, 5);
      expect(loseView.historyGuesses).toHaveLength(5);
      expect(loseView.bottomRow.kind).toBe('evaluated');
      if (loseView.bottomRow.kind === 'evaluated') {
        expect(loseView.bottomRow.guess.word).toBe('SHEEP');
      }
    }
  });

  it('supports 4-letter and 6-letter Noel Wordle rounds with normal English guesses, capping, and multi-letter deletion', () => {
    const deps = { dictionaries: createDefaultDictionaries() };

    let state4 = createInitialGameState(deps, {
      mode: 'wordle',
      wordTheme: 'noel',
      targetOverride: 'XMAS'
    });

    for (const ch of 'SNOWS') {
      state4 = gameReducer(state4, { type: 'INPUT_LETTER', letter: ch, now: 100 }, deps);
    }
    expect(state4.round.mode).toBe('wordle');
    if (state4.round.mode === 'wordle') {
      expect(state4.round.currentInput).toBe('SNOW');
    }

    state4 = gameReducer(state4, { type: 'BACKSPACE' }, deps);
    state4 = gameReducer(state4, { type: 'SUBMIT_GUESS', now: 120 }, deps);
    if (state4.round.mode === 'wordle') {
      expect(state4.round.error?.kind).toBe('too_short');
    }

    state4 = gameReducer(state4, { type: 'CLEAR_INPUT' }, deps);
    state4 = typeAndSubmit(state4, 'ZZZZ', deps, 140);
    if (state4.round.mode === 'wordle') {
      expect(state4.round.error?.kind).toBe('not_in_list');
    }

    state4 = gameReducer(state4, { type: 'CLEAR_INPUT' }, deps);
    state4 = typeAndSubmit(state4, 'SNOW', deps, 160);
    expect(state4.stage.wrongCount).toBe(1);
    if (state4.round.mode === 'wordle') {
      expect(state4.round.guesses[0].word).toBe('SNOW');
      expect(state4.round.guesses[0].evaluations).toEqual([
        'present',
        'absent',
        'absent',
        'absent'
      ]);
    }

    state4 = typeAndSubmit(state4, 'XMAS', deps, 200);
    expect(state4.stage.outcome).toBe('win');

    let state6 = createInitialGameState(deps, {
      mode: 'wordle',
      wordTheme: 'noel',
      targetOverride: 'SLEIGH'
    });

    for (const ch of 'WINTERS') {
      state6 = gameReducer(state6, { type: 'INPUT_LETTER', letter: ch, now: 300 }, deps);
    }
    if (state6.round.mode === 'wordle') {
      expect(state6.round.currentInput).toBe('WINTER');
    }

    state6 = gameReducer(state6, { type: 'BACKSPACE' }, deps);
    state6 = gameReducer(state6, { type: 'BACKSPACE' }, deps);
    if (state6.round.mode === 'wordle') {
      expect(state6.round.currentInput).toBe('WINT');
    }

    state6 = gameReducer(state6, { type: 'CLEAR_INPUT' }, deps);
    state6 = typeAndSubmit(state6, 'ZZZZZZ', deps, 320);
    if (state6.round.mode === 'wordle') {
      expect(state6.round.error?.kind).toBe('not_in_list');
    }

    state6 = gameReducer(state6, { type: 'CLEAR_INPUT' }, deps);
    state6 = typeAndSubmit(state6, 'WINTER', deps, 340);
    expect(state6.stage.wrongCount).toBe(1);
    if (state6.round.mode === 'wordle') {
      expect(state6.round.guesses[0].word).toBe('WINTER');
      expect(state6.round.guesses[0].evaluations).toEqual([
        'absent',
        'present',
        'absent',
        'absent',
        'present',
        'absent'
      ]);
    }

    state6 = typeAndSubmit(state6, 'GRINCH', deps, 360);
    expect(state6.stage.wrongCount).toBe(2);

    state6 = typeAndSubmit(state6, 'SLEIGH', deps, 400);
    expect(state6.stage.outcome).toBe('win');
  });
});
