export interface AudioSettings {
  enabled: boolean;
  musicVolume: number;
  effectsVolume: number;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  enabled: true, musicVolume: 0.15, effectsVolume: 0.25,
};

export function isAudioSettings(value: unknown): value is AudioSettings {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return 'enabled' in value && typeof value.enabled === 'boolean'
    && 'musicVolume' in value && typeof value.musicVolume === 'number'
    && Number.isFinite(value.musicVolume) && value.musicVolume >= 0 && value.musicVolume <= 1
    && 'effectsVolume' in value && typeof value.effectsVolume === 'number'
    && Number.isFinite(value.effectsVolume) && value.effectsVolume >= 0 && value.effectsVolume <= 1;
}
