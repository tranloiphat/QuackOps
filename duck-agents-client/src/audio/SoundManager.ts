export type StepSurface = 'DOCK' | 'LAND' | 'WATER';

/**
 * [PHAN VUNG: AUDIO - SoundManager]
 * Phat file am thanh .mp3 that tu public/assets/sounds/ bang Web Audio API
 * (ho tro phat chong nhieu tieng cung luc + bien thien cao do tu nhien).
 * - quack.mp3: tieng vit quac that ban da tai
 * - step_land.mp3 / step_water.mp3: tu dong uu tien neu ban tha vao,
 *   con chua co thi dung tieng buoc chan bet-bet / loi nuoc Web Audio.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private preloadStarted = false;

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.preloadStarted) {
      this.preloadStarted = true;
      void this.loadSound('quack', '/assets/sounds/quack.mp3');
      void this.loadSound('dive', '/assets/sounds/dive.mp3');
      void this.loadSound('revolver', '/assets/sounds/revolver.mp3');
      void this.loadSound('reload', '/assets/sounds/gunreload.mp3');
      void this.loadSound('explosion', '/assets/sounds/explosion.mp3');
      void this.loadSound('step_land', '/assets/sounds/step_land.mp3');
      void this.loadSound('step_water', '/assets/sounds/step_water.mp3');
    }
    return this.ctx;
  }

  public preload(): void {
    this.ensureContext();
  }

  private async loadSound(key: string, url: string): Promise<void> {
    if (!this.ctx) return;
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const contentType = res.headers.get('content-type') || '';
      // Tranh truong hop Vite dev server tra ve index.html khi file chua ton tai
      if (contentType.includes('text/html')) return;
      const arrayBuf = await res.arrayBuffer();
      const audioBuf = await this.ctx.decodeAudioData(arrayBuf);
      this.buffers.set(key, audioBuf);
    } catch {
      // Chua co file .mp3 -> se dung fallback Web Audio
    }
  }

  private playBuffer(key: string, volume: number, playbackRate: number): boolean {
    const ctx = this.ensureContext();
    const buf = this.buffers.get(key);
    if (!ctx || !buf) return false;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;

    const gain = ctx.createGain();
    gain.gain.value = volume;

    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0);
    return true;
  }

  public playQuack(volume = 0.45, pitchShift = 1.0): void {
    if (this.playBuffer('quack', volume, pitchShift)) return;

    // Fallback neu quack.mp3 dang tai
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320 * pitchShift, now);
    osc.frequency.exponentialRampToValueAtTime(210 * pitchShift, now + 0.14);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(980 * pitchShift, now);
    filter.Q.value = 3.2;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume * 0.45, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /**
   * Phat tieng buoc chan theo be mat (goi dung theo nhip buoc walkPhase):
   * - WATER: tieng loi nuoc em
   * - DOCK: tieng chan mang vit bet-cop tren cau go
   * - LAND: tieng bet-bet tren bo co/dat
   */
  public playStep(surface: StepSurface, volume = 0.22): void {
    const pitch = 0.92 + Math.random() * 0.18;
    if (surface === 'WATER' && this.playBuffer('step_water', volume, pitch)) return;
    if (surface !== 'WATER' && this.playBuffer('step_land', volume, pitch)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (surface === 'WATER') {
      // Tieng loi nuoc nhe (filtered soft splash)
      const len = Math.floor(ctx.sampleRate * 0.13);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI) * 0.7;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(620 * pitch, now);
      filter.Q.value = 1.6;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume * 0.65, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
      return;
    }

    // Tieng chan mang vit "bet bet" (thump ngan + slap mem)
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    const baseFreq = surface === 'DOCK' ? 165 : 135;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.055);
    oscGain.gain.setValueAtTime(volume * 0.65, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);

    // Lop slap mem cua mang chan cham dat/go
    const slapLen = Math.floor(ctx.sampleRate * 0.045);
    const slapBuf = ctx.createBuffer(1, slapLen, ctx.sampleRate);
    const slapData = slapBuf.getChannelData(0);
    for (let i = 0; i < slapLen; i++) {
      slapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (slapLen * 0.35));
    }
    const slap = ctx.createBufferSource();
    slap.buffer = slapBuf;
    const slapFilter = ctx.createBiquadFilter();
    slapFilter.type = 'bandpass';
    slapFilter.frequency.value = surface === 'DOCK' ? 950 : 720;
    slapFilter.Q.value = 1.4;
    const slapGain = ctx.createGain();
    slapGain.gain.setValueAtTime(volume * 0.48, now);
    slapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    slap.connect(slapFilter);
    slapFilter.connect(slapGain);
    slapGain.connect(ctx.destination);
    slap.start(now);
  }

  public playDive(volume = 0.45): void {
    const pitch = 0.95 + Math.random() * 0.1;
    if (this.playBuffer('dive', volume, pitch)) return;
    this.playSplash(volume * 0.5);
  }

  public playSplash(volume = 0.2): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.22);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.42));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(880, now);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playCrumbPickup(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.11);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playRevolver(volume = 0.5): void {
    const pitch = 0.96 + Math.random() * 0.08;
    if (this.playBuffer('revolver', volume, pitch)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.14);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playReload(volume = 0.45): void {
    if (this.playBuffer('reload', volume, 1.0)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.setValueAtTime(760, now + 0.08);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playExplosion(volume = 0.5): void {
    if (this.playBuffer('explosion', volume, 1.0)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.45);
    gain.gain.setValueAtTime(volume * 0.8, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  public playHit(isPenalty = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isPenalty ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isPenalty ? 175 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(isPenalty ? 105 : 1240, now + 0.12);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }
}
