import type { AudioSettings, MaterialId } from './types';

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private warmShelf: BiquadFilterNode | null = null;
  private airShelf: BiquadFilterNode | null = null;
  private reverbGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientBuffers = new Map<string, AudioBuffer>();
  private ambientLoadPromises = new Map<string, Promise<AudioBuffer | null>>();
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientSourceGain: GainNode | null = null;
  private ambientSourceSecondary: AudioBufferSourceNode | null = null;
  private ambientSourceGainSecondary: GainNode | null = null;
  private desiredAmbientFile: string | null = null;
  private desiredAmbientSecondaryFile: string | null = null;
  private activeAmbientFile: string | null = null;
  private activeAmbientSecondaryFile: string | null = null;
  private uiAudioFiles: Array<{ filename: string; path: string }> = [];
  private pendingUiCue: 'click' | 'confirm' | 'back' | 'hover' | null = null;
  private audioLoadPromises = new Map<string, Promise<AudioBuffer | null>>();
  private noiseBuffer: AudioBuffer | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;
  private settings: AudioSettings;
  private unlocked = false;
  private foleyBuffers = new Map<string, AudioBuffer>();
  private readonly foleyFiles: Record<MaterialId, string[]> = {
    sand: ['kenney/impactSoft_medium_000.ogg', 'kenney/impactSoft_medium_001.ogg', 'kenney/impactSoft_medium_002.ogg', 'kenney/impactSoft_medium_003.ogg', 'kenney/impactSoft_medium_004.ogg', 'kenney/impactSoft_heavy_000.ogg', 'kenney/impactSoft_heavy_001.ogg', 'kenney/impactSoft_heavy_002.ogg'],
    slime: ['liquid/slime_01.ogg', 'liquid/slime_04.ogg', 'liquid/slime_08.ogg', 'liquid/slime_12.ogg'],
    foam: ['kenney/impactSoft_medium_000.ogg', 'kenney/impactSoft_medium_002.ogg', 'kenney/impactSoft_medium_004.ogg', 'kenney/impactSoft_heavy_000.ogg', 'kenney/impactSoft_heavy_001.ogg'],
    bubblewrap: ['kenney/impactGlass_light_000.ogg', 'kenney/impactGlass_light_001.ogg', 'kenney/impactGlass_light_002.ogg', 'kenney/impactGlass_light_003.ogg', 'kenney/impactGlass_light_004.ogg'],
    chrome: ['kenney/impactMetal_light_000.ogg', 'kenney/impactMetal_light_001.ogg', 'kenney/impactMetal_light_002.ogg', 'kenney/impactMetal_light_003.ogg', 'kenney/impactMetal_light_004.ogg', 'kenney/impactMetal_medium_000.ogg', 'kenney/impactMetal_medium_001.ogg'],
    carpet: ['kenney/footstep_carpet_000.ogg', 'kenney/footstep_carpet_001.ogg', 'kenney/footstep_carpet_002.ogg', 'kenney/footstep_carpet_003.ogg', 'kenney/footstep_carpet_004.ogg'],
    jelly: ['liquid/slime_02.ogg', 'liquid/slime_06.ogg', 'liquid/slime_10.ogg', 'liquid/slime_15.ogg'],
    crystal: ['kenney/impactGlass_medium_000.ogg', 'kenney/impactGlass_medium_001.ogg', 'kenney/impactGlass_medium_002.ogg', 'kenney/impactGlass_medium_003.ogg', 'kenney/impactGlass_medium_004.ogg', 'kenney/impactGlass_heavy_000.ogg', 'kenney/impactGlass_heavy_001.ogg', 'kenney/impactGlass_heavy_002.ogg'],
    water: ['liquid/splash_01.ogg', 'liquid/splash_04.ogg', 'liquid/splash_07.ogg', 'liquid/splash_11.ogg'],
    leaves: ['kenney/footstep_grass_000.ogg', 'kenney/footstep_grass_001.ogg', 'kenney/footstep_grass_002.ogg', 'kenney/footstep_grass_003.ogg', 'kenney/footstep_grass_004.ogg'],
    snow: ['kenney/footstep_snow_000.ogg', 'kenney/footstep_snow_001.ogg', 'kenney/footstep_snow_002.ogg', 'kenney/footstep_snow_003.ogg', 'kenney/footstep_snow_004.ogg'],
    honey: ['liquid/slime_03.ogg', 'liquid/slime_07.ogg', 'liquid/slime_11.ogg'],
    lava: ['liquid/slime_05.ogg', 'liquid/slime_09.ogg', 'liquid/slime_13.ogg'],
    velvet: ['kenney/footstep_carpet_000.ogg', 'kenney/footstep_carpet_001.ogg', 'kenney/footstep_carpet_003.ogg', 'kenney/footstep_carpet_004.ogg'],
    moss: ['kenney/footstep_grass_000.ogg', 'kenney/footstep_grass_001.ogg', 'kenney/footstep_grass_003.ogg', 'kenney/footstep_grass_004.ogg'],
    pebbles: ['kenney/impactMining_000.ogg', 'kenney/impactMining_001.ogg', 'kenney/impactMining_002.ogg', 'kenney/impactMining_003.ogg', 'kenney/impactMining_004.ogg'],
    confetti: ['kenney/impactTin_medium_000.ogg', 'kenney/impactTin_medium_001.ogg', 'kenney/impactTin_medium_002.ogg', 'kenney/impactTin_medium_003.ogg', 'kenney/impactTin_medium_004.ogg', 'kenney/impactMetal_light_000.ogg', 'kenney/impactMetal_light_002.ogg'],
    clay: ['kenney/impactSoft_heavy_000.ogg', 'kenney/impactSoft_heavy_001.ogg', 'kenney/impactSoft_heavy_002.ogg', 'kenney/impactSoft_heavy_003.ogg', 'kenney/impactSoft_heavy_004.ogg'],
    ice: ['kenney/impactGlass_heavy_000.ogg', 'kenney/impactGlass_heavy_001.ogg', 'kenney/impactGlass_heavy_002.ogg', 'kenney/impactGlass_heavy_003.ogg', 'kenney/impactGlass_heavy_004.ogg'],
    grass: ['kenney/footstep_grass_000.ogg', 'kenney/footstep_grass_001.ogg', 'kenney/footstep_grass_002.ogg', 'kenney/footstep_grass_003.ogg', 'kenney/footstep_grass_004.ogg'],
  };

  private readonly eventFiles: Record<string, string[]> = {
    jump: ['kenney/impactSoft_medium_000.ogg', 'kenney/impactSoft_medium_002.ogg', 'kenney/impactSoft_medium_004.ogg'],
    land: ['kenney/impactSoft_heavy_000.ogg', 'kenney/impactSoft_heavy_001.ogg', 'kenney/impactSoft_heavy_002.ogg'],
    slide: ['kenney/footstep_carpet_001.ogg', 'kenney/footstep_carpet_003.ogg', 'kenney/footstep_grass_001.ogg', 'kenney/footstep_grass_003.ogg'],
    pickup: ['kenney/impactGlass_light_000.ogg', 'kenney/impactGlass_light_002.ogg', 'kenney/impactGlass_light_004.ogg', 'kenney/impactTin_medium_000.ogg', 'kenney/impactTin_medium_002.ogg'],
    nearMiss: ['kenney/impactMetal_light_000.ogg', 'kenney/impactMetal_light_002.ogg', 'kenney/impactMetal_light_003.ogg', 'kenney/impactGlass_light_002.ogg'],
    powerup: ['kenney/impactMetal_medium_001.ogg', 'kenney/impactGlass_heavy_000.ogg', 'kenney/impactGlass_heavy_002.ogg'],
    crash: ['kenney/impactSoft_heavy_000.ogg', 'kenney/impactSoft_heavy_001.ogg', 'kenney/impactSoft_heavy_002.ogg'],
    discovery: ['kenney/impactGlass_medium_000.ogg', 'kenney/impactGlass_medium_002.ogg', 'kenney/impactGlass_medium_004.ogg', 'kenney/impactTin_medium_000.ogg', 'kenney/impactTin_medium_002.ogg'],
    checkpoint: ['kenney/impactGlass_medium_000.ogg', 'kenney/impactGlass_medium_002.ogg', 'kenney/impactSoft_medium_000.ogg', 'kenney/impactSoft_medium_002.ogg'],
    perfect: ['kenney/impactGlass_medium_000.ogg', 'kenney/impactGlass_medium_002.ogg', 'kenney/impactGlass_medium_004.ogg', 'kenney/impactMetal_light_003.ogg'],
  };
  private lastPlayedSamples = new Map<string, string>();

  constructor(settings: AudioSettings) {
    this.settings = { ...settings };
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch {
        return;
      }

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();

      // Studio mastering EQ: warm low body + crisp ASMR air shelf
      this.warmShelf = this.ctx.createBiquadFilter();
      this.warmShelf.type = 'lowshelf';
      this.warmShelf.frequency.value = 120;
      this.warmShelf.gain.value = 3.5;

      this.airShelf = this.ctx.createBiquadFilter();
      this.airShelf.type = 'highshelf';
      this.airShelf.frequency.value = 4800;
      this.airShelf.gain.value = 3.0;

      // Punchy glue compressor prevents harsh clipping on dense bubble/grain cascades
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 16;
      this.compressor.ratio.value = 3.2;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.095;

      this.sfxGain.connect(this.warmShelf);
      this.warmShelf.connect(this.airShelf);
      this.airShelf.connect(this.compressor);
      this.compressor.connect(this.masterGain);

      // Lush filtered stereo room reverb with early reflections for close-mic'd tactile space
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = 0.28;
      try {
        this.reverbNode = this.ctx.createConvolver();
        const sr = this.ctx.sampleRate;
        const irLen = Math.floor(sr * 0.88);
        const ir = this.ctx.createBuffer(2, irLen, sr);
        const earlyTaps = [0.007, 0.013, 0.021, 0.032, 0.044];
        for (let ch = 0; ch < 2; ch++) {
          const data = ir.getChannelData(ch);
          let lp = 0;
          for (let i = 0; i < irLen; i++) {
            const norm = i / irLen;
            const env = Math.pow(1 - norm, 3.6);
            // Smoothly low-pass filtered noise (no harsh metallic sizzle)
            const raw = Math.random() * 2 - 1;
            lp = lp * 0.62 + raw * 0.38;
            data[i] = lp * env * 0.42;
          }
          // Subtle studio early reflection taps
          for (let k = 0; k < earlyTaps.length; k++) {
            const pos = Math.floor((earlyTaps[k] + ch * 0.0023) * sr);
            if (pos < irLen) {
              data[pos] += (k % 2 === 0 ? 1 : -1) * (0.28 - k * 0.045);
            }
          }
        }
        this.reverbNode.buffer = ir;
        this.airShelf.connect(this.reverbNode);
        this.reverbNode.connect(this.reverbGain);
        this.reverbGain.connect(this.compressor);
      } catch {
        // Fallback dry-only if convolver fails
      }

      this.ambientGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Short procedural accents are layered beneath verified recordings; ambience remains recorded.
      this.ambientGain.gain.value = 0;
      this.createNoiseBuffers();
      void this.loadFoleySamples();
      if (this.desiredAmbientFile) void this.loadAmbientFile(this.desiredAmbientFile);
      if (this.desiredAmbientSecondaryFile) void this.loadAmbientFile(this.desiredAmbientSecondaryFile);
      void this.loadUiAudioLibrary();
      this.applySettings();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  private async loadAssetBuffer(path: string): Promise<AudioBuffer | null> {
    const cached = this.foleyBuffers.get(path);
    if (cached) return cached;
    const pending = this.audioLoadPromises.get(path);
    if (pending) return pending;
    const context = this.ctx;
    if (!context || typeof fetch === 'undefined') return null;

    const request = (async () => {
      try {
        const response = await fetch(import.meta.env.BASE_URL + path);
        if (!response.ok) return null;
        const data = await response.arrayBuffer();
        const decoded = await context.decodeAudioData(data);
        if (this.ctx !== context) return null;
        this.foleyBuffers.set(path, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.audioLoadPromises.delete(path);
      }
    })();
    this.audioLoadPromises.set(path, request);
    return request;
  }

  private async playLibrarySample(path: string, intensity = 0.28) {
    const context = this.ctx;
    if (!context || !this.canPlay() || !this.sfxGain) return;
    const buffer = await this.loadAssetBuffer(path);
    if (!buffer || this.ctx !== context || !this.canPlay() || !this.sfxGain) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = randRange(0.96, 1.04);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.015, intensity), context.currentTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + Math.min(1.4, Math.max(0.18, buffer.duration)));
    source.connect(gain);
    gain.connect(this.sfxGain);
    source.start();
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
  }

  playUiCue(cue: 'click' | 'confirm' | 'back' | 'hover' = 'click') {
    if (this.settings.muted) return;
    if (!this.uiAudioFiles.length) {
      this.pendingUiCue = cue;
      return;
    }
    if (!this.canPlay()) return;
    const patterns: Record<typeof cue, RegExp> = {
      click: /click|tap|select|button/i,
      confirm: /confirm|success|accept|unlock|complete|start|check/i,
      back: /back|cancel|close|deny/i,
      hover: /hover|rollover|over/i,
    };
    const matches = this.uiAudioFiles.filter((file) => patterns[cue].test(file.filename));
    const pool = matches.length ? matches : this.uiAudioFiles;
    const selected = pool[Math.floor(Math.random() * pool.length)];
    if (selected) void this.playLibrarySample(selected.path, cue === 'hover' ? 0.12 : 0.26);
  }

  private async loadFoleySamples() {
    if (!this.ctx || typeof fetch === 'undefined') return;
    // Warm event cues first, then surface variants, with bounded concurrency to avoid
    // a burst of simultaneous decodes on mobile devices.
    const files = [...new Set([...Object.values(this.eventFiles).flat(), ...Object.values(this.foleyFiles).flat()])];
    let cursor = 0;
    const context = this.ctx;
    const worker = async () => {
      while (true) {
        const index = cursor++;
        if (index >= files.length) return;
        const file = files[index];
        try {
          const response = await fetch(`${import.meta.env.BASE_URL}audio/${file}`);
          if (!response.ok || this.ctx !== context) continue;
          const data = await response.arrayBuffer();
          const decoded = await context.decodeAudioData(data);
          if (this.ctx === context) this.foleyBuffers.set(file, decoded);
        } catch {
          // Missing recordings fail silently; procedural material accents remain available.
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(8, files.length) }, () => worker()));
  }

  private playRecordedFoley(materialId: MaterialId, intensity: number, pan: number, t: number): boolean {
    return this.playRecordedFiles(this.foleyFiles[materialId], 'surface:' + materialId, intensity, pan, t);
  }

  private playRecordedEvent(event: string, intensity: number, pan = 0, t = this.ctx?.currentTime ?? 0): boolean {
    return this.playRecordedFiles(this.eventFiles[event] ?? [], 'event:' + event, intensity, pan, t);
  }

  private playRecordedFiles(files: string[], group: string, intensity: number, pan: number, t: number): boolean {
    if (!files.length || !this.ctx || !this.sfxGain) return false;
    const available = files.filter((file) => this.foleyBuffers.has(file));
    if (!available.length) return false;
    const previous = this.lastPlayedSamples.get(group);
    const candidates = available.length > 1 ? available.filter((file) => file !== previous) : available;
    const file = candidates[Math.floor(Math.random() * candidates.length)];
    this.lastPlayedSamples.set(group, file);
    const buffer = this.foleyBuffers.get(file)!;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = randRange(0.92, 1.08);
    const gain = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    const level = Math.min(1.2, Math.max(0.16, intensity)) * randRange(0.82, 1.0);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(level * 0.78, t + 0.009);
    gain.gain.setTargetAtTime(level * 0.56, t + 0.028, 0.065);
    gain.gain.setTargetAtTime(0.0001, t + Math.max(0.1, buffer.duration * 0.76), 0.1);
    source.connect(gain);
    if (panner) {
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      gain.connect(panner);
      panner.connect(this.sfxGain);
    } else {
      gain.connect(this.sfxGain);
    }
    source.start(t);
    source.stop(t + Math.min(buffer.duration, 2.4));
    return true;
  }

  private playMaterialAccent(materialId: MaterialId, intensity: number, t: number) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || !this.pinkBuffer || !this.brownBuffer) return;
    const ctx = this.ctx;
    const out = this.sfxGain;
    const vol = Math.min(0.78, Math.max(0.2, intensity)) * 0.38;
    switch (materialId) {
      case 'sand': this.synthSand(ctx, out, vol, t); break;
      case 'slime': this.synthSlime(ctx, out, vol, t); break;
      case 'foam': this.synthFoam(ctx, out, vol, t); break;
      case 'bubblewrap': this.synthBubbleCluster(ctx, out, vol, t); break;
      case 'chrome': this.synthChrome(ctx, out, vol, t); break;
      case 'carpet': this.synthCarpet(ctx, out, vol, t); break;
      case 'jelly': this.synthJelly(ctx, out, vol, t); break;
      case 'crystal': this.synthCrystal(ctx, out, vol, t); break;
      case 'water': this.synthWater(ctx, out, vol, t); break;
      case 'leaves': this.synthLeaves(ctx, out, vol, t); break;
      case 'snow': this.synthSnow(ctx, out, vol, t); break;
      case 'honey': this.synthHoney(ctx, out, vol, t); break;
      case 'lava': this.synthLava(ctx, out, vol, t); break;
      case 'velvet': this.synthVelvet(ctx, out, vol, t); break;
      case 'moss': this.synthMoss(ctx, out, vol, t); break;
      case 'pebbles': this.synthPebbles(ctx, out, vol, t); break;
      case 'confetti': this.synthConfetti(ctx, out, vol, t); break;
      case 'clay': this.synthClay(ctx, out, vol, t); break;
      case 'ice': this.synthIce(ctx, out, vol, t); break;
      case 'grass': this.synthGrass(ctx, out, vol, t); break;
    }
  }

  private createNoiseBuffers() {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.4;

    const white = this.ctx.createBuffer(1, length, sampleRate);
    const wData = white.getChannelData(0);
    for (let i = 0; i < length; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = white;

    const pink = this.ctx.createBuffer(1, length, sampleRate);
    const pData = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const wn = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + wn * 0.0555179;
      b1 = 0.99332 * b1 + wn * 0.0750759;
      b2 = 0.96900 * b2 + wn * 0.1538520;
      b3 = 0.86650 * b3 + wn * 0.3104856;
      b4 = 0.55000 * b4 + wn * 0.5329522;
      b5 = -0.7616 * b5 - wn * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + wn * 0.5362) * 0.095;
      b6 = wn * 0.115926;
    }
    this.pinkBuffer = pink;

    const brown = this.ctx.createBuffer(1, length, sampleRate);
    const brData = brown.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const wn = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.025 * wn) / 1.025;
      brData[i] = Math.max(-1, Math.min(1, lastOut * 3.8));
    }
    this.brownBuffer = brown;
  }

  private async loadAmbientFile(file: string): Promise<AudioBuffer | null> {
    const cached = this.ambientBuffers.get(file);
    if (cached) {
      if (this.desiredAmbientFile === file) this.switchAmbientBuffer(file);
      if (this.desiredAmbientSecondaryFile === file) this.switchAmbientSecondaryBuffer(file);
      return cached;
    }
    const pending = this.ambientLoadPromises.get(file);
    if (pending) return pending;
    const context = this.ctx;
    if (!context || typeof fetch === 'undefined') return null;

    const request = (async () => {
      try {
        const response = await fetch(import.meta.env.BASE_URL + 'assets/audio/ambient/' + file);
        if (!response.ok) return null;
        const data = await response.arrayBuffer();
        const decoded = await context.decodeAudioData(data);
        if (this.ctx !== context) return null;
        this.ambientBuffers.set(file, decoded);
        if (this.desiredAmbientFile === file) this.switchAmbientBuffer(file);
        if (this.desiredAmbientSecondaryFile === file) this.switchAmbientSecondaryBuffer(file);
        return decoded;
      } catch {
        // Missing ambience never blocks gameplay.
        return null;
      } finally {
        this.ambientLoadPromises.delete(file);
      }
    })();
    this.ambientLoadPromises.set(file, request);
    return request;
  }

  private async loadUiAudioLibrary() {
    if (typeof fetch === 'undefined') return;
    try {
      const response = await fetch(import.meta.env.BASE_URL + 'assets/audio/kenney/manifest.json');
      if (!response.ok) return;
      const manifest = await response.json() as {
        files?: Array<{ filename?: string; path?: string; pack?: string }>;
      };
      this.uiAudioFiles = (manifest.files ?? [])
        .filter((file) =>
          !!file.filename &&
          !!file.path &&
          (file.pack === 'interface-sounds' || file.pack === 'ui-audio')
        )
        .map((file) => ({ filename: file.filename!, path: file.path! }));
      const queued = this.pendingUiCue;
      this.pendingUiCue = null;
      if (queued) this.playUiCue(queued);
    } catch {
      // The original tactile Foley library remains available if the optional UI pack is offline.
    }
  }

  private switchAmbientBuffer(file: string) {
    if (!this.ctx || !this.ambientGain) return;
    const buffer = this.ambientBuffers.get(file);
    if (!buffer || this.activeAmbientFile === file) return;

    const now = this.ctx.currentTime;
    const previousSource = this.ambientSource;
    const previousGain = this.ambientSourceGain;
    const source = this.ctx.createBufferSource();
    const sourceGain = this.ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    sourceGain.gain.setValueAtTime(0.0001, now);
    source.connect(sourceGain);
    sourceGain.connect(this.ambientGain);
    source.start(now);
    sourceGain.gain.setTargetAtTime(0.62, now, 0.65);

    if (previousGain && previousSource) {
      previousGain.gain.cancelScheduledValues(now);
      previousGain.gain.setTargetAtTime(0.0001, now, 0.38);
      try {
        previousSource.stop(now + 1.8);
      } catch {
        // The previous loop may already have stopped.
      }
    }

    source.onended = () => {
      source.disconnect();
      sourceGain.disconnect();
    };
    this.ambientSource = source;
    this.ambientSourceGain = sourceGain;
    this.activeAmbientFile = file;
  }

  private switchAmbientSecondaryBuffer(file: string) {
    if (!this.ctx || !this.ambientGain) return;
    const buffer = this.ambientBuffers.get(file);
    if (!buffer || this.activeAmbientSecondaryFile === file) return;

    const now = this.ctx.currentTime;
    const previousSource = this.ambientSourceSecondary;
    const previousGain = this.ambientSourceGainSecondary;
    const source = this.ctx.createBufferSource();
    const sourceGain = this.ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    sourceGain.gain.setValueAtTime(0.0001, now);
    source.connect(sourceGain);
    sourceGain.connect(this.ambientGain);
    source.start(now);
    sourceGain.gain.setTargetAtTime(0.2, now, 0.85);

    if (previousGain && previousSource) {
      previousGain.gain.cancelScheduledValues(now);
      previousGain.gain.setTargetAtTime(0.0001, now, 0.42);
      try { previousSource.stop(now + 2.0); } catch { /* already stopped */ }
    }
    source.onended = () => {
      source.disconnect();
      sourceGain.disconnect();
    };
    this.ambientSourceSecondary = source;
    this.ambientSourceGainSecondary = sourceGain;
    this.activeAmbientSecondaryFile = file;
  }

  setAmbientScene(themeId: string) {
    const scenes: Record<string, [string, string]> = {
      rainbow_dunes: ['wind.ogg', 'grass.ogg'],
      slime_factory: ['water.ogg', 'rain.ogg'],
      marshmallow_mountains: ['wind.ogg', 'birds.ogg'],
      bubble_paradise: ['birds.ogg', 'water.ogg'],
      chrome_city: ['indoor.ogg', 'town.ogg'],
      candy_kingdom: ['birds.ogg', 'water.ogg'],
      jelly_jungle: ['forest.ogg', 'birds.ogg'],
      crystal_caverns: ['cave.ogg', 'water.ogg'],
      floating_islands: ['waves.ogg', 'wind.ogg'],
      neon_dreamscape: ['crickets.mp3', 'rain.ogg'],
    };
    const [primary, secondary] = scenes[themeId] ?? ['wind.ogg', 'grass.ogg'];
    if (this.desiredAmbientFile === primary && this.desiredAmbientSecondaryFile === secondary) return;
    this.desiredAmbientFile = primary;
    this.desiredAmbientSecondaryFile = secondary;
    if (this.ctx) {
      void this.loadAmbientFile(primary);
      void this.loadAmbientFile(secondary);
    }
  }

  updateSettings(settings: AudioSettings) {
    this.settings = { ...settings };
    this.applySettings();
  }

  private applySettings() {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.ambientGain) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(
      this.settings.muted ? 0 : this.settings.masterVolume,
      t,
      0.04
    );
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, t, 0.04);
    this.ambientGain.gain.setTargetAtTime(this.settings.ambientVolume * 0.4, t, 0.08);
  }

  private canPlay(): boolean {
    return this.unlocked && !!this.ctx && !!this.sfxGain && !this.settings.muted && this.ctx.state === 'running';
  }

  playFootstep(materialId: MaterialId, intensity = 1.0, pan = 0, delay = 0) {
    if (!this.unlocked || !this.ctx || !this.sfxGain || this.settings.muted) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const vol = Math.min(1.4, Math.max(0.28, intensity));
    // Recorded CC0 material Foley is the anchor; a restrained procedural layer adds tactile detail.
    this.playRecordedFoley(materialId, vol, pan, t);
    this.playMaterialAccent(materialId, vol, t);
  }

  /** Plays a rhythmic 3-step stereo close-mic'd ASMR audition right on the Web Audio clock */
  previewSound(materialId: MaterialId) {
    this.unlock();
    if (!this.ctx) return;
    this.playFootstep(materialId, 1.12, -0.32, 0.01);
    this.playFootstep(materialId, 1.0, 0.32, 0.19);
    this.playFootstep(materialId, 1.2, -0.1, 0.36);
  }

  playBubblePop(_pitchScale = 1.0, pan = 0) {
    if (!this.canPlay() || !this.ctx) return;
    // Layer the recorded wet Foley take with a short randomized micro-bubble cluster.
    const t = this.ctx.currentTime;
    this.playRecordedFoley('jelly', 0.95, pan, t);
    this.synthBubbleCluster(this.ctx, this.sfxGain!, 0.34, t + 0.008);
  }

  private createPannerOrGain(pan: number): AudioNode {
    const ctx = this.ctx!;
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      p.connect(this.sfxGain!);
      return p;
    }
    return this.sfxGain!;
  }

  private noiseSrc(ctx: AudioContext, kind: 'white' | 'pink' | 'brown', startTime: number): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = (kind === 'brown' ? this.brownBuffer : kind === 'pink' ? this.pinkBuffer : this.noiseBuffer)!;
    src.loop = false;
    src.start(startTime, Math.random() * 0.7);
    return src;
  }

  private subThump(ctx: AudioContext, out: AudioNode, t: number, fStart: number, fEnd: number, dur: number, amp: number) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, fEnd), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.015);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.025);
  }

  private burstNoise(
    ctx: AudioContext,
    out: AudioNode,
    t: number,
    kind: 'white' | 'pink' | 'brown',
    filterType: BiquadFilterType,
    fStart: number,
    fEnd: number,
    q: number,
    attack: number,
    dur: number,
    amp: number
  ) {
    const src = this.noiseSrc(ctx, kind, t);
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(Math.max(40, fStart), t);
    if (fEnd !== fStart) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), t + dur);
    }
    flt.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(amp, t + attack);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(out);
    src.stop(t + dur + 0.02);
  }

  private synthSand(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Deep muffled foot compression in dry kinetic sand
    this.subThump(ctx, out, t, randRange(92, 118), 38, 0.085, 0.22 * vol);
    this.burstNoise(ctx, out, t, 'brown', 'lowpass', 420, 180, 0.7, 0.012, 0.14, 0.26 * vol);

    // Dense silica micro-grain cascade (9 crisp individual crunches)
    for (let i = 0; i < 9; i++) {
      const st = t + i * randRange(0.007, 0.016);
      const f = randRange(1600, 4400);
      this.burstNoise(ctx, out, st, 'pink', 'bandpass', f, f * 0.72, 2.2, 0.003, randRange(0.025, 0.055), randRange(0.11, 0.22) * vol);
    }
    // Fine shimmering grain tail
    this.burstNoise(ctx, out, t + 0.02, 'white', 'highpass', 3800, 5200, 0.8, 0.015, 0.14, 0.085 * vol);
  }

  private synthSlime(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Deep viscous body squish
    this.subThump(ctx, out, t, randRange(120, 165), 48, 0.13, 0.24 * vol);

    // Dual opposing resonant wet formant squelches
    const f1 = randRange(220, 360);
    this.burstNoise(ctx, out, t, 'white', 'bandpass', f1, f1 * 3.4, 9.5, 0.018, 0.17, 0.28 * vol);
    this.burstNoise(ctx, out, t + 0.025, 'pink', 'bandpass', f1 * 2.8, f1 * 0.9, 7.5, 0.015, 0.16, 0.24 * vol);

    // 3 juicy popping suction bubbles
    for (let i = 0; i < 3; i++) {
      const st = t + 0.01 + i * randRange(0.026, 0.048);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const bf = randRange(160, 340) * (1 + i * 0.25);
      osc.frequency.setValueAtTime(bf, st);
      osc.frequency.exponentialRampToValueAtTime(bf * randRange(2.2, 3.2), st + 0.068);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime((0.18 - i * 0.035) * vol, st + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.085);
      osc.connect(g);
      g.connect(out);
      osc.start(st);
      osc.stop(st + 0.095);
    }
  }

  private synthFoam(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Plush giant marshmallow compression + warm pillowy exhale
    this.subThump(ctx, out, t, randRange(82, 102), 34, 0.15, 0.3 * vol);
    this.burstNoise(ctx, out, t, 'brown', 'lowpass', 380, 140, 0.6, 0.025, 0.2, 0.32 * vol);
    this.burstNoise(ctx, out, t + 0.02, 'pink', 'bandpass', randRange(520, 760), 260, 0.9, 0.03, 0.22, 0.16 * vol);
    // Tiny soft rebound puff
    this.burstNoise(ctx, out, t + 0.11, 'pink', 'lowpass', 620, 320, 0.7, 0.025, 0.12, 0.08 * vol);
  }

  private synthBubbleCluster(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Staggered cluster of 2–3 ultra-crisp blister pops per step!
    const count = Math.random() > 0.38 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const delay = i * randRange(0.022, 0.05);
      const pitch = randRange(0.84, 1.32);
      this.synthSingleBubble(ctx, out, vol * (i === 0 ? 1.05 : randRange(0.75, 0.96)), pitch, t + delay);
    }
  }

  private synthSingleBubble(ctx: AudioContext, out: AudioNode, vol: number, pitchScale: number, t: number) {
    // Iconic hollow air-chamber POP transient
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const fStart = randRange(820, 1180) * pitchScale;
    osc.frequency.setValueAtTime(fStart, t);
    osc.frequency.exponentialRampToValueAtTime(randRange(145, 220) * pitchScale, t + 0.032);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, t);
    og.gain.linearRampToValueAtTime(0.38 * vol, t + 0.0018);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    osc.connect(og);
    og.connect(out);
    osc.start(t);
    osc.stop(t + 0.046);

    // Punchy lower air-release thump
    this.subThump(ctx, out, t, 260 * pitchScale, 90, 0.032, 0.24 * vol);

    // Crisp plastic film snap crackle
    this.burstNoise(ctx, out, t, 'white', 'bandpass', randRange(2400, 4600) * pitchScale, 1900, 2.2, 0.001, 0.024, 0.28 * vol);
    this.burstNoise(ctx, out, t + 0.006, 'white', 'highpass', 4800, 4800, 0.8, 0.001, 0.018, 0.16 * vol);
  }

  private synthChrome(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Heavy liquid mercury harmonic FM ripple
    this.subThump(ctx, out, t, 180, 72, 0.12, 0.18 * vol);

    const base = randRange(280, 430);
    [1, 2.71, 4.18].forEach((ratio, idx) => {
      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      const f = base * ratio;
      carrier.frequency.setValueAtTime(f, t + idx * 0.008);
      carrier.frequency.exponentialRampToValueAtTime(f * (idx === 0 ? 1.24 : 1.08), t + 0.22);

      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.value = f * 1.414;
      const mg = ctx.createGain();
      mg.gain.setValueAtTime((idx === 0 ? 180 : 65) * vol, t);
      mg.gain.exponentialRampToValueAtTime(4, t + 0.19);
      mod.connect(mg);
      mg.connect(carrier.frequency);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t + idx * 0.008);
      g.gain.linearRampToValueAtTime((idx === 0 ? 0.19 : 0.085) * vol, t + idx * 0.008 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28 - idx * 0.04);
      carrier.connect(g);
      g.connect(out);
      carrier.start(t + idx * 0.008);
      mod.start(t + idx * 0.008);
      carrier.stop(t + 0.31);
      mod.stop(t + 0.31);
    });
  }

  private synthCarpet(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Cozy plush rug step: warm low thump + velvety fiber brush
    this.subThump(ctx, out, t, randRange(78, 96), 34, 0.095, 0.24 * vol);
    this.burstNoise(ctx, out, t, 'brown', 'lowpass', 360, 180, 0.7, 0.018, 0.14, 0.25 * vol);
    this.burstNoise(ctx, out, t + 0.008, 'pink', 'bandpass', randRange(650, 980), 420, 0.85, 0.022, 0.15, 0.2 * vol);
  }

  private synthJelly(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Juicy rubbery elastic boing-wobble with rapid vibrato + wet smack
    this.subThump(ctx, out, t, 145, 58, 0.12, 0.22 * vol);
    this.burstNoise(ctx, out, t, 'white', 'bandpass', 580, 1400, 6.0, 0.006, 0.065, 0.14 * vol);

    const base = randRange(185, 245);
    [1, 1.5].forEach((mult, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(base * mult, t);
      osc.frequency.exponentialRampToValueAtTime(base * mult * 0.68, t + 0.31);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = randRange(21, 27);
      const lfoG = ctx.createGain();
      lfoG.gain.setValueAtTime(58 * mult, t);
      lfoG.gain.exponentialRampToValueAtTime(5, t + 0.29);
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime((idx === 0 ? 0.26 : 0.09) * vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + 0.34);
      lfo.stop(t + 0.34);
    });
  }

  private synthCrystal(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Sparkling multi-partial gemstone bell + crisp diamond tap
    const scale = [1046.5, 1174.66, 1318.5, 1567.98, 1760.0, 2093.0, 2349.3];
    const root = scale[Math.floor(Math.random() * scale.length)];
    this.burstNoise(ctx, out, t, 'white', 'highpass', 5800, 5800, 1.2, 0.001, 0.02, 0.14 * vol);

    [1, 1.5, 2.01, 2.98].forEach((ratio, idx) => {
      const st = t + idx * 0.012;
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(root * ratio, st);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime((0.14 / (idx * 0.75 + 1)) * vol, st + 0.003);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.42 - idx * 0.05);
      osc.connect(g);
      g.connect(out);
      osc.start(st);
      osc.stop(st + 0.46);
    });
  }

  private synthWater(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Lush pool splash body + crisp spray
    this.subThump(ctx, out, t, 140, 54, 0.09, 0.2 * vol);
    this.burstNoise(ctx, out, t, 'pink', 'bandpass', randRange(1100, 1700), 420, 1.1, 0.008, 0.22, 0.3 * vol);
    this.burstNoise(ctx, out, t + 0.01, 'white', 'highpass', 2600, 4200, 0.8, 0.01, 0.16, 0.16 * vol);

    // 5 rising bubble droplet plinks
    for (let i = 0; i < 5; i++) {
      const st = t + 0.014 + i * randRange(0.022, 0.042);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const f = randRange(340, 820) * (1 + i * 0.12);
      osc.frequency.setValueAtTime(f, st);
      osc.frequency.exponentialRampToValueAtTime(f * randRange(2.0, 2.8), st + 0.062);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime((0.13 - i * 0.016) * vol, st + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.075);
      osc.connect(g);
      g.connect(out);
      osc.start(st);
      osc.stop(st + 0.085);
    }
  }

  private synthLeaves(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Ground crunch thump + 8 crisp brittle dry leaf crackles!
    this.subThump(ctx, out, t, 96, 42, 0.07, 0.14 * vol);
    for (let i = 0; i < 8; i++) {
      const st = t + i * randRange(0.009, 0.022);
      const f = randRange(2200, 5600);
      this.burstNoise(ctx, out, st, 'white', 'bandpass', f, f * 0.78, 2.8, 0.002, randRange(0.028, 0.058), randRange(0.1, 0.22) * vol);
    }
    this.burstNoise(ctx, out, t, 'pink', 'bandpass', 1600, 900, 1.0, 0.014, 0.16, 0.16 * vol);
  }

  private synthSnow(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Unmistakable deep powdery boot sink + crisp cold frost crunch + twin squeaks!
    this.subThump(ctx, out, t, 88, 36, 0.12, 0.25 * vol);
    this.burstNoise(ctx, out, t, 'brown', 'lowpass', 360, 150, 0.7, 0.016, 0.16, 0.26 * vol);

    for (let i = 0; i < 7; i++) {
      const st = t + i * randRange(0.011, 0.022);
      const f = randRange(1800, 4200);
      this.burstNoise(ctx, out, st, 'pink', 'bandpass', f, f * 0.68, 1.8, 0.008, 0.055, randRange(0.14, 0.26) * vol);
    }

    // Classic sub-zero packed snow squeak
    for (let k = 0; k < 2; k++) {
      const st = t + 0.024 + k * 0.04;
      const sq = ctx.createOscillator();
      sq.type = 'sine';
      const sf = randRange(1580, 2250);
      sq.frequency.setValueAtTime(sf, st);
      sq.frequency.exponentialRampToValueAtTime(sf * 0.7, st + 0.075);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.001, st);
      sg.gain.linearRampToValueAtTime((k === 0 ? 0.07 : 0.045) * vol, st + 0.018);
      sg.gain.exponentialRampToValueAtTime(0.001, st + 0.088);
      sq.connect(sg);
      sg.connect(out);
      sq.start(st);
      sq.stop(st + 0.095);
    }
  }

  private synthHoney(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Slow thick syrupy suction swell + sticky peel smack clicks + golden bloop
    this.subThump(ctx, out, t, 98, 42, 0.16, 0.24 * vol);
    this.burstNoise(ctx, out, t, 'pink', 'bandpass', 180, 860, 6.8, 0.036, 0.22, 0.3 * vol);
    this.burstNoise(ctx, out, t + 0.09, 'white', 'bandpass', 1400, 2400, 5.2, 0.004, 0.04, 0.18 * vol);

    const f = randRange(115, 165);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, t + 0.025);
    osc.frequency.exponentialRampToValueAtTime(f * 2.7, t + 0.19);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t + 0.025);
    g.gain.linearRampToValueAtTime(0.2 * vol, t + 0.055);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g);
    g.connect(out);
    osc.start(t + 0.025);
    osc.stop(t + 0.24);
  }

  private synthLava(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Heavy volcanic basalt bass crack + steam hiss + popping embers
    this.subThump(ctx, out, t, 125, 32, 0.15, 0.32 * vol);
    this.burstNoise(ctx, out, t, 'white', 'highpass', 2400, 3800, 0.9, 0.014, 0.24, 0.24 * vol);

    const crack = ctx.createOscillator();
    crack.type = 'sawtooth';
    crack.frequency.setValueAtTime(randRange(165, 240), t);
    crack.frequency.exponentialRampToValueAtTime(48, t + 0.095);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 680;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.2 * vol, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    crack.connect(lp);
    lp.connect(cg);
    cg.connect(out);
    crack.start(t);
    crack.stop(t + 0.13);

    // 4 ember crackles
    for (let i = 0; i < 4; i++) {
      const st = t + 0.018 + i * randRange(0.028, 0.052);
      this.burstNoise(ctx, out, st, 'white', 'bandpass', randRange(3400, 6200), 2200, 3.0, 0.001, 0.02, 0.14 * vol);
    }
  }

  private synthVelvet(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Silky ASMR brushed velvet whisper
    this.subThump(ctx, out, t, 76, 36, 0.1, 0.14 * vol);
    this.burstNoise(ctx, out, t, 'pink', 'bandpass', randRange(950, 1450), 480, 0.75, 0.038, 0.22, 0.24 * vol);
    this.burstNoise(ctx, out, t + 0.02, 'white', 'bandpass', 2600, 1600, 0.9, 0.03, 0.17, 0.065 * vol);
  }

  private synthMoss(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Damp spongy cushion sink + lush forest breath + micro leaf rustle
    this.subThump(ctx, out, t, randRange(108, 136), 44, 0.14, 0.24 * vol);
    this.burstNoise(ctx, out, t, 'brown', 'lowpass', 480, 180, 0.7, 0.02, 0.16, 0.24 * vol);
    this.burstNoise(ctx, out, t + 0.01, 'pink', 'bandpass', randRange(900, 1400), 620, 1.1, 0.02, 0.17, 0.18 * vol);
    this.burstNoise(ctx, out, t + 0.03, 'white', 'bandpass', 2800, 2200, 2.0, 0.004, 0.035, 0.08 * vol);
  }

  private synthPebbles(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Staggered realistic ceramic river-stone clacks + subtle gravel shift
    this.burstNoise(ctx, out, t, 'pink', 'bandpass', 1200, 650, 1.4, 0.006, 0.1, 0.14 * vol);
    for (let i = 0; i < 5; i++) {
      const st = t + i * randRange(0.014, 0.036);
      const f = randRange(1050, 2850);
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, st);
      osc.frequency.exponentialRampToValueAtTime(f * 0.54, st + 0.026);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f * 1.15;
      bp.Q.value = 4.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime((0.28 - i * 0.038) * vol, st + 0.0018);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.034);
      osc.connect(bp);
      bp.connect(g);
      g.connect(out);
      osc.start(st);
      osc.stop(st + 0.042);

      // Tiny stone grit click
      this.burstNoise(ctx, out, st, 'white', 'highpass', 3200, 3200, 1.0, 0.001, 0.014, 0.09 * vol);
    }
  }

  private synthConfetti(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Crisp joyful metallic foil crinkle flurry
    this.subThump(ctx, out, t, 140, 65, 0.055, 0.12 * vol);
    for (let i = 0; i < 9; i++) {
      const st = t + i * randRange(0.008, 0.022);
      const f = randRange(3400, 7400);
      this.burstNoise(ctx, out, st, 'white', 'bandpass', f, f * 0.85, 3.0, 0.002, randRange(0.022, 0.046), randRange(0.085, 0.16) * vol);
    }
  }

  private synthClay(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Heavy dense sculptural putty slap-thump + tiny wet peel
    this.subThump(ctx, out, t, randRange(82, 106), 30, 0.14, 0.36 * vol);
    this.burstNoise(ctx, out, t, 'brown', 'lowpass', 320, 120, 0.8, 0.006, 0.11, 0.24 * vol);
    this.burstNoise(ctx, out, t + 0.06, 'pink', 'bandpass', 620, 1100, 4.5, 0.004, 0.045, 0.1 * vol);
  }

  private synthIce(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Deep glacier groan + sharp branching fracture snaps + sparkling frost!
    this.subThump(ctx, out, t, 130, 46, 0.16, 0.22 * vol);
    for (let i = 0; i < 4; i++) {
      const st = t + i * randRange(0.012, 0.026);
      const f = randRange(1800, 3800);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, st);
      osc.frequency.exponentialRampToValueAtTime(f * 0.38, st + 0.055);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime((0.18 - i * 0.025) * vol, st + 0.0018);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.11);
      osc.connect(g);
      g.connect(out);
      osc.start(st);
      osc.stop(st + 0.13);

      this.burstNoise(ctx, out, st, 'white', 'highpass', randRange(3600, 6200), 3600, 1.1, 0.001, 0.032, 0.18 * vol);
    }
  }

  private synthGrass(ctx: AudioContext, out: AudioNode, vol: number, t: number) {
    // Fresh meadow stride: soft soil thump + lush blade swish cluster + dew snaps
    this.subThump(ctx, out, t, 96, 40, 0.09, 0.18 * vol);
    this.burstNoise(ctx, out, t, 'pink', 'bandpass', randRange(1600, 2600), 920, 1.2, 0.016, 0.18, 0.26 * vol);
    for (let i = 0; i < 4; i++) {
      const st = t + i * randRange(0.012, 0.025);
      this.burstNoise(ctx, out, st, 'white', 'bandpass', randRange(2800, 4800), 2000, 2.2, 0.003, 0.04, 0.12 * vol);
    }
  }

  // Dedicated event layers use randomized recorded takes plus quiet designed accents.
  playJump() {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.playRecordedEvent('jump', 0.62, 0, t);
    this.burstNoise(this.ctx, this.sfxGain, t, 'pink', 'bandpass', 520, 2400, 0.8, 0.012, 0.14, 0.075);
  }

  playLanding(intensity = 1, perfect = false) {
    if (!this.canPlay() || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playRecordedEvent(perfect ? 'perfect' : 'land', Math.min(1.05, 0.62 + intensity * 0.22), 0, t);
    if (perfect) this.playRecordedEvent('discovery', 0.24, 0.18, t + 0.025);
  }

  playSlide() {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.playRecordedEvent('slide', 0.58, 0, t);
    this.burstNoise(this.ctx, this.sfxGain, t + 0.012, 'brown', 'lowpass', 720, 180, 0.7, 0.025, 0.24, 0.11);
  }

  playRopeStretch(intensity = 0.85) {
    if (!this.canPlay() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.playbackRate.setValueAtTime(0.58, t);
    source.playbackRate.exponentialRampToValueAtTime(1.32, t + 0.42);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.72;
    filter.frequency.setValueAtTime(260, t);
    filter.frequency.exponentialRampToValueAtTime(1250, t + 0.34);
    filter.frequency.exponentialRampToValueAtTime(520, t + 0.72);
    const gain = ctx.createGain();
    const level = Math.min(0.72, Math.max(0.18, intensity)) * 0.42;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(level, t + 0.08);
    gain.gain.setTargetAtTime(level * 0.68, t + 0.16, 0.11);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.78);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    source.start(t);
    source.stop(t + 0.8);

    const pluck = ctx.createOscillator();
    const pluckGain = ctx.createGain();
    pluck.type = 'triangle';
    pluck.frequency.setValueAtTime(185, t + 0.28);
    pluck.frequency.exponentialRampToValueAtTime(92, t + 0.62);
    pluckGain.gain.setValueAtTime(0.0001, t + 0.28);
    pluckGain.gain.linearRampToValueAtTime(level * 0.22, t + 0.31);
    pluckGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    pluck.connect(pluckGain);
    pluckGain.connect(this.sfxGain);
    pluck.start(t + 0.28);
    pluck.stop(t + 0.92);
  }

  playRopeRelease() {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.burstNoise(this.ctx, this.sfxGain, t, 'pink', 'lowpass', 1150, 360, 0.36, 0.018, 0.16, 0.08);
    const tone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(420, t);
    tone.frequency.exponentialRampToValueAtTime(760, t + 0.16);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.12, t + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    tone.connect(gain);
    gain.connect(this.sfxGain);
    tone.start(t);
    tone.stop(t + 0.3);
  }

  playLaneSwitch() {
    if (!this.canPlay() || !this.ctx) return;
    this.playRecordedEvent('nearMiss', 0.3, 0, this.ctx.currentTime);
  }

  playToken(combo = 1) {
    if (!this.canPlay() || !this.ctx) return;
    this.playRecordedEvent('pickup', Math.min(0.95, 0.48 + combo * 0.025), 0, this.ctx.currentTime);
  }

  playNearMiss() {
    if (!this.canPlay() || !this.ctx) return;
    this.playRecordedEvent('nearMiss', 0.64, 0, this.ctx.currentTime);
  }

  playGoldenRush() {
    if (!this.canPlay() || !this.ctx) return;
    this.playRecordedEvent('powerup', 0.9, 0, this.ctx.currentTime);
  }

  playCrash() {
    if (!this.canPlay() || !this.ctx) return;
    this.playRecordedEvent('crash', 0.92, 0, this.ctx.currentTime);
  }

  playDiscovery() {
    if (!this.canPlay() || !this.ctx) return;
    this.playRecordedEvent('discovery', 0.88, 0, this.ctx.currentTime);
  }

  playCheckpoint() {
    if (!this.canPlay() || !this.ctx) return;
    this.playRecordedEvent('checkpoint', 0.82, 0, this.ctx.currentTime);
  }

  dispose() {
    try {
      this.ambientSource?.stop();
      this.ambientSourceSecondary?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ambientSource = null;
    this.ambientSourceGain = null;
    this.ambientSourceSecondary = null;
    this.ambientSourceGainSecondary = null;
    this.ambientBuffers.clear();
    this.ambientLoadPromises.clear();
    this.uiAudioFiles = [];
    this.audioLoadPromises.clear();
    this.lastPlayedSamples.clear();
    this.foleyBuffers.clear();
    this.ctx = null;
  }
}
