// Sons synthétisés avec Web Audio : pas de fichier à télécharger.
// Musique d'ambiance et bruitages d'époque (radio, sirène, obus, dés…).
import { store } from './store';

export type Sfx =
  | 'click' | 'dice' | 'shell' | 'boom' | 'siren' | 'radio' | 'bugle' | 'cash' | 'tick'
  | 'victory' | 'defeat' | 'pop' | 'place' | 'error';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private musicTimer: number | null = null;
  private nextChordAt = 0;
  private chord = 0;

  private ensure(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && document.visibilityState === 'visible') void this.ctx.resume();
      return this.ctx;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.8;
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0;
    this.music.connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.visibilityState === 'hidden') void this.ctx.suspend();
      else void this.ctx.resume();
    });
    return ctx;
  }

  /** À appeler lors d'un geste de l'utilisateur (exigence d'iOS). */
  unlock() {
    const ctx = this.ensure();
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, 22050);
    src.connect(ctx.destination);
    src.start(0);
    this.syncMusic();
  }

  syncMusic() {
    if (store.get().music) this.startMusic();
    else this.stopMusic();
  }

  // ---------- Briques ----------
  private env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  private noiseBurst(t: number, dur: number, type: BiquadFilterType, freq: number, q: number, peak: number, out: AudioNode = this.sfx) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, peak, 0.004, dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
    return { src, f, g };
  }

  private tone(t: number, freq: number, dur: number, type: OscillatorType, peak: number, attack = 0.01, out: AudioNode = this.sfx) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    this.env(g, t, peak, attack, dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
    return o;
  }

  private boom(t: number, size = 1) {
    const ctx = this.ctx!;
    const n = this.noiseBurst(t, 1.3 * size, 'lowpass', 900, 0.8, 0.9 * size);
    n.f.frequency.setValueAtTime(1000, t);
    n.f.frequency.exponentialRampToValueAtTime(110, t + 1.1);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(75, t);
    o.frequency.exponentialRampToValueAtTime(32, t + 0.6);
    const g = ctx.createGain();
    this.env(g, t, 0.7 * size, 0.005, 0.7);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + 0.8);
  }

  private notes(t: number, seq: Array<[number, number]>, type: OscillatorType, peak: number, cutoff = 2200) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    f.connect(this.sfx);
    let at = t;
    for (const [freq, dur] of seq) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq, at);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.5;
      const lg = ctx.createGain();
      lg.gain.value = dur > 0.3 ? freq * 0.006 : 0;
      lfo.connect(lg).connect(o.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(peak, at + 0.025);
      g.gain.setValueAtTime(peak, at + dur * 0.75);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(f);
      o.start(at);
      lfo.start(at);
      o.stop(at + dur + 0.05);
      lfo.stop(at + dur + 0.05);
      at += dur;
    }
  }

  // ---------- Bruitages ----------
  play(name: Sfx) {
    if (!store.get().sfx) return;
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.01;
    switch (name) {
      case 'click':
        this.noiseBurst(t, 0.03, 'bandpass', 2600, 2, 0.25);
        break;
      case 'tick':
        this.noiseBurst(t, 0.02, 'highpass', 3800, 1, 0.18);
        break;
      case 'dice': {
        let at = t;
        for (let i = 0; i < 6; i++) {
          at += 0.04 + Math.random() * 0.07;
          this.noiseBurst(at, 0.035, 'bandpass', 1700 + Math.random() * 1600, 4, 0.35);
          this.tone(at, 800 + Math.random() * 700, 0.04, 'sine', 0.05, 0.002);
        }
        break;
      }
      case 'shell': {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(1500, t);
        o.frequency.exponentialRampToValueAtTime(420, t + 0.7);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.09, t + 0.08);
        g.gain.setValueAtTime(0.09, t + 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
        o.connect(g).connect(this.sfx);
        o.start(t);
        o.stop(t + 0.75);
        this.boom(t + 0.7, 0.8);
        break;
      }
      case 'boom':
        this.boom(t, 1);
        break;
      case 'siren': {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 1500;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.06, t + 0.35);
        g.gain.setValueAtTime(0.06, t + 1.9);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);
        f.connect(g).connect(this.sfx);
        for (const detune of [0, 7]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.detune.value = detune;
          o.frequency.setValueAtTime(260, t);
          o.frequency.exponentialRampToValueAtTime(640, t + 1.1);
          o.frequency.setValueAtTime(640, t + 1.5);
          o.frequency.exponentialRampToValueAtTime(300, t + 2.5);
          o.connect(f);
          o.start(t);
          o.stop(t + 2.6);
        }
        break;
      }
      case 'radio': {
        this.noiseBurst(t, 0.55, 'bandpass', 1900, 0.8, 0.06);
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 900;
        f.Q.value = 2;
        f.connect(this.sfx);
        let at = t + 0.12;
        for (const d of [0.16, 0.06, 0.16, 0.06]) {
          this.tone(at, 760, d, 'square', 0.05, 0.004, f);
          at += d + 0.07;
        }
        break;
      }
      case 'bugle':
        this.notes(t, [[392, 0.13], [523.25, 0.13], [659.25, 0.13], [783.99, 0.5]], 'sawtooth', 0.07);
        break;
      case 'victory':
        this.notes(t, [[523.25, 0.18], [659.25, 0.18], [783.99, 0.18], [1046.5, 0.36], [783.99, 0.16], [1046.5, 0.8]], 'sawtooth', 0.07);
        break;
      case 'defeat':
        this.notes(t, [[392, 0.32], [349.23, 0.32], [311.13, 0.32], [261.63, 0.9]], 'triangle', 0.12, 1400);
        break;
      case 'cash':
        this.noiseBurst(t, 0.025, 'bandpass', 3000, 3, 0.25);
        this.noiseBurst(t + 0.06, 0.025, 'bandpass', 2600, 3, 0.25);
        this.tone(t + 0.1, 1760, 0.6, 'sine', 0.1);
        this.tone(t + 0.1, 2637, 0.3, 'sine', 0.03);
        break;
      case 'place': {
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(150, t);
        o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
        const g = ctx.createGain();
        this.env(g, t, 0.25, 0.004, 0.14);
        o.connect(g).connect(this.sfx);
        o.start(t);
        o.stop(t + 0.2);
        this.noiseBurst(t, 0.03, 'bandpass', 1500, 2, 0.12);
        break;
      }
      case 'pop': {
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(520, t);
        o.frequency.exponentialRampToValueAtTime(980, t + 0.08);
        const g = ctx.createGain();
        this.env(g, t, 0.12, 0.005, 0.1);
        o.connect(g).connect(this.sfx);
        o.start(t);
        o.stop(t + 0.15);
        break;
      }
      case 'error':
        this.tone(t, 220, 0.09, 'square', 0.04);
        this.tone(t + 0.13, 196, 0.12, 'square', 0.04);
        break;
    }
  }

  // ---------- Musique d'ambiance ----------
  private startMusic() {
    const ctx = this.ensure();
    if (!ctx) return;
    this.music.gain.cancelScheduledValues(ctx.currentTime);
    this.music.gain.setTargetAtTime(1, ctx.currentTime, 1.5);
    if (this.musicTimer !== null) return;
    this.nextChordAt = Math.max(this.nextChordAt, ctx.currentTime + 0.2);
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 400);
    this.scheduleMusic();
  }

  private stopMusic() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) this.music.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
  }

  private scheduleMusic() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    // Ré mineur, sombre et lent : Rém – Si♭ – Solm – La.
    const chords = [
      [146.83, 174.61, 220.0, 293.66],
      [116.54, 146.83, 174.61, 233.08],
      [98.0, 116.54, 146.83, 196.0],
      [110.0, 138.59, 164.81, 220.0],
    ];
    const BAR = 4.2;
    while (this.nextChordAt < ctx.currentTime + 1.5) {
      const t = this.nextChordAt;
      const notes = chords[this.chord % chords.length];
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 620;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.03, t + 1.4);
      g.gain.setValueAtTime(0.03, t + BAR - 1.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t + BAR + 0.6);
      f.connect(g).connect(this.music);
      notes.forEach((fr, i) => {
        const o = ctx.createOscillator();
        o.type = i === 0 ? 'triangle' : 'sine';
        o.frequency.value = fr;
        o.detune.value = (Math.random() - 0.5) * 8;
        o.connect(f);
        o.start(t);
        o.stop(t + BAR + 0.7);
      });
      // Caisse claire lointaine : un roulement discret en fin de mesure.
      for (let i = 0; i < 7; i++) {
        this.noiseBurst(t + BAR - 0.9 + i * 0.07, 0.05, 'bandpass', 2200, 1.2, 0.006 + i * 0.0015, this.music);
      }
      this.noiseBurst(t + BAR - 0.4, 0.12, 'bandpass', 1800, 1, 0.02, this.music);
      this.chord++;
      this.nextChordAt += BAR;
    }
  }
}

export const sound = new SoundEngine();

// Débloque l'audio au premier geste (iOS).
if (typeof window !== 'undefined') {
  const unlock = () => {
    sound.unlock();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('touchend', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('touchend', unlock);
}
