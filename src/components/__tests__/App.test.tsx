import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import {
  BACKSPACE_REPEAT_DELAY_MS,
  BACKSPACE_REPEAT_INTERVAL_MS,
  DUPLICATE_PULSE_MS,
  END_ROUND_ENTER_GUARD_MS,
  KEY_PRESS_ANIMATION_MS,
  WORD_THEME_STORAGE_KEY
} from '../../engine/config';
import { createDefaultDictionaries } from '../../engine/dictionary';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    }
  };
}

let testStorage: Storage;

beforeEach(() => {
  testStorage = createMemoryStorage();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: testStorage
  });
});

afterEach(() => {
  cleanup();
  testStorage.clear();
  vi.useRealTimers();
});

function pressKey(key: string, options: KeyboardEventInit = {}) {
  fireEvent.keyDown(window, { key, ...options });
}

function typeWord(word: string) {
  for (const ch of word) {
    pressKey(ch);
  }
}

function getStageAttrs() {
  const stage = screen.getByTestId('newton-stage');
  return {
    element: stage,
    outcome: stage.getAttribute('data-outcome'),
    wrongCount: stage.getAttribute('data-wrong-count'),
    maxWrong: stage.getAttribute('data-max-wrong'),
    damageRatio: stage.getAttribute('data-damage-ratio'),
    lastEvent: stage.getAttribute('data-last-event'),
    eventSeq: stage.getAttribute('data-event-seq')
  };
}

