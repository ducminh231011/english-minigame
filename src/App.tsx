import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { HangmanBoard } from './components/HangmanBoard';
import { ModeSwitcher } from './components/ModeSwitcher';
import { NewtonStage } from './components/NewtonStage';
import { SantaStage } from './components/SantaStage';
import { SettingsPopover } from './components/SettingsPopover';
import { StatusBar } from './components/StatusBar';
import { VirtualKeyboard } from './components/VirtualKeyboard';
import { WordleBoard } from './components/WordleBoard';
import {
  DUPLICATE_PULSE_MS,
  END_ROUND_ENTER_GUARD_MS,
  KEY_PRESS_ANIMATION_MS
} from './engine/config';
import { createDefaultDictionaries } from './engine/dictionary';
import { createInitialGameState, gameReducer } from './engine/gameEngine';
import { canStartNewRoundViaEnter, parsePhysicalKeyEvent } from './engine/keyboardGuard';
import { loadStageTheme, saveStageTheme } from './engine/stageThemeStorage';
import { loadWordTheme, saveWordTheme } from './engine/wordThemeStorage';
import type {
  EngineDependencies,
  GameAction,
  GameMode,
  GameState,
  StageTheme,
  WordTheme
} from './engine/types';

export interface AppProps {
  readonly initialMode?: GameMode;
  readonly initialWordTheme?: WordTheme;
  readonly initialStageTheme?: StageTheme;
  readonly initialTarget?: string;
  readonly dictionaries?: EngineDependencies['dictionaries'];
}

