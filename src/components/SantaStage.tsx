import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { GameOutcome, StageState } from '../engine/types';
import './SantaStage.css';

export interface SantaStageProps {
  readonly stage: StageState;
}

export type SantaPose = 'idle' | 'oops' | 'surprised' | 'win';

type ReindeerRole = 'rear-far' | 'rear-near' | 'lead-far' | 'lead-near';

interface ReindeerSpec {
  readonly index: number;
  readonly role: ReindeerRole;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly isFar: boolean;
  readonly isRudolph: boolean;
  readonly delay: string;
}

interface GiftPalette {
  readonly boxFill: string;
  readonly boxShade: string;
  readonly ribbonFill: string;
  readonly w: number;
  readonly h: number;
}

interface GiftSlot {
  readonly x: number;
  readonly y: number;
  readonly rot: number;
}

interface SackSlot extends GiftSlot {
  readonly scale: number;
}

interface ActiveDropSpec {
  readonly index: number;
  readonly delayMs: number;
  readonly startX: number;
  readonly startY: number;
  readonly startRot: number;
  readonly ctrlX: number;
  readonly endX: number;
  readonly endY: number;
  readonly endRot: number;
  readonly arcLift: number;
  readonly spinDeg: number;
}

type AudioContextConstructor = typeof AudioContext;

const INK = '#352a22';
const FORMATION_ORIGIN_X = 226;
const FORMATION_ORIGIN_Y = 224;
const FORMATION_SCALE = 0.91;
const SLEIGH_DROP_ORIGIN_X = 84;
const SLEIGH_DROP_ORIGIN_Y = 212;
const DROP_FLIGHT_MS = 620;
const DROP_BOUNCE_MS = 210;
const DROP_STAGGER_MS = 105;
const OOPS_POSE_MS = 520;

let santaAudioContext: AudioContext | null = null;

function resolveAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function getSantaAudioContext(): AudioContext | null {
  try {
    const AudioCtor = resolveAudioContextConstructor();
    if (!AudioCtor) {
      return null;
    }
    if (santaAudioContext === null) {
      santaAudioContext = new AudioCtor();
    }
    if (santaAudioContext.state === 'suspended') {
      void santaAudioContext.resume().catch(() => {});
    }
    return santaAudioContext;
  } catch {
    return null;
  }
}

function playGiftDropCue(count: number): void {
  const ctx = getSantaAudioContext();
  if (!ctx) {
    return;
  }
  try {
    const now = ctx.currentTime;
    const hits = Math.max(1, Math.min(2, count));
    for (let i = 0; i < hits; i += 1) {
      const start = now + i * 0.12;
      const whoosh = ctx.createOscillator();
      whoosh.type = 'triangle';
      whoosh.frequency.setValueAtTime(340 - i * 24, start);
      whoosh.frequency.exponentialRampToValueAtTime(72, start + 0.16);

      const whooshGain = ctx.createGain();
      whooshGain.gain.setValueAtTime(0.001, start);
      whooshGain.gain.linearRampToValueAtTime(0.14, start + 0.02);
      whooshGain.gain.exponentialRampToValueAtTime(0.001, start + 0.17);

      whoosh.connect(whooshGain);
      whooshGain.connect(ctx.destination);
      whoosh.start(start);
      whoosh.stop(start + 0.18);

      const bell = ctx.createOscillator();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(2240 + i * 240, start + 0.015);
      bell.frequency.exponentialRampToValueAtTime(1860 + i * 180, start + 0.1);

      const bellGain = ctx.createGain();
      bellGain.gain.setValueAtTime(0.001, start + 0.015);
      bellGain.gain.linearRampToValueAtTime(0.032, start + 0.025);
      bellGain.gain.exponentialRampToValueAtTime(0.001, start + 0.11);

      bell.connect(bellGain);
      bellGain.connect(ctx.destination);
      bell.start(start + 0.015);
      bell.stop(start + 0.12);
    }
  } catch {
    return;
  }
}

function playSantaSurpriseCue(): void {
  const ctx = getSantaAudioContext();
  if (!ctx) {
    return;
  }
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(270, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.13);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.28);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.31);
  } catch {
    return;
  }
}

function playSantaWinCue(): void {
  const ctx = getSantaAudioContext();
  if (!ctx) {
    return;
  }
  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.08;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.1, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  } catch {
    return;
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
  return Boolean(mql && mql.matches);
}

export function buildGiftDropSchedule(maxWrong: number): number[] {
  if (!Number.isFinite(maxWrong) || maxWrong <= 0) {
    return [];
  }
  const steps = Math.floor(maxWrong);
  return Array.from({ length: steps }, (_, index) => (index % 2 === 0 ? 1 : 2));
}

function computeDroppedCount(
  schedule: readonly number[],
  totalGifts: number,
  wrongCount: number,
  outcome: GameOutcome
): number {
  if (outcome === 'lose') {
    return totalGifts;
  }
  const clamped = Math.max(0, Math.min(schedule.length, Math.floor(wrongCount)));
  let sum = 0;
  for (let i = 0; i < clamped; i += 1) {
    sum += schedule[i] ?? 0;
  }
  return Math.min(totalGifts, sum);
}

function computeSettledPose(outcome: GameOutcome, giftsRemaining: number): SantaPose {
  if (outcome === 'win') {
    return 'win';
  }
  if (outcome === 'lose' || giftsRemaining === 0) {
    return 'surprised';
  }
  return 'idle';
}

const REINDEER_SPECS: readonly ReindeerSpec[] = [
  {
    index: 0,
    role: 'rear-far',
    x: 32,
    y: -10,
    scale: 0.71,
    isFar: true,
    isRudolph: false,
    delay: '-0.48s'
  },
  {
    index: 1,
    role: 'rear-near',
    x: 10,
    y: 16,
    scale: 0.78,
    isFar: false,
    isRudolph: false,
    delay: '-0.34s'
  },
  {
    index: 2,
    role: 'lead-far',
    x: 144,
    y: -36,
    scale: 0.7,
    isFar: true,
    isRudolph: false,
    delay: '-0.14s'
  },
  {
    index: 3,
    role: 'lead-near',
    x: 128,
    y: -8,
    scale: 0.8,
    isFar: false,
    isRudolph: true,
    delay: '0s'
  }
];

const GIFT_PALETTES: readonly GiftPalette[] = [
  { boxFill: '#c2463d', boxShade: '#97312a', ribbonFill: '#eac15e', w: 26, h: 21 },
  { boxFill: '#4d7c59', boxShade: '#385d42', ribbonFill: '#f3e6be', w: 20, h: 26 },
  { boxFill: '#d8a64a', boxShade: '#b2822f', ribbonFill: '#b83c34', w: 30, h: 18 },
  { boxFill: '#5a819d', boxShade: '#426179', ribbonFill: '#f4ece0', w: 24, h: 23 },
  { boxFill: '#8f5874', boxShade: '#6c3e56', ribbonFill: '#ebd078', w: 21, h: 25 },
  { boxFill: '#4a7c7a', boxShade: '#355c5a', ribbonFill: '#c64b41', w: 29, h: 19 }
];

const GROUND_SLOTS: readonly GiftSlot[] = [
  { x: 76, y: 518, rot: -10 },
  { x: 52, y: 534, rot: 9 },
  { x: 88, y: 544, rot: -13 },
  { x: 34, y: 514, rot: 11 },
  { x: 64, y: 556, rot: -8 },
  { x: 44, y: 496, rot: 12 },
  { x: 26, y: 540, rot: -11 },
  { x: 92, y: 502, rot: 7 },
  { x: 40, y: 558, rot: -9 },
  { x: 72, y: 494, rot: 12 },
  { x: 22, y: 500, rot: 8 },
  { x: 82, y: 562, rot: -12 }
];

const SACK_DEPTH_SLOTS: readonly SackSlot[] = [
  { x: 0, y: -33, rot: -6, scale: 0.76 },
  { x: -13, y: -35, rot: -14, scale: 0.74 },
  { x: 13, y: -35, rot: 12, scale: 0.74 },
  { x: -4, y: -44, rot: 8, scale: 0.72 },
  { x: 11, y: -45, rot: -11, scale: 0.7 },
  { x: -15, y: -45, rot: -18, scale: 0.68 },
  { x: 2, y: -53, rot: -5, scale: 0.68 },
  { x: -10, y: -54, rot: 13, scale: 0.66 },
  { x: 13, y: -53, rot: 14, scale: 0.66 },
  { x: -3, y: -61, rot: -10, scale: 0.64 },
  { x: 8, y: -60, rot: 9, scale: 0.64 },
  { x: -13, y: -60, rot: -15, scale: 0.62 }
];

const PINE_TREES: readonly {
  readonly x: number;
  readonly y: number;
  readonly s: number;
  readonly tone: string;
  readonly snow: string;
}[] = [
  { x: -960, y: 446, s: 1.12, tone: '#3f5b52', snow: '#e5e8e0' },
  { x: -820, y: 438, s: 0.92, tone: '#4b685e', snow: '#e9ece4' },
  { x: -640, y: 444, s: 1.18, tone: '#3b564d', snow: '#e3e7df' },
  { x: -490, y: 436, s: 0.86, tone: '#506d62', snow: '#eaede5' },
  { x: -340, y: 442, s: 1.06, tone: '#3f5a51', snow: '#e5e9e1' },
  { x: -190, y: 434, s: 0.94, tone: '#49665c', snow: '#e9ece4' },
  { x: -72, y: 440, s: 1.14, tone: '#3a554c', snow: '#e4e8e0' },
  { x: 28, y: 432, s: 0.84, tone: '#4f6c61', snow: '#ebede5' },
  { x: 112, y: 438, s: 0.96, tone: '#425e54', snow: '#e6e9e1' },
  { x: 202, y: 430, s: 0.74, tone: '#557064', snow: '#eceee7' },
  { x: 308, y: 432, s: 0.82, tone: '#4b675c', snow: '#eaede5' },
  { x: 382, y: 440, s: 0.92, tone: '#425e54', snow: '#e6e9e1' },
  { x: 540, y: 444, s: 1.14, tone: '#3c574e', snow: '#e3e7df' },
  { x: 690, y: 438, s: 0.9, tone: '#4e6b60', snow: '#e9ece4' },
  { x: 850, y: 444, s: 1.12, tone: '#405b52', snow: '#e4e8e0' },
  { x: 1020, y: 438, s: 0.96, tone: '#49665b', snow: '#e7eae2' },
  { x: 1200, y: 446, s: 1.14, tone: '#3c574e', snow: '#e3e7df' }
];

const STARS: readonly {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly sparkle: boolean;
  readonly alt: boolean;
}[] = [
  { x: -520, y: 76, r: 2.2, sparkle: false, alt: false },
  { x: -340, y: 128, r: 3.4, sparkle: true, alt: true },
  { x: -175, y: 68, r: 2.0, sparkle: false, alt: true },
  { x: -54, y: 112, r: 3.3, sparkle: true, alt: false },
  { x: 40, y: 72, r: 2.3, sparkle: false, alt: false },
  { x: 108, y: 92, r: 3.2, sparkle: true, alt: true },
  { x: 182, y: 54, r: 2.1, sparkle: false, alt: true },
  { x: 244, y: 88, r: 3.4, sparkle: true, alt: false },
  { x: 292, y: 46, r: 1.9, sparkle: false, alt: false },
  { x: 408, y: 98, r: 2.8, sparkle: true, alt: true },
  { x: 54, y: 326, r: 2.0, sparkle: false, alt: true },
  { x: 210, y: 308, r: 2.3, sparkle: false, alt: false },
  { x: 382, y: 286, r: 2.8, sparkle: true, alt: true },
  { x: 520, y: 84, r: 2.2, sparkle: false, alt: false },
  { x: 670, y: 126, r: 3.5, sparkle: true, alt: true },
  { x: 840, y: 72, r: 2.1, sparkle: false, alt: false },
  { x: 1010, y: 142, r: 3.3, sparkle: true, alt: true }
];

const CLOUD_TILE_OFFSETS: readonly number[] = [-1280, -640, 0, 640, 1280];
const WIND_TILE_OFFSETS: readonly number[] = [-960, -480, 0, 480, 960];

const SNOW_SLOW: readonly { readonly x: number; readonly y: number; readonly r: number }[] = [
  { x: -720, y: 50, r: 2.3 },
  { x: -480, y: 210, r: 2.0 },
  { x: -240, y: 110, r: 2.4 },
  { x: -40, y: 270, r: 2.1 },
  { x: 88, y: 64, r: 2.3 },
  { x: 196, y: 196, r: 2.0 },
  { x: 312, y: 112, r: 2.2 },
  { x: 438, y: 288, r: 1.9 },
  { x: 610, y: 88, r: 2.3 },
  { x: 820, y: 230, r: 2.1 },
  { x: 1060, y: 140, r: 2.3 }
];