describe('App UI and NewtonStage integration', () => {
  it('renders NewtonStage SVG scene with read-only stage data attributes and mute toggle', () => {
    render(<App initialMode="wordle" initialTarget="APPLE" />);

    const stage = getStageAttrs();
    const svg = stage.element.querySelector('svg.newton-svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('viewBox')).toBe('0 0 440 600');
    expect(stage.element.querySelector('canvas')).toBeNull();

    expect(stage.wrongCount).toBe('0');
    expect(stage.maxWrong).toBe('6');
    expect(stage.damageRatio).toBe('0.0000');
    expect(stage.outcome).toBe('playing');
    expect(stage.lastEvent).toBe('reset');
    expect(stage.eventSeq).toBe('0');

    const muteBtn = screen.getByTestId('stage-mute-toggle');
    expect(muteBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(muteBtn);
    expect(muteBtn.getAttribute('aria-pressed')).toBe('true');
    expect(getStageAttrs().eventSeq).toBe('0');
  });

  it('validates Wordle input locally, preserves active letters on error, and updates NewtonStage cleanly', () => {
    vi.useFakeTimers();
    render(<App initialMode="wordle" initialTarget="APPLE" />);

    typeWord('APP');
    pressKey('Enter');

    expect(screen.getByTestId('status-message').textContent).toContain('Not enough letters');
    expect(getStageAttrs().wrongCount).toBe('0');
    expect(getStageAttrs().eventSeq).toBe('0');

    const activeRow = screen.getByTestId('wordle-active-row');
    expect(activeRow.textContent).toBe('APP');
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(activeRow.className).toContain('wordle-row--shake');
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(activeRow.className).not.toContain('wordle-row--shake');

    pressKey('Backspace');
    expect(activeRow.textContent).toBe('AP');

    typeWord('ZZZ');
    pressKey('Enter');
    expect(screen.getByTestId('status-message').textContent).toContain('Not in word list');
    expect(activeRow.textContent).toBe('APZZZ');
    expect(getStageAttrs().wrongCount).toBe('0');
    expect(getStageAttrs().eventSeq).toBe('0');

    for (let i = 0; i < 5; i += 1) {
      pressKey('Backspace');
    }

    pressKey('P');
    expect(screen.getByTestId('key-P').className).toContain('kb-key--pressed');
    act(() => {
      vi.advanceTimersByTime(KEY_PRESS_ANIMATION_MS + 10);
    });
    expect(screen.getByTestId('key-P').className).not.toContain('kb-key--pressed');

    typeWord('APAL');
    pressKey('Enter');

    let stage = getStageAttrs();
    expect(stage.wrongCount).toBe('1');
    expect(stage.damageRatio).toBe((1 / 6).toFixed(4));
    expect(stage.lastEvent).toBe('wrong');
    expect(stage.eventSeq).toBe('1');

    const historyRow0 = screen.getByTestId('wordle-history-row-0');
    const states = Array.from(historyRow0.children).map((el) => el.getAttribute('data-state'));
    expect(states).toEqual(['present', 'present', 'correct', 'absent', 'present']);

    expect(screen.getByTestId('key-P').getAttribute('data-state')).toBe('correct');
    expect(screen.getByTestId('key-A').getAttribute('data-state')).toBe('present');
    expect(screen.getByTestId('key-L').getAttribute('data-state')).toBe('present');

    typeWord('PLANT');
    pressKey('Enter');
    expect(screen.getByTestId('key-P').getAttribute('data-state')).toBe('correct');
    stage = getStageAttrs();
    expect(stage.wrongCount).toBe('2');
    expect(stage.damageRatio).toBe((2 / 6).toFixed(4));
    expect(stage.eventSeq).toBe('2');
  });

  it('ignores repeat, IME composition, and modifier physical key events', () => {
    render(<App initialMode="wordle" initialTarget="APPLE" />);

    pressKey('A', { repeat: true });
    pressKey('B', { isComposing: true });
    pressKey('C', { ctrlKey: true });
    pressKey('D', { altKey: true });
    pressKey('E', { metaKey: true });

    expect(screen.getByTestId('wordle-active-row').textContent).toBe('');
  });

  it('reveals Wordle answer in right status bar on loss, triggers bonk sequence, and enforces 700ms Enter guard', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    render(<App initialMode="wordle" initialTarget="APPLE" />);

    const fiveWrongGuesses = ['CRANE', 'SLATE', 'ROAST', 'TRACE', 'SLEEP'];
    for (let i = 0; i < fiveWrongGuesses.length; i += 1) {
      typeWord(fiveWrongGuesses[i]);
      pressKey('Enter');
      if (i === 0) {
        const s = getStageAttrs();
        expect(s.element.querySelector('[data-testid="stem-tear-mask-upper"] path')).not.toBeNull();
        expect(s.element.querySelector('[data-testid="stem-tear-mask-lower"] path')).not.toBeNull();
      }
      if (i === 2) {
        const s = getStageAttrs();
        expect(s.element.querySelector('.newton-head-pose--tense')).not.toBeNull();
      }
    }

    let stage = getStageAttrs();
    expect(stage.wrongCount).toBe('5');
    expect(stage.outcome).toBe('playing');
    expect(stage.element.querySelector('.newton-face-critical')).not.toBeNull();
    expect(stage.element.querySelector('.newton-durian--tremble')).not.toBeNull();
    expect(stage.element.querySelector('.newton-torso--hunched')).not.toBeNull();
    expect(stage.element.querySelector('.newton-book-pose--defensive')).not.toBeNull();
    expect(stage.element.querySelector('.newton-head-pose--critical')).not.toBeNull();

    const rigElement = stage.element.querySelector('#newton-rig') as SVGGElement | null;
    expect(rigElement).not.toBeNull();
    expect(rigElement?.getAttribute('data-pose')).toBe('seated');
    expect(stage.element.querySelector('#newton-lower-body')).not.toBeNull();
    expect(stage.element.querySelector('#newton-upper-body')).not.toBeNull();
    expect(stage.element.querySelector('#newton-head')).not.toBeNull();
    expect(stage.element.querySelector('#newton-book')).not.toBeNull();
    expect(stage.element.querySelector('#newton-knocked-out')).toBeNull();

    typeWord('SHEEP');
    pressKey('Enter');

    stage = getStageAttrs();
    expect(stage.wrongCount).toBe('6');
    expect(stage.damageRatio).toBe('1.0000');
    expect(stage.outcome).toBe('lose');
    expect(stage.lastEvent).toBe('lose');
    expect(stage.eventSeq).toBe('6');
    expect(screen.getByTestId('revealed-answer').textContent).toBe('APPLE');

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(stage.element.querySelector('#newton-rig')).toBe(rigElement);
    expect(stage.element.querySelector('#newton-knocked-out')).toBeNull();
    expect(rigElement?.getAttribute('data-pose')).toBe('collapsing');
    expect(stage.element.querySelector('#newton-head .newton-face-bonked')).not.toBeNull();
    expect(stage.element.querySelector('#newton-head .newton-hair')).not.toBeNull();
    expect(stage.element.querySelector('#newton-head .newton-hair-ruffle')).not.toBeNull();
    expect(stage.element.querySelector('.newton-wig--askew')).toBeNull();
    expect(stage.element.querySelector('.newton-orbit-stars')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(END_ROUND_ENTER_GUARD_MS - 440);
    });
    pressKey('Enter');
    expect(getStageAttrs().outcome).toBe('lose');
    expect(getStageAttrs().eventSeq).toBe('6');

    act(() => {
      vi.advanceTimersByTime(340);
    });
    expect(stage.element.querySelector('#newton-rig')).toBe(rigElement);
    expect(stage.element.querySelector('#newton-knocked-out')).toBeNull();
    expect(rigElement?.getAttribute('data-pose')).toBe('collapsed');
    expect(rigElement?.style.transform).toContain('translate(');
    expect((stage.element.querySelector('#newton-upper-body') as SVGGElement | null)?.style.transform).toContain('rotate(-');
    expect((stage.element.querySelector('#newton-head') as SVGGElement | null)?.style.transform).toContain('rotate(');
    expect((stage.element.querySelector('#newton-near-calf') as SVGGElement | null)?.style.transform).toContain('rotate(-');
    expect((stage.element.querySelector('#newton-far-calf') as SVGGElement | null)?.style.transform).toContain('rotate(-');
    expect((stage.element.querySelector('#newton-near-arm') as SVGGElement | null)?.style.transform).toContain('rotate(');
    expect((stage.element.querySelector('#newton-far-arm') as SVGGElement | null)?.style.transform).toContain('rotate(');
    expect((stage.element.querySelector('#newton-book') as SVGGElement | null)?.style.transform).toContain('translate(');
    expect(stage.element.querySelector('#newton-head .newton-face-bonked')).not.toBeNull();
    expect(stage.element.querySelector('#newton-head .newton-hair')).not.toBeNull();
    expect(stage.element.querySelector('.newton-orbit-stars')).not.toBeNull();

    pressKey('Enter');
    stage = getStageAttrs();
    expect(stage.outcome).toBe('playing');
    expect(stage.lastEvent).toBe('reset');
    expect(stage.wrongCount).toBe('0');
    expect(stage.damageRatio).toBe('0.0000');
    expect(stage.eventSeq).toBe('7');
    expect(stage.element.querySelector('#newton-rig')).toBe(rigElement);
    expect(stage.element.querySelector('#newton-knocked-out')).toBeNull();
    expect(rigElement?.getAttribute('data-pose')).toBe('seated');
    expect(rigElement?.style.transform).toBe('');
    expect((stage.element.querySelector('#newton-upper-body') as SVGGElement | null)?.style.transform).toBe('');
    expect((stage.element.querySelector('#newton-head') as SVGGElement | null)?.style.transform).toBe('');
    expect((stage.element.querySelector('#newton-near-calf') as SVGGElement | null)?.style.transform).toBe('');
    expect((stage.element.querySelector('#newton-book') as SVGGElement | null)?.style.transform).toBe('');
    expect(stage.element.querySelector('.newton-face-bonked')).toBeNull();
    expect(stage.element.querySelector('.newton-hair-ruffle')).toBeNull();
    expect(stage.element.querySelector('.newton-orbit-stars')).toBeNull();
    expect(stage.element.querySelector('[data-testid="stem-tear-mask-upper"] path')).toBeNull();
  });

  it('cancels in-flight lose collapse cleanly when reset mid-collapse', () => {
    vi.useFakeTimers();
    render(<App initialMode="wordle" initialTarget="APPLE" />);

    const rigElement = getStageAttrs().element.querySelector('#newton-rig') as SVGGElement | null;
    expect(rigElement).not.toBeNull();

    const sixWrongGuesses = ['CRANE', 'SLATE', 'ROAST', 'TRACE', 'SLEEP', 'SHEEP'];
    for (const guess of sixWrongGuesses) {
      typeWord(guess);
      pressKey('Enter');
    }

    expect(getStageAttrs().outcome).toBe('lose');
    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(getStageAttrs().element.querySelector('#newton-rig')).toBe(rigElement);
    expect(rigElement?.getAttribute('data-pose')).toBe('collapsing');
    expect(getStageAttrs().element.querySelector('.newton-face-bonked')).not.toBeNull();
    expect(getStageAttrs().element.querySelector('#newton-knocked-out')).toBeNull();

    fireEvent.click(screen.getByTestId('new-word-button'));
    expect(getStageAttrs().outcome).toBe('playing');
    expect(getStageAttrs().lastEvent).toBe('reset');

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    const stage = getStageAttrs();
    expect(stage.outcome).toBe('playing');
    expect(stage.element.querySelector('#newton-rig')).toBe(rigElement);
    expect(stage.element.querySelector('#newton-knocked-out')).toBeNull();
    expect(rigElement?.getAttribute('data-pose')).toBe('seated');
    expect(rigElement?.style.transform).toBe('');
    expect((stage.element.querySelector('#newton-upper-body') as SVGGElement | null)?.style.transform).toBe('');
    expect((stage.element.querySelector('#newton-book') as SVGGElement | null)?.style.transform).toBe('');
    expect(stage.element.querySelector('.newton-face-bonked')).toBeNull();
    expect(stage.element.querySelector('.newton-orbit-stars')).toBeNull();
  });

  it('applies final collapsed rig transforms immediately on lose under prefers-reduced-motion and restores seated on reset', () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn()
    }));

    try {
      render(<App initialMode="wordle" initialTarget="APPLE" />);

      const rigElement = getStageAttrs().element.querySelector('#newton-rig') as SVGGElement | null;
      expect(rigElement).not.toBeNull();

      const sixWrongGuesses = ['CRANE', 'SLATE', 'ROAST', 'TRACE', 'SLEEP', 'SHEEP'];
      for (const guess of sixWrongGuesses) {
        typeWord(guess);
        pressKey('Enter');
      }

      let stage = getStageAttrs();
      expect(stage.outcome).toBe('lose');
      expect(stage.element.querySelector('#newton-rig')).toBe(rigElement);
      expect(stage.element.querySelector('#newton-knocked-out')).toBeNull();
      expect(rigElement?.getAttribute('data-pose')).toBe('collapsed');
      expect(rigElement?.style.transform).toContain('translate(');
      expect((stage.element.querySelector('#newton-upper-body') as SVGGElement | null)?.style.transform).toContain('rotate(-');
      expect((stage.element.querySelector('#newton-head') as SVGGElement | null)?.style.transform).toContain('rotate(');
      expect((stage.element.querySelector('#newton-near-leg') as SVGGElement | null)?.style.transform).toContain('rotate(');
      expect((stage.element.querySelector('#newton-near-calf') as SVGGElement | null)?.style.transform).toContain('rotate(-');
      expect((stage.element.querySelector('#newton-far-leg') as SVGGElement | null)?.style.transform).toContain('rotate(');
      expect((stage.element.querySelector('#newton-far-calf') as SVGGElement | null)?.style.transform).toContain('rotate(-');
      expect((stage.element.querySelector('#newton-near-arm') as SVGGElement | null)?.style.transform).toContain('rotate(');
      expect((stage.element.querySelector('#newton-far-arm') as SVGGElement | null)?.style.transform).toContain('rotate(');
      expect((stage.element.querySelector('#newton-book') as SVGGElement | null)?.style.transform).toContain('translate(');
      expect(stage.element.querySelector('#newton-head .newton-face-bonked')).not.toBeNull();
      expect(stage.element.querySelector('#newton-head .newton-hair')).not.toBeNull();
      expect(stage.element.querySelector('.newton-orbit-stars')).not.toBeNull();

      fireEvent.click(screen.getByTestId('new-word-button'));
      stage = getStageAttrs();
      expect(stage.outcome).toBe('playing');
      expect(stage.lastEvent).toBe('reset');
      expect(stage.element.querySelector('#newton-rig')).toBe(rigElement);
      expect(stage.element.querySelector('#newton-knocked-out')).toBeNull();
      expect(rigElement?.getAttribute('data-pose')).toBe('seated');
      expect(rigElement?.style.transform).toBe('');
      expect((stage.element.querySelector('#newton-upper-body') as SVGGElement | null)?.style.transform).toBe('');
      expect((stage.element.querySelector('#newton-book') as SVGGElement | null)?.style.transform).toBe('');
      expect(stage.element.querySelector('.newton-orbit-stars')).toBeNull();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('handles Mode 2 Hangman immediate evaluation, duplicate no-op pulse, disabled keys, and missed-letter reveal on loss', () => {
    vi.useFakeTimers();
    render(<App initialMode="hangman" initialTarget="BALANCE" />);

    expect(getStageAttrs().maxWrong).toBe('8');
    expect(screen.getByTestId('hangman-board')).toBeTruthy();

    pressKey('A');
    expect(getStageAttrs().lastEvent).toBe('correct');
    expect(getStageAttrs().eventSeq).toBe('1');
    expect(screen.getByTestId('hangman-slot-1').textContent).toBe('A');
    expect(screen.getByTestId('hangman-slot-3').textContent).toBe('A');
    expect(screen.getByTestId('hangman-slot-0').textContent).toBe('');

    const keyA = screen.getByTestId('key-A') as HTMLButtonElement;
    expect(keyA.disabled).toBe(true);
    expect(keyA.getAttribute('data-state')).toBe('correct');

    pressKey('A');
    expect(getStageAttrs().eventSeq).toBe('1');
    expect(getStageAttrs().wrongCount).toBe('0');
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(keyA.className).toContain('kb-key--pulse');
    act(() => {
      vi.advanceTimersByTime(DUPLICATE_PULSE_MS + 20);
    });
    expect(keyA.className).not.toContain('kb-key--pulse');

    const wrongLetters = ['D', 'F', 'G', 'H', 'I', 'J', 'K'];
    for (const letter of wrongLetters) {
      pressKey(letter);
    }

    let stage = getStageAttrs();
    expect(stage.wrongCount).toBe('7');
    expect(stage.maxWrong).toBe('8');
    expect(stage.damageRatio).toBe((7 / 8).toFixed(4));
    expect(stage.outcome).toBe('playing');
    expect(stage.element.querySelector('.newton-face-critical')).not.toBeNull();

    pressKey('M');

    stage = getStageAttrs();
    expect(stage.wrongCount).toBe('8');
    expect(stage.maxWrong).toBe('8');
    expect(stage.damageRatio).toBe('1.0000');
    expect(stage.outcome).toBe('lose');
    expect(stage.lastEvent).toBe('lose');
    expect(stage.eventSeq).toBe('9');

    const keyD = screen.getByTestId('key-D') as HTMLButtonElement;
    expect(keyD.disabled).toBe(true);
    expect(keyD.getAttribute('data-state')).toBe('absent');

    const expectedStatuses = [
      ['B', 'missed'],
      ['A', 'revealed'],
      ['L', 'missed'],
      ['A', 'revealed'],
      ['N', 'missed'],
      ['C', 'missed'],
      ['E', 'missed']
    ];
    expectedStatuses.forEach(([char, status], index) => {
      const slot = screen.getByTestId(`hangman-slot-${index}`);
      expect(slot.textContent).toBe(char);
      expect(slot.getAttribute('data-status')).toBe(status);
    });
  });

  it('switches modes cleanly and emits reset with incremented eventSeq', () => {
    render(<App initialMode="wordle" initialTarget="APPLE" />);

    typeWord('CRANE');
    pressKey('Enter');
    expect(getStageAttrs().eventSeq).toBe('1');

    fireEvent.click(screen.getByTestId('mode-hangman'));
    let stage = getStageAttrs();
    expect(stage.maxWrong).toBe('8');
    expect(stage.wrongCount).toBe('0');
    expect(stage.damageRatio).toBe('0.0000');
    expect(stage.lastEvent).toBe('reset');
    expect(stage.eventSeq).toBe('2');
    expect(screen.getByTestId('hangman-board')).toBeTruthy();

    fireEvent.click(screen.getByTestId('mode-wordle'));
    stage = getStageAttrs();
    expect(stage.maxWrong).toBe('6');
    expect(stage.lastEvent).toBe('reset');
    expect(stage.eventSeq).toBe('3');
    expect(screen.getByTestId('wordle-board')).toBeTruthy();
  });

  it('supports clicking on-screen QWERTY keys to win in both Wordle and Hangman', () => {
    render(<App initialMode="wordle" initialTarget="APPLE" />);

    for (const ch of ['A', 'P', 'P', 'L', 'E']) {
      fireEvent.click(screen.getByTestId(`key-${ch}`));
    }
    fireEvent.click(screen.getByTestId('key-ENTER'));

    let stage = getStageAttrs();
    expect(stage.outcome).toBe('win');
    expect(stage.lastEvent).toBe('win');
    expect(stage.wrongCount).toBe('0');
    expect(stage.eventSeq).toBe('1');
    expect(stage.element.querySelector('.newton-face-win')).not.toBeNull();
    expect(stage.element.querySelector('.newton-lightbulb-wrap')).not.toBeNull();

    fireEvent.click(screen.getByTestId('new-word-button'));
    stage = getStageAttrs();
    expect(stage.outcome).toBe('playing');
    expect(stage.lastEvent).toBe('reset');
    expect(stage.eventSeq).toBe('2');
    expect(stage.element.querySelector('.newton-lightbulb-wrap')).toBeNull();

    cleanup();
    render(<App initialMode="hangman" initialTarget="BALANCE" />);
    for (const wrong of ['D', 'F', 'G', 'H', 'I', 'J', 'K']) {
      fireEvent.click(screen.getByTestId(`key-${wrong}`));
    }
    stage = getStageAttrs();
    expect(stage.element.querySelector('.newton-torso--hunched')).not.toBeNull();
    expect(stage.element.querySelector('.newton-book-pose--defensive')).not.toBeNull();

    for (const ch of ['B', 'A', 'L', 'N', 'C', 'E']) {
      fireEvent.click(screen.getByTestId(`key-${ch}`));
    }
    stage = getStageAttrs();
    expect(stage.outcome).toBe('win');
    expect(stage.lastEvent).toBe('win');
    expect(stage.wrongCount).toBe('7');
    expect(stage.eventSeq).toBe('13');
    expect(stage.element.querySelector('.newton-lightbulb-wrap')).not.toBeNull();
    expect(stage.element.querySelector('.newton-face-win')).not.toBeNull();
    expect(stage.element.querySelector('.newton-torso--hunched')).toBeNull();
    expect(stage.element.querySelector('.newton-book-pose--defensive')).toBeNull();
    expect(stage.element.querySelector('.newton-head-pose--critical')).toBeNull();
  });

  it('deletes multiple letters when holding physical Backspace while ignoring repeat on letters and Enter', () => {
    render(<App initialMode="wordle" initialTarget="APPLE" />);

    typeWord('CRANE');
    const activeRow = screen.getByTestId('wordle-active-row');
    expect(activeRow.textContent).toBe('CRANE');

    pressKey('X', { repeat: true });
    expect(activeRow.textContent).toBe('CRANE');

    pressKey('Backspace');
    pressKey('Backspace', { repeat: true });
    pressKey('Backspace', { repeat: true });
    expect(activeRow.textContent).toBe('CR');

    pressKey('A', { repeat: true });
    pressKey('N', { repeat: true });
    expect(activeRow.textContent).toBe('CR');

    pressKey('Enter', { repeat: true });
    expect(getStageAttrs().eventSeq).toBe('0');
    expect(screen.getByTestId('status-message').textContent).not.toContain('Not enough letters');
  });

  it('clears the full active Wordle row in one step with Ctrl+Backspace, Meta+Backspace, or Escape', () => {
    render(<App initialMode="wordle" initialTarget="APPLE" />);
    const activeRow = screen.getByTestId('wordle-active-row');

    typeWord('CRANE');
    expect(activeRow.textContent).toBe('CRANE');
    pressKey('Backspace', { ctrlKey: true });
    expect(activeRow.textContent).toBe('');

    typeWord('SLATE');
    expect(activeRow.textContent).toBe('SLATE');
    pressKey('Backspace', { metaKey: true });
    expect(activeRow.textContent).toBe('');

    typeWord('APP');
    pressKey('Enter');
    expect(screen.getByTestId('status-message').textContent).toContain('Not enough letters');
    pressKey('Escape');
    expect(activeRow.textContent).toBe('');
    expect(screen.getByTestId('status-message').textContent).not.toContain('Not enough letters');

    typeWord('APPLE');
    pressKey('Enter');
    expect(getStageAttrs().outcome).toBe('win');
    pressKey('Escape');
    expect(getStageAttrs().outcome).toBe('win');
  });

  it('supports single-tap and press-and-hold auto-repeat on the virtual Backspace key with clean release and unmount cleanup', () => {
    vi.useFakeTimers();
    const { unmount } = render(<App initialMode="wordle" initialTarget="APPLE" />);

    const activeRow = screen.getByTestId('wordle-active-row');
    const backspaceBtn = screen.getByTestId('key-BACKSPACE');

    typeWord('CRANE');
    expect(activeRow.textContent).toBe('CRANE');

    fireEvent.pointerDown(backspaceBtn, { button: 0, pointerType: 'touch' });
    expect(activeRow.textContent).toBe('CRAN');
    fireEvent.pointerUp(backspaceBtn);
    fireEvent.click(backspaceBtn);
    expect(activeRow.textContent).toBe('CRAN');

    act(() => {
      vi.advanceTimersByTime(BACKSPACE_REPEAT_DELAY_MS + BACKSPACE_REPEAT_INTERVAL_MS * 3);
    });
    expect(activeRow.textContent).toBe('CRAN');

    fireEvent.keyDown(backspaceBtn, { key: ' ' });
    fireEvent.click(backspaceBtn);
    expect(activeRow.textContent).toBe('CRA');

    pressKey('N');
    pressKey('E');
    expect(activeRow.textContent).toBe('CRANE');

    fireEvent.pointerDown(backspaceBtn, { button: 0, pointerType: 'touch' });
    expect(activeRow.textContent).toBe('CRAN');
    expect(backspaceBtn.className).toContain('kb-key--pressed');

    act(() => {
      vi.advanceTimersByTime(BACKSPACE_REPEAT_DELAY_MS - 10);
    });
    expect(activeRow.textContent).toBe('CRAN');

    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(activeRow.textContent).toBe('CRA');

    act(() => {
      vi.advanceTimersByTime(BACKSPACE_REPEAT_INTERVAL_MS);
    });
    expect(activeRow.textContent).toBe('CR');

    fireEvent.pointerUp(backspaceBtn);
    fireEvent.click(backspaceBtn);
    expect(backspaceBtn.className).not.toContain('kb-key--pressed');
    expect(activeRow.textContent).toBe('CR');

    act(() => {
      vi.advanceTimersByTime(BACKSPACE_REPEAT_INTERVAL_MS * 4);
    });
    expect(activeRow.textContent).toBe('CR');

    typeWord('ANE');
    expect(activeRow.textContent).toBe('CRANE');
    fireEvent.pointerDown(backspaceBtn, { button: 0, pointerType: 'mouse' });
    expect(activeRow.textContent).toBe('CRAN');
    act(() => {
      vi.advanceTimersByTime(BACKSPACE_REPEAT_DELAY_MS + BACKSPACE_REPEAT_INTERVAL_MS * 10);
    });
    expect(activeRow.textContent).toBe('');
    expect(backspaceBtn.className).not.toContain('kb-key--pressed');
    fireEvent.pointerLeave(backspaceBtn);

    typeWord('SLATE');
    fireEvent.pointerDown(backspaceBtn, { button: 0, pointerType: 'touch' });
    expect(activeRow.textContent).toBe('SLAT');
    fireEvent.pointerCancel(backspaceBtn);
    act(() => {
      vi.advanceTimersByTime(BACKSPACE_REPEAT_DELAY_MS + BACKSPACE_REPEAT_INTERVAL_MS * 3);
    });
    expect(activeRow.textContent).toBe('SLAT');

    fireEvent.pointerDown(backspaceBtn, { button: 0, pointerType: 'touch' });
    expect(activeRow.textContent).toBe('SLA');
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    act(() => {
      vi.advanceTimersByTime(BACKSPACE_REPEAT_DELAY_MS + BACKSPACE_REPEAT_INTERVAL_MS * 3);
    });
    expect(activeRow.textContent).toBe('SLA');

    fireEvent.pointerDown(backspaceBtn, { button: 0, pointerType: 'touch' });
    unmount();
    act(() => {
      vi.advanceTimersByTime(BACKSPACE_REPEAT_DELAY_MS + BACKSPACE_REPEAT_INTERVAL_MS * 3);
    });
  });

  it('toggles Christmas / Noel Words Only, resets round, persists via localStorage, accepts normal Wordle guesses, and preserves across modes', () => {
    const baseDicts = createDefaultDictionaries();
    const customDicts = {
      ...baseDicts,
      wordleTargets: ['APPLE'],
      wordleNoelTargets: ['SANTA'],
      hangmanTargets: ['BALANCE'],
      hangmanNoelTargets: ['HOLIDAY']
    };

    const { unmount } = render(<App initialMode="wordle" dictionaries={customDicts} />);

    expect(screen.queryByTestId('noel-theme-badge')).toBeNull();
    expect(screen.queryByTestId('settings-popover')).toBeNull();

    typeWord('CRANE');
    pressKey('Enter');
    expect(getStageAttrs().wrongCount).toBe('1');
    expect(getStageAttrs().eventSeq).toBe('1');

    fireEvent.click(screen.getByTestId('settings-toggle'));
    expect(screen.getByTestId('settings-popover')).toBeTruthy();

    const noelSwitch = screen.getByTestId('noel-theme-switch');
    expect(noelSwitch.getAttribute('role')).toBe('switch');
    expect(noelSwitch.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(noelSwitch);
    expect(noelSwitch.getAttribute('aria-checked')).toBe('true');
    expect(window.localStorage.getItem(WORD_THEME_STORAGE_KEY)).toBe('noel');
    expect(screen.getByTestId('noel-theme-badge')).toBeTruthy();
    expect(getStageAttrs().wrongCount).toBe('0');
    expect(getStageAttrs().lastEvent).toBe('reset');
    expect(getStageAttrs().eventSeq).toBe('2');

    fireEvent.click(screen.getByTestId('settings-close'));
    expect(screen.queryByTestId('settings-popover')).toBeNull();

    typeWord('APPLE');
    pressKey('Enter');
    expect(screen.getByTestId('status-message').textContent).not.toContain('Not in word list');
    expect(getStageAttrs().wrongCount).toBe('1');

    typeWord('SANTA');
    pressKey('Enter');
    expect(getStageAttrs().outcome).toBe('win');

    fireEvent.click(screen.getByTestId('mode-hangman'));
    expect(screen.getByTestId('noel-theme-badge')).toBeTruthy();
    for (const ch of ['H', 'O', 'L', 'I', 'D', 'A', 'Y']) {
      pressKey(ch);
    }
    expect(getStageAttrs().outcome).toBe('win');

    unmount();

    render(<App initialMode="wordle" dictionaries={customDicts} />);
    expect(screen.getByTestId('noel-theme-badge')).toBeTruthy();
    typeWord('SANTA');
    pressKey('Enter');
    expect(getStageAttrs().outcome).toBe('win');

    fireEvent.click(screen.getByTestId('noel-theme-badge'));
    expect(screen.getByTestId('settings-popover')).toBeTruthy();
    const restoredSwitch = screen.getByTestId('noel-theme-switch');
    expect(restoredSwitch.getAttribute('aria-checked')).toBe('true');

    fireEvent.click(restoredSwitch);
    expect(window.localStorage.getItem(WORD_THEME_STORAGE_KEY)).toBe('all');
    expect(screen.queryByTestId('noel-theme-badge')).toBeNull();
    expect(getStageAttrs().outcome).toBe('playing');
    expect(getStageAttrs().lastEvent).toBe('reset');
  });

  it('pauses physical keyboard game input while Settings is open and closes Settings cleanly on Escape, trigger click, or outside click', () => {
    render(<App initialMode="wordle" initialTarget="APPLE" />);
    const activeRow = screen.getByTestId('wordle-active-row');

    typeWord('CR');
    expect(activeRow.textContent).toBe('CR');

    fireEvent.click(screen.getByTestId('settings-toggle'));
    expect(screen.getByTestId('settings-popover')).toBeTruthy();

    typeWord('ANE');
    pressKey('Backspace');
    pressKey('Backspace', { ctrlKey: true });
    pressKey('Enter');
    expect(activeRow.textContent).toBe('CR');
    expect(getStageAttrs().eventSeq).toBe('0');

    pressKey('Escape');
    expect(screen.queryByTestId('settings-popover')).toBeNull();
    expect(activeRow.textContent).toBe('CR');

    pressKey('Escape');
    expect(activeRow.textContent).toBe('');

    fireEvent.click(screen.getByTestId('settings-toggle'));
    expect(screen.getByTestId('settings-popover')).toBeTruthy();
    fireEvent.click(screen.getByTestId('settings-toggle'));
    expect(screen.queryByTestId('settings-popover')).toBeNull();

    fireEvent.click(screen.getByTestId('settings-toggle'));
    expect(screen.getByTestId('settings-popover')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('settings-popover')).toBeNull();
  });
});