export function App({
  initialMode = 'wordle',
  initialWordTheme,
  initialStageTheme,
  initialTarget,
  dictionaries
}: AppProps = {}) {
  const deps = useMemo<EngineDependencies>(
    () => ({ dictionaries: dictionaries ?? createDefaultDictionaries() }),
    [dictionaries]
  );

  const reducer = useCallback(
    (state: GameState, action: GameAction) => gameReducer(state, action, deps),
    [deps]
  );

  const [state, dispatch] = useReducer(reducer, deps, (engineDeps) =>
    createInitialGameState(engineDeps, {
      mode: initialMode,
      wordTheme: initialWordTheme ?? loadWordTheme(),
      targetOverride: initialTarget
    })
  );

  const [stageTheme, setStageTheme] = useState<StageTheme>(
    () => initialStageTheme ?? loadStageTheme()
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const [pulsingKey, setPulsingKey] = useState<string | null>(null);
  const [enterReady, setEnterReady] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;

  const isSettingsOpenRef = useRef(isSettingsOpen);
  isSettingsOpenRef.current = isSettingsOpen;

  const pressTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const flashVirtualKey = useCallback((keyId: string) => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
    }
    setPressedKey(keyId);
    pressTimerRef.current = window.setTimeout(() => {
      setPressedKey(null);
      pressTimerRef.current = null;
    }, KEY_PRESS_ANIMATION_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (pressTimerRef.current !== null) {
        window.clearTimeout(pressTimerRef.current);
      }
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (state.stage.outcome === 'playing' || state.roundEndedAt === null) {
      setEnterReady(false);
      return;
    }
    const elapsed = Date.now() - state.roundEndedAt;
    const remaining = Math.max(0, END_ROUND_ENTER_GUARD_MS - elapsed);
    if (remaining === 0) {
      setEnterReady(true);
      return;
    }
    setEnterReady(false);
    const timerId = window.setTimeout(() => {
      setEnterReady(true);
    }, remaining);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [state.stage.outcome, state.roundEndedAt]);

  const duplicatePulse =
    state.round.mode === 'hangman' ? state.round.duplicatePulse : null;

  useEffect(() => {
    if (duplicatePulse === null) {
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
        pulseTimerRef.current = null;
      }
      setPulsingKey(null);
      return;
    }
    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current);
    }
    setPulsingKey(null);
    const frameId = window.requestAnimationFrame(() => {
      setPulsingKey(duplicatePulse.letter);
      pulseTimerRef.current = window.setTimeout(() => {
        setPulsingKey(null);
        pulseTimerRef.current = null;
      }, DUPLICATE_PULSE_MS);
    });
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [duplicatePulse?.seq]);

  const handleLetter = useCallback((letter: string) => {
    dispatch({ type: 'INPUT_LETTER', letter, now: Date.now() });
  }, []);

  const handleBackspace = useCallback(() => {
    dispatch({ type: 'BACKSPACE' });
  }, []);

  const handleEnter = useCallback(() => {
    dispatch({ type: 'SUBMIT_GUESS', now: Date.now() });
  }, []);

  const handleNewRound = useCallback(() => {
    dispatch({ type: 'NEW_ROUND' });
  }, []);

  const handleSelectMode = useCallback((mode: GameMode) => {
    dispatch({ type: 'SWITCH_MODE', mode });
  }, []);

  const handleToggleSettings = useCallback(() => {
    setIsSettingsOpen((prev) => !prev);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setIsSettingsOpen(false);
  }, []);

  const handleChangeWordTheme = useCallback((wordTheme: WordTheme) => {
    saveWordTheme(wordTheme);
    dispatch({ type: 'SET_WORD_THEME', wordTheme });
  }, []);

  const handleChangeStageTheme = useCallback((nextStageTheme: StageTheme) => {
    saveStageTheme(nextStageTheme);
    setStageTheme(nextStageTheme);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isSettingsOpenRef.current) {
        if (event.key === 'Escape' && !event.isComposing && event.keyCode !== 229) {
          event.preventDefault();
          setIsSettingsOpen(false);
        }
        return;
      }

      const command = parsePhysicalKeyEvent({
        key: event.key,
        repeat: event.repeat,
        isComposing: event.isComposing,
        keyCode: event.keyCode,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        metaKey: event.metaKey
      });

      if (command === null) {
        return;
      }

      const current = stateRef.current;

      if (command.kind === 'letter') {
        if (current.stage.outcome !== 'playing') {
          return;
        }
        const isDuplicateInHangman =
          current.round.mode === 'hangman' &&
          current.round.guessedLetters.includes(command.letter);
        if (!isDuplicateInHangman) {
          flashVirtualKey(command.letter);
        }
        dispatch({ type: 'INPUT_LETTER', letter: command.letter, now: Date.now() });
        return;
      }

      if (command.kind === 'backspace') {
        if (current.stage.outcome === 'playing' && current.mode === 'wordle') {
          event.preventDefault();
          flashVirtualKey('BACKSPACE');
          dispatch({ type: 'BACKSPACE' });
        }
        return;
      }

      if (command.kind === 'clear') {
        if (
          current.stage.outcome === 'playing' &&
          current.round.mode === 'wordle' &&
          current.round.currentInput.length > 0
        ) {
          event.preventDefault();
          flashVirtualKey('BACKSPACE');
          dispatch({ type: 'CLEAR_INPUT' });
        }
        return;
      }

      if (command.kind === 'enter') {
        if (event.target instanceof HTMLButtonElement) {
          return;
        }
        event.preventDefault();
        if (current.stage.outcome === 'playing') {
          if (current.mode === 'wordle') {
            flashVirtualKey('ENTER');
            dispatch({ type: 'SUBMIT_GUESS', now: Date.now() });
          }
          return;
        }
        if (
          canStartNewRoundViaEnter(
            current.stage.outcome,
            current.roundEndedAt,
            Date.now(),
            END_ROUND_ENTER_GUARD_MS
          )
        ) {
          dispatch({ type: 'NEW_ROUND' });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [flashVirtualKey]);

  return (
    <div className="app-shell">
      <aside className="stage-column" aria-label="Animation stage panel">
        {stageTheme === 'santa' ? (
          <SantaStage stage={state.stage} />
        ) : (
          <NewtonStage stage={state.stage} />
        )}
      </aside>

      <SettingsPopover
        wordTheme={state.wordTheme}
        stageTheme={stageTheme}
        isOpen={isSettingsOpen}
        onToggleOpen={handleToggleSettings}
        onClose={handleCloseSettings}
        onChangeWordTheme={handleChangeWordTheme}
        onChangeStageTheme={handleChangeStageTheme}
      />

      <main className="game-column" aria-label="Word game panel">
        <div className="game-inner">
          <ModeSwitcher
            mode={state.mode}
            wordTheme={state.wordTheme}
            onSelectMode={handleSelectMode}
          />

          <StatusBar
            round={state.round}
            stage={state.stage}
            enterReady={enterReady}
            onNewRound={handleNewRound}
          />

          <section className="board-region" aria-label="Game board">
            {state.round.mode === 'wordle' ? (
              <WordleBoard round={state.round} outcome={state.stage.outcome} />
            ) : (
              <HangmanBoard
                round={state.round}
                outcome={state.stage.outcome}
                wrongCount={state.stage.wrongCount}
                maxWrong={state.stage.maxWrong}
              />
            )}
          </section>

          <VirtualKeyboard
            mode={state.mode}
            keyboard={state.round.keyboard}
            outcome={state.stage.outcome}
            pressedKey={pressedKey}
            pulsingKey={pulsingKey}
            hasActiveInput={
              state.round.mode === 'wordle' && state.round.currentInput.length > 0
            }
            onLetter={handleLetter}
            onBackspace={handleBackspace}
            onEnter={handleEnter}
          />
        </div>
      </main>
    </div>
  );
}
