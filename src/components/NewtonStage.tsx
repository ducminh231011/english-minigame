import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { StageState } from '../engine/types';
import {
  playBranchSnap,
  playCartoonBonk,
  playWinChime,
  playWoodCrack
} from './newtonAudio';

export interface NewtonStageProps {
  readonly stage: StageState;
}

const INK = '#352a22';
const COAT_BASE = '#283042';
const STEM_HALF_W = 7.5;
const NOTCH_Y = 20;
const DURIAN_CENTER_Y = 93;
const IMPACT_DELAY_MS = 355;
const COLLAPSE_START_OFFSET_MS = 90;
const COLLAPSE_LANDING_OFFSET_MS = 435;
const COLLAPSE_STARS_OFFSET_MS = 450;
const COLLAPSE_COMPLETE_OFFSET_MS = 560;
const GROUND_IMPACT_OFFSET_MS = 395;
const FALLEN_DURIAN_FINAL_TRANSFORM = 'translate(195px, 325px) rotate(378deg)';
const HOPPED_APPLE_FINAL_TRANSFORM = 'translate(-13px, 22px) rotate(-36deg)';
const HOPPED_APPLE_SHADOW_TRANSFORM = 'translate(-13px, 22px)';

const COLLAPSED_RIG_TRANSFORM = 'translate(56px, 10px) scaleY(1)';
const COLLAPSED_UPPER_BODY_TRANSFORM = 'rotate(-76deg)';
const COLLAPSED_HEAD_TRANSFORM = 'rotate(44deg)';
const COLLAPSED_NEAR_LEG_TRANSFORM = 'rotate(17deg)';
const COLLAPSED_NEAR_CALF_TRANSFORM = 'rotate(-75deg)';
const COLLAPSED_FAR_LEG_TRANSFORM = 'rotate(3deg)';
const COLLAPSED_FAR_CALF_TRANSFORM = 'rotate(-71deg)';
const COLLAPSED_FAR_ARM_TRANSFORM = 'rotate(64deg)';
const COLLAPSED_NEAR_ARM_TRANSFORM = 'rotate(136deg)';
const COLLAPSED_BOOK_TRANSFORM = 'translate(-54px, 93px) rotate(11deg) scale(0.92, 0.78)';
const COLLAPSED_BODY_SHADOW_TRANSFORM = 'translate(-18px, -1px) scale(1.46, 1.05)';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function buildDurianOutlinePath(): string {
  const spikeCount = 17;
  const rx = 36.5;
  const ry = 47;
  const step = (Math.PI * 2) / spikeCount;
  const points: string[] = [];

  for (let i = 0; i < spikeCount; i += 1) {
    const aCenter = Math.PI / 2 + i * step;
    const aPrev = aCenter - step * 0.48;
    const aNext = aCenter + step * 0.48;
    const flareCenter = 1 + 0.08 * Math.sin(aCenter);
    const flarePrev = 1 + 0.08 * Math.sin(aPrev);
    const flareNext = 1 + 0.08 * Math.sin(aNext);
    const spikeLen = i === 0 ? 11.8 : 9.6 + (i % 2) * 1.3;

    const px1 = Math.cos(aPrev) * rx * flarePrev;
    const py1 = DURIAN_CENTER_Y + Math.sin(aPrev) * ry;
    const tx = Math.cos(aCenter) * (rx * flareCenter + spikeLen);
    const ty = DURIAN_CENTER_Y + Math.sin(aCenter) * (ry + spikeLen);
    const px2 = Math.cos(aNext) * rx * flareNext;
    const py2 = DURIAN_CENTER_Y + Math.sin(aNext) * ry;

    if (i === 0) {
      points.push(`M ${px1.toFixed(1)} ${py1.toFixed(1)}`);
    } else {
      points.push(`L ${px1.toFixed(1)} ${py1.toFixed(1)}`);
    }
    points.push(`L ${tx.toFixed(1)} ${ty.toFixed(1)}`);
    points.push(`L ${px2.toFixed(1)} ${py2.toFixed(1)}`);
  }
  points.push('Z');
  return points.join(' ');
}

const DURIAN_OUTLINE_PATH = buildDurianOutlinePath();

const DURIAN_FACETS: readonly { readonly x: number; readonly y: number; readonly s: number }[] = [
  { x: 0, y: 60, s: 1.0 },
  { x: -19, y: 71, s: 0.96 },
  { x: 19, y: 71, s: 0.96 },
  { x: 0, y: 81, s: 1.16 },
  { x: -22.5, y: 93, s: 1.1 },
  { x: 22.5, y: 93, s: 1.1 },
  { x: 0, y: 104, s: 1.18 },
  { x: -18, y: 117, s: 1.0 },
  { x: 18, y: 117, s: 1.0 },
  { x: 0, y: 126, s: 0.98 }
];

const BONK_STARBURST_OUTER =
  '0,-40 12,-22 36,-32 24,-10 46,-2 26,10 38,30 14,20 4,40 -10,21 -34,30 -24,9 -44,-2 -24,-12 -34,-32 -11,-22';

const BONK_STARBURST_INNER =
  '0,-28 9,-15 25,-22 17,-7 32,-1 18,7 26,21 10,14 3,28 -7,15 -24,21 -17,6 -31,-1 -17,-8 -24,-22 -8,-15';

interface DurianLeafSpec {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly len: number;
  readonly wid: number;
  readonly fill: string;
  readonly stroke: string;
  readonly vein?: string;
}

function buildLanceolateLeafPath(len: number, wid: number): string {
  const w1 = (wid * 0.56).toFixed(1);
  const w2 = (wid * 0.48).toFixed(1);
  const w3 = (wid * 0.14).toFixed(1);
  const x1 = (len * 0.2).toFixed(1);
  const x2 = (len * 0.62).toFixed(1);
  const x3 = (len * 0.86).toFixed(1);
  const x4 = (len * 0.94).toFixed(1);
  const tip = len.toFixed(1);
  return `M 0 0 C ${x1} -${w1} ${x2} -${w2} ${x3} -${w3} Q ${x4} -0.7 ${tip} 0 Q ${x4} 0.7 ${x3} ${w3} C ${x2} ${w2} ${x1} ${w1} 0 0 Z`;
}

function renderDurianLeaves(leaves: readonly DurianLeafSpec[]) {
  return leaves.map((leaf, index) => (
    <g
      key={index}
      transform={`translate(${leaf.x}, ${leaf.y}) rotate(${leaf.angle})`}
    >
      <path
        d={buildLanceolateLeafPath(leaf.len, leaf.wid)}
        fill={leaf.fill}
        stroke={leaf.stroke}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d={`M 2.5 0 Q ${(leaf.len * 0.48).toFixed(1)} ${(-leaf.wid * 0.04).toFixed(1)} ${(leaf.len * 0.86).toFixed(1)} 0`}
        fill="none"
        stroke={leaf.vein ?? '#9db574'}
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.58"
      />
    </g>
  ));
}

const BACK_CANOPY_LEAVES: readonly DurianLeafSpec[] = [
  { x: -2, y: 88, angle: 152, len: 34, wid: 12.5, fill: '#3c5530', stroke: '#352a22', vein: '#5b784b' },
  { x: 10, y: 95, angle: 124, len: 36, wid: 13, fill: '#425e35', stroke: '#352a22', vein: '#628050' },
  { x: 22, y: 98, angle: 92, len: 34, wid: 12, fill: '#48663a', stroke: '#352a22', vein: '#698756' },
  { x: 134, y: 74, angle: 76, len: 34, wid: 12.5, fill: '#3f5a33', stroke: '#352a22', vein: '#5e7c4e' },
  { x: 148, y: 66, angle: 48, len: 35, wid: 13, fill: '#476439', stroke: '#352a22', vein: '#678555' },
  { x: 168, y: 50, angle: 28, len: 36, wid: 12.5, fill: '#446037', stroke: '#352a22', vein: '#638152' },
  { x: 194, y: 34, angle: 16, len: 34, wid: 12.5, fill: '#4a683c', stroke: '#352a22', vein: '#6a8858' },
  { x: 212, y: 24, angle: 36, len: 32, wid: 12, fill: '#415c34', stroke: '#352a22', vein: '#607e4f' },
  { x: 224, y: 12, angle: 4, len: 31, wid: 11.5, fill: '#4d6b3f', stroke: '#352a22', vein: '#6e8c5b' },
  { x: 226, y: -14, angle: -18, len: 33, wid: 12, fill: '#4a683c', stroke: '#352a22', vein: '#6b8959' },
  { x: 214, y: -38, angle: -34, len: 32, wid: 12, fill: '#48663a', stroke: '#352a22', vein: '#698756' },
  { x: 186, y: -62, angle: -48, len: 31, wid: 11.5, fill: '#4b693d', stroke: '#352a22', vein: '#6c8a5a' }
];

const BRANCH_LEAVES: readonly DurianLeafSpec[] = [
  { x: 20, y: -17, angle: -118, len: 31, wid: 11.5, fill: '#577844', stroke: '#352a22', vein: '#85a365' },
  { x: 28, y: -16, angle: -64, len: 33, wid: 12, fill: '#64854d', stroke: '#352a22', vein: '#93b072' },
  { x: 46, y: -12, angle: -42, len: 32, wid: 12, fill: '#6c8d53', stroke: '#352a22', vein: '#9bb679' },
  { x: 54, y: -11, angle: -8, len: 29, wid: 11, fill: '#79995c', stroke: '#352a22', vein: '#a7c084' },
  { x: 40, y: 13, angle: 124, len: 28, wid: 10.5, fill: '#4d6c3d', stroke: '#352a22', vein: '#78965a' },
  { x: 48, y: 12, angle: 96, len: 26, wid: 10, fill: '#597a46', stroke: '#352a22', vein: '#82a063' },
  { x: 136, y: -5, angle: -56, len: 32, wid: 12, fill: '#5d7e48', stroke: '#352a22', vein: '#8ba96c' },
  { x: 142, y: -7, angle: -24, len: 34, wid: 12.5, fill: '#719256', stroke: '#352a22', vein: '#9db87b' },
  { x: 148, y: 6, angle: 66, len: 30, wid: 11, fill: '#4e6d3e', stroke: '#352a22', vein: '#79975c' },
  { x: 154, y: 7, angle: 94, len: 28, wid: 10.5, fill: '#597a46', stroke: '#352a22', vein: '#84a265' },
  { x: 164, y: -20, angle: -92, len: 31, wid: 11.5, fill: '#65864f', stroke: '#352a22', vein: '#94b174' },
  { x: 170, y: -23, angle: -52, len: 35, wid: 13, fill: '#79995b', stroke: '#352a22', vein: '#a8c186' },
  { x: 176, y: -24, angle: -18, len: 34, wid: 12.5, fill: '#86a464', stroke: '#352a22', vein: '#b5cc91' },
  { x: 186, y: -26, angle: 16, len: 33, wid: 12, fill: '#749458', stroke: '#352a22', vein: '#a1bc7f' },
  { x: 192, y: -26, angle: 54, len: 30, wid: 11, fill: '#5d7e48', stroke: '#352a22', vein: '#8ba96c' },
  { x: 182, y: -12, angle: 28, len: 28, wid: 10.5, fill: '#6d8d53', stroke: '#352a22', vein: '#9ab578' },
  { x: 174, y: 12, angle: 118, len: 29, wid: 11, fill: '#4d6c3d', stroke: '#352a22', vein: '#77955a' },
  { x: 180, y: 14, angle: 82, len: 32, wid: 11.5, fill: '#5c7d48', stroke: '#352a22', vein: '#89a76a' },
  { x: 186, y: 13, angle: 44, len: 30, wid: 11, fill: '#6e8e54', stroke: '#352a22', vein: '#9bb679' },
  { x: 212, y: 14, angle: -32, len: 32, wid: 12, fill: '#7c9c5e', stroke: '#352a22', vein: '#aac388' },
  { x: 218, y: 15, angle: 2, len: 35, wid: 12.5, fill: '#88a666', stroke: '#352a22', vein: '#b7ce93' },
  { x: 220, y: 17, angle: 36, len: 34, wid: 12.5, fill: '#709056', stroke: '#352a22', vein: '#9eb87c' },
  { x: 216, y: 18, angle: 72, len: 32, wid: 11.5, fill: '#5b7c47', stroke: '#352a22', vein: '#89a66a' },
  { x: 210, y: 17, angle: 108, len: 28, wid: 10.5, fill: '#4f6e3e', stroke: '#352a22', vein: '#7a985c' }
];

