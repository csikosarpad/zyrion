import { Howl, Howler } from 'howler';
import type { ShotSound } from '@/types/weapon';
import { DEFAULT_AUDIO_SETTINGS } from '@/game/audio/AudioSettings';
import ambientUrl from '@/assets/audio/energysound-dark-cyberpunk-synthwave-505274.mp3?url';
import bossUrl from '@/assets/audio/kaazoom-dystopia-1-min-edit-aggressive-electronic-rock-music-474546.mp3?url';
import shot1 from '@/assets/audio/se_lax6qotnt7krqdib.mp3?url';
import shot2 from '@/assets/audio/se_yhm4w5qilhw6bsus.mp3?url';
import shot4 from '@/assets/audio/se_po3gaodp6st6vja2.mp3?url';
import scoutLaser from '@/assets/audio/se_clk3xsdraix4lnbc.mp3?url';
import bossLaser from '@/assets/audio/se_dleihc4yp4c5gylp.mp3?url';
import turretShot from '@/assets/audio/se_jhnsyquhtpwmeoo2.mp3?url';
import gateUrl from '@/assets/audio/rayon-plasma-laser-fulgurant_se_b4hm5titeabf2diw.mp3?url';
import sentinelWaveUrl from '@/assets/audio/freesound_community-braam-6150.mp3?url';

export type AudioScene = 'hangar' | 'gameplay' | 'boss' | 'outro' | 'silent';
const shotIndices: Record<Exclude<ShotSound, 'sentinelWave'>, number> = {
  plasma: 0, triplePlasma: 1, enemyLaser: 3, enemyPlasma: 1,
  bossLaser: 4, bossCannon: 2, turretCannon: 5,
};

export class AudioManager {
  private music: { ambient: Howl; boss: Howl } | null = null;
  private shots: Howl[] = [];
  private voices: { sound: Howl; id: number }[] = [];
  private gate: Howl | null = null;
  private sentinelWave: Howl | null = null;
  private gateVoice: number | null = null;
  private gateActive = false;
  private scene: AudioScene = 'hangar';
  private outroMusic: 'ambient' | 'boss' = 'ambient';
  private enabled = false;
  private paused = false;
  private hidden = document.hidden;
  private musicVolume = DEFAULT_AUDIO_SETTINGS.musicVolume;
  private effectsVolume = DEFAULT_AUDIO_SETTINGS.effectsVolume;
  private onError: () => void;
  private onBlocked: (blocked: boolean) => void;
  private abort = new AbortController();
  private disposed = false;

  constructor(onError: () => void, onBlocked: (blocked: boolean) => void = () => {}) {
    this.onError = onError;
    this.onBlocked = onBlocked;
    document.addEventListener('visibilitychange', () => {
      this.hidden = document.hidden;
      this.sync();
    }, { signal: this.abort.signal });
    const unlock = (): void => {
      if (this.enabled) {
        this.resumeContext();
        this.sync();
      }
    };
    document.addEventListener('pointerdown', unlock, { signal: this.abort.signal, capture: true });
    document.addEventListener('keydown', event => { if (!event.repeat) unlock(); }, { signal: this.abort.signal, capture: true });
  }

