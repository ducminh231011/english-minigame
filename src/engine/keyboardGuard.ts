import { END_ROUND_ENTER_GUARD_MS } from './config';
import type { GameOutcome } from './types';

export interface PhysicalKeyInput {
  readonly key: string;
  readonly repeat: boolean;
  readonly isComposing: boolean;
  readonly keyCode?: number;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly metaKey: boolean;
}

export type ParsedKeyCommand =
  | { readonly kind: 'letter'; readonly letter: string }
  | { readonly kind: 'backspace' }
  | { readonly kind: 'clear' }
  | { readonly kind: 'enter' }
  | null;

export function parsePhysicalKeyEvent(event: PhysicalKeyInput): ParsedKeyCommand {
  if (
    event.isComposing ||
    event.key === 'Process' ||
    event.keyCode === 229 ||
    event.altKey
  ) {
    return null;
  }
  if (event.key === 'Backspace') {
    if (event.ctrlKey || event.metaKey) {
      return event.repeat ? null : { kind: 'clear' };
    }
    return { kind: 'backspace' };
  }
  if (event.repeat || event.ctrlKey || event.metaKey) {
    return null;
  }
  if (event.key === 'Escape') {
    return { kind: 'clear' };
  }
  if (event.key === 'Enter') {
    return { kind: 'enter' };
  }
  if (/^[a-zA-Z]$/.test(event.key)) {
    return { kind: 'letter', letter: event.key.toUpperCase() };
  }
  return null;
}

export function canStartNewRoundViaEnter(
  outcome: GameOutcome,
  roundEndedAt: number | null,
  now: number,
  guardMs: number = END_ROUND_ENTER_GUARD_MS
): boolean {
  if (outcome === 'playing' || roundEndedAt === null) {
    return false;
  }
  return now - roundEndedAt >= guardMs;
}