const FRONT_CANOPY_LEAVES: readonly DurianLeafSpec[] = [
  { x: 6, y: 64, angle: 128, len: 35, wid: 13, fill: '#62834b', stroke: '#352a22', vein: '#90ad70' },
  { x: 18, y: 68, angle: 96, len: 36, wid: 13, fill: '#759557', stroke: '#352a22', vein: '#a4be82' },
  { x: 30, y: 65, angle: 64, len: 34, wid: 12.5, fill: '#84a262', stroke: '#352a22', vein: '#b3ca8f' },
  { x: 64, y: 56, angle: 112, len: 35, wid: 13, fill: '#5f8049', stroke: '#352a22', vein: '#8daa6d' },
  { x: 76, y: 56, angle: 80, len: 36, wid: 13, fill: '#749456', stroke: '#352a22', vein: '#a3bd81' },
  { x: 88, y: 52, angle: 48, len: 35, wid: 12.5, fill: '#87a565', stroke: '#352a22', vein: '#b6cd92' },
  { x: 122, y: 40, angle: 68, len: 35, wid: 13, fill: '#729255', stroke: '#352a22', vein: '#a1bb7f' },
  { x: 134, y: 36, angle: 36, len: 36, wid: 13, fill: '#86a464', stroke: '#352a22', vein: '#b5cc91' },
  { x: 144, y: 28, angle: 8, len: 34, wid: 12.5, fill: '#92ad6d', stroke: '#352a22', vein: '#bfd49a' },
  { x: 164, y: 16, angle: -12, len: 33, wid: 12, fill: '#89a767', stroke: '#352a22', vein: '#b7ce93' },
  { x: 178, y: -2, angle: -24, len: 34, wid: 12.5, fill: '#8da96a', stroke: '#352a22', vein: '#bad196' },
  { x: 168, y: -26, angle: -38, len: 33, wid: 12, fill: '#85a363', stroke: '#352a22', vein: '#b3ca8f' },
  { x: 142, y: -48, angle: -52, len: 32, wid: 12, fill: '#7e9d5e', stroke: '#352a22', vein: '#acc589' },
  { x: 96, y: -24, angle: 28, len: 32, wid: 12, fill: '#78985a', stroke: '#352a22', vein: '#a7c085' },
  { x: 106, y: -18, angle: -4, len: 34, wid: 12.5, fill: '#88a666', stroke: '#352a22', vein: '#b6cd92' },
  { x: 34, y: -6, angle: 44, len: 33, wid: 12, fill: '#729255', stroke: '#352a22', vein: '#a0ba7e' },
  { x: 46, y: -2, angle: 14, len: 31, wid: 11.5, fill: '#82a061', stroke: '#352a22', vein: '#b0c78c' }
];

function renderDurianFruit() {
  return (
    <g className="newton-durian-fruit">
      <path
        d={DURIAN_OUTLINE_PATH}
        fill="url(#durianRindGrad)"
        stroke={INK}
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <ellipse
        cx="0"
        cy={DURIAN_CENTER_Y}
        rx="33.5"
        ry="43.5"
        fill="url(#durianCoreGrad)"
        opacity="0.93"
      />
      <path
        d="M -29 74 C -36 101 -24 129 -2 135 C -18 124 -25 102 -21 76 Z"
        fill="#475414"
        opacity="0.28"
      />
      <path
        d="M -13 52 Q -20 93 -12 134"
        fill="none"
        stroke="#5c6b1a"
        strokeWidth="1.45"
        strokeLinecap="round"
        opacity="0.54"
      />
      <path
        d="M 13 52 Q 20 93 12 134"
        fill="none"
        stroke="#5c6b1a"
        strokeWidth="1.45"
        strokeLinecap="round"
        opacity="0.54"
      />
      {DURIAN_FACETS.map((facet, index) => (
        <g
          key={index}
          transform={`translate(${facet.x}, ${facet.y}) scale(${facet.s})`}
        >
          <polygon points="0,-7 6.5,2 0,6" fill="#e1ec7c" opacity="0.84" />
          <polygon points="0,-7 -6.5,2 0,6" fill="#63731d" opacity="0.72" />
          <polygon points="-5,1 0,6 5,1 0,3" fill="#4f5c16" opacity="0.62" />
        </g>
      ))}
      <ellipse
        cx="14"
        cy="72"
        rx="8.5"
        ry="18"
        transform="rotate(-14 14 72)"
        fill="#f2f8a6"
        opacity="0.4"
      />
      <path
        d="M 15 53 C 28 61 35 77 34 95"
        fill="none"
        stroke="#f4f9b6"
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.46"
      />
      <path
        d="M -13 45 Q 0 37 13 45 Q 9 52 0 51 Q -9 52 -13 45 Z"
        fill="#6f4f32"
        stroke={INK}
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
    </g>
  );
}

