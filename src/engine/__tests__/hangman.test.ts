import { describe, expect, it } from 'vitest';
import { createDefaultDictionaries } from '../dictionary';
import { createInitialGameState, gameReducer } from '../gameEngine';
import { deriveHangmanSlots } from '../hangman';

describe('Hangman mode mechanics', () => {
  it('reveals all occurrences of a matching letter and emits correct', () => {
    const deps = { dictionaries: createDefaultDictionaries() };
    let state = createInitialGameState(deps, { mode: 'hangman', targetOverride: 'BALANCE' });

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'A', now: 100 }, deps);

    expect(state.stage).toEqual({
      wrongCount: 0,
      maxWrong: 8,
      damageRatio: 0,
      outcome: 'playing',
      lastEvent: 'correct',
      eventSeq: 1
    });

    if (state.round.mode === 'hangman') {
      const slots = deriveHangmanSlots(
        state.round.target,
        state.round.guessedLetters,
        state.stage.outcome
      );
      expect(slots.map((s) => `${s.status}:${s.char}`)).toEqual([
        'hidden:',
        'revealed:A',
        'hidden:',
        'revealed:A',
        'hidden:',
        'hidden:',
        'hidden:'
      ]);
      expect(state.round.keyboard.A).toBe('correct');
    }
  });

  it('treats duplicate letter input as strict no-op without penalty or stage event', () => {
    const deps = { dictionaries: createDefaultDictionaries() };
    let state = createInitialGameState(deps, { mode: 'hangman', targetOverride: 'BALANCE' });

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'A', now: 100 }, deps);
    const stageAfterCorrect = state.stage;

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'A', now: 200 }, deps);
    expect(state.stage).toEqual(stageAfterCorrect);
    if (state.round.mode === 'hangman') {
      expect(state.round.duplicatePulse).toEqual({ letter: 'A', seq: 1 });
      expect(state.round.guessedLetters).toEqual(['A']);
    }

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'Z', now: 300 }, deps);
    const stageAfterWrong = state.stage;
    expect(stageAfterWrong.wrongCount).toBe(1);
    expect(stageAfterWrong.eventSeq).toBe(2);

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'Z', now: 400 }, deps);
    expect(state.stage).toEqual(stageAfterWrong);
    if (state.round.mode === 'hangman') {
      expect(state.round.duplicatePulse).toEqual({ letter: 'Z', seq: 2 });
      expect(state.round.guessedLetters).toEqual(['A', 'Z']);
    }
  });

  it('emits win when the last missing letter completes all 7 slots', () => {
    const deps = { dictionaries: createDefaultDictionaries() };
    let state = createInitialGameState(deps, { mode: 'hangman', targetOverride: 'BALANCE' });

    for (const letter of ['B', 'A', 'L', 'N', 'C']) {
      state = gameReducer(state, { type: 'INPUT_LETTER', letter, now: 100 }, deps);
      expect(state.stage.outcome).toBe('playing');
      expect(state.stage.lastEvent).toBe('correct');
    }

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'E', now: 500 }, deps);
    expect(state.stage).toEqual({
      wrongCount: 0,
      maxWrong: 8,
      damageRatio: 0,
      outcome: 'win',
      lastEvent: 'win',
      eventSeq: 6
    });
    expect(state.roundEndedAt).toBe(500);
  });

  it('fills remaining unrevealed letters as missed on loss while preserving revealed letters', () => {
    const deps = { dictionaries: createDefaultDictionaries() };
    let state = createInitialGameState(deps, { mode: 'hangman', targetOverride: 'BALANCE' });

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'A', now: 100 }, deps);
    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'E', now: 110 }, deps);

    const wrongLetters = ['D', 'F', 'G', 'H', 'I', 'J', 'K', 'M'];
    for (let i = 0; i < wrongLetters.length; i += 1) {
      state = gameReducer(
        state,
        { type: 'INPUT_LETTER', letter: wrongLetters[i], now: 200 + i * 10 },
        deps
      );
    }

    expect(state.stage).toEqual({
      wrongCount: 8,
      maxWrong: 8,
      damageRatio: 1,
      outcome: 'lose',
      lastEvent: 'lose',
      eventSeq: 10
    });

    if (state.round.mode === 'hangman') {
      const slots = deriveHangmanSlots(
        state.round.target,
        state.round.guessedLetters,
        state.stage.outcome
      );
      expect(slots).toEqual([
        { char: 'B', status: 'missed' },
        { char: 'A', status: 'revealed' },
        { char: 'L', status: 'missed' },
        { char: 'A', status: 'revealed' },
        { char: 'N', status: 'missed' },
        { char: 'C', status: 'missed' },
        { char: 'E', status: 'revealed' }
      ]);
    }
  });
});
