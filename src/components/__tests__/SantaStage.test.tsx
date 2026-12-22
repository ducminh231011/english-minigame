import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildGiftDropSchedule, SantaStage } from '../SantaStage';
import type { StageState } from '../../engine/types';

function makeStage(overrides: Partial<StageState> = {}): StageState {
  const maxWrong = overrides.maxWrong ?? 6;
  const wrongCount = overrides.wrongCount ?? 0;
  return {
    wrongCount,
    maxWrong,
    damageRatio: maxWrong > 0 ? wrongCount / maxWrong : 0,
    outcome: 'playing',
    lastEvent: 'reset',
    eventSeq: 0,
    ...overrides
  };
}

function mockReducedMotion(enabled: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: enabled && query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    })
  });
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  mockReducedMotion(false);
});

describe('buildGiftDropSchedule', () => {
  it('alternates 1 and 2 drops to total 9 for maxWrong=6 and 12 for maxWrong=8', () => {
    const wordleSchedule = buildGiftDropSchedule(6);
    expect(wordleSchedule).toEqual([1, 2, 1, 2, 1, 2]);
    expect(wordleSchedule.reduce((a, b) => a + b, 0)).toBe(9);

    const hangmanSchedule = buildGiftDropSchedule(8);
    expect(hangmanSchedule).toEqual([1, 2, 1, 2, 1, 2, 1, 2]);
    expect(hangmanSchedule.reduce((a, b) => a + b, 0)).toBe(12);
  });

  it('supports any positive integer maxWrong with entries strictly 1 or 2 and empty for non-positive', () => {
    for (const maxWrong of [1, 2, 5, 7, 11]) {
      const schedule = buildGiftDropSchedule(maxWrong);
      expect(schedule).toHaveLength(maxWrong);
      for (const drop of schedule) {
        expect(drop === 1 || drop === 2).toBe(true);
      }
    }
    expect(buildGiftDropSchedule(0)).toEqual([]);
    expect(buildGiftDropSchedule(-3)).toEqual([]);
  });
});

