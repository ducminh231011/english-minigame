import type { ActiveRound, StageState } from '../engine/types';

export interface StatusBarProps {
  readonly round: ActiveRound;
  readonly stage: StageState;
  readonly enterReady: boolean;
  readonly onNewRound: () => void;
}

export function StatusBar({ round, stage, enterReady, onNewRound }: StatusBarProps) {
  const isRoundOver = stage.outcome !== 'playing';
  const isPhrase = round.target.includes(' ');
  const wordleError = round.mode === 'wordle' ? round.error : null;

  let tone: 'neutral' | 'error' | 'win' | 'lose' = 'neutral';
  if (stage.outcome === 'win') {
    tone = 'win';
  } else if (stage.outcome === 'lose') {
    tone = 'lose';
  } else if (wordleError !== null) {
    tone = 'error';
  }

  return (
    <div
      className={`status-bar status-bar--${tone}`}
      role="status"
      aria-live="polite"
      data-testid="status-bar"
    >
      <div className="status-message" data-testid="status-message">
        {stage.outcome === 'playing' && wordleError !== null && (
          <span className="status-text status-text--error">{wordleError.message}</span>
        )}

        {stage.outcome === 'playing' && wordleError === null && round.mode === 'wordle' && (
          <span className="status-text">
            Attempt {Math.min(round.guesses.length + 1, stage.maxWrong)} of {stage.maxWrong}
            <span className="status-sep">·</span>
            <span className="status-hint">
              Type a {round.target.length}-letter word and press Enter
            </span>
          </span>
        )}

        {stage.outcome === 'playing' && round.mode === 'hangman' && (
          <span className="status-text">
            Misses {stage.wrongCount} of {stage.maxWrong}
            <span className="status-sep">·</span>
            <span className="status-hint">Press any letter A–Z to guess</span>
          </span>
        )}

        {stage.outcome === 'win' && round.mode === 'wordle' && (
          <span className="status-text status-text--win">
            Solved in {round.guesses.length} {round.guesses.length === 1 ? 'try' : 'tries'}!
          </span>
        )}

        {stage.outcome === 'win' && round.mode === 'hangman' && (
          <span className="status-text status-text--win">
            Solved with {stage.wrongCount}/{stage.maxWrong} misses!
          </span>
        )}

        {stage.outcome === 'lose' && (
          <span
            className={`status-text status-text--lose${isPhrase ? ' status-text--lose-phrase' : ''}`}
          >
            <span>Out of tries — {isPhrase ? 'Phrase:' : 'Word:'} </span>
            <strong
              className={`status-answer${isPhrase ? ' status-answer--phrase' : ''}`}
              data-testid="revealed-answer"
            >
              {round.target}
            </strong>
          </span>
        )}
      </div>

      <button
        type="button"
        className={`new-word-btn${isRoundOver ? ' new-word-btn--primary' : ''}`}
        data-testid="new-word-button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.currentTarget.blur();
          onNewRound();
        }}
      >
        <span>New Word</span>
        {isRoundOver && enterReady && <kbd className="keycap-hint">Enter</kbd>}
      </button>
    </div>
  );
}