export function NewtonStage({ stage }: NewtonStageProps) {
  const uid = useId().replace(/:/g, '');
  const upperMaskId = `stemUpperTearMask-${uid}`;
  const lowerMaskId = `stemLowerTearMask-${uid}`;

  const [muted, setMuted] = useState(false);
  const [impacted, setImpacted] = useState(() => stage.outcome === 'lose');
  const [collapsed, setCollapsed] = useState(() => stage.outcome === 'lose');
  const [staticLost, setStaticLost] = useState(() => stage.outcome === 'lose');
  const [showStars, setShowStars] = useState(() => stage.outcome === 'lose');
  const [showBonk, setShowBonk] = useState(false);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const prevEventSeqRef = useRef(stage.eventSeq);
  const activeAnimationsRef = useRef<Animation[]>([]);
  const timersRef = useRef<number[]>([]);

  const stageSceneRef = useRef<SVGGElement | null>(null);
  const branchSpringRef = useRef<SVGGElement | null>(null);
  const pendulumRef = useRef<SVGGElement | null>(null);
  const durianFallRef = useRef<SVGGElement | null>(null);
  const newtonRigRef = useRef<SVGGElement | null>(null);
  const bodyShadowRef = useRef<SVGEllipseElement | null>(null);
  const seatedShoeShadowsRef = useRef<SVGGElement | null>(null);
  const bookShadowRef = useRef<SVGEllipseElement | null>(null);
  const upperBodyRef = useRef<SVGGElement | null>(null);
  const nearLegRef = useRef<SVGGElement | null>(null);
  const nearCalfRef = useRef<SVGGElement | null>(null);
  const farLegRef = useRef<SVGGElement | null>(null);
  const farCalfRef = useRef<SVGGElement | null>(null);
  const farArmRef = useRef<SVGGElement | null>(null);
  const nearArmRef = useRef<SVGGElement | null>(null);
  const newtonHeadRef = useRef<SVGGElement | null>(null);
  const newtonHeadSquashRef = useRef<SVGGElement | null>(null);
  const newtonBrowsRef = useRef<SVGGElement | null>(null);
  const newtonBookRef = useRef<SVGGElement | null>(null);
  const orbitStarsRef = useRef<SVGGElement | null>(null);
  const bonkRef = useRef<SVGGElement | null>(null);
  const lightbulbRef = useRef<SVGGElement | null>(null);
  const splinter0Ref = useRef<SVGPolygonElement | null>(null);
  const splinter1Ref = useRef<SVGPolygonElement | null>(null);
  const splinter2Ref = useRef<SVGPolygonElement | null>(null);
  const appleHopRef = useRef<SVGGElement | null>(null);
  const appleShadowRef = useRef<SVGEllipseElement | null>(null);
  const fallenShadowRef = useRef<SVGEllipseElement | null>(null);
  const impactGrassRef = useRef<SVGGElement | null>(null);
  const dustLeftRef = useRef<SVGCircleElement | null>(null);
  const dustCenterRef = useRef<SVGCircleElement | null>(null);
  const dustRightRef = useRef<SVGCircleElement | null>(null);
  const collapseDust0Ref = useRef<SVGCircleElement | null>(null);
  const collapseDust1Ref = useRef<SVGCircleElement | null>(null);
  const collapseDust2Ref = useRef<SVGCircleElement | null>(null);
  const collapseDust3Ref = useRef<SVGCircleElement | null>(null);
  const collapseDust4Ref = useRef<SVGCircleElement | null>(null);

  const cancelAllAnimations = useCallback(() => {
    for (const anim of activeAnimationsRef.current) {
      try {
        anim.cancel();
      } catch {
        continue;
      }
    }
    activeAnimationsRef.current = [];
    for (const timerId of timersRef.current) {
      window.clearTimeout(timerId);
    }
    timersRef.current = [];
  }, []);

  const safeAnimate = useCallback(
    (
      el: Element | null,
      keyframes: Keyframe[] | PropertyIndexedKeyframes,
      options: KeyframeAnimationOptions
    ): Animation | null => {
      if (!el || typeof el.animate !== 'function' || prefersReducedMotion()) {
        return null;
      }
      try {
        const anim = el.animate(keyframes, options);
        activeAnimationsRef.current.push(anim);
        return anim;
      } catch {
        return null;
      }
    },
    []
  );

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  }, []);

  const triggerSplinters = useCallback(
    (intensity: number) => {
      const specs = [
        {
          el: splinter0Ref.current,
          dx: -(18 + intensity * 14),
          dy: 46 + intensity * 24,
          rot: -135,
          dur: 460
        },
        {
          el: splinter1Ref.current,
          dx: -(8 + intensity * 10),
          dy: 58 + intensity * 28,
          rot: 110,
          dur: 520
        },
        {
          el: splinter2Ref.current,
          dx: -(24 + intensity * 12),
          dy: 36 + intensity * 22,
          rot: -200,
          dur: 420
        }
      ];

      specs.forEach((spec, idx) => {
        safeAnimate(
          spec.el,
          [
            { opacity: 0, transform: 'translate(0px, 0px) rotate(0deg) scale(0.9)' },
            {
              opacity: 1,
              transform: `translate(${(spec.dx * 0.35).toFixed(1)}px, ${(spec.dy * 0.22).toFixed(1)}px) rotate(${(spec.rot * 0.3).toFixed(0)}deg) scale(1)`,
              offset: 0.16
            },
            {
              opacity: 0.9,
              transform: `translate(${(spec.dx * 0.78).toFixed(1)}px, ${(spec.dy * 0.68).toFixed(1)}px) rotate(${(spec.rot * 0.75).toFixed(0)}deg) scale(0.95)`,
              offset: 0.68
            },
            {
              opacity: 0,
              transform: `translate(${spec.dx.toFixed(1)}px, ${spec.dy.toFixed(1)}px) rotate(${spec.rot.toFixed(0)}deg) scale(0.7)`
            }
          ],
          {
            duration: spec.dur,
            delay: idx * 28,
            easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)'
          }
        );
      });
    },
    [safeAnimate]
  );

  const triggerGroundImpact = useCallback(() => {
    safeAnimate(
      fallenShadowRef.current,
      [
        { opacity: 0, transform: 'scale(0.65)' },
        { opacity: 0.38, transform: 'scale(1)' }
      ],
      {
        duration: 240,
        easing: 'ease-out',
        fill: 'forwards'
      }
    );

    const dustSpecs = [
      { el: dustLeftRef.current, dx: -24, dy: -11, scale: 1.45, dur: 430 },
      { el: dustCenterRef.current, dx: 2, dy: -16, scale: 1.55, dur: 470 },
      { el: dustRightRef.current, dx: 26, dy: -10, scale: 1.4, dur: 420 }
    ];
    dustSpecs.forEach((spec, idx) => {
      safeAnimate(
        spec.el,
        [
          { opacity: 0, transform: 'translate(0px, 2px) scale(0.4)' },
          {
            opacity: 0.85,
            transform: `translate(${(spec.dx * 0.45).toFixed(1)}px, ${(spec.dy * 0.5).toFixed(1)}px) scale(${(spec.scale * 0.85).toFixed(2)})`,
            offset: 0.28
          },
          {
            opacity: 0,
            transform: `translate(${spec.dx}px, ${spec.dy}px) scale(${spec.scale})`
          }
        ],
        {
          duration: spec.dur,
          delay: idx * 18,
          easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)'
        }
      );
    });

    safeAnimate(
      impactGrassRef.current,
      [
        { transform: 'rotate(0deg) scaleY(1)' },
        { transform: 'rotate(-9deg) scaleY(0.84)', offset: 0.24 },
        { transform: 'rotate(6deg) scaleY(1.04)', offset: 0.54 },
        { transform: 'rotate(-3deg) scaleY(0.96)', offset: 0.78 },
        { transform: 'rotate(0deg) scaleY(1)' }
      ],
      {
        duration: 360,
        easing: 'ease-out'
      }
    );

    safeAnimate(
      appleHopRef.current,
      [
        { transform: 'translate(0px, 0px) rotate(0deg)', offset: 0 },
        { transform: 'translate(-5px, -4px) rotate(-16deg)', offset: 0.28 },
        { transform: 'translate(-11.5px, 23px) rotate(-32deg)', offset: 0.62 },
        { transform: 'translate(-13.5px, 19px) rotate(-39deg)', offset: 0.8 },
        { transform: HOPPED_APPLE_FINAL_TRANSFORM, offset: 1 }
      ],
      {
        duration: 420,
        easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
        fill: 'forwards'
      }
    );

    safeAnimate(
      appleShadowRef.current,
      [
        { transform: 'translate(0px, 0px) scaleX(1)', opacity: 0.4, offset: 0 },
        { transform: 'translate(-5px, 8px) scaleX(0.74)', opacity: 0.26, offset: 0.28 },
        { transform: 'translate(-11.5px, 22px) scaleX(1.04)', opacity: 0.4, offset: 0.62 },
        { transform: `${HOPPED_APPLE_SHADOW_TRANSFORM} scaleX(1)`, opacity: 0.4, offset: 1 }
      ],
      {
        duration: 420,
        easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
        fill: 'forwards'
      }
    );
  }, [safeAnimate]);

  const triggerCollapseDust = useCallback(() => {
    const puffSpecs = [
      { el: collapseDust0Ref.current, dx: -18, dy: -14, scale: 1.55, dur: 350, delay: 0 },
      { el: collapseDust1Ref.current, dx: -6, dy: -18, scale: 1.7, dur: 380, delay: 10 },
      { el: collapseDust2Ref.current, dx: 8, dy: -20, scale: 1.65, dur: 370, delay: 14 },
      { el: collapseDust3Ref.current, dx: 16, dy: -15, scale: 1.5, dur: 340, delay: 20 },
      { el: collapseDust4Ref.current, dx: 22, dy: -10, scale: 1.4, dur: 330, delay: 26 }
    ];

    puffSpecs.forEach((spec) => {
      safeAnimate(
        spec.el,
        [
          { opacity: 0, transform: 'translate(0px, 4px) scale(0.35)', offset: 0 },
          {
            opacity: 0.94,
            transform: `translate(${(spec.dx * 0.36).toFixed(1)}px, ${(spec.dy * 0.42).toFixed(1)}px) scale(${(spec.scale * 0.82).toFixed(2)})`,
            offset: 0.2
          },
          {
            opacity: 0.72,
            transform: `translate(${(spec.dx * 0.72).toFixed(1)}px, ${(spec.dy * 0.76).toFixed(1)}px) scale(${(spec.scale * 0.96).toFixed(2)})`,
            offset: 0.56
          },
          {
            opacity: 0,
            transform: `translate(${spec.dx}px, ${spec.dy}px) scale(${spec.scale})`,
            offset: 1
          }
        ],
        {
          duration: spec.dur,
          delay: spec.delay,
          easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)'
        }
      );
    });
  }, [safeAnimate]);

  useEffect(() => {
    if (stage.eventSeq === prevEventSeqRef.current) {
      return;
    }
    prevEventSeqRef.current = stage.eventSeq;
    cancelAllAnimations();
    setStaticLost(false);

    if (stage.lastEvent === 'reset') {
      setImpacted(false);
      setCollapsed(false);
      setShowStars(false);
      setShowBonk(false);
      return;
    }

    if (stage.outcome === 'lose') {
      if (prefersReducedMotion()) {
        setStaticLost(true);
        setImpacted(true);
        setCollapsed(true);
        setShowStars(true);
        setShowBonk(false);
        if (!mutedRef.current) {
          playCartoonBonk();
        }
        return;
      }

      setImpacted(false);
      setCollapsed(false);
      setShowStars(false);
      setShowBonk(false);

      if (!mutedRef.current) {
        playBranchSnap();
      }

      safeAnimate(
        branchSpringRef.current,
        [
          { transform: 'rotate(0deg)' },
          { transform: 'rotate(-4.8deg)', offset: 0.26 },
          { transform: 'rotate(1.6deg)', offset: 0.58 },
          { transform: 'rotate(-0.7deg)', offset: 0.8 },
          { transform: 'rotate(0deg)' }
        ],
        {
          duration: 480,
          easing: 'ease-out'
        }
      );

      triggerSplinters(1.25);

      safeAnimate(
        durianFallRef.current,
        [
          { transform: 'translate(10px, 11px) rotate(-14deg)' },
          { transform: 'translate(11px, 8px) rotate(-15.5deg)', offset: 0.5 },
          { transform: 'translate(10px, 11px) rotate(-14deg)' }
        ],
        {
          duration: 105,
          easing: 'ease-in-out',
          fill: 'forwards'
        }
      );

      safeAnimate(
        durianFallRef.current,
        [
          { transform: 'translate(10px, 11px) rotate(-14deg)' },
          { transform: 'translate(0px, 124px) rotate(6deg)' }
        ],
        {
          delay: 105,
          duration: IMPACT_DELAY_MS - 105,
          easing: 'cubic-bezier(0.55, 0.055, 0.675, 0.19)',
          fill: 'forwards'
        }
      );

      scheduleTimer(() => {
        setImpacted(true);
        setShowBonk(true);

        if (!mutedRef.current) {
          playCartoonBonk();
        }

        safeAnimate(
          newtonHeadSquashRef.current,
          [
            { transform: 'scale(1, 1) translateY(0px)', offset: 0 },
            { transform: 'scale(1.12, 0.86) translateY(3px)', offset: 0.42 },
            { transform: 'scale(1, 1) translateY(0px)', offset: 1 }
          ],
          {
            duration: 100,
            easing: 'ease-out'
          }
        );

        safeAnimate(
          stageSceneRef.current,
          [
            { transform: 'translate(0px, 0px)' },
            { transform: 'translate(-4.5px, 3.5px)', offset: 0.2 },
            { transform: 'translate(4.5px, -2.5px)', offset: 0.42 },
            { transform: 'translate(-3px, 2px)', offset: 0.65 },
            { transform: 'translate(2px, -1px)', offset: 0.84 },
            { transform: 'translate(0px, 0px)' }
          ],
          {
            duration: 160,
            easing: 'linear'
          }
        );

        safeAnimate(
          durianFallRef.current,
          [
            { transform: 'translate(0px, 124px) rotate(6deg)', offset: 0 },
            { transform: 'translate(54px, 74px) rotate(82deg)', offset: 0.18 },
            { transform: 'translate(108px, 102px) rotate(172deg)', offset: 0.36 },
            { transform: 'translate(170px, 326px) rotate(292deg)', offset: 0.62 },
            { transform: 'translate(184px, 296px) rotate(342deg)', offset: 0.78 },
            { transform: 'translate(194px, 328px) rotate(374deg)', offset: 0.92 },
            { transform: FALLEN_DURIAN_FINAL_TRANSFORM, offset: 1 }
          ],
          {
            duration: 640,
            easing: 'linear',
            fill: 'forwards'
          }
        );

        safeAnimate(
          newtonBookRef.current,
          [
            { transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)', offset: 0 },
            { transform: 'translate(6px, -12px) rotate(12deg) scale(1, 1)', offset: 0.16 },
            { transform: 'translate(-4px, 10px) rotate(26deg) scale(0.99, 0.96)', offset: 0.36 },
            { transform: 'translate(-27px, 50px) rotate(24deg) scale(0.96, 0.9)', offset: 0.6 },
            { transform: 'translate(-51px, 94px) rotate(13deg) scale(0.94, 0.76)', offset: 0.82 },
            { transform: 'translate(-53px, 89px) rotate(10deg) scale(0.92, 0.82)', offset: 0.91 },
            { transform: COLLAPSED_BOOK_TRANSFORM, offset: 1 }
          ],
          {
            duration: 470,
            easing: 'linear',
            fill: 'forwards'
          }
        );

        safeAnimate(
          bookShadowRef.current,
          [
            { opacity: 0, transform: 'scale(0.65)' },
            { opacity: 0.36, transform: 'scale(1)' }
          ],
          {
            delay: 350,
            duration: 140,
            easing: 'ease-out',
            fill: 'forwards'
          }
        );

        safeAnimate(
          newtonRigRef.current,
          [
            { transform: 'translate(0px, 0px) scaleY(1)', offset: 0 },
            { transform: 'translate(14px, 2px) scaleY(1)', offset: 0.25 },
            { transform: 'translate(39px, 6.5px) scaleY(1)', offset: 0.56 },
            { transform: 'translate(56px, 12.5px) scaleY(0.965)', offset: 0.75 },
            { transform: 'translate(56px, 8.8px) scaleY(1.015)', offset: 0.88 },
            { transform: COLLAPSED_RIG_TRANSFORM, offset: 1 }
          ],
          {
            delay: COLLAPSE_START_OFFSET_MS,
            duration: COLLAPSE_COMPLETE_OFFSET_MS - COLLAPSE_START_OFFSET_MS,
            easing: 'linear',
            fill: 'forwards'
          }
        );

        safeAnimate(
          bodyShadowRef.current,
          [
            { transform: 'translate(0px, 0px) scale(1, 1)', offset: 0 },
            { transform: 'translate(-18px, -1px) scale(1.48, 1.06)', offset: 0.78 },
            { transform: COLLAPSED_BODY_SHADOW_TRANSFORM, offset: 1 }
          ],
          {
            delay: COLLAPSE_START_OFFSET_MS,
            duration: 440,
            easing: 'cubic-bezier(0.32, 0, 0.2, 1)',
            fill: 'forwards'
          }
        );

        safeAnimate(
          seatedShoeShadowsRef.current,
          [{ opacity: 1 }, { opacity: 0 }],
          {
            delay: COLLAPSE_START_OFFSET_MS,
            duration: 180,
            easing: 'ease-out',
            fill: 'forwards'
          }
        );

        safeAnimate(
          upperBodyRef.current,
          [
            { transform: 'rotate(0deg)', offset: 0 },
            { transform: 'rotate(-14deg)', offset: 0.24 },
            { transform: 'rotate(-46deg)', offset: 0.54 },
            { transform: 'rotate(-78.5deg)', offset: 0.78 },
            { transform: 'rotate(-74.5deg)', offset: 0.9 },
            { transform: COLLAPSED_UPPER_BODY_TRANSFORM, offset: 1 }
          ],
          {
            delay: COLLAPSE_START_OFFSET_MS,
            duration: 460,
            easing: 'linear',
            fill: 'forwards'
          }
        );

        safeAnimate(
          newtonHeadRef.current,
          [
            { transform: 'rotate(0deg)', offset: 0 },
            { transform: 'rotate(8deg)', offset: 0.24 },
            { transform: 'rotate(26deg)', offset: 0.54 },
            { transform: 'rotate(46deg)', offset: 0.78 },
            { transform: 'rotate(42deg)', offset: 0.9 },
            { transform: COLLAPSED_HEAD_TRANSFORM, offset: 1 }
          ],
          {
            delay: COLLAPSE_START_OFFSET_MS,
            duration: 460,
            easing: 'linear',
            fill: 'forwards'
          }
        );

        safeAnimate(
          nearLegRef.current,
          [
            { transform: 'rotate(0deg)', offset: 0 },
            { transform: 'rotate(4deg)', offset: 0.3 },
            { transform: 'rotate(18.5deg)', offset: 0.78 },
            { transform: COLLAPSED_NEAR_LEG_TRANSFORM, offset: 1 }
          ],
          {
            delay: COLLAPSE_START_OFFSET_MS,
            duration: 450,
            easing: 'linear',
            fill: 'forwards'
          }
        );

        safeAnimate(
          nearCalfRef.current,
          [
            { transform: 'rotate(0deg)', offset: 0 },
            { transform: 'rotate(-15deg)', offset: 0.26 },
            { transform: 'rotate(-50deg)', offset: 0.58 },
            { transform: 'rotate(-77deg)', offset: 0.8 },
            { transform: COLLAPSED_NEAR_CALF_TRANSFORM, offset: 1 }
          ],
          {
            delay: COLLAPSE_START_OFFSET_MS,
            duration: 460,
            easing: 'linear',
            fill: 'forwards'
          }
        );

        safeAnimate(
          farLegRef.current,
          [
            { transform: 'rotate(0deg)', offset: 0 },
            { transform: 'rotate(1deg)', offset: 0.3 },
            { transform: 'rotate(4deg)', offset: 0.78 },
            { transform: COLLAPSED_FAR_LEG_TRANSFORM, offset: 1 }
          ],
          {
            delay: COLLAPSE_START_OFFSET_MS,
            duration: 450,
            easing: 'linear',
            fill: 'forwards'
          }
        );

        safeAnimate(
          farCalfRef.current,
          [
            { transform: 'rotate(0deg)', offset: 0 },
            { transform: 'rotate(-14deg)', offset: 0.26 },
            { transform: 'rotate(-47deg)', offset: 0.58 },
            { transform: 'rotate(-73deg)', offset: 0.8 },
            { transform: COLLAPSED_FAR_CALF_TRANSFORM, offset: 1 }
          ],
          {
            delay: COLLAPSE_START_OFFSET_MS,
            duration: 460,
            easing: 'linear',
            fill: 'forwards'
          }
        );

        safeAnimate(
          farArmRef.current,
          [
            { transform: 'rotate(0deg)', offset: 0 },
            { transform: 'rotate(18deg)', offset: 0.3 },
            { transform: 'rotate(68deg)', offset: 0.78 },
            { transform: 'rotate(62deg)', offset: 0.9 },
            { transform: COLLAPSED_FAR_ARM_TRANSFORM, offset: 1 }
          ],
          {
            delay: COLLAPSE_START_OFFSET_MS,
            duration: 470,
            easing: 'linear',
            fill: 'forwards'
          }
        );

        safeAnimate(
          nearArmRef.current,
          [
            { transform: 'rotate(0deg)', offset: 0 },
            { transform: 'rotate(34deg)', offset: 0.28 },
            { transform: 'rotate(88deg)', offset: 0.58 },
            { transform: 'rotate(140deg)', offset: 0.8 },
            { transform: 'rotate(132deg)', offset: 0.91 },
            { transform: COLLAPSED_NEAR_ARM_TRANSFORM, offset: 1 }
          ],
          {
            delay: COLLAPSE_START_OFFSET_MS,
            duration: 470,
            easing: 'linear',
            fill: 'forwards'
          }
        );

        scheduleTimer(() => {
          triggerGroundImpact();
        }, GROUND_IMPACT_OFFSET_MS);

        scheduleTimer(() => {
          triggerCollapseDust();
        }, COLLAPSE_LANDING_OFFSET_MS);

        scheduleTimer(() => {
          setShowStars(true);
        }, COLLAPSE_STARS_OFFSET_MS);

        scheduleTimer(() => {
          setCollapsed(true);
        }, COLLAPSE_COMPLETE_OFFSET_MS);

        scheduleTimer(() => {
          setShowBonk(false);
        }, 720);
      }, IMPACT_DELAY_MS);

      return;
    }

    if (stage.outcome === 'win') {
      setImpacted(false);
      setCollapsed(false);
      setShowStars(false);
      setShowBonk(false);

      if (!mutedRef.current) {
        playWinChime();
      }

      safeAnimate(
        newtonHeadSquashRef.current,
        [
          { transform: 'translateY(0px) rotate(0deg)' },
          { transform: 'translateY(-2.5px) rotate(-1.5deg)', offset: 0.45 },
          { transform: 'translateY(0px) rotate(0deg)' }
        ],
        {
          duration: 320,
          easing: 'ease-out'
        }
      );
      return;
    }

    if (stage.lastEvent === 'wrong' && stage.outcome === 'playing') {
      setImpacted(false);
      setCollapsed(false);
      setShowStars(false);
      setShowBonk(false);

      if (!mutedRef.current) {
        playWoodCrack(stage.damageRatio);
      }

      const kick = 6.5 + stage.damageRatio * 15;
      safeAnimate(
        pendulumRef.current,
        [
          { transform: 'rotate(0deg)', offset: 0 },
          { transform: `rotate(${(-kick).toFixed(2)}deg)`, offset: 0.16 },
          { transform: `rotate(${(kick * 0.56).toFixed(2)}deg)`, offset: 0.4 },
          { transform: `rotate(${(-kick * 0.32).toFixed(2)}deg)`, offset: 0.65 },
          { transform: `rotate(${(kick * 0.14).toFixed(2)}deg)`, offset: 0.84 },
          { transform: 'rotate(0deg)', offset: 1 }
        ],
        {
          duration: Math.round(580 + stage.damageRatio * 180),
          easing: 'ease-out'
        }
      );

      triggerSplinters(stage.damageRatio);

      if (stage.damageRatio >= 0.5) {
        safeAnimate(
          newtonHeadSquashRef.current,
          [
            { transform: 'translateY(0px) rotate(0deg)' },
            { transform: 'translateY(2px) rotate(-1.6deg)', offset: 0.35 },
            { transform: 'translateY(0px) rotate(0deg)' }
          ],
          {
            duration: 220,
            easing: 'ease-out'
          }
        );
      }
      return;
    }

    if (stage.lastEvent === 'correct' && stage.outcome === 'playing') {
      safeAnimate(
        newtonHeadSquashRef.current,
        [
          { transform: 'translateY(0px) rotate(0deg)' },
          { transform: 'translateY(-1px) rotate(-1.4deg)', offset: 0.25 },
          { transform: 'translateY(1.8px) rotate(2.4deg)', offset: 0.58 },
          { transform: 'translateY(0px) rotate(0deg)' }
        ],
        {
          duration: 280,
          easing: 'ease-out'
        }
      );
      safeAnimate(
        newtonBrowsRef.current,
        [
          { transform: 'translateY(0px)' },
          { transform: 'translateY(-2.4px)', offset: 0.38 },
          { transform: 'translateY(0px)' }
        ],
        {
          duration: 260,
          easing: 'ease-out'
        }
      );
    }
  }, [
    stage.eventSeq,
    stage.lastEvent,
    stage.outcome,
    stage.damageRatio,
    cancelAllAnimations,
    safeAnimate,
    scheduleTimer,
    triggerSplinters,
    triggerCollapseDust,
    triggerGroundImpact
  ]);

  useEffect(() => {
    if (!showStars || staticLost) {
      return;
    }
    safeAnimate(
      orbitStarsRef.current,
      [
        { opacity: 0, transform: 'scale(0.72)' },
        { opacity: 1, transform: 'scale(1)' }
      ],
      {
        duration: 240,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards'
      }
    );
  }, [showStars, staticLost, safeAnimate]);

  useEffect(() => {
    if (!showBonk) {
      return;
    }
    safeAnimate(
      bonkRef.current,
      [
        { transform: 'scale(0.35)', opacity: 0, offset: 0 },
        { transform: 'scale(1.12)', opacity: 1, offset: 0.18 },
        { transform: 'scale(1)', opacity: 1, offset: 0.68 },
        { transform: 'scale(1.06)', opacity: 0, offset: 1 }
      ],
      {
        duration: 680,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards'
      }
    );
  }, [showBonk, safeAnimate]);

  useEffect(() => {
    if (stage.outcome !== 'win') {
      return;
    }
    safeAnimate(
      lightbulbRef.current,
      [
        { transform: 'scale(0.45)', opacity: 0, offset: 0 },
        { transform: 'scale(1.12)', opacity: 1, offset: 0.55 },
        { transform: 'scale(1)', opacity: 1, offset: 1 }
      ],
      {
        duration: 380,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
      }
    );
  }, [stage.outcome, safeAnimate]);

  useEffect(() => {
    return () => {
      cancelAllAnimations();
    };
  }, [cancelAllAnimations]);

  const isSnapped = stage.outcome === 'lose';
  const isWin = stage.outcome === 'win';
  const isPlaying = stage.outcome === 'playing';
  const isCritical =
    isPlaying &&
    stage.maxWrong > 0 &&
    stage.wrongCount === stage.maxWrong - 1;
  const isNearCritical =
    isPlaying &&
    stage.maxWrong > 0 &&
    stage.wrongCount === stage.maxWrong - 2;
  const isTense = isPlaying && stage.damageRatio >= 0.5 && !isCritical;

  const damage = isSnapped ? 1 : Math.min(0.95, Math.max(0, stage.damageRatio));
  const hasTear = damage > 0.001;
  const tearDepth = hasTear ? 2.6 + damage * 10.6 : 0;
  const apexX = -STEM_HALF_W + tearDepth;
  const openHalf = hasTear ? 1.7 + damage * 5.8 : 0;
  const sagY = damage * 10.2 + (isCritical ? 2.5 : isNearCritical ? 1.0 : 0);
  const restTiltDeg = -(damage * 6.2);

  let hingeDeg = 0;
  if (isCritical) {
    hingeDeg = -13.5;
  } else if (isNearCritical) {
    hingeDeg = -7.5;
  } else if (damage >= 0.45) {
    hingeDeg = -((damage - 0.45) / 0.55) * 4.5;
  }

  const uMid1X = (-STEM_HALF_W + tearDepth * 0.28).toFixed(2);
  const uMid1Y = (NOTCH_Y - openHalf * 0.78).toFixed(2);
  const uMid2X = (-STEM_HALF_W + tearDepth * 0.58).toFixed(2);
  const uMid2Y = (NOTCH_Y - openHalf * 0.4).toFixed(2);

  const lMid1X = (-STEM_HALF_W + tearDepth * 0.32).toFixed(2);
  const lMid1Y = (NOTCH_Y + openHalf * 0.72).toFixed(2);
  const lMid2X = (-STEM_HALF_W + tearDepth * 0.62).toFixed(2);
  const lMid2Y = (NOTCH_Y + openHalf * 0.36).toFixed(2);

  const upperMaskCutoutPath = hasTear
    ? `M -24 ${(NOTCH_Y - openHalf - 4).toFixed(2)} L ${(-STEM_HALF_W).toFixed(2)} ${(NOTCH_Y - openHalf).toFixed(2)} L ${uMid1X} ${uMid1Y} L ${uMid2X} ${uMid2Y} L ${apexX.toFixed(2)} ${NOTCH_Y} L ${apexX.toFixed(2)} ${(NOTCH_Y + sagY + 20).toFixed(2)} L -24 ${(NOTCH_Y + sagY + 20).toFixed(2)} Z`
    : '';

  const lowerMaskCutoutPath = hasTear
    ? `M -24 -10 L ${apexX.toFixed(2)} -10 L ${apexX.toFixed(2)} ${NOTCH_Y} L ${lMid2X} ${lMid2Y} L ${lMid1X} ${lMid1Y} L ${(-STEM_HALF_W).toFixed(2)} ${(NOTCH_Y + openHalf).toFixed(2)} L -24 ${(NOTCH_Y + openHalf + 4).toFixed(2)} Z`
    : '';

  const upperTearLipPath = hasTear
    ? `M ${(-STEM_HALF_W).toFixed(2)} ${(NOTCH_Y - openHalf).toFixed(2)} L ${uMid1X} ${uMid1Y} L ${uMid2X} ${uMid2Y} L ${apexX.toFixed(2)} ${NOTCH_Y}`
    : '';

  const lowerTearLipPath = hasTear
    ? `M ${(-STEM_HALF_W).toFixed(2)} ${(NOTCH_Y + openHalf).toFixed(2)} L ${lMid1X} ${lMid1Y} L ${lMid2X} ${lMid2Y} L ${apexX.toFixed(2)} ${NOTCH_Y}`
    : '';

  const lowerStemTransform = `translate(0, ${sagY.toFixed(2)}) rotate(${hingeDeg.toFixed(2)}, ${apexX.toFixed(2)}, ${NOTCH_Y})`;
  const fallenDurianInitialTransform =
    isSnapped && staticLost
      ? FALLEN_DURIAN_FINAL_TRANSFORM
      : 'translate(10px, 11px) rotate(-14deg)';

  const isBracing = isCritical || (isSnapped && !impacted);
  const isCollapsedPose = collapsed || staticLost;

  const torsoClass = isBracing
    ? 'newton-torso newton-torso--hunched'
    : 'newton-torso';

  const armsClass = isBracing
    ? 'newton-arms-pose newton-arms-pose--defensive'
    : 'newton-arms-pose';

  const bookClass = isBracing
    ? 'newton-book-pose newton-book-pose--defensive'
    : 'newton-book-pose';

  const headPoseClass = isBracing
    ? 'newton-head-pose newton-head-pose--critical'
    : isTense
      ? 'newton-head-pose newton-head-pose--tense'
      : 'newton-head-pose';

  const stageClass = isSnapped ? 'newton-stage newton-stage--lost' : 'newton-stage';

  return (
    <section
      className={stageClass}
      aria-label="Newton and the durian animation stage"
      data-testid="newton-stage"
      data-outcome={stage.outcome}
      data-wrong-count={String(stage.wrongCount)}
      data-max-wrong={String(stage.maxWrong)}
      data-damage-ratio={stage.damageRatio.toFixed(4)}
      data-last-event={stage.lastEvent}
      data-event-seq={String(stage.eventSeq)}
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
        className="newton-svg"
        viewBox="0 0 440 600"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Sir Isaac Newton sitting beneath a durian tree"
      >
        <defs>
          <linearGradient
            id="orchardSkyGrad"
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="-160"
            x2="0"
            y2="460"
          >
            <stop offset="0%" stopColor="#cfe0e8" />
            <stop offset="56%" stopColor="#dce6e1" />
            <stop offset="100%" stopColor="#e6eadc" />
          </linearGradient>

          <radialGradient id="sunGlowGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#faf2d4" stopOpacity="0.82" />
            <stop offset="55%" stopColor="#f4e9c4" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#f4e9c4" stopOpacity="0" />
          </radialGradient>

          <linearGradient
            id="meadowGrad"
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="445"
            x2="0"
            y2="780"
          >
            <stop offset="0%" stopColor="#9ab87b" />
            <stop offset="48%" stopColor="#85a466" />
            <stop offset="100%" stopColor="#6d8c50" />
          </linearGradient>

          <linearGradient id="trunkGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#4c3523" />
            <stop offset="28%" stopColor="#644630" />
            <stop offset="68%" stopColor="#7c593e" />
            <stop offset="90%" stopColor="#936d4d" />
            <stop offset="100%" stopColor="#5d412c" />
          </linearGradient>

          <linearGradient id="trunkCrownShade" x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor="#261910" stopOpacity="0.52" />
            <stop offset="52%" stopColor="#2f2014" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#2f2014" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="branchGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#926c4d" />
            <stop offset="48%" stopColor="#704f36" />
            <stop offset="100%" stopColor="#4f3724" />
          </linearGradient>

          <linearGradient id="branchCollarBlend" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#7b583d" stopOpacity="1" />
            <stop offset="60%" stopColor="#7b583d" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#7b583d" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="canopyBackGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b552f" />
            <stop offset="100%" stopColor="#4a683c" />
          </linearGradient>

          <linearGradient id="canopyMidGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4f703f" />
            <stop offset="58%" stopColor="#5d7f4a" />
            <stop offset="100%" stopColor="#6c8d53" />
          </linearGradient>

          <linearGradient id="stemWoodGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#5c3f29" />
            <stop offset="50%" stopColor="#846042" />
            <stop offset="100%" stopColor="#543823" />
          </linearGradient>

          <radialGradient id="durianRindGrad" cx="68%" cy="30%" r="68%">
            <stop offset="0%" stopColor="#dbe465" />
            <stop offset="54%" stopColor="#9aa92c" />
            <stop offset="100%" stopColor="#606f1a" />
          </radialGradient>

          <radialGradient id="durianCoreGrad" cx="68%" cy="30%" r="68%">
            <stop offset="0%" stopColor="#e4ed78" />
            <stop offset="52%" stopColor="#a5b632" />
            <stop offset="100%" stopColor="#68781e" />
          </radialGradient>

          <linearGradient
            id="coatGrad"
            gradientUnits="userSpaceOnUse"
            x1="226"
            y1="446"
            x2="188"
            y2="496"
          >
            <stop offset="0%" stopColor="#3c465c" stopOpacity="0.62" />
            <stop offset="55%" stopColor="#323c52" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#283042" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="wigGrad" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#faf6ec" />
            <stop offset="52%" stopColor="#e8e2d5" />
            <stop offset="100%" stopColor="#cbc4b6" />
          </linearGradient>

          <linearGradient id="bookPageLeftGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f5efe0" />
            <stop offset="76%" stopColor="#f1ead8" />
            <stop offset="100%" stopColor="#dfd5be" />
          </linearGradient>

          <linearGradient id="bookPageRightGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#e2d8c2" />
            <stop offset="22%" stopColor="#f6f0e2" />
            <stop offset="100%" stopColor="#fbf6ea" />
          </linearGradient>

          <radialGradient id="bulbHaloGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffef8a" stopOpacity="0.82" />
            <stop offset="55%" stopColor="#ffe066" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#ffe066" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="appleGrad" cx="62%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#e7655c" />
            <stop offset="62%" stopColor="#c23c34" />
            <stop offset="100%" stopColor="#8d241e" />
          </radialGradient>

          <mask
            id={upperMaskId}
            data-testid="stem-tear-mask-upper"
            maskUnits="userSpaceOnUse"
            x="-30"
            y="-10"
            width="60"
            height="80"
          >
            <rect x="-30" y="-10" width="60" height="80" fill="#ffffff" />
            {hasTear && <path d={upperMaskCutoutPath} fill="#000000" />}
          </mask>

          <mask
            id={lowerMaskId}
            data-testid="stem-tear-mask-lower"
            maskUnits="userSpaceOnUse"
            x="-30"
            y="-10"
            width="60"
            height="80"
          >
            <rect x="-30" y="-10" width="60" height="80" fill="#ffffff" />
            {hasTear && <path d={lowerMaskCutoutPath} fill="#000000" />}
          </mask>
        </defs>

        <g ref={stageSceneRef} className="newton-scene">
          <rect x="-1400" y="-360" width="3240" height="860" fill="url(#orchardSkyGrad)" />

          <circle cx="362" cy="84" r="96" fill="url(#sunGlowGrad)" />
          <circle cx="362" cy="84" r="24" fill="#f8f1d4" opacity="0.68" />

          <g opacity="0.62" fill="#f5f2e8">
            <g className="newton-cloud--far">
              <path d="M 232 62 C 232 51 246 44 258 49 C 265 40 284 40 291 51 C 302 51 310 59 308 68 L 228 68 C 226 65 229 62 232 62 Z" />
            </g>
            <g className="newton-cloud--near">
              <path d="M 326 164 C 326 156 336 151 345 154 C 351 147 366 147 371 155 C 380 155 386 161 384 168 L 322 168 C 321 166 323 164 326 164 Z" />
            </g>
          </g>

          <path
            d="M -1400 416 Q -1100 372 -800 412 Q -510 464 -320 432 Q 60 368 260 406 T 760 398 T 1300 418 T 1840 402 L 1840 540 L -1400 540 Z"
            fill="#c9d5b8"
          />
          <path
            d="M -1400 430 Q -1130 394 -860 434 Q -535 486 -320 456 Q 110 396 310 426 T 760 424 T 1300 434 T 1840 424 L 1840 560 L -1400 560 Z"
            fill="#b3c59d"
          />

          <path
            d="M -1400 462 Q -1100 442 -840 466 Q -527 489 -320 470 Q 95 432 285 450 T 760 456 T 1300 458 T 1840 466 L 1840 1040 L -1400 1040 Z"
            fill="url(#meadowGrad)"
          />

          <g stroke="#638448" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.56">
            <path d="M 382 486 Q 384 477 389 473" />
            <path d="M 386 487 Q 391 479 396 477" />
            <path d="M 412 532 Q 414 523 418 520" />
            <path d="M 358 518 Q 361 511 365 508" />
            <path d="M 308 516 Q 311 508 315 505" />
          </g>

          <ellipse cx="86" cy="548" rx="112" ry="20" fill="#54713b" opacity="0.36" />
          <ellipse cx="122" cy="546" rx="11" ry="3.2" fill="#4d6836" opacity="0.36" />
          <ellipse
            ref={bookShadowRef}
            cx="252"
            cy="583"
            rx="34"
            ry="7"
            fill="#4a6533"
            opacity={isCollapsedPose ? 0.36 : 0}
            style={{ transformOrigin: '252px 583px' }}
          />
          <ellipse
            ref={fallenShadowRef}
            cx="393"
            cy="583"
            rx="40"
            ry="8.5"
            fill="#4a6533"
            opacity={isSnapped && staticLost ? 0.38 : 0}
            style={{ transformOrigin: '393px 583px' }}
          />

          <g
            ref={impactGrassRef}
            className="newton-impact-grass"
            style={{ transformOrigin: '364px 558px' }}
            stroke="#5a7b40"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          >
            <path d="M 350 560 Q 348 549 343 544" />
            <path d="M 356 561 Q 357 549 362 544" />
            <path d="M 366 562 Q 364 551 360 546" />
            <path d="M 374 561 Q 378 551 384 547" />
            <path d="M 398 560 Q 402 550 408 547" />
          </g>

          <g className="newton-tree-canopy-back">
            <path
              d="M -118 42 C -112 -22 -74 -68 -22 -86 C 18 -102 72 -108 122 -96 C 170 -84 212 -60 232 -28 C 246 -6 240 18 220 30 C 208 48 184 60 158 60 C 146 80 120 94 92 94 C 72 108 40 114 14 104 C -10 118 -44 118 -68 102 C -94 102 -114 82 -118 42 Z"
              fill="url(#canopyBackGrad)"
              stroke={INK}
              strokeWidth="1.4"
              strokeOpacity="0.65"
              strokeLinejoin="round"
            />
            <g className="newton-breeze--back">
              {renderDurianLeaves(BACK_CANOPY_LEAVES)}
            </g>
          </g>

          <g className="newton-tree-trunk">
            <path
              d="M 28 -18 C 25 56 23 158 26 266 C 28 362 24 446 10 498 C 0 526 -14 536 -28 544 C -18 552 0 554 16 546 C 28 552 46 556 60 548 C 76 558 100 560 118 549 C 136 552 156 547 172 536 C 156 510 144 468 136 410 C 128 340 123 245 123 145 C 124 128 129 114 131 102 C 127 84 124 48 124 -18 Z"
              fill="url(#trunkGrad)"
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M 28 24 L 124 24 C 124 60 127 86 130 102 C 127 114 124 128 123 148 C 96 164 62 184 25 204 C 24 146 26 84 28 24 Z"
              fill="url(#trunkCrownShade)"
            />
            <path
              d="M 26 116 C 58 104 92 98 126 106 C 123 128 118 148 108 164 C 82 174 52 186 25 198 Z"
              fill="#261910"
              opacity="0.16"
            />
            <path
              d="M 121 154 C 121 248 126 340 134 408 C 141 462 152 502 167 531"
              fill="none"
              stroke="#c7a078"
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.42"
            />
            <path
              d="M 60 547 C 66 520 72 486 78 456 C 84 488 94 522 114 548"
              fill="#583d29"
              opacity="0.34"
            />
            <path
              d="M 16 545 C 28 524 38 494 44 452"
              fill="none"
              stroke={INK}
              strokeWidth="1.9"
              strokeLinecap="round"
              opacity="0.54"
            />
            <path
              d="M 52 152 C 56 244 54 340 48 432 C 44 476 34 516 14 542"
              fill="none"
              stroke="#47301f"
              strokeWidth="1.9"
              strokeLinecap="round"
              opacity="0.56"
            />
            <path
              d="M 82 162 C 78 264 82 362 90 444 C 96 488 106 520 118 544"
              fill="none"
              stroke="#47301f"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.55"
            />
            <path
              d="M 104 166 C 102 252 108 344 120 426 C 128 474 142 508 162 534"
              fill="none"
              stroke="#a8815d"
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity="0.48"
            />
            <path
              d="M 68 486 C 72 512 72 534 62 547"
              fill="none"
              stroke="#977252"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.38"
            />
            <path
              d="M 66 286 C 63 274 71 268 75 280 C 78 292 71 304 66 294 Z"
              fill="#493220"
              opacity="0.45"
            />
            <path
              d="M 70 278 C 72 284 71 290 68 293"
              fill="none"
              stroke="#8c6749"
              strokeWidth="1.1"
              strokeLinecap="round"
              opacity="0.45"
            />
            <g stroke="#5e7f44" strokeWidth="1.7" strokeLinecap="round" fill="none">
              <path d="M 8 552 Q 6 543 2 539" />
              <path d="M 14 553 Q 15 544 19 540" />
              <path d="M 55 554 Q 54 545 50 541" />
              <path d="M 60 554 Q 63 546 67 543" />
              <path d="M 108 556 Q 111 547 115 544" />
            </g>
          </g>

          <g transform="translate(110, 108)">
            <g ref={branchSpringRef} style={{ transformOrigin: '0px 0px' }}>
              <path
                d="M 122 -5 C 146 -13 172 -25 198 -29 L 200 -24 C 176 -18 152 -6 130 2 Z"
                fill="url(#branchGrad)"
                stroke={INK}
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path
                d="M 164 -16 C 176 -14 186 -10 194 -6 L 192 -3 C 182 -6 172 -9 160 -12 Z"
                fill="#5e412b"
                stroke={INK}
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <path
                d="M 166 5 C 180 12 192 17 204 18 L 202 22 C 188 21 174 16 158 9 Z"
                fill="#5a3e29"
                stroke={INK}
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M -6 -24 C 14 -20 38 -14 68 -10 C 102 -7 134 -9 166 -2 C 188 3 206 10 225 16 L 223 20 C 203 16 184 11 162 9 C 134 7 112 10 101 12 C 97 15 91 15 87 12 C 58 13 30 18 10 29 C 3 32 -4 32 -8 28 Z"
                fill="url(#branchGrad)"
              />
              <path
                d="M -8 -24 L 22 -18 L 22 24 L -8 29 Z"
                fill="url(#branchCollarBlend)"
              />
              <path
                d="M 12 -19 C 30 -15 50 -12 68 -10 C 102 -7 134 -9 166 -2 C 188 3 206 10 225 16 L 223 20 C 203 16 184 11 162 9 C 134 7 112 10 101 12 C 97 15 91 15 87 12 C 58 13 32 17 12 28"
                fill="none"
                stroke={INK}
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M 2 -14 C 10 -4 10 12 2 23"
                fill="none"
                stroke="#4a3220"
                strokeWidth="1.4"
                strokeLinecap="round"
                opacity="0.44"
              />
              <path
                d="M 6 -10 C 12 -2 12 10 6 19"
                fill="none"
                stroke="#9b7554"
                strokeWidth="1.1"
                strokeLinecap="round"
                opacity="0.34"
              />
              <path
                d="M 12 -10 C 52 -6 104 -4 162 1 C 184 4 202 10 216 15"
                fill="none"
                stroke="#b58d68"
                strokeWidth="1.6"
                strokeLinecap="round"
                opacity="0.52"
              />
              <path
                d="M 16 10 C 48 6 78 6 118 4"
                fill="none"
                stroke="#452f1e"
                strokeWidth="1.4"
                strokeLinecap="round"
                opacity="0.42"
              />
              <g className="newton-breeze--branch">
                {renderDurianLeaves(BRANCH_LEAVES)}
              </g>

              {isSnapped && (
                <g transform="translate(94, 4)">
                  <path
                    d="M -7.5 -4 L 7.5 -4 L 7 15 L 2.2 18 L -1 14 L -4.2 19 L -7.5 14 Z"
                    fill="url(#stemWoodGrad)"
                    stroke={INK}
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M -6.5 14 L -4.2 19 L -1 14 L 2.2 18 L 6.4 15"
                    fill="none"
                    stroke="#dfc496"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                </g>
              )}
            </g>
          </g>

          <g className="newton-tree-canopy-front">
            <path
              d="M -104 22 C -96 -34 -58 -74 -8 -86 C 36 -96 88 -94 132 -78 C 174 -62 204 -36 212 -8 C 216 14 198 32 174 36 C 162 54 136 64 110 60 C 92 74 62 80 38 72 C 14 84 -20 84 -44 70 C -74 74 -100 54 -104 22 Z"
              fill="url(#canopyMidGrad)"
              stroke={INK}
              strokeWidth="1.4"
              strokeOpacity="0.58"
              strokeLinejoin="round"
            />
            <path
              d="M -46 -32 C -26 -58 14 -72 52 -66 C 72 -62 86 -48 94 -34 C 78 -20 56 -10 28 -10 C 6 -8 -18 -2 -36 -10 C -48 -16 -52 -24 -46 -32 Z"
              fill="#6a8b51"
              opacity="0.82"
            />
            <path
              d="M 52 -68 C 86 -78 130 -72 162 -52 C 186 -36 198 -14 192 8 C 184 22 164 30 144 26 C 122 32 98 22 86 6 C 68 8 52 -6 46 -26 C 40 -46 42 -60 52 -68 Z"
              fill="#759557"
              opacity="0.86"
            />
            <path
              d="M 102 -54 C 128 -58 158 -46 176 -26 C 186 -12 184 6 168 14 C 150 22 128 16 116 4 C 98 4 86 -10 88 -26 C 88 -42 94 -50 102 -54 Z"
              fill="#8ca969"
              opacity="0.8"
            />
            <g className="newton-breeze--front">
              {renderDurianLeaves(FRONT_CANOPY_LEAVES)}
            </g>
          </g>

          <g id="durian-pivot" transform="translate(204, 112)">
            <g ref={pendulumRef} style={{ transformOrigin: '0px 0px' }}>
              {!isSnapped ? (
                <g transform={`rotate(${restTiltDeg.toFixed(2)})`}>
                  {!hasTear ? (
                    <g className="newton-stem-intact">
                      <path
                        d="M -7.5 0 L 7.5 0 L 7 45 L -7 45 Z"
                        fill="url(#stemWoodGrad)"
                        stroke={INK}
                        strokeWidth="1.7"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M -2.2 4 L -2.2 38 M 2.6 6 L 2.3 37"
                        stroke="#4b321e"
                        strokeWidth="1.1"
                        strokeLinecap="round"
                        opacity="0.48"
                      />
                    </g>
                  ) : (
                    <>
                      <g className="newton-stem-upper" mask={`url(#${upperMaskId})`}>
                        <path
                          d={`M -7.5 0 L 7.5 0 L 7.3 ${(NOTCH_Y + sagY + 2).toFixed(2)} L -7.5 ${(NOTCH_Y + sagY + 2).toFixed(2)} Z`}
                          fill="url(#stemWoodGrad)"
                        />
                        <path
                          d={`M -2 4 L -2 ${(NOTCH_Y + sagY).toFixed(2)} M 2.6 5 L 2.4 ${(NOTCH_Y + sagY).toFixed(2)}`}
                          stroke="#4b321e"
                          strokeWidth="1.05"
                          strokeLinecap="round"
                          opacity="0.45"
                        />
                        <path
                          d={`M -7.5 0 L -7.5 ${(NOTCH_Y + sagY + 2).toFixed(2)} M 7.5 0 L 7.3 ${(NOTCH_Y + sagY + 2).toFixed(2)}`}
                          fill="none"
                          stroke={INK}
                          strokeWidth="1.7"
                          strokeLinecap="round"
                        />
                      </g>
                      <g className="newton-stem-splinters-upper">
                        <path
                          d={upperTearLipPath}
                          fill="none"
                          stroke="#dfc496"
                          strokeWidth="1.05"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <line
                          x1={apexX.toFixed(2)}
                          y1={NOTCH_Y}
                          x2={apexX.toFixed(2)}
                          y2={(NOTCH_Y + sagY).toFixed(2)}
                          stroke="#d8ba88"
                          strokeWidth="0.95"
                          strokeLinecap="round"
                        />
                        <line
                          x1={(-STEM_HALF_W + tearDepth * 0.44).toFixed(2)}
                          y1={(NOTCH_Y - openHalf * 0.52).toFixed(2)}
                          x2={(-STEM_HALF_W + tearDepth * 0.66).toFixed(2)}
                          y2={(NOTCH_Y - openHalf * 0.24).toFixed(2)}
                          stroke="#c8a775"
                          strokeWidth="0.85"
                          strokeLinecap="round"
                        />
                      </g>
                    </>
                  )}

                  <g transform={hasTear ? lowerStemTransform : undefined}>
                    <g
                      className={isCritical ? 'newton-durian--tremble' : undefined}
                      style={{ transformOrigin: '0px 40px' }}
                    >
                      {hasTear && (
                        <>
                          <g className="newton-stem-lower" mask={`url(#${lowerMaskId})`}>
                            <path
                              d={`M -7.5 ${(NOTCH_Y - 1).toFixed(2)} L 7.3 ${(NOTCH_Y - 1).toFixed(2)} L 7 45 L -7 45 Z`}
                              fill="url(#stemWoodGrad)"
                            />
                            <path
                              d={`M -2 ${NOTCH_Y + 3} L -2 40 M 2.5 ${NOTCH_Y + 2} L 2.3 40`}
                              stroke="#4b321e"
                              strokeWidth="1.05"
                              strokeLinecap="round"
                              opacity="0.45"
                            />
                            <path
                              d={`M -7.5 ${(NOTCH_Y - 1).toFixed(2)} L -7 45 M 7.3 ${(NOTCH_Y - 1).toFixed(2)} L 7 45`}
                              fill="none"
                              stroke={INK}
                              strokeWidth="1.7"
                              strokeLinecap="round"
                            />
                          </g>
                          <g className="newton-stem-splinters-lower">
                            <path
                              d={lowerTearLipPath}
                              fill="none"
                              stroke="#dfc496"
                              strokeWidth="1.05"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <line
                              x1={(-STEM_HALF_W + tearDepth * 0.36).toFixed(2)}
                              y1={(NOTCH_Y + openHalf * 0.64).toFixed(2)}
                              x2={(-STEM_HALF_W + tearDepth * 0.2).toFixed(2)}
                              y2={(NOTCH_Y + openHalf * 0.32).toFixed(2)}
                              stroke="#c8a775"
                              strokeWidth="0.85"
                              strokeLinecap="round"
                            />
                          </g>
                        </>
                      )}
                      {renderDurianFruit()}
                    </g>
                  </g>
                </g>
              ) : (
                <g
                  ref={durianFallRef}
                  style={{
                    transformOrigin: `0px ${DURIAN_CENTER_Y}px`,
                    transform: fallenDurianInitialTransform
                  }}
                >
                  <path
                    d="M -7.5 22 L -4.2 18 L -1 23 L 3.2 18 L 7 21 L 6.8 45 L -6.8 45 Z"
                    fill="url(#stemWoodGrad)"
                    stroke={INK}
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M -6.5 22 L -4.2 18 L -1 23 L 3.2 18 L 6.4 21"
                    fill="none"
                    stroke="#dfc496"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                  {renderDurianFruit()}
                </g>
              )}
            </g>

            <g transform="translate(-7.5, 20)">
              <polygon
                ref={splinter0Ref}
                points="0,-2 6,-1 4,3 -2,2"
                fill="#b89162"
                stroke={INK}
                strokeWidth="0.8"
                opacity="0"
              />
              <polygon
                ref={splinter1Ref}
                points="0,-1 5,-3 6,1 1,2"
                fill="#d6b687"
                stroke={INK}
                strokeWidth="0.8"
                opacity="0"
              />
              <polygon
                ref={splinter2Ref}
                points="-1,-2 4,-2 3,2 -2,1"
                fill="#8e6742"
                stroke={INK}
                strokeWidth="0.8"
                opacity="0"
              />
            </g>
          </g>

          <g className="newton-ground-dust" transform="translate(374, 580)" pointerEvents="none">
            <circle ref={dustLeftRef} cx="0" cy="0" r="10" fill="#efe9d8" stroke="#b9b09a" strokeWidth="1.1" opacity="0" />
            <circle ref={dustCenterRef} cx="0" cy="0" r="12" fill="#f3eee0" stroke="#c0b7a2" strokeWidth="1.1" opacity="0" />
            <circle ref={dustRightRef} cx="0" cy="0" r="9.5" fill="#ede6d4" stroke="#b9b09a" strokeWidth="1.1" opacity="0" />
          </g>

          <g className="newton-ignored-apple" transform="translate(328, 550)">
            <ellipse
              ref={appleShadowRef}
              cx="0"
              cy="11"
              rx="13"
              ry="4"
              fill="#4e6a36"
              opacity="0.4"
              style={{
                transformOrigin: '0px 11px',
                transform: isSnapped && staticLost ? HOPPED_APPLE_SHADOW_TRANSFORM : undefined
              }}
            />
            <g
              ref={appleHopRef}
              style={{
                transformOrigin: '0px 0px',
                transform: isSnapped && staticLost ? HOPPED_APPLE_FINAL_TRANSFORM : undefined
              }}
            >
              <path
                d="M 0 -9 C -7 -12 -13 -5 -12 3 C -11 10 -4 13 0 11 C 4 13 11 10 12 3 C 13 -5 7 -12 0 -9 Z"
                fill="url(#appleGrad)"
                stroke={INK}
                strokeWidth="1.5"
              />
              <ellipse
                cx="4.2"
                cy="-2.5"
                rx="2.6"
                ry="4.4"
                transform="rotate(18 4.2 -2.5)"
                fill="#f8b2ac"
                opacity="0.72"
              />
              <path
                d="M 0 -9 Q 2 -15 4 -17"
                fill="none"
                stroke={INK}
                strokeWidth="1.7"
                strokeLinecap="round"
              />
              <path
                d="M 2 -14 Q 9 -18 11 -12 Q 6 -10 2 -14 Z"
                fill="#6aaa64"
                stroke={INK}
                strokeWidth="1"
              />
            </g>
          </g>

          <g className="newton-quill-inkwell" transform="translate(122, 540)">
            <path
              d="M 0 -9 C -4 -20 -9 -31 -14 -40"
              fill="none"
              stroke="#786956"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M -4 -17 C -10 -24 -16 -33 -17 -43 C -9 -37 -4 -28 -2 -18 Z"
              fill="#f4efe0"
              stroke="#8f8370"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M -8 -25 L -13 -28 M -10 -31 L -15 -34"
              stroke="#cbc3b1"
              strokeWidth="0.9"
              strokeLinecap="round"
            />
            <path
              d="M -5 -7 L 5 -7 L 4 -3 C 7 -1 8 3 7 6 C 5 8 -5 8 -7 6 C -8 3 -7 -1 -4 -3 Z"
              fill="#2e3848"
              stroke={INK}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <ellipse cx="0" cy="-7" rx="5.2" ry="1.8" fill="#46546b" stroke={INK} strokeWidth="1.2" />
            <path
              d="M 2.5 -1 Q 4 2 2.5 4.8"
              fill="none"
              stroke="#8193b0"
              strokeWidth="1.3"
              strokeLinecap="round"
              opacity="0.72"
            />
          </g>

          <g className="newton-collapse-dust" pointerEvents="none">
            <circle
              ref={collapseDust0Ref}
              cx="178"
              cy="538"
              r="14"
              fill="#e6dfd0"
              stroke="#c2b8a3"
              strokeWidth="1.2"
              opacity="0"
              style={{ transformOrigin: '178px 538px' }}
            />
            <circle
              ref={collapseDust1Ref}
              cx="204"
              cy="543"
              r="18"
              fill="#e6dfd0"
              stroke="#c2b8a3"
              strokeWidth="1.2"
              opacity="0"
              style={{ transformOrigin: '204px 543px' }}
            />
            <circle
              ref={collapseDust2Ref}
              cx="230"
              cy="545"
              r="17"
              fill="#e6dfd0"
              stroke="#c2b8a3"
              strokeWidth="1.2"
              opacity="0"
              style={{ transformOrigin: '230px 545px' }}
            />
            <circle
              ref={collapseDust3Ref}
              cx="256"
              cy="544"
              r="15"
              fill="#e6dfd0"
              stroke="#c2b8a3"
              strokeWidth="1.2"
              opacity="0"
              style={{ transformOrigin: '256px 544px' }}
            />
            <circle
              ref={collapseDust4Ref}
              cx="280"
              cy="540"
              r="12"
              fill="#e6dfd0"
              stroke="#c2b8a3"
              strokeWidth="1.2"
              opacity="0"
              style={{ transformOrigin: '280px 540px' }}
            />
          </g>

          <g
            id="newton-rig"
            ref={newtonRigRef}
            className="newton-character newton-rig-joint"
            data-pose={isCollapsedPose ? 'collapsed' : impacted ? 'collapsing' : 'seated'}
            style={{
              transformOrigin: '246px 546px',
              transform: isCollapsedPose ? COLLAPSED_RIG_TRANSFORM : undefined
            }}
          >
            <ellipse
              ref={bodyShadowRef}
              className="newton-rig-joint"
              cx="216"
              cy="549"
              rx="60"
              ry="11"
              fill="#4f6b37"
              opacity="0.34"
              style={{
                transformOrigin: '216px 549px',
                transform: isCollapsedPose ? COLLAPSED_BODY_SHADOW_TRANSFORM : undefined
              }}
            />
            <g ref={seatedShoeShadowsRef} opacity={isCollapsedPose ? 0 : 1}>
              <ellipse cx="268" cy="548" rx="16" ry="3.8" fill="#4c6734" opacity="0.32" />
              <ellipse cx="255" cy="553" rx="18" ry="4.4" fill="#4a6533" opacity="0.36" />
            </g>

            <g id="newton-lower-body" className="newton-lower-body">
              <g
                id="newton-far-leg"
                ref={farLegRef}
                className="newton-leg-far newton-rig-joint"
                style={{
                  transformOrigin: '204px 514px',
                  transform: isCollapsedPose ? COLLAPSED_FAR_LEG_TRANSFORM : undefined
                }}
              >
                <g
                  id="newton-far-calf"
                  ref={farCalfRef}
                  className="newton-rig-joint"
                  style={{
                    transformOrigin: '242px 504px',
                    transform: isCollapsedPose ? COLLAPSED_FAR_CALF_TRANSFORM : undefined
                  }}
                >
                  <path
                    d="M 237 500 C 242 496 248 499 248 505 C 252 515 256 526 259 538 L 249 540 C 245 529 240 518 236 508 C 235 504 235 501 237 500 Z"
                    fill="#ded8c7"
                    stroke={INK}
                    strokeWidth="1.45"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M 248 537 C 252 533 257 533 262 536 C 269 538 277 539 281 543 C 282 546 280 547.5 276 547.5 L 252 547.5 C 248 546.5 246 541 248 537 Z"
                    fill="#2a2422"
                    stroke={INK}
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <rect
                    x="262"
                    y="537.5"
                    width="6.2"
                    height="5"
                    rx="1"
                    fill="none"
                    stroke="#cfa952"
                    strokeWidth="1.55"
                  />
                </g>

                <path
                  d="M 192 507 C 208 499 229 494 244 497 C 251 499 251 509 244 513 C 229 518 210 524 195 525 C 188 523 187 512 192 507 Z"
                  fill="#202736"
                  stroke={INK}
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                />
                <path
                  d="M 235 512 L 245 501 L 249 505 L 239 515 Z"
                  fill="#293144"
                  stroke={INK}
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
                <circle cx="243" cy="508" r="1.4" fill="#c9a552" />
              </g>

              <path
                d="M 162.5 509 C 176 501 202 502 216 516 C 213 534 200 544 182 544.5 C 171 545 166 544 164 540 C 162 532 162 521 162.5 509 Z"
                fill={COAT_BASE}
                stroke="none"
              />
              <path
                d="M 213 526 C 209 537 198 544 182 544.5"
                fill="none"
                stroke={INK}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              <g
                id="newton-near-leg"
                ref={nearLegRef}
                className="newton-leg-near newton-rig-joint"
                style={{
                  transformOrigin: '194px 522px',
                  transform: isCollapsedPose ? COLLAPSED_NEAR_LEG_TRANSFORM : undefined
                }}
              >
                <g
                  id="newton-near-calf"
                  ref={nearCalfRef}
                  className="newton-rig-joint"
                  style={{
                    transformOrigin: '233px 506px',
                    transform: isCollapsedPose ? COLLAPSED_NEAR_CALF_TRANSFORM : undefined
                  }}
                >
                  <path
                    d="M 227 503 C 232 498 239 500 239 506 C 242 518 246 530 249 543 L 238 544 C 235 533 230 522 226 510 C 225 506 226 504 227 503 Z"
                    fill="#ede7d7"
                    stroke={INK}
                    strokeWidth="1.45"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M 231 511 C 234 522 238 532 241 542"
                    fill="none"
                    stroke="#d6cfbe"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    opacity="0.7"
                  />
                  <path
                    d="M 237 542 C 241 537 247 537 252 540 C 260 542 267 543 270 547.5 C 271 550.5 269 552.5 264 552.5 L 240 552.5 C 236 551.5 235 546 237 542 Z"
                    fill="#2d2624"
                    stroke={INK}
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  <path d="M 239 550.5 L 247 550.5 L 247 552.5 L 239 552.5 Z" fill="#231c19" />
                  <rect
                    x="251.5"
                    y="541.5"
                    width="6.5"
                    height="5.2"
                    rx="1"
                    fill="none"
                    stroke="#d4af56"
                    strokeWidth="1.65"
                  />
                  <path
                    d="M 261 545.5 C 265 546.5 267 547.5 268 548.5"
                    fill="none"
                    stroke="#63584f"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                </g>

                <path
                  d="M 181 512 C 198 502 219 494 235 496 C 242 498 243 508 237 513 C 224 522 206 532 186 536 C 176 534 175 519 181 512 Z"
                  fill="#2b3346"
                  stroke={INK}
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M 192 511 C 206 504 220 500 231 501"
                  fill="none"
                  stroke="#4a5775"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  opacity="0.55"
                />
                <path
                  d="M 225 512 L 237 501 L 240 506 L 228 516 Z"
                  fill="#323c52"
                  stroke={INK}
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <circle cx="231" cy="510" r="1.45" fill="#d2ad57" />
                <circle cx="236" cy="506" r="1.45" fill="#d2ad57" />
              </g>

              <path
                d="M 162.5 509 C 175 504 191 507 202 518 C 204 526 201 536 191 542 C 178 545.5 167 544.5 164 540 C 162 533 162.1 522 162.5 509 Z"
                fill={COAT_BASE}
                stroke="none"
              />
              <path
                d="M 162.5 509 C 162.1 522 162 533 164 540 C 167 544.5 178 545.5 191 542 C 199 538 202.5 532 203 525"
                fill="none"
                stroke={INK}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M 169 539 C 177 541 186 540 194 536"
                fill="none"
                stroke="#3a455e"
                strokeWidth="1.3"
                strokeLinecap="round"
                opacity="0.65"
              />
            </g>

            <g
              id="newton-upper-body"
              ref={upperBodyRef}
              className="newton-rig-joint"
              style={{
                transformOrigin: '194px 516px',
                transform: isCollapsedPose ? COLLAPSED_UPPER_BODY_TRANSFORM : undefined
              }}
            >
              <g className={torsoClass}>
                <g className={isPlaying ? 'newton-breath' : undefined}>
                  <g
                    id="newton-far-arm"
                    ref={farArmRef}
                    className="newton-far-arm newton-rig-joint"
                    style={{
                      transformOrigin: '214px 462px',
                      transform: isCollapsedPose ? COLLAPSED_FAR_ARM_TRANSFORM : undefined
                    }}
                  >
                    <g className={armsClass}>
                      <path
                        d="M 205 456 C 216 452 244 458 273 466 L 269 479 C 245 475 220 473 205 472 C 200 468 200 460 205 456 Z"
                        fill="#212838"
                        stroke={INK}
                        strokeWidth="1.9"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 263 464 L 273 466 L 270 479 L 260 477 Z"
                        fill="#2b3549"
                        stroke={INK}
                        strokeWidth="1.35"
                        strokeLinejoin="round"
                      />
                      <circle cx="266.5" cy="472" r="1.45" fill="#c9a552" />
                      <path
                        d="M 271 464 C 276 463 280 465 282 469 C 283 473 281 478 278 480 C 274 481 270 480 269 476 Z"
                        fill="#f2ede0"
                        stroke="#918678"
                        strokeWidth="1.2"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 281 467 C 286 465 291 467 292 471 C 293 475 289 479 284 478 C 280 477 279 471 281 467 Z"
                        fill="#eac2a2"
                        stroke={INK}
                        strokeWidth="1.35"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 285 467 C 281 467 279 470 280 473 C 282 475 286 474 289 472"
                        fill="#f1cca9"
                        stroke={INK}
                        strokeWidth="1.15"
                        strokeLinecap="round"
                      />
                    </g>
                  </g>

                  <g className="newton-coat-upper">
                    <circle cx="194" cy="516" r="17" fill={COAT_BASE} stroke="none" />
                    <path
                      d="M 166 456 C 173 447 181 444 188 444 Q 203 448 218 445 C 223 446 226 452 227 460 C 229 476 226 498 218 516 C 212 524 203 528 192 528 C 178 528 166 521 162.5 509 C 163 492 163.5 474 166 456 Z"
                      fill={COAT_BASE}
                      stroke="none"
                    />
                    <path
                      d="M 166 456 C 173 447 181 444 188 444 Q 203 448 218 445 C 223 446 226 452 227 460 C 229 476 226 498 218 516 C 212 524 203 528 192 528 C 178 528 166 521 162.5 509 C 163 492 163.5 474 166 456 Z"
                      fill="url(#coatGrad)"
                      stroke="none"
                    />
                    <path
                      d="M 162.5 509 C 163 492 163.5 474 166 456 C 173 447 181 444 188 444"
                      fill="none"
                      stroke={INK}
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M 218 445 C 223 446 226 452 227 460 C 229 476 226 498 218 516"
                      fill="none"
                      stroke={INK}
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M 218 450 C 224 458 226 474 224 494"
                      fill="none"
                      stroke="#5a6885"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      opacity="0.45"
                    />
                    <path
                      d="M 203 475 L 201 520"
                      stroke={INK}
                      strokeWidth="1.65"
                      strokeLinecap="round"
                      opacity="0.82"
                    />
                    <circle cx="209" cy="486" r="2.4" fill="#cfa954" />
                    <circle cx="208" cy="499" r="2.4" fill="#cfa954" />
                    <circle cx="207" cy="512" r="2.4" fill="#cfa954" />

                    <path
                      d="M 188 444 Q 203 449 218 445 L 214 456 L 192 456 Z"
                      fill="#1c2230"
                    />
                    <g className="newton-cravat">
                      <path
                        d="M 191 446 Q 203 451 215 446 L 211 460 Q 207 464 209 467 Q 205 471 203 474 Q 201 471 197 467 Q 199 464 195 460 Z"
                        fill="#f6f2e7"
                        stroke="#9c9284"
                        strokeWidth="1.25"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 194 453 Q 203 458 212 453 M 196.5 460 Q 203 465 209.5 460"
                        fill="none"
                        stroke="#c7beae"
                        strokeWidth="1.25"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 203 450 L 203 471"
                        fill="none"
                        stroke="#cfc6b6"
                        strokeWidth="1"
                        strokeLinecap="round"
                        opacity="0.55"
                      />
                    </g>
                    <path
                      d="M 185 443 C 189 445 193 447 195 452 L 202 475 C 194 471 186 463 181 454 C 181 449 182 445 185 443 Z"
                      fill="#313b52"
                      stroke={INK}
                      strokeWidth="1.55"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M 220 444 C 216 446 213 448 211 453 L 204 475 C 211 471 218 464 222 455 C 222 450 222 446 220 444 Z"
                      fill="#36425c"
                      stroke={INK}
                      strokeWidth="1.55"
                      strokeLinejoin="round"
                    />
                  </g>

                  <g
                    id="newton-near-arm"
                    ref={nearArmRef}
                    className="newton-near-arm newton-rig-joint"
                    style={{
                      transformOrigin: '176px 464px',
                      transform: isCollapsedPose ? COLLAPSED_NEAR_ARM_TRANSFORM : undefined
                    }}
                  >
                    <g className={armsClass}>
                      <circle cx="176" cy="464" r="10.2" fill="#273042" />
                      <path
                        d="M 166.5 464 C 166 476 168 486 175 491 C 184 496 196 495 206 492 L 207 478 C 197 480 188 481 183 478 C 182 473 183 468 184.5 464 C 184.5 457.5 180.5 454 176 454 C 170.5 454 166.8 458.2 166.5 464 Z"
                        fill="#273042"
                        stroke={INK}
                        strokeWidth="1.95"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 194 479 L 207 478 L 206 493 L 193 494 Z"
                        fill="#313c52"
                        stroke={INK}
                        strokeWidth="1.45"
                        strokeLinejoin="round"
                      />
                      <circle cx="200" cy="486" r="1.6" fill="#d1ab55" />
                      <path
                        d="M 206 477 C 211 476 215 478 216 481 C 218 484 217 489 215 492 C 213 494 209 495 205 494 Z"
                        fill="#f5f1e6"
                        stroke="#9c9284"
                        strokeWidth="1.25"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 209 481 Q 212 486 209 491"
                        fill="none"
                        stroke="#cbc4b5"
                        strokeWidth="1.1"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 214 480 C 219 478 224 481 225 486 C 226 490 222 494 216 493 C 212 492 211 485 214 480 Z"
                        fill="#f2ccb0"
                        stroke={INK}
                        strokeWidth="1.35"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 214 482 C 218 479 222 479 223 482 C 223 485 219 486 215 486"
                        fill="#f4d2b8"
                        stroke={INK}
                        strokeWidth="1.15"
                        strokeLinecap="round"
                      />
                    </g>
                  </g>

                  <g
                    id="newton-head"
                    ref={newtonHeadRef}
                    className="newton-rig-joint"
                    style={{
                      transformOrigin: '203px 449px',
                      transform: isCollapsedPose ? COLLAPSED_HEAD_TRANSFORM : undefined
                    }}
                  >
                    <g className={headPoseClass}>
                      <g
                        ref={newtonHeadSquashRef}
                        className="newton-rig-joint"
                        style={{ transformOrigin: '203px 449px' }}
                      >
                        <path
                          className="newton-hair-back"
                          d="M 167 416 C 161 430 163 453 175 460 C 182 462 189 456 190 448 L 217 448 C 218 456 225 462 232 460 C 244 453 246 430 240 416 Z"
                          fill="#d5d0c4"
                          stroke={INK}
                          strokeWidth="1.7"
                          strokeOpacity="0.82"
                        />

                        <path
                          d="M 197.5 438 L 208.5 438 L 208.5 449 C 208.5 452 197.5 452 197.5 449 Z"
                          fill="#e9c09f"
                        />
                        <path
                          d="M 197.5 442 Q 203 447 208.5 442 L 208.5 446.5 Q 203 450 197.5 446.5 Z"
                          fill="#c79573"
                          opacity="0.5"
                        />

                        <ellipse
                          cx="204"
                          cy="423"
                          rx="20.5"
                          ry="22.5"
                          fill="#f3d2b6"
                          stroke={INK}
                          strokeWidth="1.8"
                        />
                        <path
                          d="M 188 411 C 184 422 187 435 198 442 C 190 436 188 424 191 412 Z"
                          fill="#d8a886"
                          opacity="0.34"
                        />
                        <path
                          d="M 218 408 C 222 415 223 425 220 433"
                          fill="none"
                          stroke="#fce8d2"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                          opacity="0.62"
                        />
                        <ellipse cx="192.5" cy="429" rx="4.3" ry="2.5" fill="#e6a88f" opacity="0.55" />
                        <ellipse cx="215.5" cy="429" rx="4.3" ry="2.5" fill="#e6a88f" opacity="0.55" />

                        <path
                          d="M 204 420 Q 207.5 425 203.2 428.2"
                          fill="none"
                          stroke="#8a6044"
                          strokeWidth="1.55"
                          strokeLinecap="round"
                        />

                        {impacted ? (
                          <g className="newton-face-bonked" stroke={INK} strokeLinecap="round">
                            <path d="M 192.5 415.5 L 199.5 422.5 M 199.5 415.5 L 192.5 422.5" strokeWidth="2.4" />
                            <path d="M 208.5 415.5 L 215.5 422.5 M 215.5 415.5 L 208.5 422.5" strokeWidth="2.4" />
                            <path
                              d="M 196 435 Q 200 431 204 435 Q 208 439 212 434"
                              fill="none"
                              strokeWidth="2.1"
                            />
                          </g>
                        ) : isWin ? (
                          <g className="newton-face-win" stroke={INK} fill="none" strokeLinecap="round">
                            <path d="M 191 411 Q 196 407 200 410" strokeWidth="1.8" />
                            <path d="M 208 410 Q 212 407 217 411" strokeWidth="1.8" />
                            <path d="M 192 420 Q 196 415 200 420" strokeWidth="2.2" />
                            <path d="M 208 420 Q 212 415 216 420" strokeWidth="2.2" />
                            <path d="M 195 433 Q 204 440 213 433" strokeWidth="2.2" />
                          </g>
                        ) : isBracing ? (
                          <g className="newton-face-critical">
                            <g ref={newtonBrowsRef}>
                              <path
                                d="M 190 413 Q 196 408 201 411"
                                fill="none"
                                stroke={INK}
                                strokeWidth="2.1"
                                strokeLinecap="round"
                              />
                              <path
                                d="M 207 411 Q 212 408 218 413"
                                fill="none"
                                stroke={INK}
                                strokeWidth="2.1"
                                strokeLinecap="round"
                              />
                            </g>
                            <g className="newton-eyes-blink">
                              <circle cx="196" cy="420" r="4.2" fill="#f7f4ec" stroke={INK} strokeWidth="1.4" />
                              <circle cx="212" cy="420" r="4.2" fill="#f7f4ec" stroke={INK} strokeWidth="1.4" />
                              <circle cx="196" cy="417.3" r="2" fill={INK} />
                              <circle cx="212" cy="417.3" r="2" fill={INK} />
                            </g>
                            <ellipse
                              cx="204"
                              cy="435"
                              rx="4.1"
                              ry="3.1"
                              fill="#753a32"
                              stroke={INK}
                              strokeWidth="1.5"
                            />
                          </g>
                        ) : isTense ? (
                          <g className="newton-face-tense">
                            <g ref={newtonBrowsRef}>
                              <path
                                d="M 189.5 410.5 L 201.5 414"
                                stroke={INK}
                                strokeWidth="2.2"
                                strokeLinecap="round"
                              />
                              <path
                                d="M 218.5 410.5 L 206.5 414"
                                stroke={INK}
                                strokeWidth="2.2"
                                strokeLinecap="round"
                              />
                            </g>
                            <g className="newton-eyes-blink">
                              <circle cx="196" cy="420" r="3.9" fill="#f7f4ec" stroke={INK} strokeWidth="1.35" />
                              <circle cx="212" cy="420" r="3.9" fill="#f7f4ec" stroke={INK} strokeWidth="1.35" />
                              <circle cx="196" cy="417.6" r="1.9" fill={INK} />
                              <circle cx="212" cy="417.6" r="1.9" fill={INK} />
                            </g>
                            <path
                              d="M 198 435 Q 204 432.5 210 435"
                              fill="none"
                              stroke={INK}
                              strokeWidth="2"
                              strokeLinecap="round"
                            />
                          </g>
                        ) : (
                          <g className="newton-face-calm">
                            <g ref={newtonBrowsRef}>
                              <path
                                d="M 191 412 Q 196 410 200 412"
                                fill="none"
                                stroke={INK}
                                strokeWidth="1.8"
                                strokeLinecap="round"
                              />
                              <path
                                d="M 208 412 Q 212 410 217 412"
                                fill="none"
                                stroke={INK}
                                strokeWidth="1.8"
                                strokeLinecap="round"
                              />
                            </g>
                            <g className="newton-eyes-blink">
                              <circle cx="196" cy="420" r="3.4" fill="#f7f4ec" stroke={INK} strokeWidth="1.25" />
                              <circle cx="212" cy="420" r="3.4" fill="#f7f4ec" stroke={INK} strokeWidth="1.25" />
                              <circle cx="197.2" cy="421.4" r="1.8" fill={INK} />
                              <circle cx="213.2" cy="421.4" r="1.8" fill={INK} />
                            </g>
                            <path
                              d="M 198 433.5 Q 204 437.5 211 433.5"
                              fill="none"
                              stroke={INK}
                              strokeWidth="1.9"
                              strokeLinecap="round"
                            />
                          </g>
                        )}

                        <g className="newton-hair">
                          <path
                            d="M 204 388 C 194 381 178 386 175 400 C 166 404 163 416 169 425 C 163 433 164 445 172 452 C 168 459 175 466 184 461 C 189 455 188 444 186 433 C 185 420 187 409 196 403 C 200 401 203 399 204 396 C 205 399 208 401 212 403 C 221 409 223 420 222 433 C 220 444 219 455 224 461 C 233 466 240 459 236 452 C 244 445 245 433 239 425 C 245 416 242 404 233 400 C 230 386 214 381 204 388 Z"
                            fill="url(#wigGrad)"
                            stroke={INK}
                            strokeWidth="1.8"
                            strokeOpacity="0.86"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M 210 387 C 221 387 229 393 232 402"
                            fill="none"
                            stroke="#fffdf7"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                            opacity="0.78"
                          />
                          <path
                            d="M 171 413 Q 178 410 184 416 M 168 429 Q 176 426 183 432 M 169 444 Q 177 441 184 447"
                            fill="none"
                            stroke="#968b7d"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                          <path
                            d="M 237 413 Q 230 410 224 416 M 240 429 Q 232 426 225 432 M 239 444 Q 231 441 224 447"
                            fill="none"
                            stroke="#968b7d"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                          <path
                            d="M 204 388 L 204 396"
                            stroke="#968b7d"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                          />
                          {impacted && (
                            <g className="newton-hair-ruffle" fill="none" strokeLinecap="round">
                              <path d="M 188 386 Q 183 380 177 383" stroke="#f6f1e4" strokeWidth="2.8" />
                              <path d="M 188 386 Q 183 380 177 383" stroke={INK} strokeWidth="1.25" strokeOpacity="0.82" />
                              <path d="M 218 385 Q 224 379 230 382" stroke="#f6f1e4" strokeWidth="2.8" />
                              <path d="M 218 385 Q 224 379 230 382" stroke={INK} strokeWidth="1.25" strokeOpacity="0.82" />
                              <path d="M 166 416 Q 160 414 162 420" stroke="#f4efe2" strokeWidth="2.5" />
                              <path d="M 166 416 Q 160 414 162 420" stroke={INK} strokeWidth="1.2" strokeOpacity="0.8" />
                              <path d="M 241 417 Q 247 415 245 421" stroke="#f4efe2" strokeWidth="2.5" />
                              <path d="M 241 417 Q 247 415 245 421" stroke={INK} strokeWidth="1.2" strokeOpacity="0.8" />
                              <path d="M 240 439 Q 246 441 243 447" stroke="#f4efe2" strokeWidth="2.5" />
                              <path d="M 240 439 Q 246 441 243 447" stroke={INK} strokeWidth="1.2" strokeOpacity="0.8" />
                            </g>
                          )}
                        </g>

                        {isBracing && (
                          <g className="newton-sweat" transform="translate(231, 408)">
                            <path
                              d="M 0 -8 C 4 -1.5 5.5 2 5.5 5.5 A 5.5 5.5 0 1 1 -5.5 5.5 C -5.5 2 -4 -1.5 0 -8 Z"
                              fill="#62b5ee"
                              stroke="#2b5f85"
                              strokeWidth="1.4"
                            />
                            <ellipse cx="-1.8" cy="4.2" rx="1.4" ry="2.3" fill="#f7f4ec" opacity="0.86" />
                          </g>
                        )}
                      </g>
                    </g>
                  </g>
                </g>
              </g>
            </g>

            <g
              id="newton-book"
              ref={newtonBookRef}
              className="newton-rig-joint"
              style={{
                transformOrigin: '250px 470px',
                transform: isCollapsedPose ? COLLAPSED_BOOK_TRANSFORM : undefined
              }}
            >
              <g transform="translate(250, 470)">
                <g className={bookClass}>
                  <g className={isPlaying ? 'newton-book-breath' : undefined}>
                    <g className="newton-open-book">
                      <path
                        d="M -40 -10 L 0 -6 L 36 -20 L 40 7 L 2 23 L -36 13 Z"
                        fill="#633720"
                        stroke={INK}
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M -35 7 C -23 4 -10 6 2 15 L 2 20 C -10 11 -23 9 -35 11 Z"
                        fill="#d8ceba"
                        stroke="#7e705b"
                        strokeWidth="1.1"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 2 15 C 13 5 26 1 36 3 L 36 7 C 26 6 13 10 2 20 Z"
                        fill="#cfc4ae"
                        stroke="#7e705b"
                        strokeWidth="1.1"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M -37 -13 C -24 -18 -11 -17 0 -8 L 2 15 C -10 5 -23 3 -35 7 Z"
                        fill="url(#bookPageLeftGrad)"
                        stroke="#7e705b"
                        strokeWidth="1.4"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 0 -8 C 11 -19 24 -23 34 -21 L 36 3 C 25 1 13 5 2 15 Z"
                        fill="url(#bookPageRightGrad)"
                        stroke="#7e705b"
                        strokeWidth="1.4"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 4 -11 C 13 -19 24 -22 33 -20"
                        fill="none"
                        stroke="#fffcf2"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        opacity="0.72"
                      />
                      <line x1="0" y1="-8" x2="2" y2="15" stroke="#9b8c74" strokeWidth="1.4" />
                      <g stroke="#8e8270" strokeWidth="1.15" strokeLinecap="round" fill="none">
                        <path d="M -30 -9 Q -19 -12 -8 -7" strokeWidth="1.4" stroke="#6f6556" />
                        <path d="M -30 -4.5 Q -18 -7 -6 -2.5" />
                        <path d="M -29 -0.5 Q -18 -3 -6 1.5" />
                        <path d="M -28 3.5 Q -18 1.5 -8 5" />
                      </g>
                      <g transform="translate(18, -6) rotate(-13)">
                        <text
                          x="0"
                          y="0"
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="800"
                          fontFamily="Inter, Helvetica Neue, Arial, sans-serif"
                          fill={INK}
                        >
                          F=ma
                        </text>
                        <line x1="-11" y1="4.5" x2="11" y2="4.5" stroke="#988c79" strokeWidth="1.1" strokeLinecap="round" />
                        <line x1="-8" y1="8.2" x2="9" y2="8.2" stroke="#a89c88" strokeWidth="1" strokeLinecap="round" />
                      </g>
                    </g>
                  </g>
                </g>
              </g>
            </g>
          </g>

          {showStars && (
            <g className="newton-orbit-stars" transform="translate(184, 422)">
              <g
                ref={orbitStarsRef}
                style={{
                  transformOrigin: '0px 0px',
                  opacity: staticLost ? 1 : 0
                }}
              >
                <ellipse
                  cx="0"
                  cy="0"
                  rx="33"
                  ry="9"
                  fill="none"
                  stroke="#c9b458"
                  strokeWidth="1.4"
                  strokeDasharray="4 4"
                  opacity="0.75"
                />
                <g className="newton-orbit-star newton-orbit-star--knocked newton-orbit-star--1">
                  <polygon
                    points="0,-9 2.5,-3 9,-3 3.8,1 5.6,7.5 0,3.8 -5.6,7.5 -3.8,1 -9,-3 -2.5,-3"
                    fill="#ffd43b"
                    stroke={INK}
                    strokeWidth="1.15"
                    strokeLinejoin="round"
                  />
                </g>
                <g className="newton-orbit-star newton-orbit-star--knocked newton-orbit-star--2">
                  <polygon
                    points="0,-8 2.2,-2.5 8,-2.5 3.3,1 5,6.8 0,3.4 -5,6.8 -3.3,1 -8,-2.5 -2.2,-2.5"
                    fill="#ffe066"
                    stroke={INK}
                    strokeWidth="1.15"
                    strokeLinejoin="round"
                  />
                </g>
                <g className="newton-orbit-star newton-orbit-star--knocked newton-orbit-star--3">
                  <polygon
                    points="0,-7 2,-2.2 7,-2.2 2.9,0.9 4.4,5.9 0,3 -4.4,5.9 -2.9,0.9 -7,-2.2 -2,-2.2"
                    fill="#fff3a1"
                    stroke={INK}
                    strokeWidth="1.1"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
            </g>
          )}

          {isWin && (
            <g className="newton-lightbulb-wrap" transform="translate(204, 342)">
              <g ref={lightbulbRef} style={{ transformOrigin: '0px 0px' }}>
                <circle className="newton-bulb-halo" cx="0" cy="-4" r="42" fill="url(#bulbHaloGrad)" />
                <g stroke="#e6b800" strokeWidth="2.2" strokeLinecap="round">
                  <line x1="0" y1="-32" x2="0" y2="-38" />
                  <line x1="-21" y1="-23" x2="-27" y2="-29" />
                  <line x1="21" y1="-23" x2="27" y2="-29" />
                  <line x1="-29" y1="-4" x2="-36" y2="-4" />
                  <line x1="29" y1="-4" x2="36" y2="-4" />
                </g>
                <path
                  d="M -13 -8 C -13 -19 -7 -25 0 -25 C 7 -25 13 -19 13 -8 C 13 0 8 4 7 11 L -7 11 C -8 4 -13 0 -13 -8 Z"
                  fill="#fff28c"
                  stroke={INK}
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path
                  d="M -4 7 L -4 -2 Q 0 -7 4 -2 L 4 7"
                  fill="none"
                  stroke="#d98a00"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <rect
                  x="-6.5"
                  y="11"
                  width="13"
                  height="6"
                  rx="1.5"
                  fill="#b8bcc2"
                  stroke={INK}
                  strokeWidth="1.4"
                />
                <path d="M -4.5 17 L 4.5 17 L 2.5 21 L -2.5 21 Z" fill="#6f757e" />
              </g>
            </g>
          )}

          {showBonk && (
            <g transform="translate(204, 368)">
              <g ref={bonkRef} style={{ transformOrigin: '0px 0px' }}>
                <polygon
                  points={BONK_STARBURST_OUTER}
                  fill="#f2c844"
                  stroke={INK}
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                <polygon points={BONK_STARBURST_INNER} fill="#faf4dd" />
                <text
                  x="0"
                  y="6"
                  textAnchor="middle"
                  fontSize="16"
                  fontWeight="900"
                  letterSpacing="0.04em"
                  fontFamily="Inter, Helvetica Neue, Arial, sans-serif"
                  fill={INK}
                >
                  BONK!
                </text>
              </g>
            </g>
          )}
        </g>
      </svg>
    </section>
  );
}
