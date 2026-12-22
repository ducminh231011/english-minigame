import { describe, expect, it } from 'vitest';
import { END_ROUND_ENTER_GUARD_MS, MODE_CONFIG } from '../config';
import { createDefaultDictionaries, pickNextWord } from '../dictionary';
import { createInitialGameState, gameReducer } from '../gameEngine';
import { canStartNewRoundViaEnter, parsePhysicalKeyEvent } from '../keyboardGuard';
import { computeDamageRatio } from '../stage';

function submitWord(
  state: ReturnType<typeof createInitialGameState>,
  word: string,
  deps: { dictionaries: ReturnType<typeof createDefaultDictionaries> },
  now: number
) {
  let next = state;
  for (const ch of word) {
    next = gameReducer(next, { type: 'INPUT_LETTER', letter: ch, now }, deps);
  }
  return gameReducer(next, { type: 'SUBMIT_GUESS', now }, deps);
}

describe('Stage contract transitions across both modes', () => {
  it('tracks exact Wordle wrongCount, damageRatio, outcome, lastEvent, and monotonic eventSeq', () => {
    const deps = { dictionaries: createDefaultDictionaries() };
    let state = createInitialGameState(deps, { mode: 'wordle', targetOverride: 'APPLE' });

    expect(state.stage).toEqual({
      wrongCount: 0,
      maxWrong: MODE_CONFIG.wordle.maxWrong,
      damageRatio: 0,
      outcome: 'playing',
      lastEvent: 'reset',
      eventSeq: 0
    });

    state = submitWord(state, 'CRANE', deps, 100);
    expect(state.stage).toEqual({
      wrongCount: 1,
      maxWrong: 6,
      damageRatio: 1 / 6,
      outcome: 'playing',
      lastEvent: 'wrong',
      eventSeq: 1
    });

    state = submitWord(state, 'SLATE', deps, 200);
    expect(state.stage).toEqual({
      wrongCount: 2,
      maxWrong: 6,
      damageRatio: 2 / 6,
      outcome: 'playing',
      lastEvent: 'wrong',
      eventSeq: 2
    });

    state = submitWord(state, 'APPLE', deps, 300);
    expect(state.stage).toEqual({
      wrongCount: 2,
      maxWrong: 6,
      damageRatio: 2 / 6,
      outcome: 'win',
      lastEvent: 'win',
      eventSeq: 3
    });

    state = gameReducer(state, { type: 'NEW_ROUND', targetOverride: 'SHEEP' }, deps);
    expect(state.stage).toEqual({
      wrongCount: 0,
      maxWrong: 6,
      damageRatio: 0,
      outcome: 'playing',
      lastEvent: 'reset',
      eventSeq: 4
    });

    const sixWrongs = ['CRANE', 'SLATE', 'ROAST', 'TRACE', 'PLANT', 'APPLE'];
    for (let i = 0; i < sixWrongs.length; i += 1) {
      state = submitWord(state, sixWrongs[i], deps, 400 + i * 50);
    }
    expect(state.stage).toEqual({
      wrongCount: 6,
      maxWrong: 6,
      damageRatio: 1,
      outcome: 'lose',
      lastEvent: 'lose',
      eventSeq: 10
    });
  });

  it('tracks exact Hangman transitions and mode switches with incremented eventSeq', () => {
    const deps = { dictionaries: createDefaultDictionaries() };
    let state = createInitialGameState(deps, { mode: 'wordle', targetOverride: 'APPLE' });

    state = submitWord(state, 'CRANE', deps, 100);
    expect(state.stage.eventSeq).toBe(1);

    state = gameReducer(
      state,
      { type: 'SWITCH_MODE', mode: 'hangman', targetOverride: 'BALANCE' },
      deps
    );
    expect(state.mode).toBe('hangman');
    expect(state.stage).toEqual({
      wrongCount: 0,
      maxWrong: MODE_CONFIG.hangman.maxWrong,
      damageRatio: 0,
      outcome: 'playing',
      lastEvent: 'reset',
      eventSeq: 2
    });

    const unchanged = gameReducer(state, { type: 'SWITCH_MODE', mode: 'hangman' }, deps);
    expect(unchanged).toBe(state);

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'Z', now: 200 }, deps);
    expect(state.stage).toEqual({
      wrongCount: 1,
      maxWrong: 8,
      damageRatio: 1 / 8,
      outcome: 'playing',
      lastEvent: 'wrong',
      eventSeq: 3
    });

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'Q', now: 250 }, deps);
    expect(state.stage).toEqual({
      wrongCount: 2,
      maxWrong: 8,
      damageRatio: 2 / 8,
      outcome: 'playing',
      lastEvent: 'wrong',
      eventSeq: 4
    });

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'A', now: 300 }, deps);
    expect(state.stage).toEqual({
      wrongCount: 2,
      maxWrong: 8,
      damageRatio: 2 / 8,
      outcome: 'playing',
      lastEvent: 'correct',
      eventSeq: 5
    });

    state = gameReducer(
      state,
      { type: 'SWITCH_MODE', mode: 'wordle', targetOverride: 'LEVEL' },
      deps
    );
    expect(state.mode).toBe('wordle');
    expect(state.stage).toEqual({
      wrongCount: 0,
      maxWrong: 6,
      damageRatio: 0,
      outcome: 'playing',
      lastEvent: 'reset',
      eventSeq: 6
    });
  });

  it('clamps damageRatio strictly to 0..1', () => {
    expect(computeDamageRatio(-2, 6)).toBe(0);
    expect(computeDamageRatio(0, 6)).toBe(0);
    expect(computeDamageRatio(3, 6)).toBe(0.5);
    expect(computeDamageRatio(9, 6)).toBe(1);
    expect(computeDamageRatio(2, 0)).toBe(0);
  });

  it('avoids immediately repeating the previous word on pickNextWord and NEW_ROUND', () => {
    const words = ['APPLE', 'LEVEL'];
    expect(pickNextWord(words, 'APPLE', () => 0)).toBe('LEVEL');
    expect(pickNextWord(words, 'LEVEL', () => 0)).toBe('APPLE');

    const deps = {
      dictionaries: {
        wordleTargets: ['APPLE', 'LEVEL'],
        wordleAllowed: new Set(['APPLE', 'LEVEL']),
        hangmanTargets: ['BALANCE', 'AIRPORT']
      },
      random: () => 0
    };
    const state1 = createInitialGameState(deps, { mode: 'wordle' });
    const state2 = gameReducer(state1, { type: 'NEW_ROUND' }, deps);
    expect(state1.round.target).toBe('APPLE');
    expect(state2.round.target).toBe('LEVEL');
  });

  it('switches pools cleanly on SET_WORD_THEME, preserves wordTheme across modes, and wraps without immediate repeats', () => {
    const deps = {
      dictionaries: {
        wordleTargets: ['APPLE', 'CRANE'],
        wordleNoelTargets: ['NOEL', 'SANTA', 'SLEIGH'],
        wordleAllowed: new Set(['APPLE', 'CRANE', 'NOEL', 'SANTA', 'SLEIGH']),
        hangmanTargets: ['BALANCE', 'AIRPORT'],
        hangmanNoelTargets: ['CANDY CANE', 'GINGERBREAD', 'MERRY CHRISTMAS']
      },
      random: () => 0.999
    };

    let state = createInitialGameState(deps, { mode: 'wordle' });
    expect(state.wordTheme).toBe('all');
    expect(['APPLE', 'CRANE']).toContain(state.round.target);
    expect(state.round.target).toHaveLength(5);

    state = submitWord(state, 'APPLE', deps, 100);
    const seqBeforeThemeSwitch = state.stage.eventSeq;

    state = gameReducer(state, { type: 'SET_WORD_THEME', wordTheme: 'noel' }, deps);
    expect(state.wordTheme).toBe('noel');
    expect(state.stage.wrongCount).toBe(0);
    expect(state.stage.outcome).toBe('playing');
    expect(state.stage.lastEvent).toBe('reset');
    expect(state.stage.eventSeq).toBe(seqBeforeThemeSwitch + 1);
    expect(state.round.target).toBe('SLEIGH');

    const unchanged = gameReducer(state, { type: 'SET_WORD_THEME', wordTheme: 'noel' }, deps);
    expect(unchanged).toBe(state);

    const seenInFirstCycle = [state.round.target];
    state = gameReducer(state, { type: 'NEW_ROUND' }, deps);
    seenInFirstCycle.push(state.round.target);
    state = gameReducer(state, { type: 'NEW_ROUND' }, deps);
    seenInFirstCycle.push(state.round.target);
    expect(new Set(seenInFirstCycle)).toEqual(new Set(['NOEL', 'SANTA', 'SLEIGH']));

    const lastBeforeWrap = state.round.target;
    state = gameReducer(state, { type: 'NEW_ROUND' }, deps);
    expect(state.round.target).not.toBe(lastBeforeWrap);
    expect(['NOEL', 'SANTA', 'SLEIGH']).toContain(state.round.target);

    state = gameReducer(state, { type: 'SWITCH_MODE', mode: 'hangman' }, deps);
    expect(state.mode).toBe('hangman');
    expect(state.wordTheme).toBe('noel');
    expect(['CANDY CANE', 'GINGERBREAD', 'MERRY CHRISTMAS']).toContain(state.round.target);

    const hangmanCycle = [state.round.target];
    state = gameReducer(state, { type: 'NEW_ROUND' }, deps);
    hangmanCycle.push(state.round.target);
    state = gameReducer(state, { type: 'NEW_ROUND' }, deps);
    hangmanCycle.push(state.round.target);
    expect(new Set(hangmanCycle)).toEqual(
      new Set(['CANDY CANE', 'GINGERBREAD', 'MERRY CHRISTMAS'])
    );

    const lastHangmanBeforeWrap = state.round.target;
    state = gameReducer(state, { type: 'NEW_ROUND' }, deps);
    expect(state.round.target).not.toBe(lastHangmanBeforeWrap);
    expect(['CANDY CANE', 'GINGERBREAD', 'MERRY CHRISTMAS']).toContain(state.round.target);

    state = gameReducer(state, { type: 'SET_WORD_THEME', wordTheme: 'all' }, deps);
    expect(state.wordTheme).toBe('all');
    expect(state.round.target).toHaveLength(7);
    expect(['BALANCE', 'AIRPORT']).toContain(state.round.target);

    state = gameReducer(state, { type: 'SWITCH_MODE', mode: 'wordle' }, deps);
    expect(state.round.target).toHaveLength(5);
    expect(['APPLE', 'CRANE']).toContain(state.round.target);
  });

  it('accepts normal English Wordle guesses for 4-6 letter Noel rounds and solves Noel Hangman words and phrases', () => {
    const deps = { dictionaries: createDefaultDictionaries() };

    let wordle4 = createInitialGameState(deps, {
      mode: 'wordle',
      wordTheme: 'noel',
      targetOverride: 'NOEL'
    });
    wordle4 = submitWord(wordle4, 'SNOW', deps, 100);
    expect(wordle4.round.mode).toBe('wordle');
    if (wordle4.round.mode === 'wordle') {
      expect(wordle4.round.error).toBeNull();
      expect(wordle4.round.guesses[0].word).toBe('SNOW');
    }
    wordle4 = submitWord(wordle4, 'NOEL', deps, 150);
    expect(wordle4.stage.outcome).toBe('win');

    let wordle5 = createInitialGameState(deps, {
      mode: 'wordle',
      wordTheme: 'noel',
      targetOverride: 'SANTA'
    });
    wordle5 = submitWord(wordle5, 'CRANE', deps, 200);
    expect(wordle5.round.mode).toBe('wordle');
    if (wordle5.round.mode === 'wordle') {
      expect(wordle5.round.error).toBeNull();
      expect(wordle5.round.guesses[0].word).toBe('CRANE');
    }
    wordle5 = submitWord(wordle5, 'SANTA', deps, 250);
    expect(wordle5.stage.outcome).toBe('win');

    let wordle6 = createInitialGameState(deps, {
      mode: 'wordle',
      wordTheme: 'noel',
      targetOverride: 'WREATH'
    });
    wordle6 = submitWord(wordle6, 'WINTER', deps, 300);
    expect(wordle6.round.mode).toBe('wordle');
    if (wordle6.round.mode === 'wordle') {
      expect(wordle6.round.error).toBeNull();
      expect(wordle6.round.guesses[0].word).toBe('WINTER');
    }
    wordle6 = submitWord(wordle6, 'WREATH', deps, 350);
    expect(wordle6.stage.outcome).toBe('win');

    for (const target of [
      'NOEL',
      'RUDOLPH',
      'CHRISTMAS',
      'GINGERBREAD',
      'CANDY CANE',
      'MERRY CHRISTMAS',
      'CHRISTMAS CAROL'
    ]) {
      let hangmanState = createInitialGameState(deps, {
        mode: 'hangman',
        wordTheme: 'noel',
        targetOverride: target
      });
      const letters = new Set(Array.from(target).filter((ch) => ch !== ' '));
      for (const ch of letters) {
        hangmanState = gameReducer(
          hangmanState,
          { type: 'INPUT_LETTER', letter: ch, now: 400 },
          deps
        );
      }
      expect(hangmanState.stage.outcome).toBe('win');
      expect(hangmanState.stage.wrongCount).toBe(0);
    }
  });
});

