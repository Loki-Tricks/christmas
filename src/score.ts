// Time-synced 36-second 4-Scene orchestral cinema soundtrack for NOËL.
// Pure Web Audio API: procedural stereo concert-hall convolution reverb, detuned warm string ensemble,
// crystalline celesta & harp arpeggios, delicate sleigh-bell shimmer, and distant muffled firework blooms.

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface ScoreCue {
  id: string;
  time: number;
  kind: 'bell' | 'pad' | 'arp' | 'shimmer' | 'swell' | 'sleighbells' | 'firework';
  notes: number[];
  dur: number;
  vel: number;
}

const SCORE_CUES: ScoreCue[] = [
  // Scene 1: Celestial Nebula (0.0 - 7.5s)
  { id: 'sc1-pad1', time: 0.15, kind: 'pad', notes: [48, 55, 64], dur: 4.8, vel: 0.34 },
  { id: 'sc1-b1', time: 0.9, kind: 'bell', notes: [79], dur: 2.5, vel: 0.56 },
  { id: 'sc1-b2', time: 2.3, kind: 'bell', notes: [76], dur: 2.5, vel: 0.52 },
  { id: 'sc1-arp', time: 3.9, kind: 'arp', notes: [60, 64, 67, 72, 76, 79, 84], dur: 2.2, vel: 0.68 },
  { id: 'sc1-trans', time: 6.7, kind: 'swell', notes: [48, 60, 67, 72, 79, 88], dur: 2.8, vel: 0.88 },

  // Scene 2: Punchy Aurora Cloud Flight (7.5 - 13.0s)
  { id: 'sc2-pad1', time: 7.6, kind: 'pad', notes: [53, 60, 69, 72], dur: 5.4, vel: 0.48 },
  { id: 'sc2-arp1', time: 7.8, kind: 'arp', notes: [65, 69, 72, 77, 81, 84], dur: 1.9, vel: 0.74 },
  { id: 'sc2-jingle1', time: 8.4, kind: 'sleighbells', notes: [96, 100, 103], dur: 1.6, vel: 0.42 },
  { id: 'sc2-m1', time: 9.8, kind: 'bell', notes: [77, 81], dur: 1.8, vel: 0.78 },
  { id: 'sc2-arp2', time: 10.5, kind: 'arp', notes: [67, 71, 74, 79, 83, 86], dur: 1.9, vel: 0.76 },
  { id: 'sc2-jingle2', time: 10.9, kind: 'sleighbells', notes: [98, 101, 105], dur: 1.5, vel: 0.40 },
  { id: 'sc2-trans', time: 12.2, kind: 'swell', notes: [41, 53, 60, 69, 77, 84], dur: 3.0, vel: 0.90 },

  // Scene 3: Crystal Snowfall Sanctuary & Emerald Tree Growth (13.0 - 21.0s)
  { id: 'sc3-pad', time: 13.1, kind: 'pad', notes: [53, 60, 65, 69], dur: 8.0, vel: 0.44 },
  { id: 'sc3-arp1', time: 13.9, kind: 'arp', notes: [60, 65, 69, 72, 77, 81], dur: 2.2, vel: 0.66 },
  { id: 'sc3-arp2', time: 16.4, kind: 'arp', notes: [62, 67, 71, 74, 79, 83], dur: 2.2, vel: 0.72 },
  { id: 'sc3-arp3', time: 18.6, kind: 'arp', notes: [64, 67, 72, 76, 79, 84, 88], dur: 2.3, vel: 0.80 },
  { id: 'sc3-ignite', time: 20.1, kind: 'swell', notes: [41, 53, 60, 65, 69, 72, 77, 81, 89], dur: 5.2, vel: 0.96 },

  // Scene 4: Grand Finale — Orbiting Reindeer, Weeping-Willow Fireworks & Golden Title (21.0 - 36.0s)
  { id: 'sc4-pad1', time: 21.2, kind: 'pad', notes: [48, 55, 64, 72], dur: 6.2, vel: 0.48 },
  { id: 'sc4-fw1', time: 22.0, kind: 'firework', notes: [65, 72, 77, 81, 86], dur: 2.8, vel: 0.78 },
  { id: 'sc4-fw2', time: 23.2, kind: 'firework', notes: [67, 74, 79, 83], dur: 2.6, vel: 0.72 },
  { id: 'sc4-m1', time: 23.4, kind: 'bell', notes: [79], dur: 1.6, vel: 0.80 },
  { id: 'sc4-fw3', time: 24.4, kind: 'firework', notes: [60, 67, 72, 79, 88], dur: 3.0, vel: 0.82 },
  { id: 'sc4-jingle', time: 25.0, kind: 'sleighbells', notes: [96, 100, 103, 108], dur: 1.8, vel: 0.36 },
  { id: 'sc4-fw4', time: 25.6, kind: 'firework', notes: [62, 69, 74, 81], dur: 2.8, vel: 0.70 },
  { id: 'sc4-fw5', time: 26.8, kind: 'firework', notes: [60, 69, 72, 77, 84], dur: 3.2, vel: 0.80 },
  { id: 'sc4-pad2', time: 27.4, kind: 'pad', notes: [53, 60, 65, 69], dur: 9.2, vel: 0.44 },
  { id: 'sc4-fw6', time: 28.0, kind: 'firework', notes: [65, 72, 77, 84], dur: 2.8, vel: 0.68 },
  { id: 'sc4-m2', time: 28.8, kind: 'bell', notes: [77], dur: 2.1, vel: 0.78 },
  { id: 'sc4-fw7', time: 29.2, kind: 'firework', notes: [65, 72, 77, 81], dur: 2.8, vel: 0.66 },
  { id: 'sc4-m3', time: 30.4, kind: 'bell', notes: [76], dur: 1.9, vel: 0.72 },
  { id: 'sc4-m4', time: 32.0, kind: 'bell', notes: [72], dur: 2.8, vel: 0.74 },
  { id: 'sc4-final', time: 33.6, kind: 'shimmer', notes: [65, 72, 77, 81, 89], dur: 5.8, vel: 0.74 }
];

