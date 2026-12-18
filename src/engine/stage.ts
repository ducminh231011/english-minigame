import type { GameOutcome, StageEvent, StageState } from './types';

export function computeDamageRatio(wrongCount: number, maxWrong: number): number {
  if (maxWrong <= 0) {
    return 0;
  }
  const ratio = wrongCount / maxWrong;
  return Math.min(1, Math.max(0, ratio));
}

export interface CreateStageParams {
  readonly wrongCount: number;
  readonly maxWrong: number;
  readonly outcome: GameOutcome;
  readonly lastEvent: StageEvent;
  readonly eventSeq: number;
}

export function createStageState(params: CreateStageParams): StageState {
  const clampedWrong = Math.min(
    Math.max(0, Math.trunc(params.wrongCount)),
    Math.max(0, Math.trunc(params.maxWrong))
  );
  return {
    wrongCount: clampedWrong,
    maxWrong: params.maxWrong,
    damageRatio: computeDamageRatio(clampedWrong, params.maxWrong),
    outcome: params.outcome,
    lastEvent: params.lastEvent,
    eventSeq: params.eventSeq
  };
}
