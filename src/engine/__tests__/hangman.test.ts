import { describe, expect, it } from 'vitest';
import { createDefaultDictionaries } from '../dictionary';
import { createInitialGameState, gameReducer } from '../gameEngine';
import {
  countHangmanLetters,
  countRevealedHangmanLetters,
  deriveHangmanSlots,
  isHangmanSolved
} from '../hangman';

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

  it('supports 4-letter (NOEL) and 11-letter (GINGERBREAD) Noel Hangman rounds dynamically', () => {
    const deps = { dictionaries: createDefaultDictionaries() };

    let state4 = createInitialGameState(deps, {
      mode: 'hangman',
      wordTheme: 'noel',
      targetOverride: 'NOEL'
    });
    for (const ch of ['N', 'O', 'E', 'L']) {
      state4 = gameReducer(state4, { type: 'INPUT_LETTER', letter: ch, now: 100 }, deps);
    }
    expect(state4.stage.outcome).toBe('win');
    if (state4.round.mode === 'hangman') {
      const slots = deriveHangmanSlots(
        state4.round.target,
        state4.round.guessedLetters,
        state4.stage.outcome
      );
      expect(slots).toHaveLength(4);
      expect(slots.every((s) => s.status === 'revealed')).toBe(true);
    }

    let state11 = createInitialGameState(deps, {
      mode: 'hangman',
      wordTheme: 'noel',
      targetOverride: 'GINGERBREAD'
    });
    state11 = gameReducer(state11, { type: 'INPUT_LETTER', letter: 'G', now: 100 }, deps);
    state11 = gameReducer(state11, { type: 'INPUT_LETTER', letter: 'E', now: 110 }, deps);
    if (state11.round.mode === 'hangman') {
      const partialSlots = deriveHangmanSlots(
        state11.round.target,
        state11.round.guessedLetters,
        state11.stage.outcome
      );
      expect(partialSlots).toHaveLength(11);
      expect(partialSlots.filter((s) => s.status === 'revealed')).toHaveLength(4);
    }

    for (const wrong of ['C', 'F', 'H', 'J', 'K', 'L', 'M', 'O']) {
      state11 = gameReducer(state11, { type: 'INPUT_LETTER', letter: wrong, now: 200 }, deps);
    }
    expect(state11.stage.outcome).toBe('lose');
    if (state11.round.mode === 'hangman') {
      const lostSlots = deriveHangmanSlots(
        state11.round.target,
        state11.round.guessedLetters,
        state11.stage.outcome
      );
      expect(lostSlots).toHaveLength(11);
      expect(lostSlots.map((s) => s.char).join('')).toBe('GINGERBREAD');
      expect(lostSlots.filter((s) => s.status === 'revealed')).toHaveLength(4);
      expect(lostSlots.filter((s) => s.status === 'missed')).toHaveLength(7);
    }
  });

  it('auto-reveals spaces, excludes spaces from letter counts, and solves phrases without guessing space', () => {
    const deps = { dictionaries: createDefaultDictionaries() };

    expect(countHangmanLetters('CANDY CANE')).toBe(9);
    expect(countHangmanLetters('MERRY CHRISTMAS')).toBe(14);
    expect(countHangmanLetters('CHRISTMAS CAROL')).toBe(14);
    expect(countRevealedHangmanLetters('CANDY CANE', [])).toBe(0);
    expect(countRevealedHangmanLetters('CANDY CANE', ['C', 'A'])).toBe(4);
    expect(isHangmanSolved('CANDY CANE', ['C', 'A', 'N', 'D', 'Y'])).toBe(false);
    expect(isHangmanSolved('CANDY CANE', ['C', 'A', 'N', 'D', 'Y', 'E'])).toBe(true);

    let state = createInitialGameState(deps, {
      mode: 'hangman',
      wordTheme: 'noel',
      targetOverride: 'CANDY CANE'
    });

    const beforeSpace = state;
    state = gameReducer(state, { type: 'INPUT_LETTER', letter: ' ', now: 50 }, deps);
    expect(state).toBe(beforeSpace);

    if (state.round.mode === 'hangman') {
      const initialSlots = deriveHangmanSlots(
        state.round.target,
        state.round.guessedLetters,
        state.stage.outcome
      );
      expect(initialSlots).toHaveLength(10);
      expect(initialSlots[5]).toEqual({ char: ' ', status: 'space' });
      expect(initialSlots.filter((s) => s.status === 'revealed')).toHaveLength(0);
      expect(initialSlots.filter((s) => s.status === 'hidden')).toHaveLength(9);
    }

    for (const letter of ['C', 'A', 'N', 'D', 'Y']) {
      state = gameReducer(state, { type: 'INPUT_LETTER', letter, now: 100 }, deps);
      expect(state.stage.outcome).toBe('playing');
    }

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'E', now: 200 }, deps);
    expect(state.stage.outcome).toBe('win');
    expect(state.stage.wrongCount).toBe(0);
    if (state.round.mode === 'hangman') {
      const winSlots = deriveHangmanSlots(
        state.round.target,
        state.round.guessedLetters,
        state.stage.outcome
      );
      expect(winSlots[5]).toEqual({ char: ' ', status: 'space' });
      expect(winSlots.filter((s) => s.status === 'revealed')).toHaveLength(9);
      expect(winSlots.map((s) => s.char).join('')).toBe('CANDY CANE');
    }
  });

  it('preserves space slot and reveals full phrase cleanly on Hangman phrase loss', () => {
    const deps = { dictionaries: createDefaultDictionaries() };
    let state = createInitialGameState(deps, {
      mode: 'hangman',
      wordTheme: 'noel',
      targetOverride: 'CHRISTMAS CAROL'
    });

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'C', now: 100 }, deps);
    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'A', now: 110 }, deps);

    for (const wrong of ['B', 'D', 'E', 'F', 'G', 'J', 'K', 'N']) {
      state = gameReducer(state, { type: 'INPUT_LETTER', letter: wrong, now: 200 }, deps);
    }

    expect(state.stage.outcome).toBe('lose');
    if (state.round.mode === 'hangman') {
      const lostSlots = deriveHangmanSlots(
        state.round.target,
        state.round.guessedLetters,
        state.stage.outcome
      );
      expect(lostSlots).toHaveLength(15);
      expect(lostSlots[9]).toEqual({ char: ' ', status: 'space' });
      expect(lostSlots.filter((s) => s.status === 'revealed')).toHaveLength(4);
      expect(lostSlots.filter((s) => s.status === 'missed')).toHaveLength(10);
      expect(lostSlots.map((s) => s.char).join('')).toBe('CHRISTMAS CAROL');
    }
  });
});