describe('SantaStage', () => {
  it('renders sleigh, Santa rider, and 4 reindeer in 2x2 formation and progresses through idle, oops, rapid drops, surprised, reset, and win', () => {
    vi.useFakeTimers();
    const { rerender } = render(<SantaStage stage={makeStage()} />);

    const stageEl = screen.getByTestId('santa-stage');
    const svg = stageEl.querySelector('svg.newton-svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('viewBox')).toBe('0 0 440 600');

    expect(stageEl.getAttribute('data-santa-pose')).toBe('idle');
    expect(stageEl.getAttribute('data-gifts-total')).toBe('9');
    expect(stageEl.getAttribute('data-gifts-remaining')).toBe('9');
    expect(stageEl.getAttribute('data-gifts-dropped')).toBe('0');

    expect(screen.getByTestId('santa-flying-formation')).toBeTruthy();
    expect(screen.getByTestId('santa-sleigh')).toBeTruthy();
    expect(screen.getByTestId('santa-rider')).toBeTruthy();
    expect(screen.getByTestId('santa-sack').getAttribute('data-sack-empty')).toBe('false');
    expect(screen.getByTestId('santa-reins').getAttribute('data-reins-state')).toBe('held');
    expect(screen.getByTestId('santa-face-idle')).toBeTruthy();
    expect(screen.getByTestId('reindeer-face-idle')).toBeTruthy();

    const team = screen.getByTestId('santa-reindeer-team');
    const reindeerNodes = team.querySelectorAll('[data-reindeer-role]');
    expect(reindeerNodes).toHaveLength(4);
    expect(screen.getByTestId('santa-reindeer-0').getAttribute('data-reindeer-role')).toBe('rear-far');
    expect(screen.getByTestId('santa-reindeer-1').getAttribute('data-reindeer-role')).toBe('rear-near');
    expect(screen.getByTestId('santa-reindeer-2').getAttribute('data-reindeer-role')).toBe('lead-far');
    expect(screen.getByTestId('santa-reindeer-3').getAttribute('data-reindeer-role')).toBe('lead-near');

    const muteBtn = screen.getByTestId('stage-mute-toggle');
    expect(muteBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(muteBtn);
    expect(muteBtn.getAttribute('aria-pressed')).toBe('true');

    rerender(
      <SantaStage
        stage={makeStage({ wrongCount: 1, lastEvent: 'wrong', eventSeq: 1 })}
      />
    );
    expect(stageEl.getAttribute('data-santa-pose')).toBe('oops');
    expect(screen.getByTestId('santa-reins').getAttribute('data-reins-state')).toBe('tugged');
    expect(screen.getByTestId('santa-face-oops')).toBeTruthy();
    expect(screen.getByTestId('reindeer-face-oops')).toBeTruthy();
    expect(stageEl.getAttribute('data-gifts-remaining')).toBe('8');
    expect(stageEl.getAttribute('data-gifts-dropped')).toBe('1');
    expect(screen.getByTestId('santa-dropped-gift-0').getAttribute('data-gift-state')).toBe(
      'flying'
    );

    act(() => {
      vi.advanceTimersByTime(100);
    });

    rerender(
      <SantaStage
        stage={makeStage({ wrongCount: 2, lastEvent: 'wrong', eventSeq: 2 })}
      />
    );
    expect(stageEl.getAttribute('data-santa-pose')).toBe('oops');
    expect(stageEl.getAttribute('data-gifts-remaining')).toBe('6');
    expect(stageEl.getAttribute('data-gifts-dropped')).toBe('3');
    expect(screen.getByTestId('santa-dropped-gift-0').getAttribute('data-gift-state')).toBe(
      'resting'
    );
    expect(screen.getByTestId('santa-dropped-gift-1').getAttribute('data-gift-state')).toBe(
      'flying'
    );
    expect(screen.getByTestId('santa-dropped-gift-2').getAttribute('data-gift-state')).toBe(
      'flying'
    );

    act(() => {
      vi.advanceTimersByTime(1350);
    });
    expect(stageEl.getAttribute('data-santa-pose')).toBe('idle');
    expect(screen.getByTestId('santa-dropped-gift-1').getAttribute('data-gift-state')).toBe(
      'resting'
    );
    expect(screen.getByTestId('santa-dropped-gift-2').getAttribute('data-gift-state')).toBe(
      'resting'
    );

    rerender(
      <SantaStage
        stage={makeStage({ wrongCount: 3, lastEvent: 'wrong', eventSeq: 3 })}
      />
    );
    expect(stageEl.getAttribute('data-gifts-remaining')).toBe('5');

    rerender(
      <SantaStage
        stage={makeStage({ wrongCount: 4, lastEvent: 'wrong', eventSeq: 4 })}
      />
    );
    expect(stageEl.getAttribute('data-gifts-remaining')).toBe('3');

    rerender(
      <SantaStage
        stage={makeStage({ wrongCount: 5, lastEvent: 'wrong', eventSeq: 5 })}
      />
    );
    expect(stageEl.getAttribute('data-gifts-remaining')).toBe('2');

    rerender(
      <SantaStage
        stage={makeStage({
          wrongCount: 6,
          outcome: 'lose',
          lastEvent: 'lose',
          eventSeq: 6
        })}
      />
    );
    expect(stageEl.getAttribute('data-gifts-remaining')).toBe('0');
    expect(stageEl.getAttribute('data-gifts-dropped')).toBe('9');
    expect(stageEl.getAttribute('data-santa-pose')).toBe('surprised');
    expect(screen.getByTestId('santa-sack').getAttribute('data-sack-empty')).toBe('true');
    expect(screen.getByTestId('santa-sack-deflated')).toBeTruthy();
    expect(screen.getByTestId('santa-reins').getAttribute('data-reins-state')).toBe('loose');
    expect(screen.getByTestId('santa-face-surprised')).toBeTruthy();
    expect(screen.getByTestId('reindeer-face-surprised')).toBeTruthy();
    expect(screen.getByTestId('santa-surprise-burst')).toBeTruthy();

    for (let idx = 0; idx < 4; idx += 1) {
      for (const legKey of ['leg-far-rear', 'leg-near-rear', 'leg-far-front', 'leg-near-front']) {
        const leg = screen.getByTestId(`reindeer-${idx}-${legKey}`);
        expect(leg.getAttribute('transform')).toBeNull();
        expect(leg.getAttribute('class')).toContain('santa-joint');
        expect(leg.getAttribute('class')).toContain('surprised');
      }
    }

    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(stageEl.getAttribute('data-santa-pose')).toBe('surprised');

    rerender(
      <SantaStage
        stage={makeStage({
          wrongCount: 0,
          outcome: 'playing',
          lastEvent: 'reset',
          eventSeq: 7
        })}
      />
    );
    expect(stageEl.getAttribute('data-santa-pose')).toBe('idle');
    expect(stageEl.getAttribute('data-gifts-remaining')).toBe('9');
    expect(stageEl.getAttribute('data-gifts-dropped')).toBe('0');
    expect(screen.getByTestId('santa-sack').getAttribute('data-sack-empty')).toBe('false');
    expect(screen.queryByTestId('santa-sack-deflated')).toBeNull();
    expect(screen.getByTestId('santa-reins').getAttribute('data-reins-state')).toBe('held');
    expect(screen.queryByTestId('santa-surprise-burst')).toBeNull();
    expect(screen.queryByTestId('santa-dropped-gift-0')).toBeNull();

    rerender(
      <SantaStage
        stage={makeStage({ wrongCount: 2, lastEvent: 'wrong', eventSeq: 8 })}
      />
    );
    rerender(
      <SantaStage
        stage={makeStage({
          wrongCount: 2,
          outcome: 'win',
          lastEvent: 'win',
          eventSeq: 9
        })}
      />
    );
    expect(stageEl.getAttribute('data-santa-pose')).toBe('win');
    expect(stageEl.getAttribute('data-gifts-remaining')).toBe('6');
    expect(stageEl.getAttribute('data-gifts-dropped')).toBe('3');
    expect(screen.getByTestId('santa-win-sparkles')).toBeTruthy();
    expect(screen.getByTestId('santa-face-win')).toBeTruthy();
    expect(screen.getByTestId('reindeer-face-win')).toBeTruthy();
    expect(screen.getByTestId('santa-reins').getAttribute('data-reins-state')).toBe('held');
    expect(screen.getByTestId('santa-sack').getAttribute('data-sack-empty')).toBe('false');
  });

  it('initializes accurately when mounted mid-round, on lose, and on win without replaying drops', () => {
    vi.useFakeTimers();

    const { unmount: unmountMid } = render(
      <SantaStage
        stage={makeStage({
          wrongCount: 3,
          maxWrong: 6,
          outcome: 'playing',
          lastEvent: 'wrong',
          eventSeq: 5
        })}
      />
    );
    const midStage = screen.getByTestId('santa-stage');
    expect(midStage.getAttribute('data-gifts-total')).toBe('9');
    expect(midStage.getAttribute('data-gifts-dropped')).toBe('4');
    expect(midStage.getAttribute('data-gifts-remaining')).toBe('5');
    expect(midStage.getAttribute('data-santa-pose')).toBe('idle');
    for (let i = 0; i < 4; i += 1) {
      expect(screen.getByTestId(`santa-dropped-gift-${i}`).getAttribute('data-gift-state')).toBe(
        'resting'
      );
    }
    expect(vi.getTimerCount()).toBe(0);
    unmountMid();

    const { unmount: unmountLose } = render(
      <SantaStage
        stage={makeStage({
          wrongCount: 8,
          maxWrong: 8,
          outcome: 'lose',
          lastEvent: 'lose',
          eventSeq: 10
        })}
      />
    );
    const loseStage = screen.getByTestId('santa-stage');
    expect(loseStage.getAttribute('data-gifts-total')).toBe('12');
    expect(loseStage.getAttribute('data-gifts-dropped')).toBe('12');
    expect(loseStage.getAttribute('data-gifts-remaining')).toBe('0');
    expect(loseStage.getAttribute('data-santa-pose')).toBe('surprised');
    expect(screen.getByTestId('santa-sack').getAttribute('data-sack-empty')).toBe('true');
    expect(screen.getByTestId('santa-surprise-burst')).toBeTruthy();
    expect(screen.getByTestId('santa-dropped-gift-11').getAttribute('data-gift-state')).toBe(
      'resting'
    );
    expect(vi.getTimerCount()).toBe(0);
    unmountLose();

    render(
      <SantaStage
        stage={makeStage({
          wrongCount: 2,
          maxWrong: 8,
          outcome: 'win',
          lastEvent: 'win',
          eventSeq: 12
        })}
      />
    );
    const winStage = screen.getByTestId('santa-stage');
    expect(winStage.getAttribute('data-gifts-total')).toBe('12');
    expect(winStage.getAttribute('data-gifts-dropped')).toBe('3');
    expect(winStage.getAttribute('data-gifts-remaining')).toBe('9');
    expect(winStage.getAttribute('data-santa-pose')).toBe('win');
    expect(screen.getByTestId('santa-win-sparkles')).toBeTruthy();
    expect(screen.getByTestId('santa-dropped-gift-2').getAttribute('data-gift-state')).toBe(
      'resting'
    );
    expect(vi.getTimerCount()).toBe(0);
  });

  it('respects prefers-reduced-motion by settling drops and poses immediately', () => {
    vi.useFakeTimers();
    mockReducedMotion(true);

    const { rerender } = render(<SantaStage stage={makeStage()} />);
    const stageEl = screen.getByTestId('santa-stage');

    rerender(
      <SantaStage
        stage={makeStage({ wrongCount: 1, lastEvent: 'wrong', eventSeq: 1 })}
      />
    );
    expect(stageEl.getAttribute('data-santa-pose')).toBe('idle');
    expect(stageEl.getAttribute('data-gifts-remaining')).toBe('8');
    expect(screen.getByTestId('santa-dropped-gift-0').getAttribute('data-gift-state')).toBe(
      'resting'
    );
    expect(vi.getTimerCount()).toBe(0);

    rerender(
      <SantaStage
        stage={makeStage({
          wrongCount: 6,
          outcome: 'lose',
          lastEvent: 'lose',
          eventSeq: 6
        })}
      />
    );
    expect(stageEl.getAttribute('data-santa-pose')).toBe('surprised');
    expect(stageEl.getAttribute('data-gifts-remaining')).toBe('0');
    expect(screen.getByTestId('santa-dropped-gift-8').getAttribute('data-gift-state')).toBe(
      'resting'
    );
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears active drop animation frame and timers cleanly on unmount', () => {
    vi.useFakeTimers();
    const cancelRafSpy = vi.spyOn(window, 'cancelAnimationFrame');
    const clearTimeoutSpy = vi.spyOn(window, 'clearTimeout');

    const { rerender, unmount } = render(<SantaStage stage={makeStage()} />);
    rerender(
      <SantaStage
        stage={makeStage({ wrongCount: 1, lastEvent: 'wrong', eventSeq: 1 })}
      />
    );
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    unmount();

    expect(cancelRafSpy).toHaveBeenCalled();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
