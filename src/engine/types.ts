export type GameMode = 'wordle' | 'hangman';

export type WordTheme = 'all' | 'noel';

export type StageTheme = 'newton' | 'santa';

export type TargetPoolKey = `${GameMode}:${WordTheme}`;

export type GameOutcome = 'playing' | 'win' | 'lose';

export type StageEvent = 'reset' | 'correct' | 'wrong' | 'win' | 'lose';

export interface StageState {
  readonly wrongCount: number;
  readonly maxWrong: number;
  readonly damageRatio: number;
  readonly outcome: GameOutcome;
  readonly lastEvent: StageEvent;
  readonly eventSeq: number;
}

export type LetterEvaluation = 'correct' | 'present' | 'absent';

export type KeyState = 'unused' | 'absent' | 'present' | 'correct';

export type KeyboardMap = Readonly<Record<string, KeyState>>;

export interface WordleGuess {
  readonly word: string;
  readonly evaluations: readonly LetterEvaluation[];
}

export type WordleErrorKind = 'too_short' | 'not_in_list';

export interface WordleError {
  readonly kind: WordleErrorKind;
  readonly message: string;
  readonly seq: number;
}

export interface WordleRoundState {
  readonly mode: 'wordle';
  readonly target: string;
  readonly guesses: readonly WordleGuess[];
  readonly currentInput: string;
  readonly keyboard: KeyboardMap;
  readonly error: WordleError | null;
  readonly errorSeq: number;
}

export type HangmanSlotStatus = 'hidden' | 'revealed' | 'missed' | 'space';

export interface HangmanSlot {
  readonly char: string;
  readonly status: HangmanSlotStatus;
}

export interface DuplicatePulse {
  readonly letter: string;
  readonly seq: number;
}

export interface HangmanRoundState {
  readonly mode: 'hangman';
  readonly target: string;
  readonly guessedLetters: readonly string[];
  readonly keyboard: KeyboardMap;
  readonly duplicatePulse: DuplicatePulse | null;
  readonly duplicatePulseSeq: number;
}

export type ActiveRound = WordleRoundState | HangmanRoundState;

export interface GameState {
  readonly mode: GameMode;
  readonly wordTheme: WordTheme;
  readonly stage: StageState;
  readonly round: ActiveRound;
  readonly lastTargetByMode: Readonly<Record<GameMode, string | null>>;
  readonly seenTargetsByPool: Readonly<Record<TargetPoolKey, readonly string[]>>;
  readonly roundEndedAt: number | null;
}

export type GameAction =
  | { readonly type: 'INPUT_LETTER'; readonly letter: string; readonly now?: number }
  | { readonly type: 'BACKSPACE' }
  | { readonly type: 'CLEAR_INPUT' }
  | { readonly type: 'SUBMIT_GUESS'; readonly now?: number }
  | { readonly type: 'NEW_ROUND'; readonly targetOverride?: string }
  | { readonly type: 'SWITCH_MODE'; readonly mode: GameMode; readonly targetOverride?: string }
  | {
      readonly type: 'SET_WORD_THEME';
      readonly wordTheme: WordTheme;
      readonly targetOverride?: string;
    }
  | { readonly type: 'CLEAR_WORDLE_ERROR' };

export interface WordleModeConfig {
  readonly wordLength: number;
  readonly maxWrong: number;
  readonly maxHistoryRows: number;
}

export interface HangmanModeConfig {
  readonly wordLength: number;
  readonly maxWrong: number;
}

export interface ModeConfigMap {
  readonly wordle: WordleModeConfig;
  readonly hangman: HangmanModeConfig;
}

export interface EngineDictionaries {
  readonly wordleTargets: readonly string[];
  readonly wordleAllowed: ReadonlySet<string>;
  readonly wordleAllowedByLength?: Readonly<Record<number, ReadonlySet<string>>>;
  readonly hangmanTargets: readonly string[];
  readonly wordleNoelTargets?: readonly string[];
  readonly hangmanNoelTargets?: readonly string[];
}

export interface EngineDependencies {
  readonly dictionaries: EngineDictionaries;
  readonly random?: () => number;
}