describe('Keyboard input guard and end-of-round Enter lock', () => {
  const baseEvent = {
    key: 'a',
    repeat: false,
    isComposing: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false
  };

  it('ignores repeat, IME composition, and modifier key events for letters and Enter', () => {
    expect(parsePhysicalKeyEvent({ ...baseEvent, repeat: true })).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Enter', repeat: true })).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, isComposing: true })).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Backspace', isComposing: true })).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Escape', isComposing: true })).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Process' })).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, keyCode: 229 })).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, ctrlKey: true })).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, altKey: true })).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, metaKey: true })).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Backspace', altKey: true })).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Escape', altKey: true })).toBeNull();
  });

  it('parses letters, Backspace (including repeat), row-clear shortcuts, and Enter cleanly', () => {
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'k' })).toEqual({
      kind: 'letter',
      letter: 'K'
    });
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Z' })).toEqual({
      kind: 'letter',
      letter: 'Z'
    });
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Backspace' })).toEqual({
      kind: 'backspace'
    });
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Backspace', repeat: true })).toEqual({
      kind: 'backspace'
    });
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Backspace', ctrlKey: true })).toEqual({
      kind: 'clear'
    });
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Backspace', metaKey: true })).toEqual({
      kind: 'clear'
    });
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Escape' })).toEqual({
      kind: 'clear'
    });
    expect(
      parsePhysicalKeyEvent({ ...baseEvent, key: 'Backspace', ctrlKey: true, repeat: true })
    ).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Escape', repeat: true })).toBeNull();
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Enter' })).toEqual({
      kind: 'enter'
    });
    expect(parsePhysicalKeyEvent({ ...baseEvent, key: 'Tab' })).toBeNull();
  });

  it('handles CLEAR_INPUT in Wordle only when playing and non-empty', () => {
    const deps = { dictionaries: createDefaultDictionaries() };
    let state = createInitialGameState(deps, { mode: 'wordle', targetOverride: 'APPLE' });
    expect(gameReducer(state, { type: 'CLEAR_INPUT' }, deps)).toBe(state);

    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'A', now: 10 }, deps);
    state = gameReducer(state, { type: 'INPUT_LETTER', letter: 'P', now: 20 }, deps);
    state = gameReducer(state, { type: 'SUBMIT_GUESS', now: 30 }, deps);
    expect(state.round.mode).toBe('wordle');
    if (state.round.mode === 'wordle') {
      expect(state.round.error).not.toBeNull();
    }

    const cleared = gameReducer(state, { type: 'CLEAR_INPUT' }, deps);
    expect(cleared.round.mode).toBe('wordle');
    if (cleared.round.mode === 'wordle') {
      expect(cleared.round.currentInput).toBe('');
      expect(cleared.round.error).toBeNull();
    }
    expect(cleared.stage).toEqual(state.stage);
  });

  it('enforces 700ms guard on Enter after win or lose', () => {
    expect(canStartNewRoundViaEnter('playing', null, 1000)).toBe(false);
    expect(canStartNewRoundViaEnter('win', 1000, 1000)).toBe(false);
    expect(
      canStartNewRoundViaEnter('win', 1000, 1000 + END_ROUND_ENTER_GUARD_MS - 1)
    ).toBe(false);
    expect(
      canStartNewRoundViaEnter('win', 1000, 1000 + END_ROUND_ENTER_GUARD_MS)
    ).toBe(true);
    expect(
      canStartNewRoundViaEnter('lose', 1000, 1000 + END_ROUND_ENTER_GUARD_MS)
    ).toBe(true);
  });
});
