import type { GameMode, WordTheme } from '../engine/types';

export interface ModeSwitcherProps {
  readonly mode: GameMode;
  readonly wordTheme?: WordTheme;
  readonly onSelectMode: (mode: GameMode) => void;
}

export function ModeSwitcher({
  mode,
  wordTheme = 'all',
  onSelectMode
}: ModeSwitcherProps) {
  const isNoel = wordTheme === 'noel';

  return (
    <nav className="mode-switcher" aria-label="Game mode" data-word-theme={wordTheme}>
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
        <span className="mode-tab-title">
          {isNoel ? 'Wordle · 4–6 letters' : '5-Letter Wordle'}
        </span>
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
        <span className="mode-tab-title">
          {isNoel ? 'Hangman · Words & phrases' : '7-Letter Hangman'}
        </span>
        <span className="mode-tab-meta">8 misses</span>
      </button>
    </nav>
  );
}