const SNOW_MED: readonly { readonly x: number; readonly y: number; readonly r: number }[] = [
  { x: -640, y: 140, r: 2.6 },
  { x: -380, y: 310, r: 2.4 },
  { x: -140, y: 66, r: 2.7 },
  { x: 42, y: 184, r: 2.5 },
  { x: 162, y: 320, r: 2.3 },
  { x: 276, y: 78, r: 2.6 },
  { x: 396, y: 226, r: 2.4 },
  { x: 540, y: 132, r: 2.5 },
  { x: 740, y: 296, r: 2.4 },
  { x: 960, y: 92, r: 2.6 }
];

const SNOW_FAST: readonly { readonly x: number; readonly y: number; readonly r: number }[] = [
  { x: -580, y: 72, r: 1.7 },
  { x: -310, y: 216, r: 1.9 },
  { x: -90, y: 132, r: 1.6 },
  { x: 56, y: 268, r: 1.8 },
  { x: 174, y: 92, r: 1.7 },
  { x: 298, y: 244, r: 1.8 },
  { x: 418, y: 148, r: 1.6 },
  { x: 580, y: 286, r: 1.8 },
  { x: 780, y: 118, r: 1.7 },
  { x: 1020, y: 224, r: 1.8 }
];

const STARDUST_DOTS: readonly {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly delay: string;
}[] = [
  { x: -92, y: 50, r: 2.4, delay: '0s' },
  { x: -80, y: 41, r: 1.9, delay: '-0.35s' },
  { x: -69, y: 53, r: 2.7, delay: '-0.7s' },
  { x: -56, y: 43, r: 2.1, delay: '-1.05s' },
  { x: -42, y: 54, r: 2.2, delay: '-0.2s' },
  { x: -28, y: 45, r: 1.7, delay: '-0.85s' }
];

const WIN_SPARKLES: readonly {
  readonly x: number;
  readonly y: number;
  readonly s: number;
  readonly delay: boolean;
}[] = [
  { x: 46, y: 174, s: 0.88, delay: false },
  { x: 162, y: 144, s: 0.96, delay: true },
  { x: 244, y: 152, s: 0.82, delay: false },
  { x: 306, y: 132, s: 0.94, delay: true },
  { x: 398, y: 138, s: 0.84, delay: false },
  { x: 196, y: 282, s: 0.78, delay: true }
];

function getGiftPalette(index: number): GiftPalette {
  return GIFT_PALETTES[index % GIFT_PALETTES.length] ?? GIFT_PALETTES[0];
}

function getGroundSlot(index: number): GiftSlot {
  const preset = GROUND_SLOTS[index];
  if (preset) {
    return preset;
  }
  const col = index % 4;
  const row = Math.floor(index / 4) % 3;
  return {
    x: 24 + col * 22 + (row % 2) * 8,
    y: 496 + row * 28,
    rot: ((index * 17) % 24) - 12
  };
}

function getSackSlot(index: number, totalGifts: number): SackSlot {
  const depth = Math.max(0, totalGifts - 1 - index);
  const preset = SACK_DEPTH_SLOTS[depth];
  if (preset) {
    return preset;
  }
  const col = depth % 4;
  const row = Math.floor(depth / 4);
  return {
    x: -14 + col * 9,
    y: Math.max(-64, -34 - row * 10),
    rot: ((depth * 19) % 32) - 16,
    scale: 0.62
  };
}

function renderGiftBox(index: number) {
  const palette = getGiftPalette(index);
  const hw = palette.w / 2;
  const hh = palette.h / 2;
  const lidH = Math.max(5.2, palette.h * 0.28);
  const ribbonW = Math.max(4.2, palette.w * 0.2);

  return (
    <g>
      <rect
        x={-hw}
        y={-hh + lidH - 1}
        width={palette.w}
        height={palette.h - lidH + 1}
        rx="2.3"
        fill={palette.boxFill}
        stroke={INK}
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <rect
        x={-hw + 1}
        y={-hh + lidH}
        width={palette.w * 0.28}
        height={palette.h - lidH - 1}
        fill={palette.boxShade}
        opacity="0.34"
      />
      <rect
        x={-ribbonW / 2}
        y={-hh + lidH - 1}
        width={ribbonW}
        height={palette.h - lidH + 1}
        fill={palette.ribbonFill}
        stroke={INK}
        strokeWidth="1.05"
      />
      <rect
        x={-hw}
        y={-1}
        width={palette.w}
        height={ribbonW * 0.76}
        fill={palette.ribbonFill}
        stroke={INK}
        strokeWidth="1.0"
      />
      <rect
        x={-hw - 1.3}
        y={-hh}
        width={palette.w + 2.6}
        height={lidH}
        rx="1.9"
        fill={palette.boxFill}
        stroke={INK}
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <rect
        x={-ribbonW / 2}
        y={-hh}
        width={ribbonW}
        height={lidH}
        fill={palette.ribbonFill}
        stroke={INK}
        strokeWidth="1.05"
      />
      <path
        d={`M 0 ${-hh} C -3 ${-hh - 6.6} -9.2 ${-hh - 5.0} -7.6 ${-hh - 0.8} C -6.1 ${-hh + 0.9} -2 ${-hh + 0.5} 0 ${-hh} Z`}
        fill={palette.ribbonFill}
        stroke={INK}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <path
        d={`M 0 ${-hh} C 3 ${-hh - 6.6} 9.2 ${-hh - 5.0} 7.6 ${-hh - 0.8} C 6.1 ${-hh + 0.9} 2 ${-hh + 0.5} 0 ${-hh} Z`}
        fill={palette.ribbonFill}
        stroke={INK}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <circle
        cx="0"
        cy={-hh - 0.3}
        r="2.0"
        fill={palette.ribbonFill}
        stroke={INK}
        strokeWidth="1.05"
      />
    </g>
  );
}

function renderPineTree(
  x: number,
  y: number,
  scale: number,
  tone: string,
  snow: string,
  key: number
) {
  return (
    <g key={key} transform={`translate(${x}, ${y}) scale(${scale})`}>
      <rect
        x="-4"
        y="-4"
        width="8"
        height="16"
        rx="1.5"
        fill="#5a4333"
        stroke={INK}
        strokeWidth="1.2"
        strokeOpacity="0.56"
      />
      <path
        d="M -26 2 L 0 -30 L 26 2 Z"
        fill={tone}
        stroke={INK}
        strokeWidth="1.35"
        strokeOpacity="0.52"
        strokeLinejoin="round"
      />
      <path
        d="M -21 -14 L 0 -44 L 21 -14 Z"
        fill={tone}
        stroke={INK}
        strokeWidth="1.35"
        strokeOpacity="0.52"
        strokeLinejoin="round"
      />
      <path
        d="M -15 -31 L 0 -58 L 15 -31 Z"
        fill={tone}
        stroke={INK}
        strokeWidth="1.35"
        strokeOpacity="0.52"
        strokeLinejoin="round"
      />
      <path
        d="M -9 -40 Q -4 -37 0 -41 Q 4 -37 9 -40 L 0 -57 Z"
        fill={snow}
        opacity="0.92"
      />
      <path
        d="M -14 -22 Q -7 -19 0 -23 Q 7 -19 14 -22 L 9 -29 Q 0 -26 -9 -29 Z"
        fill={snow}
        opacity="0.78"
      />
    </g>
  );
}