function createHallImpulse(ctx: AudioContext, durationSec = 2.8, decay = 2.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * durationSec);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1.0 - i / length, decay);
      const white = Math.random() * 2 - 1;
      // Softly lowpass the tail so the concert hall feels warm and silky, never metallic
      lp = lp * 0.72 + white * 0.28;
      data[i] = lp * env;
    }
  }
  return impulse;
}

export class CinemaScore {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private enabled = false;
  private fired = new Set<string>();
  private scheduledTimers: number[] = [];

  private ensureContext(): AudioContext {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();

    const master = ctx.createGain();
    master.gain.value = 0.60;

    // Lush Stereo Concert Hall Convolution Reverb
    const convolver = ctx.createConvolver();
    convolver.buffer = createHallImpulse(ctx, 2.7, 2.5);
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.52;
    const reverbLP = ctx.createBiquadFilter();
    reverbLP.type = 'lowpass';
    reverbLP.frequency.value = 3200;

    reverbSend.connect(convolver);
    convolver.connect(reverbLP);
    reverbLP.connect(master);

    // Subtle soft compressor to prevent any peak clipping during climaxes
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 3.5;

    master.connect(comp);
    comp.connect(ctx.destination);

    const streamDest = ctx.createMediaStreamDestination();
    comp.connect(streamDest);

    this.ctx = ctx;
    this.masterGain = master;
    this.reverbSend = reverbSend;
    this.streamDest = streamDest;
    return ctx;
  }

  private clearTimers(): void {
    for (const id of this.scheduledTimers) {
      window.clearTimeout(id);
    }
    this.scheduledTimers = [];
  }

