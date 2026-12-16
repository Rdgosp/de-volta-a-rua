import type { AudioSettings } from '../contracts';

export type SfxName =
  | 'clink'
  | 'steel'
  | 'rock'
  | 'wall'
  | 'launch'
  | 'point'
  | 'win'
  | 'loss'
  | 'draw'
  | 'coin'
  | 'buy'
  | 'ui'
  | 'back'
  | 'error'
  | 'tick'
  | 'levelup'
  | 'turn'
  // pipa
  | 'paper'
  | 'reel'
  | 'can'
  | 'clash'
  | 'duelStart'
  // pula-mula
  | 'step'
  | 'jump'
  | 'land'
  | 'touch'
  | 'cheer'
  | 'star';

/**
 * Áudio 100% sintetizado com Web Audio (nenhum arquivo de som, nenhum direito autoral).
 * - Só inicia após um gesto do usuário (política de autoplay dos navegadores).
 * - Canais separados: efeitos, música e ambiente (pássaros, vento, crianças ao longe).
 * - Suspende quando a página fica oculta.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private windSrc: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private ambBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private rollGain: GainNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private ambTimer: number | null = null;
  private ambWind: AudioBufferSourceNode | null = null;
  private musicTimer: number | null = null;
  private musicWanted = false;
  private ambienceWanted = false;
  private lastPlay = new Map<string, number>();
  settings: AudioSettings = { music: true, sfx: true, ambience: true, vibration: true };

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Chamar dentro de um handler de gesto (pointerdown/click). Idempotente. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor({ latencyHint: 'interactive' });
        this.build();
      }
      if (this.ctx.state === 'suspended' && document.visibilityState === 'visible') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  private build(): void {
    const c = this.ctx!;
    this.master = c.createGain();
    this.master.gain.value = 0.9;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(c.destination);
    this.sfxBus = c.createGain();
    this.musicBus = c.createGain();
    this.ambBus = c.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.ambBus.connect(this.master);
    this.musicBus.gain.value = 0.32;
    this.ambBus.gain.value = 0.5;
    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.apply(this.settings);
  }

  apply(s: AudioSettings): void {
    this.settings = { ...s };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(s.sfx ? 1 : 0, t, 0.03);
    if (!s.sfx) this.setRolling(0);
    if (s.ambience && this.ambienceWanted) this.startAmbience();
    else this.stopAmbience();
    if (s.music && this.musicWanted) this.startMusic();
    else this.stopMusic();
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }
  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** Cena atual: 'menu' toca música e ambiente; 'match' só ambiente (mais baixo). */
  setScene(scene: 'menu' | 'match' | 'silent'): void {
    this.musicWanted = scene === 'menu';
    this.ambienceWanted = scene !== 'silent';
    if (this.ctx) this.ambBus.gain.setTargetAtTime(scene === 'match' ? 0.28 : 0.5, this.ctx.currentTime, 0.3);
    this.apply(this.settings);
  }

  // ---------- efeitos ----------

  play(name: SfxName, intensity = 0.6, pan = 0): void {
    if (!this.ctx || !this.settings.sfx || this.ctx.state !== 'running') return;
    // Evita "metralhadora" do mesmo som no mesmo instante.
    const now = performance.now();
    const last = this.lastPlay.get(name) ?? 0;
    if (now - last < (name === 'clink' || name === 'steel' ? 28 : 45)) return;
    this.lastPlay.set(name, now);
    const i = Math.max(0.05, Math.min(1, intensity));
    const c = this.ctx;
    const t = c.currentTime + 0.005;
    const out = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    if ('pan' in out) out.pan.value = Math.max(-1, Math.min(1, pan));
    out.connect(this.sfxBus);
    switch (name) {
      case 'clink':
        this.glass(out, t, i, 2400 + Math.random() * 900);
        break;
      case 'steel':
        this.glass(out, t, i, 1500 + Math.random() * 300, 0.55);
        this.thud(out, t, i * 0.5, 180);
        break;
      case 'rock':
        this.thud(out, t, i, 140);
        this.noiseHit(out, t, i * 0.4, 1800, 0.05);
        break;
      case 'wall':
        this.thud(out, t, i * 0.9, 110);
        this.noiseHit(out, t, i * 0.3, 900, 0.07);
        break;
      case 'launch':
        this.noiseHit(out, t, 0.15 + i * 0.35, 700 + i * 1200, 0.18, 'bandpass');
        break;
      case 'point':
        this.tone(out, t, 880, 0.12, 0.22, 'triangle');
        this.tone(out, t + 0.07, 1320, 0.18, 0.2, 'triangle');
        break;
      case 'coin':
        this.tone(out, t, 1568, 0.06, 0.16, 'square', 0.05);
        this.tone(out, t + 0.06, 2093, 0.16, 0.14, 'square', 0.05);
        break;
      case 'buy':
        [784, 988, 1175, 1568].forEach((f, k) => this.tone(out, t + k * 0.06, f, 0.16, 0.16, 'triangle'));
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach((f, k) => this.tone(out, t + k * 0.11, f, 0.35, 0.2, 'triangle'));
        this.tone(out, t + 0.55, 523, 0.7, 0.12, 'sine');
        break;
      case 'levelup':
        [659, 784, 988, 1319].forEach((f, k) => this.tone(out, t + k * 0.08, f, 0.3, 0.18, 'square', 0.04));
        break;
      case 'loss':
        [392, 349, 311].forEach((f, k) => this.tone(out, t + k * 0.18, f, 0.35, 0.18, 'triangle'));
        break;
      case 'draw':
        [523, 523, 659].forEach((f, k) => this.tone(out, t + k * 0.14, f, 0.25, 0.16, 'triangle'));
        break;
      case 'ui':
        this.tone(out, t, 1200, 0.05, 0.12, 'sine');
        this.noiseHit(out, t, 0.15, 3500, 0.02);
        break;
      case 'back':
        this.tone(out, t, 800, 0.06, 0.1, 'sine');
        break;
      case 'error':
        this.tone(out, t, 220, 0.12, 0.16, 'square', 0.05);
        this.tone(out, t + 0.1, 196, 0.16, 0.16, 'square', 0.05);
        break;
      case 'tick':
        this.tone(out, t, 1900, 0.03, 0.1, 'sine');
        break;
      case 'turn':
        this.tone(out, t, 660, 0.1, 0.1, 'sine');
        this.tone(out, t + 0.09, 990, 0.14, 0.1, 'sine');
        break;
      case 'paper':
        // papel de seda estalando no vento
        this.noiseHit(out, t, 0.2 + i * 0.3, 2500 + Math.random() * 2000, 0.05, 'bandpass');
        this.noiseHit(out, t + 0.04, 0.12 + i * 0.2, 3200, 0.04, 'bandpass');
        break;
      case 'reel':
        // catraca da lata girando
        for (let k = 0; k < 4; k++) this.noiseHit(out, t + k * 0.03, 0.15 + i * 0.15, 4200, 0.012);
        break;
      case 'can':
        this.glass(out, t, i * 0.5, 620, 0.6);
        this.thud(out, t, i * 0.4, 260);
        break;
      case 'clash':
        this.noiseHit(out, t, 0.3 + i * 0.4, 1800, 0.12, 'bandpass');
        this.tone(out, t, 440 + i * 200, 0.12, 0.12, 'triangle');
        break;
      case 'duelStart':
        [392, 523, 659].forEach((f, k) => this.tone(out, t + k * 0.09, f, 0.18, 0.16, 'square', 0.02));
        break;
      case 'step':
        this.thud(out, t, 0.25 + i * 0.25, 90);
        this.noiseHit(out, t, 0.08 + i * 0.1, 1200, 0.03);
        break;
      case 'jump':
        this.noiseHit(out, t, 0.2 + i * 0.3, 900, 0.14, 'bandpass');
        this.tone(out, t, 300, 0.16, 0.08, 'sine');
        break;
      case 'land':
        this.thud(out, t, 0.4 + i * 0.5, 80);
        this.noiseHit(out, t, 0.15 + i * 0.25, 900, 0.08);
        break;
      case 'touch':
        this.thud(out, t, 0.3, 160);
        this.tone(out, t, 260, 0.1, 0.08, 'triangle');
        break;
      case 'cheer':
        for (let k = 0; k < 3; k++) this.noiseHit(out, t + k * 0.12, 0.25, 900 + k * 300, 0.4, 'bandpass');
        break;
      case 'star':
        this.tone(out, t, 1319, 0.2, 0.16, 'triangle');
        this.tone(out, t + 0.06, 1976, 0.26, 0.12, 'sine');
        break;
    }
  }

  /** Clique de vidro: parciais inarmônicas com decaimento rápido + transiente. */
  private glass(out: AudioNode, t: number, i: number, f0: number, decay = 1): void {
    const c = this.ctx!;
    const partials = [1, 2.31, 3.87, 5.43];
    partials.forEach((ratio, k) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = f0 * ratio * (1 + (Math.random() - 0.5) * 0.01);
      const amp = (0.32 * i) / (k + 1);
      const dur = (0.09 + 0.22 * i) * decay / (1 + k * 0.6);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + dur + 0.02);
    });
    this.noiseHit(out, t, i * 0.25, 6000, 0.012);
  }

  private thud(out: AudioNode, t: number, i: number, f: number): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.12);
    g.gain.setValueAtTime(0.5 * i, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.2);
  }

  private noiseHit(out: AudioNode, t: number, i: number, freq: number, dur: number, type: BiquadFilterType = 'highpass'): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.4 * i, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.02);
  }

  private tone(out: AudioNode, t: number, f: number, dur: number, amp: number, type: OscillatorType, attack = 0.008): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /**
   * Vento contínuo da pipa/corrida (0 = calmo, 1 = forte) e tensão da linha (zumbido agudo).
   * Usa os mesmos nós do rolamento só que com outro filtro — só um laço contínuo ativo por vez.
   */
  setWind(level: number, tension = 0): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx;
    if (!this.windGain) {
      const s = c.createBufferSource();
      s.buffer = this.noiseBuf;
      s.loop = true;
      this.windFilter = c.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.Q.value = 0.7;
      this.windGain = c.createGain();
      this.windGain.gain.value = 0;
      s.connect(this.windFilter).connect(this.windGain).connect(this.sfxBus);
      s.start();
      this.windSrc = s;
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 520;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      this.humGain = c.createGain();
      this.humGain.gain.value = 0;
      o.connect(lp).connect(this.humGain).connect(this.sfxBus);
      o.start();
      this.humOsc = o;
    }
    const on = this.settings.sfx ? 1 : 0;
    const l = Math.max(0, Math.min(1, level)) * on;
    const k = Math.max(0, Math.min(1, tension)) * on;
    this.windGain.gain.setTargetAtTime(l * 0.16, c.currentTime, 0.15);
    this.windFilter!.frequency.setTargetAtTime(300 + l * 900, c.currentTime, 0.2);
    this.humGain!.gain.setTargetAtTime(k > 0.75 ? (k - 0.75) * 0.05 : 0, c.currentTime, 0.08);
    this.humOsc!.frequency.setTargetAtTime(420 + k * 260, c.currentTime, 0.08);
  }

  /** Desliga o laço de vento/tensão (ao sair do modo). */
  stopWind(): void {
    try {
      this.windSrc?.stop();
      this.humOsc?.stop();
    } catch {
      /* já parado */
    }
    this.windSrc = null;
    this.humOsc = null;
    this.windGain = null;
    this.humGain = null;
    this.windFilter = null;
  }

  /** Som contínuo de rolamento na terra (0 = parado, 1 = rápido). */
  setRolling(level: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx;
    if (!this.rollGain) {
      const s = c.createBufferSource();
      s.buffer = this.noiseBuf;
      s.loop = true;
      this.rollFilter = c.createBiquadFilter();
      this.rollFilter.type = 'lowpass';
      this.rollFilter.frequency.value = 400;
      this.rollGain = c.createGain();
      this.rollGain.gain.value = 0;
      s.connect(this.rollFilter).connect(this.rollGain).connect(this.sfxBus);
      s.start();
    }
    const l = this.settings.sfx ? Math.max(0, Math.min(1, level)) : 0;
    this.rollGain.gain.setTargetAtTime(l * 0.22, c.currentTime, 0.05);
    this.rollFilter!.frequency.setTargetAtTime(250 + l * 900, c.currentTime, 0.05);
  }

  // ---------- ambiente ----------

  private startAmbience(): void {
    if (!this.ctx || this.ambTimer !== null) return;
    const c = this.ctx;
    // Vento suave: ruído filtrado com leve modulação.
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 320;
    const g = c.createGain();
    g.gain.value = 0.05;
    const lfo = c.createOscillator();
    const lfoG = c.createGain();
    lfo.frequency.value = 0.08;
    lfoG.gain.value = 0.03;
    lfo.connect(lfoG).connect(g.gain);
    s.connect(f).connect(g).connect(this.ambBus);
    s.start();
    lfo.start();
    this.ambWind = s;
    const tick = () => {
      if (!this.ctx) return;
      const r = Math.random();
      if (r < 0.55) this.bird();
      else if (r < 0.62) this.distantKids();
      this.ambTimer = window.setTimeout(tick, 1800 + Math.random() * 4200);
    };
    this.ambTimer = window.setTimeout(tick, 900);
  }

  private stopAmbience(): void {
    if (this.ambTimer !== null) clearTimeout(this.ambTimer);
    this.ambTimer = null;
    try {
      this.ambWind?.stop();
    } catch {
      /* já parado */
    }
    this.ambWind = null;
  }

  /** Bem-te-vi estilizado: pequenos assobios descendentes. */
  private bird(): void {
    const c = this.ctx!;
    const t = c.currentTime + 0.02;
    const base = 2200 + Math.random() * 1400;
    const notes = 2 + Math.floor(Math.random() * 3);
    const pan = c.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(this.ambBus);
    for (let k = 0; k < notes; k++) {
      const o = c.createOscillator();
      const g = c.createGain();
      const st = t + k * (0.12 + Math.random() * 0.05);
      o.type = 'sine';
      o.frequency.setValueAtTime(base * (1 + 0.15 * (k % 2)), st);
      o.frequency.exponentialRampToValueAtTime(base * 0.75, st + 0.09);
      g.gain.setValueAtTime(0, st);
      g.gain.linearRampToValueAtTime(0.05, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.1);
      o.connect(g).connect(pan);
      o.start(st);
      o.stop(st + 0.12);
    }
  }

  /** Burburinho distante (ruído em banda de voz, bem baixo). */
  private distantKids(): void {
    const c = this.ctx!;
    const t = c.currentTime;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900;
    f.Q.value = 3;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.03, t + 0.4);
    g.gain.linearRampToValueAtTime(0, t + 1.6);
    s.connect(f).connect(g).connect(this.ambBus);
    s.start(t, Math.random());
    s.stop(t + 1.7);
  }

  // ---------- música ----------

  /** Violão simples (síntese Karplus-Strong aproximada) em progressão calma. */
  private startMusic(): void {
    if (!this.ctx || this.musicTimer !== null) return;
    const chords = [
      [196, 247, 294, 392],
      [165, 247, 330, 392],
      [147, 220, 294, 370],
      [196, 247, 294, 392],
      [131, 196, 262, 330],
      [147, 220, 294, 370],
    ];
    let bar = 0;
    const beat = 0.42;
    const playBar = () => {
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime + 0.05;
      const ch = chords[bar % chords.length];
      const pattern = [0, 2, 1, 3, 2, 1, 3, 2];
      pattern.forEach((idx, k) => this.pluck(t0 + k * beat * 0.5, ch[idx], k === 0 ? 0.16 : 0.1));
      bar++;
      this.musicTimer = window.setTimeout(playBar, beat * 4 * 1000);
    };
    playBar();
  }

  private stopMusic(): void {
    if (this.musicTimer !== null) clearTimeout(this.musicTimer);
    this.musicTimer = null;
  }

  private pluck(t: number, f: number, amp: number): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    const o2 = c.createOscillator();
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    o.type = 'triangle';
    o2.type = 'sine';
    o.frequency.value = f;
    o2.frequency.value = f * 2.003;
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(f * 8, t);
    lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(lp);
    o2.connect(lp);
    lp.connect(g).connect(this.musicBus);
    o.start(t);
    o2.start(t);
    o.stop(t + 1.5);
    o2.stop(t + 1.5);
  }
}
