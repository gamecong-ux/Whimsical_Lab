// Sound effects synthesised with Web Audio (no audio files). Silent until the first touch,
// because browsers only allow sound after the user interacts with the page.

export interface ToneOpts {
  freq: number;
  /** Glide to this frequency by the end. */
  to?: number;
  dur?: number;
  type?: OscillatorType;
  vol?: number;
  attack?: number;
  delay?: number;
}

export interface NoiseOpts {
  freq?: number;
  to?: number;
  q?: number;
  dur?: number;
  vol?: number;
  type?: BiquadFilterType;
  attack?: number;
  delay?: number;
}

const MASTER = 0.5;

export class Sound {
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private last = new Map<string, number>();
  muted = false;

  unlock() {
    if (!this.ac) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ac = new AC();
      this.master = this.ac.createGain();
      this.master.gain.value = this.muted ? 0 : MASTER;
      const comp = this.ac.createDynamicsCompressor();
      this.master.connect(comp);
      comp.connect(this.ac.destination);
    }
    if (this.ac.state === 'suspended') void this.ac.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ac && this.master) this.master.gain.setTargetAtTime(m ? 0 : MASTER, this.ac.currentTime, 0.03);
  }

  /** True at most once per `ms` for the same key: keeps rapid events from piling up sounds. */
  throttle(key: string, ms: number): boolean {
    const now = performance.now();
    if (now - (this.last.get(key) ?? -1e9) < ms) return false;
    this.last.set(key, now);
    return true;
  }

  private out(): [AudioContext, GainNode] | null {
    return this.ac && this.master && !this.muted && this.ac.state === 'running' ? [this.ac, this.master] : null;
  }

  private envelope(ac: AudioContext, t0: number, vol: number, attack: number, dur: number) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(attack + 0.01, dur));
    return g;
  }

  tone({ freq, to, dur = 0.15, type = 'sine', vol = 0.2, attack = 0.005, delay = 0 }: ToneOpts) {
    const o = this.out();
    if (!o) return;
    const [ac, master] = o;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    const env = this.envelope(ac, t0, vol, attack, dur);
    osc.connect(env).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise({ freq = 1200, to, q = 1, dur = 0.1, vol = 0.2, type = 'bandpass', attack = 0.003, delay = 0 }: NoiseOpts) {
    const o = this.out();
    if (!o) return;
    const [ac, master] = o;
    if (!this.noiseBuf) {
      const len = ac.sampleRate;
      this.noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const t0 = ac.currentTime + delay;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t0);
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    const env = this.envelope(ac, t0, vol, attack, dur);
    src.connect(f).connect(env).connect(master);
    src.start(t0, Math.random() * 0.9);
    src.stop(t0 + dur + 0.05);
  }
}