  private defer(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      if (this.enabled) fn();
    }, ms);
    this.scheduledTimers.push(id);
  }

  public async enable(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    this.enabled = true;
    if (this.masterGain) {
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.60, now, 0.05);
    }
    return true;
  }

  public disable(): void {
    this.enabled = false;
    this.clearTimers();
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.04);
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public suspend(): void {
    this.clearTimers();
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public resume(currentTime?: number): void {
    if (!this.enabled || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (typeof currentTime === 'number') {
      this.resetTimeline(currentTime);
    }
  }

  public resetTimeline(currentTime = 0): void {
    this.clearTimers();
    this.fired.clear();
    for (const c of SCORE_CUES) {
      if (c.time < currentTime - 0.15) {
        this.fired.add(c.id);
      }
    }
  }

  public getAudioStream(): MediaStream | null {
    return this.streamDest ? this.streamDest.stream : null;
  }

  public update(filmTime: number): void {
    if (!this.enabled || !this.ctx || !this.masterGain || !this.reverbSend) return;
    for (const cue of SCORE_CUES) {
      if (!this.fired.has(cue.id) && filmTime >= cue.time && filmTime - cue.time < 0.45) {
        this.fired.add(cue.id);
        this.playCue(cue);
      }
    }
  }

  private playCue(cue: ScoreCue): void {
    if (cue.kind === 'bell') {
      cue.notes.forEach((n, idx) => this.playCelesta(n, cue.dur, cue.vel, (idx - 0.5) * 0.25));
    } else if (cue.kind === 'pad') {
      cue.notes.forEach((n, idx) => this.playStringPad(n, cue.dur, cue.vel, ((idx % 2) * 2 - 1) * 0.3));
    } else if (cue.kind === 'arp') {
      cue.notes.forEach((n, idx) => {
        const pan = -0.4 + (idx / Math.max(1, cue.notes.length - 1)) * 0.8;
        this.defer(idx * 128, () => this.playCelesta(n, cue.dur, cue.vel * (0.78 + idx * 0.04), pan));
      });
    } else if (cue.kind === 'sleighbells') {
      cue.notes.forEach((n, idx) => {
        this.defer(idx * 95, () => this.playCelesta(n, 0.75, cue.vel * 0.45, (idx - 1) * 0.4));
        this.defer(idx * 95 + 160, () => this.playCelesta(n + 2, 0.55, cue.vel * 0.30, (1 - idx) * 0.4));
      });
    } else if (cue.kind === 'firework') {
      this.playDistantBoom(cue.vel);
      cue.notes.forEach((n, idx) => {
        const pan = (Math.random() - 0.5) * 0.9;
        this.defer(idx * 55 + 40, () => this.playCelesta(n, cue.dur * 0.85, cue.vel * 0.46, pan));
      });
    } else if (cue.kind === 'shimmer' || cue.kind === 'swell') {
      cue.notes.forEach((n, idx) => {
        const pan = -0.35 + (idx / Math.max(1, cue.notes.length - 1)) * 0.7;
        this.defer(idx * 46, () => {
          if (cue.kind === 'swell' && idx === 0) {
            this.playStringPad(n, cue.dur, cue.vel * 0.9, 0);
          } else {
            this.playCelesta(n, cue.dur, cue.vel * 0.52, pan);
          }
        });
      });
    }
  }

  private playCelesta(midi: number, dur: number, vel: number, pan = 0): void {
    if (!this.ctx || !this.masterGain || !this.reverbSend) return;
    const now = this.ctx.currentTime;
    const freq = midiToFreq(midi);

    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    o1.type = 'sine';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq, now);
    o2.frequency.setValueAtTime(freq * 2.0, now);

    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    const peak = 0.125 * vel;

    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.exponentialRampToValueAtTime(peak, now + 0.015);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.exponentialRampToValueAtTime(peak * 0.22, now + 0.01);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.52);

    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      g1.connect(panner);
      g2.connect(panner);
      panner.connect(this.masterGain);
      panner.connect(this.reverbSend);
    } else {
      g1.connect(this.masterGain);
      g1.connect(this.reverbSend);
      g2.connect(this.masterGain);
    }

    o1.connect(g1);
    o2.connect(g2);
    o1.start(now);
    o2.start(now);
    o1.stop(now + dur + 0.08);
    o2.stop(now + dur * 0.58 + 0.05);
  }

  private playStringPad(midi: number, dur: number, vel: number, pan = 0): void {
    if (!this.ctx || !this.masterGain || !this.reverbSend) return;
    const now = this.ctx.currentTime;
    const freq = midiToFreq(midi);

    // Warm dual-detuned string ensemble voice
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq * 0.997, now);
    o2.frequency.setValueAtTime(freq * 1.003, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.linearRampToValueAtTime(840, now + dur * 0.42);
    filter.frequency.linearRampToValueAtTime(320, now + dur);

    const g = this.ctx.createGain();
    const peak = 0.042 * vel;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + Math.min(1.4, dur * 0.32));
    g.gain.linearRampToValueAtTime(0.0001, now + dur);

    o1.connect(filter);
    o2.connect(filter);
    filter.connect(g);

    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = pan;
      g.connect(panner);
      panner.connect(this.masterGain);
      panner.connect(this.reverbSend);
    } else {
      g.connect(this.masterGain);
      g.connect(this.reverbSend);
    }

    o1.start(now);
    o2.start(now);
    o1.stop(now + dur + 0.12);
    o2.stop(now + dur + 0.12);
  }

  private playDistantBoom(vel: number): void {
    if (!this.ctx || !this.masterGain || !this.reverbSend) return;
    const now = this.ctx.currentTime;

    // Soft distant cinematic low-frequency bloom thump
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(68, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.45);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.14 * vel, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    sub.connect(g);
    g.connect(this.masterGain);
    g.connect(this.reverbSend);
    sub.start(now);
    sub.stop(now + 0.70);
  }
}
