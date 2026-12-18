type AudioContextConstructor = typeof AudioContext;

let sharedContext: AudioContext | null = null;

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

function getReadyContext(): AudioContext | null {
  try {
    const AudioCtor = resolveAudioContextConstructor();
    if (!AudioCtor) {
      return null;
    }
    if (sharedContext === null) {
      sharedContext = new AudioCtor();
    }
    if (sharedContext.state === 'suspended') {
      void sharedContext.resume().catch(() => {});
    }
    return sharedContext;
  } catch {
    return null;
  }
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    const decay = Math.pow(1 - i / length, 1.8);
    data[i] = (Math.random() * 2 - 1) * decay;
  }
  return buffer;
}

export function playWoodCrack(damageRatio: number): void {
  const ctx = getReadyContext();
  if (!ctx) {
    return;
  }
  try {
    const now = ctx.currentTime;
    const intensity = 0.65 + Math.min(1, Math.max(0, damageRatio)) * 0.55;

    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 0.085);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150 + damageRatio * 650, now);
    filter.Q.setValueAtTime(2.4, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.24 * intensity, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.09);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175 + damageRatio * 45, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.075);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.16 * intensity, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  } catch {
    return;
  }
}

export function playBranchSnap(): void {
  const ctx = getReadyContext();
  if (!ctx) {
    return;
  }
  try {
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 0.11);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(900, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.32, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    noise.connect(hp);
    hp.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.115);

    const twang = ctx.createOscillator();
    twang.type = 'sine';
    twang.frequency.setValueAtTime(140, now + 0.02);
    twang.frequency.exponentialRampToValueAtTime(260, now + 0.13);
    twang.frequency.exponentialRampToValueAtTime(165, now + 0.24);

    const twangGain = ctx.createGain();
    twangGain.gain.setValueAtTime(0.001, now);
    twangGain.gain.linearRampToValueAtTime(0.14, now + 0.03);
    twangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    twang.connect(twangGain);
    twangGain.connect(ctx.destination);
    twang.start(now);
    twang.stop(now + 0.26);
  } catch {
    return;
  }
}

export function playCartoonBonk(): void {
  const ctx = getReadyContext();
  if (!ctx) {
    return;
  }
  try {
    const now = ctx.currentTime;

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(290, now);
    body.frequency.exponentialRampToValueAtTime(118, now + 0.16);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.34, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    body.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    body.start(now);
    body.stop(now + 0.21);

    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(560, now);
    overtone.frequency.exponentialRampToValueAtTime(220, now + 0.11);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.18, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    overtone.connect(overtoneGain);
    overtoneGain.connect(ctx.destination);
    overtone.start(now);
    overtone.stop(now + 0.13);

    const boing = ctx.createOscillator();
    boing.type = 'sine';
    boing.frequency.setValueAtTime(190, now + 0.12);
    boing.frequency.exponentialRampToValueAtTime(340, now + 0.26);
    boing.frequency.exponentialRampToValueAtTime(240, now + 0.36);

    const boingGain = ctx.createGain();
    boingGain.gain.setValueAtTime(0.001, now + 0.11);
    boingGain.gain.linearRampToValueAtTime(0.1, now + 0.14);
    boingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    boing.connect(boingGain);
    boingGain.connect(ctx.destination);
    boing.start(now + 0.11);
    boing.stop(now + 0.39);
  } catch {
    return;
  }
}

export function playWinChime(): void {
  const ctx = getReadyContext();
  if (!ctx) {
    return;
  }
  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.13, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.44);
    });
  } catch {
    return;
  }
}