function renderReindeer(
  spec: ReindeerSpec,
  pose: SantaPose,
  nearCoatId: string,
  farCoatId: string,
  rudolphGlowId: string
) {
  const coatFill = spec.isFar ? `url(#${farCoatId})` : `url(#${nearCoatId})`;
  const farLegFill = spec.isFar ? '#42291b' : '#774e30';
  const antlerNear = spec.isFar ? '#644634' : '#8a6244';
  const antlerFar = spec.isFar ? '#4f3628' : '#6c4b34';
  const earFill = spec.isFar ? '#5d3c28' : '#9c6a43';
  const bellyFill = spec.isFar ? '#c1b5a5' : '#f4ead8';
  const muzzleFill = spec.isFar ? '#957359' : '#d4aa84';
  const outlineOpacity = spec.isFar ? 0.84 : 1;
  const delayStyle = { '--rd-delay': spec.delay } as CSSProperties;

  const frontNearClass =
    pose === 'idle'
      ? 'santa-joint santa-reindeer-leg--front-near-idle'
      : pose === 'win'
        ? 'santa-joint santa-reindeer-leg--front-near-win'
        : pose === 'surprised'
          ? 'santa-joint santa-reindeer-leg--front-near-surprised'
          : 'santa-joint';

  const frontFarClass =
    pose === 'idle'
      ? 'santa-joint santa-reindeer-leg--front-far-idle'
      : pose === 'win'
        ? 'santa-joint santa-reindeer-leg--front-far-win'
        : pose === 'surprised'
          ? 'santa-joint santa-reindeer-leg--front-far-surprised'
          : 'santa-joint';

  const rearNearClass =
    pose === 'idle'
      ? 'santa-joint santa-reindeer-leg--rear-near-idle'
      : pose === 'win'
        ? 'santa-joint santa-reindeer-leg--rear-near-win'
        : pose === 'surprised'
          ? 'santa-joint santa-reindeer-leg--rear-near-surprised'
          : 'santa-joint';

  const rearFarClass =
    pose === 'idle'
      ? 'santa-joint santa-reindeer-leg--rear-far-idle'
      : pose === 'win'
        ? 'santa-joint santa-reindeer-leg--rear-far-win'
        : pose === 'surprised'
          ? 'santa-joint santa-reindeer-leg--rear-far-surprised'
          : 'santa-joint';

  const headClass =
    pose === 'idle'
      ? 'santa-joint santa-reindeer-head--idle'
      : pose === 'oops'
        ? 'santa-joint santa-reindeer-head--oops'
        : pose === 'surprised'
          ? 'santa-joint santa-reindeer-head--surprised'
          : 'santa-joint santa-reindeer-head--win';

  const earClass =
    pose === 'idle'
      ? 'santa-joint santa-reindeer-ear--idle'
      : pose === 'oops'
        ? 'santa-joint santa-reindeer-ear--oops'
        : pose === 'surprised'
          ? 'santa-joint santa-reindeer-ear--surprised'
          : 'santa-joint santa-reindeer-ear--win';

  const tailClass =
    pose === 'idle'
      ? 'santa-joint santa-reindeer-tail--idle'
      : pose === 'win'
        ? 'santa-joint santa-reindeer-tail--win'
        : 'santa-joint';

  return (
    <g
      key={spec.index}
      transform={`translate(${spec.x}, ${spec.y}) scale(${spec.scale})`}
      strokeOpacity={outlineOpacity}
      data-testid={`santa-reindeer-${spec.index}`}
      data-reindeer-role={spec.role}
      data-reindeer-index={String(spec.index)}
    >
      <g transform="translate(-24, 6)">
        <g
          className={rearFarClass}
          style={delayStyle}
          data-testid={`reindeer-${spec.index}-leg-far-rear`}
        >
          <path
            d="M -4 -3 C -8 6 -12 12 -10 17 L -17 27 L -10 30 L -2 18 C 2 11 5 5 5 -2 Z"
            fill={farLegFill}
            stroke={INK}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M -18 26 L -9 29 L -11 35 C -15 35 -19 33 -20 30 Z"
            fill="#3a2c24"
            stroke={INK}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
        </g>
      </g>

      <g transform="translate(17, 6)">
        <g
          className={frontFarClass}
          style={delayStyle}
          data-testid={`reindeer-${spec.index}-leg-far-front`}
        >
          <path
            d="M -4 -2 C 0 8 6 14 13 24 L 20 21 C 12 10 8 4 5 -3 Z"
            fill={farLegFill}
            stroke={INK}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M 13 23 L 21 20 L 24 25 C 22 28 18 29 14 28 Z"
            fill="#3a2c24"
            stroke={INK}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
        </g>
      </g>

      <g transform="translate(-33, -5)">
        <g className={tailClass} style={delayStyle}>
          <path
            d="M 2 -1 C -5 -9 -12 -9 -11 -2 C -9 4 -2 6 3 3 Z"
            fill={earFill}
            stroke={INK}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M -9 -2 C -8 2 -3 4 1 2 C -2 0 -6 -1 -9 -2 Z"
            fill={bellyFill}
          />
        </g>
      </g>

      <g className="santa-reindeer-body">
        <path
          d="M -34 -2 C -34 -14 -14 -16 6 -14 C 19 -13 30 -11 33 -1 C 36 9 28 16 14 16 C -4 16 -24 15 -31 8 C -34 5 -34 2 -34 -2 Z"
          fill={coatFill}
          stroke={INK}
          strokeWidth="2.05"
          strokeLinejoin="round"
        />
        <path
          d="M -21 10 C -6 15 12 15 24 10 C 18 15 6 17 -8 16 C -15 15 -19 13 -21 10 Z"
          fill={bellyFill}
          opacity="0.92"
        />
        <path
          d="M -22 -11 C -6 -13 12 -12 24 -9"
          fill="none"
          stroke="#f8ebc9"
          strokeWidth="2"
          strokeLinecap="round"
          opacity={spec.isFar ? '0.16' : '0.4'}
        />
        <path
          d="M -4 -14 C -6 -3 -5 7 -1 16 L 9 16 C 6 7 6 -3 7 -13 Z"
          fill={spec.isFar ? '#752723' : '#c43d34'}
          stroke={INK}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M 1 -13 L 2 15"
          fill="none"
          stroke={spec.isFar ? '#c49d4b' : '#f0c65c'}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle
          cx="3"
          cy="3"
          r="3.2"
          fill={spec.isFar ? '#caa24e' : '#f2c85b'}
          stroke={INK}
          strokeWidth="1.15"
        />
      </g>

      <g transform="translate(-12, 9)">
        <g
          className={rearNearClass}
          style={delayStyle}
          data-testid={`reindeer-${spec.index}-leg-near-rear`}
        >
          <path
            d="M -5 -3 C -9 7 -13 14 -10 20 L -18 31 L -10 34 L -1 21 C 3 14 6 6 6 -2 Z"
            fill={coatFill}
            stroke={INK}
            strokeWidth="1.95"
            strokeLinejoin="round"
          />
          <path
            d="M -19 30 L -9 33 L -11 39 C -16 39 -20 37 -21 34 Z"
            fill="#3a2c24"
            stroke={INK}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
        </g>
      </g>

      <g transform="translate(26, 8)">
        <g
          className={frontNearClass}
          style={delayStyle}
          data-testid={`reindeer-${spec.index}-leg-near-front`}
        >
          <path
            d="M -5 -2 C 0 8 7 15 16 26 L 23 23 C 14 11 9 4 5 -3 Z"
            fill={coatFill}
            stroke={INK}
            strokeWidth="1.95"
            strokeLinejoin="round"
          />
          <path
            d="M 16 25 L 24 22 L 27 27 C 25 30 20 31 17 30 Z"
            fill="#3a2c24"
            stroke={INK}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
        </g>
      </g>

      <g transform="translate(23, -6)">
        <g className={headClass} style={delayStyle}>
          <path
            d="M -7 2 C -2 -9 3 -19 7 -26 L 19 -20 C 16 -10 14 0 9 10 Z"
            fill={coatFill}
            stroke={INK}
            strokeWidth="1.95"
            strokeLinejoin="round"
          />
          <path
            d="M 7 -10 C 14 -7 16 1 11 9 C 7 12 2 10 1 6 C 4 1 6 -4 7 -10 Z"
            fill={bellyFill}
            stroke={INK}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />

          <path
            d="M -5 -2 C 2 3 10 3 15 -2"
            fill="none"
            stroke={INK}
            strokeWidth="5.4"
            strokeLinecap="round"
          />
          <path
            d="M -5 -2 C 2 3 10 3 15 -2"
            fill="none"
            stroke={spec.isFar ? '#752723' : '#c63d34'}
            strokeWidth="3.0"
            strokeLinecap="round"
          />
          {!spec.isFar && (
            <g>
              <circle cx="-0.5" cy="2.2" r="3.1" fill="#f5ce63" stroke={INK} strokeWidth="0.95" />
              <circle cx="6.5" cy="2.8" r="3.2" fill="#f5ce63" stroke={INK} strokeWidth="0.95" />
              <circle cx="13.5" cy="0.8" r="3.0" fill="#f5ce63" stroke={INK} strokeWidth="0.95" />
            </g>
          )}
          {spec.isFar && (
            <circle cx="6" cy="2.4" r="2.6" fill="#cfa64c" stroke={INK} strokeWidth="0.95" />
          )}

          <g strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M 8 -28 C 3 -36 0 -43 -4 -48 M 2 -38 C -3 -39 -6 -42 -8 -45 M 0 -43 C 4 -46 5 -48 6 -51"
              fill="none"
              stroke={INK}
              strokeWidth="4.6"
            />
            <path
              d="M 8 -28 C 3 -36 0 -43 -4 -48 M 2 -38 C -3 -39 -6 -42 -8 -45 M 0 -43 C 4 -46 5 -48 6 -51"
              fill="none"
              stroke={antlerFar}
              strokeWidth="2.3"
            />
            <path
              d="M 13 -28 C 16 -37 20 -44 25 -50 M 17 -38 C 22 -40 26 -43 29 -46 M 20 -44 C 18 -47 18 -50 20 -52"
              fill="none"
              stroke={INK}
              strokeWidth="4.6"
            />
            <path
              d="M 13 -28 C 16 -37 20 -44 25 -50 M 17 -38 C 22 -40 26 -43 29 -46 M 20 -44 C 18 -47 18 -50 20 -52"
              fill="none"
              stroke={antlerNear}
              strokeWidth="2.3"
            />
          </g>

          <g transform="translate(6, -26)">
            <g className={earClass} style={delayStyle}>
              <path
                d="M 0 0 C -7 -6 -13 -6 -14 -1 C -13 4 -5 5 1 3 Z"
                fill={earFill}
                stroke={INK}
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
              <path
                d="M -2 0 C -6 -3 -10 -3 -11 -1 C -10 1 -6 2 -2 1 Z"
                fill="#d8b28e"
              />
            </g>
          </g>

          <path
            d="M 4 -22 C 4 -31 14 -33 22 -27 C 27 -24 34 -22 34 -16 C 34 -11 26 -8 18 -8 C 10 -8 4 -14 4 -22 Z"
            fill={coatFill}
            stroke={INK}
            strokeWidth="1.95"
            strokeLinejoin="round"
          />
          <path
            d="M 19 -21 C 26 -21 33 -20 33 -15.5 C 33 -11.5 26 -9 18.5 -9.5 C 16 -12.5 16.5 -18.5 19 -21 Z"
            fill={muzzleFill}
          />

          {pose === 'surprised' ? (
            <g data-testid={spec.isRudolph ? 'reindeer-face-surprised' : undefined}>
              <ellipse
                cx="16"
                cy="-22"
                rx="3.7"
                ry="4.4"
                fill="#ffffff"
                stroke={INK}
                strokeWidth="1.4"
              />
              <circle cx="15" cy="-22" r="1.45" fill={INK} />
              <ellipse
                cx="26"
                cy="-12.5"
                rx="2.4"
                ry="2.8"
                fill="#6c2320"
                stroke={INK}
                strokeWidth="1.2"
              />
            </g>
          ) : pose === 'win' ? (
            <g data-testid={spec.isRudolph ? 'reindeer-face-win' : undefined}>
              <path
                d="M 13 -21.5 Q 16 -25.5 19 -21.5"
                fill="none"
                stroke={INK}
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              <path
                d="M 22 -13 Q 26 -10 29.5 -13.5"
                fill="none"
                stroke={INK}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </g>
          ) : pose === 'oops' ? (
            <g data-testid={spec.isRudolph ? 'reindeer-face-oops' : undefined}>
              <ellipse
                cx="16"
                cy="-22"
                rx="3.2"
                ry="3.7"
                fill="#ffffff"
                stroke={INK}
                strokeWidth="1.35"
              />
              <circle cx="15.3" cy="-22" r="1.45" fill={INK} />
              <path
                d="M 23 -12.5 Q 25.5 -14 28 -12.5"
                fill="none"
                stroke={INK}
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </g>
          ) : (
            <g data-testid={spec.isRudolph ? 'reindeer-face-idle' : undefined}>
              <ellipse cx="16" cy="-22" rx="2.3" ry="2.7" fill={INK} />
              <circle cx="16.8" cy="-22.9" r="0.85" fill="#ffffff" />
              <path
                d="M 22.5 -13 Q 26 -11 29 -13.2"
                fill="none"
                stroke={INK}
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </g>
          )}

          <path
            d="M 21 -21 L 20 -10 M 9 -28 L 21 -15"
            fill="none"
            stroke="#4a3324"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <circle cx="21" cy="-14.5" r="2.2" fill="#ecc45e" stroke={INK} strokeWidth="1.05" />

          {spec.isRudolph ? (
            <g>
              <g transform="translate(33.5, -18.5)">
                <circle
                  className="santa-joint santa-rudolph-glow"
                  cx="0"
                  cy="0"
                  r="17"
                  fill={`url(#${rudolphGlowId})`}
                />
              </g>
              <circle
                cx="33.5"
                cy="-18.5"
                r="4.6"
                fill="#e24339"
                stroke={INK}
                strokeWidth="1.45"
              />
              <circle cx="32.2" cy="-20.2" r="1.45" fill="#fff0e8" opacity="0.95" />
            </g>
          ) : (
            <g>
              <ellipse
                cx="33"
                cy="-18.5"
                rx="3.4"
                ry="2.8"
                fill="#3d2920"
                stroke={INK}
                strokeWidth="1.35"
              />
              <circle cx="32.2" cy="-19.5" r="0.9" fill="#a88b79" opacity="0.7" />
            </g>
          )}
        </g>
      </g>
    </g>
  );
}

