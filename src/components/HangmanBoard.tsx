import type { CSSProperties } from 'react';
import {
  countHangmanLetters,
  deriveHangmanSlots,
  isHangmanPhrase
} from '../engine/hangman';
import type { GameOutcome, HangmanRoundState, HangmanSlot } from '../engine/types';

export interface HangmanBoardProps {
  readonly round: HangmanRoundState;
  readonly outcome: GameOutcome;
  readonly wrongCount: number;
  readonly maxWrong: number;
}

interface HangmanBoardStyle extends CSSProperties {
  '--hangman-cols': number;
  '--hangman-longest-word'?: number;
}

interface HangmanWordGroup {
  readonly wordIndex: number;
  readonly slots: readonly { readonly slot: HangmanSlot; readonly index: number }[];
}

function groupSlotsIntoWords(slots: readonly HangmanSlot[]): readonly HangmanWordGroup[] {
  const groups: HangmanWordGroup[] = [];
  let current: { readonly slot: HangmanSlot; readonly index: number }[] = [];

  slots.forEach((slot, index) => {
    if (slot.status === 'space') {
      if (current.length > 0) {
        groups.push({ wordIndex: groups.length, slots: current });
        current = [];
      }
      return;
    }
    current.push({ slot, index });
  });

  if (current.length > 0) {
    groups.push({ wordIndex: groups.length, slots: current });
  }

  return groups;
}

export function HangmanBoard({
  round,
  outcome,
  wrongCount,
  maxWrong
}: HangmanBoardProps) {
  const isPhrase = isHangmanPhrase(round.target);
  const slots = deriveHangmanSlots(round.target, round.guessedLetters, outcome);
  const totalLetters = countHangmanLetters(round.target);
  const revealedCount = slots.filter((slot) => slot.status === 'revealed').length;
  const wordGroups = isPhrase ? groupSlotsIntoWords(slots) : null;
  const longestWordLength = wordGroups
    ? Math.max(1, ...wordGroups.map((group) => group.slots.length))
    : totalLetters;

  const boardStyle: HangmanBoardStyle = isPhrase
    ? {
        '--hangman-cols': totalLetters,
        '--hangman-longest-word': longestWordLength
      }
    : { '--hangman-cols': totalLetters };

  return (
    <div
      className="hangman-board"
      data-testid="hangman-board"
      data-word-length={totalLetters}
      data-is-phrase={isPhrase ? 'true' : undefined}
      style={boardStyle}
    >
      {isPhrase && wordGroups !== null ? (
        <div
          className="hangman-slots hangman-slots--phrase"
          role="group"
          aria-label={`${wordGroups.length}-word phrase with ${totalLetters} letters`}
        >
          {wordGroups.map((group) => (
            <div
              key={group.wordIndex}
              className="hangman-word"
              data-testid={`hangman-word-${group.wordIndex}`}
            >
              {group.slots.map(({ slot, index }) => (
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
          ))}
        </div>
      ) : (
        <div
          className="hangman-slots"
          role="group"
          aria-label={`${totalLetters}-letter word slots`}
        >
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
      )}

      <div className="hangman-meta">
        <span className="hangman-stat">
          Revealed <strong>{revealedCount}</strong>/{totalLetters}
        </span>
        <span className="hangman-stat-sep">·</span>
        <span className="hangman-stat">
          Wrong guesses <strong>{wrongCount}</strong>/{maxWrong}
        </span>
      </div>
    </div>
  );
}
