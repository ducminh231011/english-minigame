import type { GameMode } from '../engine/types';

export interface ModeSwitcherProps {
  readonly mode: GameMode;
  readonly onSelectMode: (mode: GameMode) => void;
}

export function ModeSwitcher({ mode, onSelectMode }: ModeSwitcherProps) {
  return (
    <nav className="mode-switcher" aria-label="Game mode">
      <button
        type="button"
        className={`mode-tab${mode === 'wordle' ? ' mode-tab--active' : ''}`}
        aria-pressed={mode === 'wordle'}
        data-testid="mode-wordle"
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.currentTarget.blur();
          onSelectMode('wordle');
        }}
      >
        <span className="mode-tab-title">5-Letter Wordle</span>
        <span className="mode-tab-meta">6 tries</span>
      </button>
      <button
        type="button"
        className={`mode-tab${mode === 'hangman' ? ' mode-tab--active' : ''}`}
        aria-pressed={mode === 'hangman'}
        data-testid="mode-hangman"
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.currentTarget.blur();
          onSelectMode('hangman');
        }}
      >
        <span className="mode-tab-title">7-Letter Hangman</span>
        <span className="mode-tab-meta">8 misses</span>
      </button>
    </nav>
  );
}
