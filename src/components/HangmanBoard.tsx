import { deriveHangmanSlots } from '../engine/hangman';
import type { GameOutcome, HangmanRoundState } from '../engine/types';

export interface HangmanBoardProps {
  readonly round: HangmanRoundState;
  readonly outcome: GameOutcome;
  readonly wrongCount: number;
  readonly maxWrong: number;
}

export function HangmanBoard({
  round,
  outcome,
  wrongCount,
  maxWrong
}: HangmanBoardProps) {
  const slots = deriveHangmanSlots(round.target, round.guessedLetters, outcome);
  const revealedCount = slots.filter((slot) => slot.status === 'revealed').length;

  return (
    <div className="hangman-board" data-testid="hangman-board">
      <div className="hangman-slots" role="group" aria-label="7-letter word slots">
        {slots.map((slot, index) => (
          <div
            key={index}
            className={`hangman-slot hangman-slot--${slot.status}`}
            data-testid={`hangman-slot-${index}`}
            data-status={slot.status}
          >
            <span className="hangman-slot-char">{slot.char}</span>
          </div>
        ))}
      </div>

      <div className="hangman-meta">
        <span className="hangman-stat">
          Revealed <strong>{revealedCount}</strong>/{slots.length}
        </span>
        <span className="hangman-stat-sep">·</span>
        <span className="hangman-stat">
          Wrong guesses <strong>{wrongCount}</strong>/{maxWrong}
        </span>
      </div>
    </div>
  );
}
