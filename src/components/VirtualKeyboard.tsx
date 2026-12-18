import { QWERTY_ROWS } from '../engine/config';
import type { GameMode, GameOutcome, KeyboardMap, KeyState } from '../engine/types';

export interface VirtualKeyboardProps {
  readonly mode: GameMode;
  readonly keyboard: KeyboardMap;
  readonly outcome: GameOutcome;
  readonly pressedKey: string | null;
  readonly pulsingKey: string | null;
  readonly onLetter: (letter: string) => void;
  readonly onBackspace: () => void;
  readonly onEnter: () => void;
}

export function VirtualKeyboard({
  mode,
  keyboard,
  outcome,
  pressedKey,
  pulsingKey,
  onLetter,
  onBackspace,
  onEnter
}: VirtualKeyboardProps) {
  const isPlaying = outcome === 'playing';

  const renderLetterKey = (letter: string) => {
    const state: KeyState = keyboard[letter] ?? 'unused';
    const isGuessedInHangman = mode === 'hangman' && state !== 'unused';
    const isDisabled = !isPlaying || isGuessedInHangman;
    const isPressed = pressedKey === letter;
    const isPulsing = mode === 'hangman' && pulsingKey === letter;

    const classes = [
      'kb-key',
      `kb-key--${mode}`,
      `kb-key--${state}`,
      isGuessedInHangman ? 'kb-key--locked' : '',
      isPressed ? 'kb-key--pressed' : '',
      isPulsing ? 'kb-key--pulse' : ''
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <button
        key={letter}
        type="button"
        className={classes}
        disabled={isDisabled}
        data-testid={`key-${letter}`}
        data-state={state}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.currentTarget.blur();
          onLetter(letter);
        }}
      >
        {letter}
      </button>
    );
  };

  return (
    <div className="virtual-keyboard" role="group" aria-label="On-screen keyboard">
      <div className="kb-row">
        {QWERTY_ROWS[0].map(renderLetterKey)}
      </div>
      <div className="kb-row">
        {QWERTY_ROWS[1].map(renderLetterKey)}
      </div>
      <div className="kb-row">
        {mode === 'wordle' && (
          <button
            type="button"
            className={`kb-key kb-key--action${
              pressedKey === 'ENTER' ? ' kb-key--pressed' : ''
            }`}
            disabled={!isPlaying}
            data-testid="key-ENTER"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur();
              onEnter();
            }}
          >
            ENTER
          </button>
        )}
        {QWERTY_ROWS[2].map(renderLetterKey)}
        {mode === 'wordle' && (
          <button
            type="button"
            className={`kb-key kb-key--action${
              pressedKey === 'BACKSPACE' ? ' kb-key--pressed' : ''
            }`}
            disabled={!isPlaying}
            aria-label="Backspace"
            data-testid="key-BACKSPACE"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur();
              onBackspace();
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M21 5H9L2 12L9 19H21C21.55 19 22 18.55 22 18V6C22 5.45 21.55 5 21 5Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M17 9L11 15M11 9L17 15"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