  get soundEnabled(): boolean { return this.enabled; }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled && !this.music) this.createSounds();
    if (enabled) for (const shot of this.shots) if (shot.state() === 'unloaded') shot.load();
    if (enabled && this.sentinelWave?.state() === 'unloaded') this.sentinelWave.load();
    if (enabled) this.resumeContext();
    else this.onBlocked(false);
    this.sync();
  }

  setScene(scene: AudioScene): void {
    if (scene === 'outro' && this.scene !== 'outro') this.outroMusic = this.scene === 'boss' ? 'boss' : 'ambient';
    this.scene = scene;
    if (scene === 'hangar' || scene === 'outro' || scene === 'silent') this.gateActive = false;
    this.sync();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.sync();
  }

  setGateActive(active: boolean): void {
    if (active === this.gateActive) return;
    this.gateActive = active;
    this.syncGate();
  }

  setVolumes(music: number, effects: number): void {
    this.musicVolume = music;
    this.effectsVolume = effects;
    if (this.music) {
      this.music.ambient.volume(music);
      this.music.boss.volume(music);
    }
    for (const shot of this.shots) shot.volume(effects);
    this.gate?.volume(effects * 0.55);
    this.sentinelWave?.volume(Math.min(1, effects * 1.5));
  }

  playShot(kind: ShotSound): void {
    if (!this.enabled || this.paused || this.hidden || this.scene === 'hangar' || this.scene === 'outro' || this.scene === 'silent') return;
    if (kind === 'sentinelWave') {
      if (this.sentinelWave?.state() === 'loaded') {
        this.sentinelWave.stop();
        this.sentinelWave.play();
      }
      return;
    }
    const sound = this.shots[shotIndices[kind]];
    if (!sound || sound.state() !== 'loaded') return;
    this.voices = this.voices.filter(voice => voice.sound.playing(voice.id));
    if (this.voices.length >= 6) {
      const oldest = this.voices.shift();
      if (oldest) oldest.sound.stop(oldest.id);
    }
    const id = sound.play();
    sound.volume(this.effectsVolume * (kind === 'plasma' || kind === 'triplePlasma' ? 1 : 0.55), id);
    this.voices.push({ sound, id });
  }

  private resumeContext(): void {
    const context = Howler.ctx;
    if (!context || context.state === 'closed') return;
    if (context.state === 'running') { this.onBlocked(false); return; }
    this.onBlocked(true);
    void context.resume().then(() => {
      if (this.disposed) return;
      this.onBlocked(false);
      this.sync();
    }).catch(error => {
      if (this.disposed) return;
      console.warn('Zyrion audio context is waiting for a user gesture', error);
      this.onBlocked(this.enabled);
    });
  }

  private createSounds(): void {
    const report = (_id: number | null, error: unknown): void => {
      if (this.disposed) return;
      console.error('Zyrion audio failed', error);
      this.enabled = false;
      this.onBlocked(false);
      this.sync();
      this.onError();
    };
    const blocked = (_id: number, error: unknown): void => {
      if (this.disposed) return;
      console.warn('Zyrion audio playback is waiting for a user gesture', error);
      this.onBlocked(true);
    };
    const makeMusic = (url: string): Howl => new Howl({
      src: [url], loop: true, preload: false, volume: this.musicVolume,
      onload: () => this.sync(), onloaderror: report, onplayerror: blocked,
      onplay: () => this.onBlocked(false),
      onunlock: () => { this.onBlocked(false); this.sync(); },
    });
    this.music = { ambient: makeMusic(ambientUrl), boss: makeMusic(bossUrl) };
    this.shots = [shot1, shot2, shot4, scoutLaser, bossLaser, turretShot].map(url => new Howl({
      src: [url], preload: false, volume: this.effectsVolume, pool: 6,
      onloaderror: report, onplayerror: blocked,
    }));
    this.gate = new Howl({
      src: [gateUrl], loop: true, preload: false, volume: this.effectsVolume * 0.55,
      onload: () => this.syncGate(), onloaderror: report, onplayerror: blocked,
      onplay: () => { if (!this.disposed) this.onBlocked(false); },
      onunlock: () => { if (!this.disposed) { this.onBlocked(false); this.syncGate(); } },
    });
    this.sentinelWave = new Howl({
      src: [sentinelWaveUrl], preload: false, volume: Math.min(1, this.effectsVolume * 1.5), pool: 2,
      onloaderror: report, onplayerror: blocked,
    });
    for (const shot of this.shots) shot.load();
    this.sentinelWave.load();
  }

  private syncGate(): void {
    if (!this.gate) return;
    const active = this.gateActive && (this.scene === 'gameplay' || this.scene === 'boss');
    if (!active || !this.enabled || this.paused || this.hidden) {
      if (this.gateVoice !== null) {
        if (active) this.gate.pause(this.gateVoice);
        else {
          this.gate.stop(this.gateVoice);
          this.gateVoice = null;
        }
      }
      return;
    }
    if (this.gate.state() === 'unloaded') this.gate.load();
    else if (this.gate.state() === 'loaded') {
      if (this.gateVoice === null) this.gateVoice = this.gate.play();
      else if (!this.gate.playing(this.gateVoice)) this.gate.play(this.gateVoice);
    }
  }

  private sync(): void {
    if (!this.music) return;
    const quiet = !this.enabled || this.paused || this.hidden || this.scene === 'silent';
    const desired = quiet ? null : this.scene === 'outro' ? this.music[this.outroMusic] : this.scene === 'boss' ? this.music.boss : this.music.ambient;
    for (const sound of [this.music.ambient, this.music.boss]) {
      if (sound !== desired) {
        if (sound.state() === 'loaded') {
          if (quiet && this.scene !== 'silent') {
            if (sound.playing()) sound.pause();
          } else sound.stop();
        }
      } else if (sound.state() === 'unloaded') sound.load();
      else if (sound.state() === 'loaded' && !sound.playing()) sound.play();
    }
    if (quiet || this.scene === 'hangar' || this.scene === 'outro') {
      for (const voice of this.voices) voice.sound.stop(voice.id);
      this.voices = [];
      this.sentinelWave?.stop();
    }
    this.syncGate();
  }

  destroy(): void {
    this.disposed = true;
    this.abort.abort();
    this.music?.ambient.unload();
    this.music?.boss.unload();
    this.gate?.unload();
    this.sentinelWave?.unload();
    for (const sound of this.shots) sound.unload();
    this.voices = [];
    this.music = null;
    this.shots = [];
    this.gate = null;
    this.sentinelWave = null;
    this.gateVoice = null;
    this.gateActive = false;
  }
}
