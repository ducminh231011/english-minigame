import { type CSSProperties, useEffect, useState } from 'react';
import { MODE_CONFIG } from '../engine/config';
import { deriveWordleBoardView } from '../engine/wordle';
import type { GameOutcome, WordleRoundState } from '../engine/types';

export interface WordleBoardProps {
  readonly round: WordleRoundState;
  readonly outcome: GameOutcome;
}

export function WordleBoard({ round, outcome }: WordleBoardProps) {
  const targetLength = round.target.length;
  const { maxHistoryRows } = MODE_CONFIG.wordle;
  const view = deriveWordleBoardView(round, outcome, maxHistoryRows);
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    if (round.error === null) {
      setShaking(false);
      return;
    }
    setShaking(false);
    const frameId = window.requestAnimationFrame(() => {
      setShaking(true);
    });
    const timerId = window.setTimeout(() => {
      setShaking(false);
    }, 380);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timerId);
    };
  }, [round.error?.seq]);

  const historySlots = Array.from({ length: maxHistoryRows }, (_, rowIndex) => {
    return view.historyGuesses[rowIndex] ?? null;
  });

  const boardStyle = { '--wordle-cols': targetLength } as CSSProperties;

  return (
    <div
      className="wordle-board"
      data-testid="wordle-board"
      data-word-length={targetLength}
      style={boardStyle}
    >
      <div className="wordle-history" aria-label="Guess history">
        {historySlots.map((guess, rowIndex) => (
          <div
            key={rowIndex}
            className="wordle-row wordle-row--history"
            data-testid={`wordle-history-row-${rowIndex}`}
          >
            {Array.from({ length: targetLength }, (_, colIndex) => {
              const char = guess ? guess.word[colIndex] : '';
              const evaluation = guess ? guess.evaluations[colIndex] : 'empty';
              return (
                <div
                  key={colIndex}
                  className={`wordle-tile wordle-tile--history wordle-tile--${evaluation}`}
                  data-state={evaluation}
                >
                  {char}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="wordle-divider" aria-hidden="true" />

      <div
        className={`wordle-row wordle-row--active${shaking ? ' wordle-row--shake' : ''}`}
        data-testid="wordle-active-row"
      >
        {view.bottomRow.kind === 'active'
          ? Array.from({ length: targetLength }, (_, colIndex) => {
              const char = view.bottomRow.kind === 'active'
                ? (view.bottomRow.letters[colIndex] ?? '')
                : '';
              const isFilled = char.length > 0;
              const isCursor =
                outcome === 'playing' &&
                view.bottomRow.kind === 'active' &&
                colIndex === view.bottomRow.letters.length;
              return (
                <div
                  key={colIndex}
                  className={`wordle-tile wordle-tile--active${
                    isFilled ? ' wordle-tile--filled' : ' wordle-tile--blank'
                  }${isCursor ? ' wordle-tile--cursor' : ''}`}
                  data-state={isFilled ? 'filled' : 'blank'}
                >
                  {char}
                </div>
              );
            })
          : Array.from({ length: targetLength }, (_, colIndex) => {
              const guess = view.bottomRow.kind === 'evaluated' ? view.bottomRow.guess : null;
              const char = guess ? guess.word[colIndex] : '';
              const evaluation = guess ? guess.evaluations[colIndex] : 'empty';
              return (
                <div
                  key={colIndex}
                  className={`wordle-tile wordle-tile--active wordle-tile--${evaluation}`}
                  data-state={evaluation}
                >
                  {char}
                </div>
              );
            })}
      </div>
    </div>
  );
}
