import { Howl, Howler } from 'howler';
import type { ShotSound } from '../types/weapon';
import ambientUrl from '../assets/audio/energysound-dark-cyberpunk-synthwave-505274.mp3?url';
import bossUrl from '../assets/audio/kaazoom-dystopia-1-min-edit-aggressive-electronic-rock-music-474546.mp3?url';
import shot1 from '../assets/audio/se_lax6qotnt7krqdib.mp3?url';
import shot2 from '../assets/audio/se_yhm4w5qilhw6bsus.mp3?url';
import shot3 from '../assets/audio/se_cxldvmbpj7pakg3o.mp3?url';
import shot4 from '../assets/audio/se_po3gaodp6st6vja2.mp3?url';

export type AudioScene = 'hangar' | 'gameplay' | 'boss' | 'outro' | 'silent';
const shotIndices: Record<ShotSound, number> = {
  plasma: 0, triplePlasma: 1, enemyLaser: 2, enemyPlasma: 1,
  bossLaser: 2, bossCannon: 3, turretCannon: 3,
};

export class AudioManager {
  private music: { ambient: Howl; boss: Howl } | null = null;
  private shots: Howl[] = [];
  private voices: { sound: Howl; id: number }[] = [];
  private scene: AudioScene = 'hangar';
  private outroMusic: 'ambient' | 'boss' = 'ambient';
  private enabled = false;
  private paused = false;
  private hidden = document.hidden;
  private musicVolume = 0.3;
  private effectsVolume = 0.25;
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
    if (enabled) this.resumeContext();
    else this.onBlocked(false);
    this.sync();
  }

  setScene(scene: AudioScene): void {
    if (scene === 'outro' && this.scene !== 'outro') this.outroMusic = this.scene === 'boss' ? 'boss' : 'ambient';
    this.scene = scene;
    this.sync();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.sync();
  }

  setVolumes(music: number, effects: number): void {
    this.musicVolume = music;
    this.effectsVolume = effects;
    if (this.music) {
      this.music.ambient.volume(music);
      this.music.boss.volume(music);
    }
    for (const shot of this.shots) shot.volume(effects);
  }

  playShot(kind: ShotSound): void {
    if (!this.enabled || this.paused || this.hidden || this.scene === 'hangar' || this.scene === 'outro' || this.scene === 'silent') return;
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
      console.error('Zyrion audio failed', error);
      this.enabled = false;
      this.onBlocked(false);
      this.sync();
      this.onError();
    };
    const blocked = (_id: number, error: unknown): void => {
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
    this.shots = [shot1, shot2, shot3, shot4].map(url => new Howl({
      src: [url], preload: false, volume: this.effectsVolume, pool: 6,
      onloaderror: report, onplayerror: blocked,
    }));
    for (const shot of this.shots) shot.load();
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
    }
  }

  destroy(): void {
    this.disposed = true;
    this.abort.abort();
    this.music?.ambient.unload();
    this.music?.boss.unload();
    for (const sound of this.shots) sound.unload();
    this.voices = [];
    this.music = null;
    this.shots = [];
  }
}