export function SantaStage({ stage }: SantaStageProps) {
  const uid = useId().replace(/:/g, '');
  const skyGradId = `santaSkyGrad-${uid}`;
  const moonGlowId = `santaMoonGlow-${uid}`;
  const snowGroundId = `santaSnowGround-${uid}`;
  const coatGradId = `santaCoatGrad-${uid}`;
  const sleighRedId = `santaSleighRed-${uid}`;
  const sleighGoldId = `santaSleighGold-${uid}`;
  const sackGradId = `santaSackGrad-${uid}`;
  const reindeerNearId = `santaReindeerNear-${uid}`;
  const reindeerFarId = `santaReindeerFar-${uid}`;
  const rudolphGlowId = `santaRudolphGlow-${uid}`;
  const lanternGlowId = `santaLanternGlow-${uid}`;
  const stardustGradId = `santaStardustGrad-${uid}`;

  const schedule = useMemo(() => buildGiftDropSchedule(stage.maxWrong), [stage.maxWrong]);
  const totalGifts = useMemo(
    () => schedule.reduce((sum, count) => sum + count, 0),
    [schedule]
  );
  const giftsDropped = useMemo(
    () => computeDroppedCount(schedule, totalGifts, stage.wrongCount, stage.outcome),
    [schedule, totalGifts, stage.wrongCount, stage.outcome]
  );
  const giftsRemaining = Math.max(0, totalGifts - giftsDropped);

  const [muted, setMuted] = useState(false);
  const [pose, setPose] = useState<SantaPose>(() =>
    computeSettledPose(stage.outcome, giftsRemaining)
  );
  const [settledSurprised, setSettledSurprised] = useState(
    () => stage.outcome === 'lose' || giftsRemaining === 0
  );
  const [flyingIndices, setFlyingIndices] = useState<readonly number[]>([]);

  const flyingBoxRefs = useRef<Map<number, SVGGElement>>(new Map());
  const flyingShadowRefs = useRef<Map<number, SVGEllipseElement>>(new Map());
  const flyingPuffRefs = useRef<Map<number, SVGGElement>>(new Map());
  const activeSpecsRef = useRef<readonly ActiveDropSpec[]>([]);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const prevEventSeqRef = useRef(stage.eventSeq);
  const prevDroppedRef = useRef(giftsDropped);
  const prevOutcomeRef = useRef(stage.outcome);
  const prevMaxWrongRef = useRef(stage.maxWrong);

  const rafIdRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);
  const unmountedRef = useRef(false);

  const cancelAllRuntime = useCallback(() => {
    if (rafIdRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    for (const timerId of timersRef.current) {
      window.clearTimeout(timerId);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((entry) => entry !== id);
      if (!unmountedRef.current) {
        fn();
      }
    }, ms);
    timersRef.current.push(id);
  }, []);

  const applyDropFramesToDom = useCallback((elapsed: number) => {
    for (const spec of activeSpecsRef.current) {
      const boxEl = flyingBoxRefs.current.get(spec.index);
      const shadowEl = flyingShadowRefs.current.get(spec.index);
      const puffEl = flyingPuffRefs.current.get(spec.index);
      const palette = getGiftPalette(spec.index);
      const localElapsed = elapsed - spec.delayMs;

      if (localElapsed < 0) {
        if (boxEl) {
          boxEl.setAttribute(
            'transform',
            `translate(${spec.startX.toFixed(2)}, ${spec.startY.toFixed(2)}) rotate(${spec.startRot.toFixed(1)}) scale(0.72, 0.72)`
          );
        }
        if (shadowEl) {
          shadowEl.setAttribute('opacity', '0');
        }
        if (puffEl) {
          puffEl.setAttribute('opacity', '0');
        }
        continue;
      }

      if (localElapsed <= DROP_FLIGHT_MS) {
        const u = localElapsed / DROP_FLIGHT_MS;
        const oneMinusU = 1 - u;
        const x =
          oneMinusU * oneMinusU * spec.startX +
          2 * oneMinusU * u * spec.ctrlX +
          u * u * spec.endX;
        const apexY = spec.startY - spec.arcLift;
        const apexU = 0.28;
        let y: number;
        if (u < apexU) {
          const riseU = u / apexU;
          const easeOutRise = 1 - (1 - riseU) * (1 - riseU);
          y = spec.startY - spec.arcLift * easeOutRise;
        } else {
          const fallU = (u - apexU) / (1 - apexU);
          y = apexY + (spec.endY - apexY) * fallU * fallU;
        }
        const rot = spec.startRot + spec.spinDeg * u;
        const scale = 0.76 + 0.24 * Math.min(1, u * 1.35);
        const approach = u > 0.58 ? (u - 0.58) / 0.42 : 0;
        const shadowScale = 0.4 + 0.6 * approach;
        if (boxEl) {
          boxEl.setAttribute(
            'transform',
            `translate(${x.toFixed(2)}, ${y.toFixed(2)}) rotate(${rot.toFixed(1)}) scale(${scale.toFixed(3)}, ${scale.toFixed(3)})`
          );
        }
        if (shadowEl) {
          shadowEl.setAttribute('cx', x.toFixed(2));
          shadowEl.setAttribute('cy', (spec.endY + 11).toFixed(2));
          shadowEl.setAttribute('rx', (palette.w * 0.56 * shadowScale).toFixed(2));
          shadowEl.setAttribute('ry', (4.4 * shadowScale).toFixed(2));
          shadowEl.setAttribute('opacity', (approach * approach * 0.44).toFixed(3));
        }
        if (puffEl) {
          puffEl.setAttribute('opacity', '0');
        }
        continue;
      }

      const bounceElapsed = localElapsed - DROP_FLIGHT_MS;
      if (bounceElapsed < DROP_BOUNCE_MS) {
        const b = bounceElapsed / DROP_BOUNCE_MS;
        const bounceH = 13 * Math.sin(b * Math.PI) * (1 - b * 0.42);
        const impactSquash = b < 0.26 ? 1 - b / 0.26 : 0;
        const sx = 1 + 0.14 * impactSquash;
        const sy = 1 - 0.14 * impactSquash;
        const rot = spec.endRot + (1 - b) * 14 * (spec.index % 2 === 0 ? -1 : 1);
        const shadowScale = 1 - (bounceH / 13) * 0.15;
        if (boxEl) {
          boxEl.setAttribute(
            'transform',
            `translate(${spec.endX.toFixed(2)}, ${(spec.endY - bounceH).toFixed(2)}) rotate(${rot.toFixed(1)}) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`
          );
        }
        if (shadowEl) {
          shadowEl.setAttribute('cx', spec.endX.toFixed(2));
          shadowEl.setAttribute('cy', (spec.endY + 11).toFixed(2));
          shadowEl.setAttribute('rx', (palette.w * 0.56 * shadowScale).toFixed(2));
          shadowEl.setAttribute('ry', (4.4 * shadowScale).toFixed(2));
          shadowEl.setAttribute('opacity', '0.44');
        }
        if (puffEl) {
          const puffOpacity = Math.max(0, 0.85 * (1 - b));
          const puffScale = 0.6 + b * 0.9;
          puffEl.setAttribute('opacity', puffOpacity.toFixed(3));
          puffEl.setAttribute(
            'transform',
            `translate(${spec.endX.toFixed(2)}, ${(spec.endY + 9).toFixed(2)}) scale(${puffScale.toFixed(3)})`
          );
        }
      } else {
        if (boxEl) {
          boxEl.setAttribute(
            'transform',
            `translate(${spec.endX.toFixed(2)}, ${spec.endY.toFixed(2)}) rotate(${spec.endRot.toFixed(1)}) scale(1, 1)`
          );
        }
        if (shadowEl) {
          shadowEl.setAttribute('opacity', '0.44');
        }
        if (puffEl) {
          puffEl.setAttribute('opacity', '0');
        }
      }
    }
  }, []);

  const startDropAnimation = useCallback(
    (droppedIndices: readonly number[], currentTotal: number) => {
      if (droppedIndices.length === 0 || prefersReducedMotion()) {
        activeSpecsRef.current = [];
        setFlyingIndices([]);
        return;
      }

      const specs: ActiveDropSpec[] = droppedIndices.map((giftIndex, batchIndex) => {
        const sackSlot = getSackSlot(giftIndex, currentTotal);
        const groundSlot = getGroundSlot(giftIndex);
        const startX = SLEIGH_DROP_ORIGIN_X + sackSlot.x * 0.35;
        const clampedEndX = Math.min(groundSlot.x, startX + 10);
        const ctrlX = Math.min(startX, clampedEndX) - (26 + batchIndex * 14);
        return {
          index: giftIndex,
          delayMs: batchIndex * DROP_STAGGER_MS,
          startX,
          startY: SLEIGH_DROP_ORIGIN_Y + (sackSlot.y + 42) * 0.35,
          startRot: sackSlot.rot,
          ctrlX,
          endX: clampedEndX,
          endY: groundSlot.y,
          endRot: groundSlot.rot,
          arcLift: 42 + (giftIndex % 2) * 6 + batchIndex * 8,
          spinDeg: (batchIndex % 2 === 0 ? -1 : 1) * (290 + (giftIndex % 3) * 60)
        };
      });

      activeSpecsRef.current = specs;
      setFlyingIndices(specs.map((spec) => spec.index));

      const startTime = Date.now();
      const totalDuration =
        DROP_FLIGHT_MS + DROP_BOUNCE_MS + (specs.length - 1) * DROP_STAGGER_MS;

      const step = () => {
        if (unmountedRef.current) {
          return;
        }
        const elapsed = Date.now() - startTime;
        if (elapsed >= totalDuration) {
          rafIdRef.current = null;
          activeSpecsRef.current = [];
          setFlyingIndices([]);
          return;
        }
        applyDropFramesToDom(elapsed);
        rafIdRef.current = window.requestAnimationFrame(step);
      };

      rafIdRef.current = window.requestAnimationFrame(step);
    },
    [applyDropFramesToDom]
  );

  useLayoutEffect(() => {
    const seqChanged = stage.eventSeq !== prevEventSeqRef.current;
    const droppedChanged = giftsDropped !== prevDroppedRef.current;
    const outcomeChanged = stage.outcome !== prevOutcomeRef.current;
    const maxWrongChanged = stage.maxWrong !== prevMaxWrongRef.current;

    if (!seqChanged && !droppedChanged && !outcomeChanged && !maxWrongChanged) {
      return;
    }

    const previousDropped = prevDroppedRef.current;
    prevEventSeqRef.current = stage.eventSeq;
    prevDroppedRef.current = giftsDropped;
    prevOutcomeRef.current = stage.outcome;
    prevMaxWrongRef.current = stage.maxWrong;

    const isReset =
      stage.lastEvent === 'reset' ||
      (stage.wrongCount === 0 && stage.outcome === 'playing');

    if (isReset) {
      cancelAllRuntime();
      activeSpecsRef.current = [];
      setFlyingIndices([]);
      setSettledSurprised(false);
      setPose('idle');
      return;
    }

    if (stage.outcome === 'win') {
      cancelAllRuntime();
      activeSpecsRef.current = [];
      setFlyingIndices([]);
      setSettledSurprised(false);
      setPose('win');
      if (!mutedRef.current) {
        playSantaWinCue();
      }
      return;
    }

    const reduced = prefersReducedMotion();
    const newlyDropped: number[] = [];
    if (giftsDropped > previousDropped) {
      for (let i = previousDropped; i < giftsDropped; i += 1) {
        newlyDropped.push(i);
      }
    }

    if (stage.outcome === 'lose' || giftsRemaining === 0) {
      cancelAllRuntime();
      setSettledSurprised(reduced);
      setPose('surprised');
      if (!reduced && newlyDropped.length > 0) {
        startDropAnimation(newlyDropped, totalGifts);
      } else {
        activeSpecsRef.current = [];
        setFlyingIndices([]);
      }
      if (!mutedRef.current) {
        playGiftDropCue(newlyDropped.length || 1);
        playSantaSurpriseCue();
      }
      return;
    }

    if (newlyDropped.length > 0 && stage.outcome === 'playing') {
      cancelAllRuntime();
      setSettledSurprised(false);
      if (reduced) {
        activeSpecsRef.current = [];
        setFlyingIndices([]);
        setPose('idle');
      } else {
        setPose('oops');
        scheduleTimer(() => {
          setPose((current) => (current === 'oops' ? 'idle' : current));
        }, OOPS_POSE_MS);
        startDropAnimation(newlyDropped, totalGifts);
      }
      if (!mutedRef.current) {
        playGiftDropCue(newlyDropped.length);
      }
      return;
    }

    if (stage.lastEvent === 'correct' && stage.outcome === 'playing') {
      setSettledSurprised(false);
    }
  }, [
    stage.eventSeq,
    stage.lastEvent,
    stage.outcome,
    stage.wrongCount,
    stage.maxWrong,
    giftsDropped,
    giftsRemaining,
    totalGifts,
    cancelAllRuntime,
    scheduleTimer,
    startDropAnimation
  ]);

  useLayoutEffect(() => {
    if (flyingIndices.length > 0) {
      applyDropFramesToDom(0);
    }
  }, [flyingIndices, applyDropFramesToDom]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      cancelAllRuntime();
    };
  }, [cancelAllRuntime]);

  const flyingSet = useMemo(() => new Set(flyingIndices), [flyingIndices]);
  const isPendingDrop =
    giftsDropped > prevDroppedRef.current &&
    stage.outcome !== 'win' &&
    stage.lastEvent !== 'reset' &&
    !prefersReducedMotion();

  const restingDroppedIndices = useMemo(() => {
    const list: number[] = [];
    const restingLimit = isPendingDrop ? prevDroppedRef.current : giftsDropped;
    for (let i = 0; i < restingLimit; i += 1) {
      if (!flyingSet.has(i)) {
        list.push(i);
      }
    }
    list.sort((a, b) => getGroundSlot(a).y - getGroundSlot(b).y);
    return list;
  }, [giftsDropped, flyingSet, isPendingDrop]);

  const sackGiftIndices = useMemo(() => {
    const list: number[] = [];
    for (let i = giftsDropped; i < totalGifts; i += 1) {
      list.push(i);
    }
    list.sort(
      (a, b) => getSackSlot(a, totalGifts).y - getSackSlot(b, totalGifts).y
    );
    return list;
  }, [giftsDropped, totalGifts]);

  const isEmptySack = giftsRemaining === 0;
  const fillRatio = totalGifts > 0 ? giftsRemaining / totalGifts : 0;
  const sackScale = 0.78 + 0.22 * fillRatio;

  const formationClass =
    pose === 'surprised'
      ? settledSurprised
        ? 'santa-joint santa-formation--surprised-settled'
        : 'santa-joint santa-formation--surprised'
      : pose === 'oops'
        ? 'santa-joint santa-formation--oops'
        : pose === 'win'
          ? 'santa-joint santa-formation--win'
          : 'santa-joint';

  const glideClass =
    pose === 'surprised'
      ? settledSurprised
        ? 'santa-joint'
        : 'santa-joint santa-glide--surprised'
      : pose === 'win'
        ? 'santa-joint santa-glide--win'
        : 'santa-joint santa-glide--idle';

  const harnessRippleClass =
    pose === 'oops' ? 'santa-joint santa-harness-ripple--oops' : 'santa-joint';

  const riderClass =
    pose === 'surprised'
      ? settledSurprised
        ? 'santa-joint santa-rider--surprised-settled'
        : 'santa-joint santa-rider--surprised'
      : pose === 'oops'
        ? 'santa-joint santa-rider--oops'
        : pose === 'win'
          ? 'santa-joint santa-rider--win'
          : 'santa-joint santa-rider--idle';

  const headClass =
    pose === 'oops'
      ? 'santa-joint santa-head--oops'
      : pose === 'surprised'
        ? 'santa-joint santa-head--surprised'
        : 'santa-joint';

  const hatClass =
    pose === 'surprised'
      ? settledSurprised
        ? 'santa-joint santa-hat--surprised-settled'
        : 'santa-joint santa-hat--surprised'
      : pose === 'win'
        ? 'santa-joint santa-hat--win'
        : 'santa-joint santa-hat--idle';

  const sackClass =
    pose === 'oops'
      ? 'santa-joint santa-sack--oops'
      : pose === 'idle'
        ? 'santa-joint santa-sack--idle'
        : 'santa-joint';

  const stardustClass =
    pose === 'surprised'
      ? 'santa-stardust-trail--surprised'
      : pose === 'win'
        ? 'santa-stardust-trail--win'
        : 'santa-stardust-trail--idle';

  const reinsState =
    pose === 'surprised' ? 'loose' : pose === 'oops' ? 'tugged' : 'held';

  const rearFarSpec = REINDEER_SPECS[0];
  const rearNearSpec = REINDEER_SPECS[1];
  const leadFarSpec = REINDEER_SPECS[2];
  const leadNearSpec = REINDEER_SPECS[3];

  return (
    <section
      className="newton-stage santa-stage"
      aria-label="Flying Santa sleigh pulled by four reindeer across a moonlit winter sky"
      data-testid="santa-stage"
      data-outcome={stage.outcome}
      data-wrong-count={String(stage.wrongCount)}
      data-max-wrong={String(stage.maxWrong)}
      data-damage-ratio={stage.damageRatio.toFixed(4)}
      data-last-event={stage.lastEvent}
      data-event-seq={String(stage.eventSeq)}
      data-santa-pose={pose}
      data-gifts-total={String(totalGifts)}
      data-gifts-remaining={String(giftsRemaining)}
      data-gifts-dropped={String(giftsDropped)}
    >
      <button
        type="button"
        className="stage-mute-btn"
        data-testid="stage-mute-toggle"
        aria-label={muted ? 'Unmute stage sound effects' : 'Mute stage sound effects'}
        aria-pressed={muted}
        title={muted ? 'Unmute sound effects' : 'Mute sound effects'}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.currentTarget.blur();
          setMuted((prev) => !prev);
        }}
      >
        {muted ? (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M11 5L6 9H2V15H6L11 19V5Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M22 9L16 15M16 9L22 15"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M11 5L6 9H2V15H6L11 19V5Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M15.54 8.46A5 5 0 0 1 15.54 15.54M19.07 4.93A10 10 0 0 1 19.07 19.07"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        )}
      </button>

      <svg
        className="newton-svg santa-svg"
        viewBox="0 0 440 600"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Santa riding his crimson sleigh pulled by four reindeer across the moonlit winter sky"
      >
        <defs>
          <linearGradient
            id={skyGradId}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="-220"
            x2="0"
            y2="465"
          >
            <stop offset="0%" stopColor="#1f314a" />
            <stop offset="36%" stopColor="#324c6d" />
            <stop offset="68%" stopColor="#567393" />
            <stop offset="88%" stopColor="#a0b4bf" />
            <stop offset="100%" stopColor="#e6decb" />
          </linearGradient>

          <radialGradient id={moonGlowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff7dc" stopOpacity="0.92" />
            <stop offset="44%" stopColor="#f8ecc8" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#f8ecc8" stopOpacity="0" />
          </radialGradient>

          <linearGradient
            id={snowGroundId}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="450"
            x2="0"
            y2="820"
          >
            <stop offset="0%" stopColor="#f5f1e4" />
            <stop offset="48%" stopColor="#e8e3d6" />
            <stop offset="100%" stopColor="#d2d6ce" />
          </linearGradient>

          <linearGradient id={sleighRedId} x1="0" y1="0" x2="0.2" y2="1">
            <stop offset="0%" stopColor="#d2493f" />
            <stop offset="56%" stopColor="#b5332b" />
            <stop offset="100%" stopColor="#89211b" />
          </linearGradient>

          <linearGradient id={sleighGoldId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f7dd89" />
            <stop offset="52%" stopColor="#e3ad43" />
            <stop offset="100%" stopColor="#b78024" />
          </linearGradient>

          <linearGradient id={coatGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#cf493f" />
            <stop offset="58%" stopColor="#b3362d" />
            <stop offset="100%" stopColor="#8f2721" />
          </linearGradient>

          <linearGradient id={sackGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d6a771" />
            <stop offset="56%" stopColor="#b68550" />
            <stop offset="100%" stopColor="#8b5e33" />
          </linearGradient>

          <linearGradient id={reindeerNearId} x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0%" stopColor="#be895d" />
            <stop offset="55%" stopColor="#9d6a43" />
            <stop offset="100%" stopColor="#7c5030" />
          </linearGradient>

          <linearGradient id={reindeerFarId} x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0%" stopColor="#6c4732" />
            <stop offset="58%" stopColor="#543625" />
            <stop offset="100%" stopColor="#3f271b" />
          </linearGradient>

          <radialGradient id={rudolphGlowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ff7b6b" stopOpacity="0.95" />
            <stop offset="46%" stopColor="#eb4b3d" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#eb4b3d" stopOpacity="0" />
          </radialGradient>

          <radialGradient id={lanternGlowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff4be" stopOpacity="0.88" />
            <stop offset="52%" stopColor="#f6cc64" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#f6cc64" stopOpacity="0" />
          </radialGradient>

          <linearGradient id={stardustGradId} x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#f7dd84" stopOpacity="0" />
            <stop offset="38%" stopColor="#fae08c" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#fff7cf" stopOpacity="0.96" />
          </linearGradient>
        </defs>

        <g className="santa-scene">
          <rect x="-1400" y="-360" width="3240" height="860" fill={`url(#${skyGradId})`} />

          <circle cx="342" cy="70" r="92" fill={`url(#${moonGlowId})`} />
          <circle
            cx="342"
            cy="70"
            r="22"
            fill="#fdf6dc"
            stroke={INK}
            strokeWidth="1.2"
            strokeOpacity="0.28"
          />
          <circle cx="334" cy="64" r="3.9" fill="#e7dcbb" opacity="0.54" />
          <circle cx="350" cy="76" r="2.8" fill="#e7dcbb" opacity="0.46" />
          <circle cx="344" cy="59" r="2.0" fill="#e7dcbb" opacity="0.4" />

          <g fill="#fdf7df">
            {STARS.map((star, idx) =>
              star.sparkle ? (
                <path
                  key={idx}
                  className={star.alt ? 'santa-star-twinkle--alt' : 'santa-star-twinkle'}
                  d={`M ${star.x} ${star.y - star.r * 1.9} Q ${star.x} ${star.y} ${star.x + star.r * 1.9} ${star.y} Q ${star.x} ${star.y} ${star.x} ${star.y + star.r * 1.9} Q ${star.x} ${star.y} ${star.x - star.r * 1.9} ${star.y} Q ${star.x} ${star.y} ${star.x} ${star.y - star.r * 1.9} Z`}
                />
              ) : (
                <circle
                  key={idx}
                  className={star.alt ? 'santa-star-twinkle--alt' : 'santa-star-twinkle'}
                  cx={star.x}
                  cy={star.y}
                  r={star.r}
                />
              )
            )}
          </g>

          <g className="santa-clouds" pointerEvents="none">
            <g className="santa-cloud--far" opacity="0.18" fill="#dce6f2">
              {CLOUD_TILE_OFFSETS.map((offset) => (
                <g key={offset} transform={`translate(${offset}, 0)`}>
                  <path d="M 190 120 Q 226 108 268 114 Q 298 104 338 116 Q 372 115 390 125 Q 354 132 288 130 Q 228 131 190 120 Z" />
                  <path d="M 410 318 Q 454 302 504 308 Q 542 296 588 310 Q 624 308 644 322 Q 596 330 518 326 Q 446 328 410 318 Z" />
                </g>
              ))}
            </g>
            <g className="santa-cloud--near" opacity="0.25" fill="#e9edf2">
              {CLOUD_TILE_OFFSETS.map((offset) => (
                <g key={offset} transform={`translate(${offset}, 0)`}>
                  <path d="M 76 324 Q 120 308 174 316 Q 212 304 258 318 Q 294 318 312 330 Q 262 338 186 334 Q 116 336 76 324 Z" />
                  <path d="M 456 268 Q 492 256 534 262 Q 568 252 602 266 Q 622 268 632 276 Q 592 282 538 279 Q 486 280 456 268 Z" />
                </g>
              ))}
            </g>
            <g
              className="santa-wind-streaks"
              stroke="#eef4fa"
              strokeLinecap="round"
              fill="none"
              opacity="0.34"
            >
              {WIND_TILE_OFFSETS.map((offset) => (
                <g key={offset} transform={`translate(${offset}, 0)`}>
                  <path d="M 40 162 L 106 168" strokeWidth="1.6" />
                  <path d="M 210 218 L 288 226" strokeWidth="1.4" />
                  <path d="M 340 144 L 402 150" strokeWidth="1.5" />
                  <path d="M 118 286 L 194 294" strokeWidth="1.3" />
                </g>
              ))}
            </g>
          </g>

          <path
            d="M -1400 412 L -1160 344 L -940 398 L -710 332 L -460 396 L -210 340 L 48 394 L 220 348 L 430 396 L 680 336 L 940 392 L 1220 338 L 1520 398 L 1840 354 L 1840 520 L -1400 520 Z"
            fill="#7b93a8"
          />
          <path
            d="M -1160 344 L -1115 358 L -1148 364 L -1160 354 L -1188 362 Z M -710 332 L -664 347 L -696 353 L -712 344 L -742 352 Z M -210 340 L -166 354 L -198 360 L -212 351 L -242 358 Z M 220 348 L 260 362 L 230 366 L 218 357 L 190 364 Z M 680 336 L 724 350 L 692 356 L 678 347 L 648 354 Z M 1220 338 L 1264 352 L 1232 358 L 1218 349 L 1188 356 Z"
            fill="#d8e1e4"
            opacity="0.74"
          />

          <path
            d="M -1400 426 Q -1100 388 -780 424 Q -460 462 -180 420 Q 120 384 360 422 Q 660 460 980 416 Q 1340 384 1840 424 L 1840 540 L -1400 540 Z"
            fill="#bdcbc9"
          />

          <path
            d="M -1400 444 Q -1080 414 -760 446 Q -420 478 -110 438 Q 160 410 420 444 Q 740 478 1060 436 Q 1400 408 1840 446 L 1840 560 L -1400 560 Z"
            fill="#d9dfd7"
          />

          <g opacity="0.92">
            {PINE_TREES.map((tree, idx) =>
              renderPineTree(tree.x, tree.y, tree.s, tree.tone, tree.snow, idx)
            )}
          </g>

          <path
            d="M -1400 468 Q -1060 448 -720 472 Q -380 494 -60 466 Q 160 448 360 468 Q 680 496 1040 464 Q 1420 444 1840 472 L 1840 1040 L -1400 1040 Z"
            fill={`url(#${snowGroundId})`}
          />

          <path
            d="M -1400 538 Q -980 518 -560 542 Q -220 560 42 522 Q 190 502 350 526 Q 560 558 940 530 Q 1360 508 1840 540 L 1840 594 Q 1360 566 940 584 Q 560 612 340 578 Q 186 558 34 574 Q -220 606 -560 588 Q -980 566 -1400 584 Z"
            fill="#e4ddca"
            opacity="0.6"
          />

          <g
            transform={`translate(${FORMATION_ORIGIN_X}, ${FORMATION_ORIGIN_Y}) scale(${FORMATION_SCALE})`}
          >
            <g className={formationClass} data-testid="santa-flying-formation">
              <g
                className={glideClass}
                style={{ '--glide-delay': '-0.39s' } as CSSProperties}
              >
                <g className={harnessRippleClass} fill="none" strokeLinecap="round">
                  <path
                    d="M -64 28 Q -10 10 45 -14 Q 100 -28 157 -40"
                    stroke="#483123"
                    strokeWidth="2"
                  />
                  {pose === 'surprised' ? (
                    <path
                      d="M -58 20 Q 2 22 63 -25 Q 118 -18 175 -50"
                      stroke="#553a28"
                      strokeWidth="1.65"
                    />
                  ) : pose === 'oops' ? (
                    <path
                      d="M -70 2 Q -4 -14 63 -25 Q 119 -39 175 -50"
                      stroke="#553a28"
                      strokeWidth="1.65"
                    />
                  ) : (
                    <path
                      d="M -63 6 Q 0 -7 63 -25 Q 119 -38 175 -50"
                      stroke="#553a28"
                      strokeWidth="1.65"
                    />
                  )}
                </g>
              </g>

              <g data-testid="santa-reindeer-team">
                <g
                  className={glideClass}
                  style={{ '--glide-delay': '0s' } as CSSProperties}
                >
                  {renderReindeer(
                    leadFarSpec,
                    pose,
                    reindeerNearId,
                    reindeerFarId,
                    rudolphGlowId
                  )}
                </g>

                <g
                  className={glideClass}
                  style={{ '--glide-delay': '-0.26s' } as CSSProperties}
                >
                  {renderReindeer(
                    rearFarSpec,
                    pose,
                    reindeerNearId,
                    reindeerFarId,
                    rudolphGlowId
                  )}
                </g>

                <g
                  className={glideClass}
                  style={{ '--glide-delay': '-0.13s' } as CSSProperties}
                >
                  <g className={harnessRippleClass} fill="none" strokeLinecap="round">
                    <path
                      d="M 24 12 Q 76 4 130 -6"
                      stroke="#473020"
                      strokeWidth="2.4"
                    />
                  </g>
                </g>

                <g
                  className={glideClass}
                  style={{ '--glide-delay': '0s' } as CSSProperties}
                >
                  {renderReindeer(
                    leadNearSpec,
                    pose,
                    reindeerNearId,
                    reindeerFarId,
                    rudolphGlowId
                  )}
                </g>

                <g
                  className={glideClass}
                  style={{ '--glide-delay': '-0.26s' } as CSSProperties}
                >
                  {renderReindeer(
                    rearNearSpec,
                    pose,
                    reindeerNearId,
                    reindeerFarId,
                    rudolphGlowId
                  )}
                </g>
              </g>

              <g
                className={glideClass}
                style={{ '--glide-delay': '-0.34s' } as CSSProperties}
              >
                <g className={harnessRippleClass} fill="none" strokeLinecap="round">
                  <path
                    d="M -60 30 Q -24 27 12 18"
                    stroke="#473020"
                    strokeWidth="2.5"
                  />
                  <path
                    d="M -60 30 Q -24 27 12 18"
                    stroke="#7b5237"
                    strokeWidth="1.05"
                    strokeDasharray="5 7"
                  />
                </g>
                <g
                  className={harnessRippleClass}
                  data-testid="santa-reins"
                  data-reins-state={reinsState}
                  fill="none"
                  strokeLinecap="round"
                >
                  {pose === 'surprised' ? (
                    <path
                      d="M -56 22 Q -8 40 44 0 Q 105 8 163 -24"
                      stroke="#442d1e"
                      strokeWidth="2.05"
                    />
                  ) : pose === 'oops' ? (
                    <path
                      d="M -82 6 Q -20 1 44 0 Q 104 -14 163 -24"
                      stroke="#442d1e"
                      strokeWidth="2.1"
                    />
                  ) : pose === 'win' ? (
                    <path
                      d="M -63 6 Q -8 6 44 0 Q 104 -10 163 -24"
                      stroke="#442d1e"
                      strokeWidth="2.0"
                    />
                  ) : (
                    <path
                      d="M -76 10 Q -16 12 44 0 Q 104 -10 163 -24"
                      stroke="#442d1e"
                      strokeWidth="2.0"
                    />
                  )}
                </g>
              </g>

              <g transform="translate(-116, 22)">
                <g
                  className={glideClass}
                  style={{ '--glide-delay': '-0.52s' } as CSSProperties}
                  data-testid="santa-sleigh"
                >
                  <g className={stardustClass} pointerEvents="none">
                    <path
                      d="M -96 52 Q -74 49 -52 46 Q -32 43 -10 42 Q -32 49 -54 53 Q -76 57 -96 52 Z"
                      fill={`url(#${stardustGradId})`}
                    />
                    <path
                      d="M -86 43 Q -64 41 -44 39 Q -26 37 -8 37"
                      fill="none"
                      stroke={`url(#${stardustGradId})`}
                      strokeWidth="2.3"
                      strokeLinecap="round"
                    />
                    <g className="santa-stardust-stream">
                      {STARDUST_DOTS.map((dot, idx) => (
                        <g key={idx} transform={`translate(${dot.x}, ${dot.y})`}>
                          <path
                            className="santa-joint santa-stardust-dot"
                            style={{ '--sd-delay': dot.delay } as CSSProperties}
                            d={`M 0 ${-dot.r * 1.9} Q 0.4 -0.4 ${dot.r * 1.9} 0 Q 0.4 0.4 0 ${dot.r * 1.9} Q -0.4 0.4 ${-dot.r * 1.9} 0 Q -0.4 -0.4 0 ${-dot.r * 1.9} Z`}
                            fill="#fff3be"
                          />
                        </g>
                      ))}
                    </g>
                  </g>

                  <g className="santa-sleigh-far-runner">
                    <path
                      d="M -38 26 L -41 44 M 39 22 L 38 40"
                      fill="none"
                      stroke={INK}
                      strokeWidth="4.6"
                      strokeLinecap="round"
                    />
                    <path
                      d="M -38 26 L -41 44 M 39 22 L 38 40"
                      fill="none"
                      stroke="#bd8e34"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M -66 46 L 60 38 C 70 37 77 30 76 22 C 75 17 69 16 66 20 C 65 22 67 24 70 23"
                      fill="none"
                      stroke={INK}
                      strokeWidth="5.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M -66 46 L 60 38 C 70 37 77 30 76 22 C 75 17 69 16 66 20 C 65 22 67 24 70 23"
                      fill="none"
                      stroke="#bd8e34"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>

                  <g className="santa-sleigh-interior">
                    <path
                      d="M -72 -14 C -68 4 -64 20 -52 28 L 48 22 C 56 16 62 4 62 -10 C 50 -2 38 4 18 4 C -6 4 -24 -4 -44 -14 C -54 -19 -66 -20 -72 -14 Z"
                      fill="#6e1d18"
                      stroke={INK}
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M -10 10 L 38 8 L 36 20 L -12 22 Z"
                      fill="#5a3420"
                      stroke={INK}
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />
                  </g>

                  <g transform="translate(-40, 12)">
                    <g
                      className={sackClass}
                      data-testid="santa-sack"
                      data-sack-empty={isEmptySack ? 'true' : 'false'}
                    >
                      {isEmptySack ? (
                        <g data-testid="santa-sack-deflated">
                          <path
                            d="M 22 6 C 14 -6 2 -14 -14 -20 C -22 -23 -30 -24 -32 -16 C -33 -8 -26 4 -14 10 C 0 14 16 12 22 6 Z"
                            fill={`url(#${sackGradId})`}
                            stroke={INK}
                            strokeWidth="1.95"
                            strokeLinejoin="round"
                          />
                        </g>
                      ) : (
                        <g transform={`scale(${sackScale.toFixed(3)})`}>
                          <path
                            d="M -26 -38 C -24 -48 -10 -52 4 -50 C 18 -48 28 -42 26 -32 C 16 -26 -16 -26 -26 -38 Z"
                            fill="#5f3d21"
                            stroke={INK}
                            strokeWidth="1.7"
                          />

                          <g className="santa-sack-gifts">
                            {sackGiftIndices.map((giftIndex) => {
                              const slot = getSackSlot(giftIndex, totalGifts);
                              return (
                                <g
                                  key={giftIndex}
                                  data-testid={`santa-sack-gift-${giftIndex}`}
                                  transform={`translate(${slot.x}, ${slot.y}) rotate(${slot.rot}) scale(${slot.scale})`}
                                >
                                  {renderGiftBox(giftIndex)}
                                </g>
                              );
                            })}
                          </g>

                          <path
                            d="M -28 -36 C -37 -16 -34 6 -16 14 C 2 20 24 16 30 2 C 34 -12 31 -25 25 -35 C 14 -29 -15 -29 -28 -36 Z"
                            fill={`url(#${sackGradId})`}
                            stroke={INK}
                            strokeWidth="2"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M -21 -23 C -25 -9 -22 5 -10 11"
                            fill="none"
                            stroke="#774e29"
                            strokeWidth="1.45"
                            strokeLinecap="round"
                            opacity="0.54"
                          />
                          <path
                            d="M -8 -10 L 6 -12 L 9 2 L -5 4 Z"
                            fill="#c6965f"
                            stroke={INK}
                            strokeWidth="1.25"
                            strokeLinejoin="round"
                            opacity="0.82"
                          />
                          <path
                            d="M -26 -34 C -10 -26 12 -26 25 -33"
                            fill="none"
                            stroke={INK}
                            strokeWidth="4.8"
                            strokeLinecap="round"
                          />
                          <path
                            d="M -26 -34 C -10 -26 12 -26 25 -33"
                            fill="none"
                            stroke="#b83b32"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                          />
                        </g>
                      )}
                    </g>
                  </g>

                  <g transform="translate(18, 8)">
                    <g className={riderClass} data-testid="santa-rider">
                      {pose === 'surprised' ? (
                        <g className="santa-far-arm-surprised">
                          <path
                            d="M 8 -36 C 17 -38 25 -38 29 -44 C 31 -49 32 -54 33 -58 L 24 -60 C 23 -54 22 -49 20 -46 C 16 -45 11 -45 7 -44 Z"
                            fill="#a32f28"
                            stroke={INK}
                            strokeWidth="1.85"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M 21 -44 C 24 -43 26 -41 27 -39"
                            fill="none"
                            stroke="#7e201a"
                            strokeWidth="1.35"
                            strokeLinecap="round"
                          />
                          <ellipse
                            cx="28.5"
                            cy="-59"
                            rx="6.2"
                            ry="3.6"
                            transform="rotate(10 28.5 -59)"
                            fill="#f8f4ea"
                            stroke={INK}
                            strokeWidth="1.45"
                          />
                          <path
                            d="M 23 -61.5 C 22 -69 28 -73 33 -70 C 36 -68 36 -63 33 -60.5 C 29 -59.5 25 -59.5 23 -61.5 Z"
                            fill="#3a6a51"
                            stroke={INK}
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M 24 -64.5 C 20 -64.5 19 -68.5 22 -69.5 C 24 -69.5 25 -66.5 25 -64.5 Z"
                            fill="#3a6a51"
                            stroke={INK}
                            strokeWidth="1.45"
                            strokeLinejoin="round"
                          />
                        </g>
                      ) : pose === 'oops' ? (
                        <g className="santa-far-arm-oops">
                          <path
                            d="M 8 -34 C 14 -30 18 -24 21 -21 C 24 -23 27 -26 29 -29 L 35 -24 C 30 -18 24 -14 18 -14 C 13 -14 9 -20 6 -28 Z"
                            fill="#a32f28"
                            stroke={INK}
                            strokeWidth="1.8"
                            strokeLinejoin="round"
                          />
                          <ellipse
                            cx="31.5"
                            cy="-26.5"
                            rx="3.6"
                            ry="5.8"
                            transform="rotate(-38 31.5 -26.5)"
                            fill="#f8f4ea"
                            stroke={INK}
                            strokeWidth="1.4"
                          />
                          <circle
                            cx="34.5"
                            cy="-29"
                            r="5.5"
                            fill="#3a6a51"
                            stroke={INK}
                            strokeWidth="1.55"
                          />
                        </g>
                      ) : (
                        <g className="santa-far-arm-reins">
                          <path
                            d="M 8 -34 C 15 -29 20 -24 23 -20 C 27 -22 31 -25 34 -28 L 39 -22 C 33 -17 26 -13 19 -13 C 14 -13 10 -19 6 -28 Z"
                            fill="#a32f28"
                            stroke={INK}
                            strokeWidth="1.8"
                            strokeLinejoin="round"
                          />
                          <ellipse
                            cx="36"
                            cy="-25"
                            rx="3.6"
                            ry="5.8"
                            transform="rotate(-34 36 -25)"
                            fill="#f8f4ea"
                            stroke={INK}
                            strokeWidth="1.4"
                          />
                          <path
                            d="M 35 -29 C 39 -32 44 -29 44 -24 C 43 -20 39 -19 36 -21 C 34 -23 34 -27 35 -29 Z"
                            fill="#3a6a51"
                            stroke={INK}
                            strokeWidth="1.55"
                            strokeLinejoin="round"
                          />
                        </g>
                      )}

                      <g className="santa-coat">
                        <path
                          d="M -18 -38 C -23 -22 -23 -2 -17 12 L 17 12 C 22 -2 21 -22 15 -38 Z"
                          fill={`url(#${coatGradId})`}
                          stroke={INK}
                          strokeWidth="2.05"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M 3 -36 L 12 -36 L 13 10 L 4 10 Z"
                          fill="#f7f2e5"
                          stroke={INK}
                          strokeWidth="1.3"
                        />
                        <path
                          d="M -20 -8 C -4 -2 10 -2 20 -8 L 19 3 C 9 9 -5 9 -19 3 Z"
                          fill="#3a2c24"
                          stroke={INK}
                          strokeWidth="1.7"
                          strokeLinejoin="round"
                        />
                        <rect
                          x="1"
                          y="-9.5"
                          width="14.5"
                          height="13.5"
                          rx="2.6"
                          fill="#e5b853"
                          stroke={INK}
                          strokeWidth="1.65"
                        />
                        <rect
                          x="4.8"
                          y="-6"
                          width="7"
                          height="6.4"
                          rx="1.1"
                          fill="#3a2c24"
                          stroke={INK}
                          strokeWidth="1.1"
                        />
                      </g>

                      <g className="santa-scarf">
                        <g transform="translate(-14, -36)">
                          <g className="santa-joint santa-scarf-tail">
                            <path
                              d="M 3 -1 C -7 1 -15 -1 -24 5 C -28 8 -32 10 -36 10 L -31 14 L -34 19 C -26 19 -19 14 -12 11 C -6 8 0 7 5 5 Z"
                              fill="#3b6c52"
                              stroke={INK}
                              strokeWidth="1.65"
                              strokeLinejoin="round"
                            />
                            <path
                              d="M -11 3 L -9 9 M -21 6 L -18 13"
                              stroke="#f4ecd8"
                              strokeWidth="2.3"
                              strokeLinecap="round"
                            />
                          </g>
                        </g>
                        <path
                          d="M -17 -41 C -5 -33 10 -33 18 -41 L 16 -32 C 8 -25 -7 -25 -16 -33 Z"
                          fill="#3b6c52"
                          stroke={INK}
                          strokeWidth="1.75"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M -7 -36 L -8 -28 M 7 -36 L 6 -28"
                          stroke="#f4ecd8"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                      </g>

                      <g transform="translate(2, -43)">
                        <g className={headClass}>
                          <circle
                            cx="-17"
                            cy="-19"
                            r="4.8"
                            fill="#efb995"
                            stroke={INK}
                            strokeWidth="1.6"
                          />
                          <ellipse
                            cx="0"
                            cy="-20"
                            rx="18"
                            ry="17"
                            fill="#f3c8a7"
                            stroke={INK}
                            strokeWidth="1.95"
                          />
                          <path
                            d="M -15 -27 C -18 -19 -16 -10 -9 -6 C -14 -11 -15 -19 -13 -26 Z"
                            fill="#dfa782"
                            opacity="0.34"
                          />

                          <path
                            d="M -18 -16 C -23 -11 -23 -2 -18 4 C -19 10 -12 15 -5 14 C -1 18 7 18 11 13 C 17 13 21 7 19 1 C 22 -5 21 -12 16 -16 C 11 -11 5 -9 -2 -9 C -9 -9 -14 -12 -18 -16 Z"
                            fill="#f8f4ea"
                            stroke={INK}
                            strokeWidth="1.85"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M -11 5 C -7 10 -1 10 2 7 C 6 11 12 9 14 4"
                            fill="none"
                            stroke="#dfd7c4"
                            strokeWidth="1.75"
                            strokeLinecap="round"
                          />

                          <ellipse cx="-8.5" cy="-14.5" rx="4.2" ry="2.5" fill="#e4867c" opacity="0.56" />
                          <ellipse cx="12.5" cy="-15" rx="3.9" ry="2.4" fill="#e4867c" opacity="0.56" />

                          {pose === 'surprised' ? (
                            <g data-testid="santa-face-surprised">
                              <path
                                d="M -9 -31.5 Q -4 -35.5 1 -31.5"
                                fill="none"
                                stroke={INK}
                                strokeWidth="4.6"
                                strokeLinecap="round"
                              />
                              <path
                                d="M -9 -31.5 Q -4 -35.5 1 -31.5"
                                fill="none"
                                stroke="#f8f4ea"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                              />
                              <path
                                d="M 5.5 -32 Q 10 -36 14.5 -31.5"
                                fill="none"
                                stroke={INK}
                                strokeWidth="4.6"
                                strokeLinecap="round"
                              />
                              <path
                                d="M 5.5 -32 Q 10 -36 14.5 -31.5"
                                fill="none"
                                stroke="#f8f4ea"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                              />
                              <ellipse
                                cx="-4"
                                cy="-22.5"
                                rx="4.1"
                                ry="4.7"
                                fill="#ffffff"
                                stroke={INK}
                                strokeWidth="1.5"
                              />
                              <circle cx="-3.6" cy="-22.5" r="1.5" fill={INK} />
                              <circle cx="-2.9" cy="-23.4" r="0.65" fill="#ffffff" />
                              <ellipse
                                cx="9.5"
                                cy="-22.5"
                                rx="4.1"
                                ry="4.7"
                                fill="#ffffff"
                                stroke={INK}
                                strokeWidth="1.5"
                              />
                              <circle cx="9.9" cy="-22.5" r="1.5" fill={INK} />
                              <circle cx="10.6" cy="-23.4" r="0.65" fill="#ffffff" />
                              <ellipse
                                cx="3.5"
                                cy="0.2"
                                rx="4.4"
                                ry="5.4"
                                fill="#6b231f"
                                stroke={INK}
                                strokeWidth="1.6"
                              />
                              <ellipse cx="3.5" cy="3.1" rx="2.6" ry="1.8" fill="#d46b65" />
                            </g>
                          ) : pose === 'win' ? (
                            <g data-testid="santa-face-win">
                              <path
                                d="M -8.5 -29.5 Q -4 -33 0.5 -29.5"
                                fill="none"
                                stroke="#f8f4ea"
                                strokeWidth="3.1"
                                strokeLinecap="round"
                              />
                              <path
                                d="M 5.5 -29.5 Q 9.5 -33 14 -29.5"
                                fill="none"
                                stroke="#f8f4ea"
                                strokeWidth="3.1"
                                strokeLinecap="round"
                              />
                              <path
                                d="M -7.5 -21.5 Q -4 -26.5 -0.5 -21.5"
                                fill="none"
                                stroke={INK}
                                strokeWidth="2.05"
                                strokeLinecap="round"
                              />
                              <path
                                d="M 6 -21.5 Q 9.5 -26.5 13 -21.5"
                                fill="none"
                                stroke={INK}
                                strokeWidth="2.05"
                                strokeLinecap="round"
                              />
                              <path
                                d="M -2.5 -3.5 Q 3.5 5.5 9.5 -3.5 Z"
                                fill="#7a2c27"
                                stroke={INK}
                                strokeWidth="1.5"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M 0.5 -0.5 Q 3.5 2.5 6.5 -0.5"
                                fill="none"
                                stroke="#d6736c"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                              />
                            </g>
                          ) : pose === 'oops' ? (
                            <g data-testid="santa-face-oops">
                              <path
                                d="M -9.5 -29 L -0.5 -32.2"
                                fill="none"
                                stroke={INK}
                                strokeWidth="4.4"
                                strokeLinecap="round"
                              />
                              <path
                                d="M -9.5 -29 L -0.5 -32.2"
                                fill="none"
                                stroke="#f8f4ea"
                                strokeWidth="2.4"
                                strokeLinecap="round"
                              />
                              <path
                                d="M 6 -32.2 L 14 -29"
                                fill="none"
                                stroke={INK}
                                strokeWidth="4.4"
                                strokeLinecap="round"
                              />
                              <path
                                d="M 6 -32.2 L 14 -29"
                                fill="none"
                                stroke="#f8f4ea"
                                strokeWidth="2.4"
                                strokeLinecap="round"
                              />
                              <ellipse
                                cx="-4"
                                cy="-22.5"
                                rx="3.6"
                                ry="4"
                                fill="#ffffff"
                                stroke={INK}
                                strokeWidth="1.45"
                              />
                              <circle cx="-5.5" cy="-22.2" r="1.6" fill={INK} />
                              <circle cx="-4.9" cy="-23.1" r="0.65" fill="#ffffff" />
                              <ellipse
                                cx="9.5"
                                cy="-22.5"
                                rx="3.4"
                                ry="3.8"
                                fill="#ffffff"
                                stroke={INK}
                                strokeWidth="1.45"
                              />
                              <circle cx="8" cy="-22.2" r="1.6" fill={INK} />
                              <circle cx="8.6" cy="-23.1" r="0.65" fill="#ffffff" />
                              <ellipse
                                cx="3.5"
                                cy="-1.2"
                                rx="3.4"
                                ry="3.9"
                                fill="#6e2521"
                                stroke={INK}
                                strokeWidth="1.45"
                              />
                              <ellipse cx="3.5" cy="0.8" rx="1.9" ry="1.2" fill="#d26d67" />
                            </g>
                          ) : (
                            <g data-testid="santa-face-idle">
                              <path
                                d="M -9 -29.2 Q -4 -32.5 0.5 -29.2"
                                fill="none"
                                stroke={INK}
                                strokeWidth="4.2"
                                strokeLinecap="round"
                              />
                              <path
                                d="M -9 -29.2 Q -4 -32.5 0.5 -29.2"
                                fill="none"
                                stroke="#f8f4ea"
                                strokeWidth="2.4"
                                strokeLinecap="round"
                              />
                              <path
                                d="M 5.5 -29.2 Q 10 -32.5 14.5 -29.2"
                                fill="none"
                                stroke={INK}
                                strokeWidth="4.2"
                                strokeLinecap="round"
                              />
                              <path
                                d="M 5.5 -29.2 Q 10 -32.5 14.5 -29.2"
                                fill="none"
                                stroke="#f8f4ea"
                                strokeWidth="2.4"
                                strokeLinecap="round"
                              />
                              <ellipse
                                cx="-4"
                                cy="-22.2"
                                rx="3.1"
                                ry="3.3"
                                fill="#ffffff"
                                stroke={INK}
                                strokeWidth="1.35"
                              />
                              <circle cx="-3.1" cy="-22.2" r="1.8" fill={INK} />
                              <circle cx="-2.4" cy="-23.1" r="0.75" fill="#ffffff" />
                              <ellipse
                                cx="9.5"
                                cy="-22.2"
                                rx="3.1"
                                ry="3.3"
                                fill="#ffffff"
                                stroke={INK}
                                strokeWidth="1.35"
                              />
                              <circle cx="10.4" cy="-22.2" r="1.8" fill={INK} />
                              <circle cx="11.1" cy="-23.1" r="0.75" fill="#ffffff" />
                              <path
                                d="M -1.5 -3.6 Q 3.5 3.2 8.5 -3.6 Z"
                                fill="#8a332d"
                                stroke={INK}
                                strokeWidth="1.35"
                                strokeLinejoin="round"
                              />
                            </g>
                          )}

                          <g transform={pose === 'surprised' ? 'translate(0, -1.8)' : undefined}>
                            <path
                              d="M 3.5 -13 C -2 -14.5 -10 -12.5 -12.5 -8 C -9 -4 -1 -6 3.5 -9.5 C 8 -6 15 -4.5 18 -8 C 15.5 -12.5 8.5 -14.5 3.5 -13 Z"
                              fill="#faf6ed"
                              stroke={INK}
                              strokeWidth="1.65"
                              strokeLinejoin="round"
                            />
                          </g>

                          <ellipse
                            cx="3.8"
                            cy="-15.4"
                            rx="4.2"
                            ry="3.3"
                            fill="#e27e74"
                            stroke={INK}
                            strokeWidth="1.45"
                          />
                          <circle cx="5" cy="-16.4" r="1.1" fill="#f9d8cf" opacity="0.85" />

                          <g transform="translate(0, -35)">
                            <g className={hatClass}>
                              <path
                                d="M -18 3 C -20 -9 -11 -21 3 -21 C 13 -21 19 -10 18 3 Z"
                                fill="#c44138"
                                stroke={INK}
                                strokeWidth="1.85"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M -4 -20 C -16 -18 -26 -12 -35 -2 C -28 0 -20 -3 -12 -7"
                                fill="#b4372f"
                                stroke={INK}
                                strokeWidth="1.85"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <circle
                                cx="-36"
                                cy="-2"
                                r="6.5"
                                fill="#f8f4ea"
                                stroke={INK}
                                strokeWidth="1.7"
                              />
                              <path
                                d="M -20 4 C -16 -2 -6 -4 2 -4 C 10 -4 17 -1 20 5 C 16 8 9 5 1 5 C -7 5 -15 8 -20 4 Z"
                                fill="#f8f4ea"
                                stroke={INK}
                                strokeWidth="1.8"
                                strokeLinejoin="round"
                              />
                            </g>
                          </g>
                        </g>
                      </g>

                      <g transform="translate(-10, -31)">
                        {pose === 'surprised' ? (
                          <g className="santa-near-arm-surprised">
                            <path
                              d="M 2 -3 C -6 -3 -13 -3 -16 -9 C -18 -14 -19 -20 -20 -25 L -11 -26 C -10 -20 -9 -15 -7 -12 C -3 -11 1 -11 4 -10 Z"
                              fill="#c24038"
                              stroke={INK}
                              strokeWidth="1.9"
                              strokeLinejoin="round"
                            />
                            <path
                              d="M -9 -10 C -12 -9 -14 -7 -15 -5"
                              fill="none"
                              stroke="#8a231d"
                              strokeWidth="1.35"
                              strokeLinecap="round"
                            />
                            <ellipse
                              cx="-15.5"
                              cy="-25.5"
                              rx="6.3"
                              ry="3.7"
                              transform="rotate(-8 -15.5 -25.5)"
                              fill="#f8f4ea"
                              stroke={INK}
                              strokeWidth="1.45"
                            />
                            <path
                              d="M -21 -28 C -22 -36 -16 -41 -11 -38 C -8 -36 -8 -30 -11 -27 C -15 -26 -19 -26 -21 -28 Z"
                              fill="#3d6e54"
                              stroke={INK}
                              strokeWidth="1.65"
                              strokeLinejoin="round"
                            />
                            <path
                              d="M -10 -31 C -6 -31 -5 -35 -8 -36 C -10 -36 -11 -33 -11 -31 Z"
                              fill="#3d6e54"
                              stroke={INK}
                              strokeWidth="1.45"
                              strokeLinejoin="round"
                            />
                          </g>
                        ) : pose === 'win' ? (
                          <g className="santa-near-arm-win-wrap">
                            <path
                              d="M -4 -2 C -2 7 3 15 11 18 C 17 20 24 19 26 14 C 28 10 23 7 17 8 C 11 8 7 3 5 -3 Z"
                              fill="#bc3d35"
                              stroke={INK}
                              strokeWidth="1.9"
                              strokeLinejoin="round"
                            />
                            <g transform="translate(22, 13)">
                              <g className="santa-joint santa-win-forearm">
                                <path
                                  d="M -4 -3 C 5 -9 12 -18 17 -26 L 25 -21 C 20 -11 13 -1 4 4 C -1 6 -6 1 -4 -3 Z"
                                  fill="#c6433a"
                                  stroke={INK}
                                  strokeWidth="1.9"
                                  strokeLinejoin="round"
                                />
                                <ellipse
                                  cx="21"
                                  cy="-23.5"
                                  rx="6.2"
                                  ry="3.7"
                                  transform="rotate(30 21 -23.5)"
                                  fill="#f8f4ea"
                                  stroke={INK}
                                  strokeWidth="1.45"
                                />
                                <path
                                  d="M 19 -27 C 21 -35 28 -38 32 -34 C 34 -31 32 -25 28 -24 C 24 -23 21 -24 19 -27 Z"
                                  fill="#3d6e54"
                                  stroke={INK}
                                  strokeWidth="1.65"
                                  strokeLinejoin="round"
                                />
                                <path
                                  d="M 20 -29 C 16 -30 16 -34 19 -34 C 21 -34 21 -31 21 -29 Z"
                                  fill="#3d6e54"
                                  stroke={INK}
                                  strokeWidth="1.45"
                                  strokeLinejoin="round"
                                />
                              </g>
                            </g>
                          </g>
                        ) : pose === 'oops' ? (
                          <g className="santa-near-arm-oops">
                            <path
                              d="M -4 -2 C -4 7 -1 16 5 18 C 11 20 18 16 25 11 L 20 4 C 15 8 10 10 7 9 C 6 5 5 1 4 -3 Z"
                              fill="#c24038"
                              stroke={INK}
                              strokeWidth="1.9"
                              strokeLinejoin="round"
                            />
                            <path
                              d="M 6 10 C 8 12 10 13 12 12"
                              fill="none"
                              stroke="#8a231d"
                              strokeWidth="1.35"
                              strokeLinecap="round"
                            />
                            <ellipse
                              cx="22.5"
                              cy="7.5"
                              rx="3.8"
                              ry="6.1"
                              transform="rotate(-28 22.5 7.5)"
                              fill="#f8f4ea"
                              stroke={INK}
                              strokeWidth="1.45"
                            />
                            <path
                              d="M 23 2 C 28 0 32 3 31 8 C 30 12 25 13 22 10 C 21 8 21 4 23 2 Z"
                              fill="#3d6e54"
                              stroke={INK}
                              strokeWidth="1.6"
                              strokeLinejoin="round"
                            />
                          </g>
                        ) : (
                          <g className="santa-near-arm-idle">
                            <path
                              d="M -4 -2 C -3 8 0 17 7 20 C 14 22 22 19 29 15 L 25 7 C 19 10 13 12 9 11 C 7 6 6 1 5 -3 Z"
                              fill="#c24038"
                              stroke={INK}
                              strokeWidth="1.9"
                              strokeLinejoin="round"
                            />
                            <path
                              d="M 8 12 C 10 14 12 15 15 14"
                              fill="none"
                              stroke="#8a231d"
                              strokeWidth="1.35"
                              strokeLinecap="round"
                            />
                            <ellipse
                              cx="27"
                              cy="11"
                              rx="3.8"
                              ry="6.1"
                              transform="rotate(-20 27 11)"
                              fill="#f8f4ea"
                              stroke={INK}
                              strokeWidth="1.45"
                            />
                            <path
                              d="M 28 5.5 C 33 4.5 37 7.5 36 12.5 C 35 16.5 30 17.5 27 14.5 C 26 12.5 26 7.5 28 5.5 Z"
                              fill="#3d6e54"
                              stroke={INK}
                              strokeWidth="1.6"
                              strokeLinejoin="round"
                            />
                          </g>
                        )}
                      </g>
                    </g>
                  </g>

                  <g className="santa-sleigh-body-front">
                    <path
                      d="M -73 -14 C -74 8 -66 28 -48 34 L 44 28 C 56 24 63 10 63 -10 C 56 -12 52 -4 48 4 C 40 12 22 14 4 13 C -10 12 -20 6 -28 -2 C -38 -12 -52 -18 -64 -18 C -70 -18 -73 -16 -73 -14 Z"
                      fill={`url(#${sleighRedId})`}
                      stroke={INK}
                      strokeWidth="2.15"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M -73 -14 C -67 -18 -54 -18 -42 -12 C -30 -5 -20 6 -6 11 C 10 15 36 14 48 4 C 54 -2 58 -11 63 -10"
                      fill="none"
                      stroke={INK}
                      strokeWidth="6.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M -73 -14 C -67 -18 -54 -18 -42 -12 C -30 -5 -20 6 -6 11 C 10 15 36 14 48 4 C 54 -2 58 -11 63 -10"
                      fill="none"
                      stroke={`url(#${sleighGoldId})`}
                      strokeWidth="3.3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M -54 10 C -44 6 -34 12 -30 22 C -18 24 6 24 24 21 C 34 19 42 15 48 10"
                      fill="none"
                      stroke="#eec55f"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      opacity="0.9"
                    />
                    <circle
                      cx="56"
                      cy="8"
                      r="3.4"
                      fill="#f0c65c"
                      stroke={INK}
                      strokeWidth="1.25"
                    />

                    {isEmptySack && (
                      <g className="santa-sack-slump-over-rim">
                        <path
                          d="M -44 -14 C -54 -21 -66 -22 -72 -14 C -76 -8 -74 2 -66 4 C -58 5 -51 -2 -44 -6 Z"
                          fill={`url(#${sackGradId})`}
                          stroke={INK}
                          strokeWidth="1.95"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M -69 -13 C -74 -9 -73 0 -66 3 C -60 3 -58 -3 -60 -9 C -62 -13 -66 -14 -69 -13 Z"
                          fill="#53331c"
                          stroke={INK}
                          strokeWidth="1.65"
                        />
                        <path
                          d="M -48 -10 C -54 -12 -59 -12 -64 -9"
                          fill="none"
                          stroke="#764d29"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                          opacity="0.72"
                        />
                        <path
                          d="M -68 2 C -70 10 -66 15 -60 16"
                          fill="none"
                          stroke="#c44239"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                      </g>
                    )}

                    <g transform="translate(70, 5)">
                      <path
                        d="M -7 -5 C -2 -7 1 -6 1 -2"
                        fill="none"
                        stroke={INK}
                        strokeWidth="1.7"
                        strokeLinecap="round"
                      />
                      <circle cx="1" cy="5" r="13.5" fill={`url(#${lanternGlowId})`} />
                      <path
                        d="M -3.5 0 L 5.5 0 L 4.5 9.5 L -2.5 9.5 Z"
                        fill="#fff2b3"
                        stroke={INK}
                        strokeWidth="1.4"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M -4.5 0 L 6.5 0 L 3.8 -3 L -1.8 -3 Z"
                        fill="#dfa940"
                        stroke={INK}
                        strokeWidth="1.3"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M -3.2 9.5 L 5.2 9.5 L 3.2 12 L -1.2 12 Z"
                        fill="#b88428"
                        stroke={INK}
                        strokeWidth="1.25"
                        strokeLinejoin="round"
                      />
                    </g>
                  </g>

                  <g className="santa-sleigh-near-runner">
                    <path
                      d="M -44 31 L -48 49 M 34 26 L 32 45"
                      fill="none"
                      stroke={INK}
                      strokeWidth="5.4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M -44 31 L -48 49 M 34 26 L 32 45"
                      fill="none"
                      stroke={`url(#${sleighGoldId})`}
                      strokeWidth="2.7"
                      strokeLinecap="round"
                    />
                    <path
                      d="M -76 46 C -74 51 -68 52 -62 52 L 56 44 C 66 43 74 36 72 27 C 71 21 64 20 61 24 C 60 27 63 30 66 28"
                      fill="none"
                      stroke={INK}
                      strokeWidth="6.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M -76 46 C -74 51 -68 52 -62 52 L 56 44 C 66 43 74 36 72 27 C 71 21 64 20 61 24 C 60 27 63 30 66 28"
                      fill="none"
                      stroke={`url(#${sleighGoldId})`}
                      strokeWidth="3.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>

                  {pose === 'surprised' && (
                    <g transform="translate(46, -86)">
                      <g
                        className={settledSurprised ? 'santa-joint' : 'santa-joint santa-surprise-burst'}
                        data-testid="santa-surprise-burst"
                      >
                        <line
                          x1="-12"
                          y1="-5"
                          x2="-19"
                          y2="-15"
                          stroke={INK}
                          strokeWidth="2.3"
                          strokeLinecap="round"
                        />
                        <line
                          x1="13"
                          y1="-5"
                          x2="21"
                          y2="-15"
                          stroke={INK}
                          strokeWidth="2.3"
                          strokeLinecap="round"
                        />
                        <line
                          x1="17"
                          y1="8"
                          x2="29"
                          y2="4"
                          stroke={INK}
                          strokeWidth="2.3"
                          strokeLinecap="round"
                        />
                        <path
                          d="M -4 -18 L 6 -18 L 3.5 3 L -1.5 3 Z"
                          fill="#f0c55b"
                          stroke={INK}
                          strokeWidth="1.9"
                          strokeLinejoin="round"
                        />
                        <circle
                          cx="1"
                          cy="10.5"
                          r="3.8"
                          fill="#cc453b"
                          stroke={INK}
                          strokeWidth="1.8"
                        />
                      </g>
                    </g>
                  )}
                </g>
              </g>
            </g>
          </g>

          {pose === 'win' && (
            <g data-testid="santa-win-sparkles">
              {WIN_SPARKLES.map((sp, idx) => (
                <g key={idx} transform={`translate(${sp.x}, ${sp.y}) scale(${sp.s})`}>
                  <path
                    className={
                      sp.delay
                        ? 'santa-joint santa-win-sparkle santa-win-sparkle--delay'
                        : 'santa-joint santa-win-sparkle'
                    }
                    d="M 0 -10 Q 1 -1 10 0 Q 1 1 0 10 Q -1 1 -10 0 Q -1 -1 0 -10 Z"
                    fill="#f6d672"
                    stroke={INK}
                    strokeWidth="1.15"
                    strokeLinejoin="round"
                  />
                </g>
              ))}
            </g>
          )}

          <g className="santa-dropped-trail">
            {restingDroppedIndices.map((giftIndex) => {
              const slot = getGroundSlot(giftIndex);
              const palette = getGiftPalette(giftIndex);
              return (
                <g
                  key={giftIndex}
                  data-testid={`santa-dropped-gift-${giftIndex}`}
                  data-gift-state="resting"
                >
                  <ellipse
                    cx={slot.x}
                    cy={slot.y + palette.h * 0.5 + 1.8}
                    rx={palette.w * 0.58}
                    ry="4.5"
                    fill="#7d8a98"
                    opacity="0.46"
                  />
                  <g transform={`translate(${slot.x}, ${slot.y}) rotate(${slot.rot})`}>
                    {renderGiftBox(giftIndex)}
                  </g>
                </g>
              );
            })}
          </g>

          {flyingIndices.length > 0 && (
            <g className="santa-flying-gifts">
              {flyingIndices.map((giftIndex) => {
                const spec = activeSpecsRef.current.find((entry) => entry.index === giftIndex);
                const initX = spec ? spec.startX : SLEIGH_DROP_ORIGIN_X;
                const initY = spec ? spec.startY : SLEIGH_DROP_ORIGIN_Y;
                const initRot = spec ? spec.startRot : 0;
                const palette = getGiftPalette(giftIndex);
                return (
                  <g
                    key={giftIndex}
                    data-testid={`santa-dropped-gift-${giftIndex}`}
                    data-gift-state="flying"
                  >
                    <ellipse
                      ref={(el) => {
                        if (el) flyingShadowRefs.current.set(giftIndex, el);
                        else flyingShadowRefs.current.delete(giftIndex);
                      }}
                      cx={initX}
                      cy={(spec ? spec.endY : 520) + 11}
                      rx={palette.w * 0.25}
                      ry="2"
                      fill="#7d8a98"
                      opacity="0"
                    />
                    <g
                      ref={(el) => {
                        if (el) flyingPuffRefs.current.set(giftIndex, el);
                        else flyingPuffRefs.current.delete(giftIndex);
                      }}
                      fill="#fbf8ef"
                      opacity="0"
                    >
                      <circle cx="-14" cy="-3" r="5" />
                      <circle cx="14" cy="-2" r="4.5" />
                      <circle cx="-5" cy="-8" r="3.8" />
                      <circle cx="6" cy="-7" r="4" />
                    </g>
                    <g
                      ref={(el) => {
                        if (el) flyingBoxRefs.current.set(giftIndex, el);
                        else flyingBoxRefs.current.delete(giftIndex);
                      }}
                      transform={`translate(${initX.toFixed(2)}, ${initY.toFixed(2)}) rotate(${initRot.toFixed(1)}) scale(0.72, 0.72)`}
                    >
                      {renderGiftBox(giftIndex)}
                    </g>
                  </g>
                );
              })}
            </g>
          )}

          <g fill="#f8f5ec" pointerEvents="none">
            <g className="santa-snow-layer--slow" opacity="0.62">
              {SNOW_SLOW.map((flake, idx) => (
                <circle key={`a-${idx}`} cx={flake.x} cy={flake.y} r={flake.r} />
              ))}
              <g transform="translate(220, -460)">
                {SNOW_SLOW.map((flake, idx) => (
                  <circle key={`b-${idx}`} cx={flake.x} cy={flake.y} r={flake.r} />
                ))}
              </g>
            </g>
            <g className="santa-snow-layer--med" opacity="0.76">
              {SNOW_MED.map((flake, idx) => (
                <circle key={`a-${idx}`} cx={flake.x} cy={flake.y} r={flake.r} />
              ))}
              <g transform="translate(320, -420)">
                {SNOW_MED.map((flake, idx) => (
                  <circle key={`b-${idx}`} cx={flake.x} cy={flake.y} r={flake.r} />
                ))}
              </g>
            </g>
            <g className="santa-snow-layer--fast" opacity="0.58">
              {SNOW_FAST.map((flake, idx) => (
                <circle key={`a-${idx}`} cx={flake.x} cy={flake.y} r={flake.r} />
              ))}
              <g transform="translate(420, -380)">
                {SNOW_FAST.map((flake, idx) => (
                  <circle key={`b-${idx}`} cx={flake.x} cy={flake.y} r={flake.r} />
                ))}
              </g>
            </g>
          </g>
        </g>
      </svg>
    </section>
  );
}
