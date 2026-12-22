import type { KeyState, ModeConfigMap } from './types';

export const MODE_CONFIG: ModeConfigMap = {
  wordle: {
    wordLength: 5,
    maxWrong: 6,
    maxHistoryRows: 5
  },
  hangman: {
    wordLength: 7,
    maxWrong: 8
  }
};

export const END_ROUND_ENTER_GUARD_MS = 700;

export const WORD_THEME_STORAGE_KEY = 'english-minigame.wordTheme';

export const STAGE_THEME_STORAGE_KEY = 'english-minigame.stageTheme';

export const KEY_PRESS_ANIMATION_MS = 100;

export const DUPLICATE_PULSE_MS = 320;

export const BACKSPACE_REPEAT_DELAY_MS = 320;

export const BACKSPACE_REPEAT_INTERVAL_MS = 75;

export const KEY_STATE_PRIORITY: Readonly<Record<KeyState, number>> = {
  unused: 0,
  absent: 1,
  present: 2,
  correct: 3
};

export const QWERTY_ROWS: readonly (readonly string[])[] = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M']
];

export const ALPHABET: readonly string[] = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'
];
