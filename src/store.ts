import { create } from 'zustand';
import type { CampaignProgress, DifficultyProgress, LocalRunRecord, Progress, RunCampaign, RunEarnings, RunResult, Skin, Upgrade } from '@/types/game-state';
import { assertPlayable, isCampaignProgress, isCompletedLevels, isRewardClaims, newCampaignProgress, unlockCompletedDifficulties } from '@/game/CampaignProgress';
import { completedProgress, defaultWeapons, equipWeapon, grantCampaignWeapons, MAX_UPGRADE, MAX_WEAPON_UPGRADE, purchase, purchaseWeapon } from '@/game/rules';
import { isPlayerWeapon, isPrimaryWeapon, isSecondaryWeapon, playerWeaponKinds, type PlayerWeaponKind, type WeaponTiers } from '@/types/weapon';
import { GameRuleError, normalizeLanguage, type Language, type TextKey } from '@/i18n';
import { levels } from '@/game/levels';
import { createRunRecord, parseRunHistory } from '@/game/RunHistory';
import { CORE_CONFIG } from '@/game/config/config';
import { DEFAULT_AUDIO_SETTINGS, isAudioSettings, type AudioSettings } from '@/game/AudioSettings';

const SAVE_KEY = 'zyrion.progress.v1';
const LEGACY_LANGUAGES: Record<string, Language> = { hu: 'hu-HU', en: 'en-US', de: 'de-DE' };
const initial: Progress = {
  credits: 0, xp: 0, campaignProgress: newCampaignProgress(), armor: 0, generator: 0, skins: ['cyan'], skin: 'cyan',
  ...defaultWeapons,
};
const isSkin = (value: unknown): value is Skin => value === 'cyan' || value === 'violet' || value === 'gold';

type LegacyFields = { completedLevels?: number[]; xp?: number; rewardClaims?: DifficultyProgress['rewardClaims']; unlockedLevel?: number; campaignProgress?: CampaignProgress };
type SavedProgress = Omit<Progress, 'primaryWeapon' | 'secondaryWeapon' | 'ownedWeapons' | 'weaponTiers' | keyof LegacyFields>
  & LegacyFields;
type SavedLoadout = Omit<Progress, 'weaponTiers' | keyof LegacyFields> & LegacyFields;

function isProgress(value: unknown): value is SavedProgress {
  if (typeof value !== 'object' || value === null) return false;
  return 'credits' in value && Number.isSafeInteger(value.credits) && Number(value.credits) >= 0
    && (!('xp' in value) || (Number.isSafeInteger(value.xp) && Number(value.xp) >= 0))
    && ('campaignProgress' in value
      ? 'xp' in value && isCampaignProgress(value.campaignProgress)
        && !('rewardClaims' in value) && !('unlockedLevel' in value) && !('completedLevels' in value)
      : (!('rewardClaims' in value) || isRewardClaims(value.rewardClaims))
        && 'unlockedLevel' in value && Number.isSafeInteger(value.unlockedLevel) && Number(value.unlockedLevel) >= 1
        && (!('completedLevels' in value) || isCompletedLevels(value.completedLevels)))
    && ['armor', 'generator'].every(key => {
      const tier = Reflect.get(value, key);
      return Number.isInteger(tier) && tier >= 0 && tier <= MAX_UPGRADE;
    })
    && 'skins' in value && Array.isArray(value.skins) && value.skins.length > 0 && value.skins.every(isSkin)
    && 'skin' in value && isSkin(value.skin) && value.skins.includes(value.skin);
}

function isLoadout(value: unknown): value is SavedLoadout {
  return isProgress(value)
    && 'primaryWeapon' in value && isPrimaryWeapon(value.primaryWeapon)
    && 'secondaryWeapon' in value && (value.secondaryWeapon === null || isSecondaryWeapon(value.secondaryWeapon))
    && 'ownedWeapons' in value && Array.isArray(value.ownedWeapons) && value.ownedWeapons.every(isPlayerWeapon)
    && value.ownedWeapons.includes('plasma') && value.ownedWeapons.includes(value.primaryWeapon)
    && (value.secondaryWeapon === null || value.ownedWeapons.includes(value.secondaryWeapon))
    && new Set(value.ownedWeapons).size === value.ownedWeapons.length;
}

function isWeaponTiers(value: unknown): value is WeaponTiers {
  return typeof value === 'object' && value !== null && playerWeaponKinds.every(kind => {
    const tier = Reflect.get(value, kind);
    return Number.isInteger(tier) && tier >= 0 && tier <= MAX_WEAPON_UPGRADE;
  });
}

function load(): { progress: Progress; history: LocalRunRecord[]; error: TextKey | null } {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw === null) return { progress: initial, history: [], error: null };
    const parsed: unknown = JSON.parse(raw);
    const restored = typeof parsed === 'object' && parsed !== null && !('campaignProgress' in parsed)
      && !('primaryWeapon' in parsed) && !('secondaryWeapon' in parsed) && !('ownedWeapons' in parsed)
      ? { ...parsed, primaryWeapon: defaultWeapons.primaryWeapon,
        secondaryWeapon: defaultWeapons.secondaryWeapon, ownedWeapons: defaultWeapons.ownedWeapons } : parsed;
    if (!isLoadout(restored)) throw new Error('Érvénytelen mentett előrehaladás.');
    let weaponTiers: WeaponTiers;
    if ('weaponTiers' in restored) {
      if (!isWeaponTiers(restored.weaponTiers)) throw new Error('Invalid saved weapon tiers.');
      weaponTiers = restored.weaponTiers;
    } else {
      if (restored.campaignProgress) throw new Error('Missing saved weapon tiers.');
      if (!('weapon' in restored) || !Number.isInteger(restored.weapon)
        || Number(restored.weapon) < 0 || Number(restored.weapon) > CORE_CONFIG.upgrades.weaponLimitByDifficulty.easy) {
        throw new Error('Invalid legacy weapon tier.');
      }
      weaponTiers = { ...defaultWeapons.weaponTiers };
      for (const kind of restored.ownedWeapons) {
        if (isPrimaryWeapon(kind)) weaponTiers[kind] = Number(restored.weapon);
      }
    }
    if (playerWeaponKinds.some(kind => !restored.ownedWeapons.includes(kind) && weaponTiers[kind] !== 0)) {
      throw new Error('Saved upgrades belong to an unowned weapon.');
    }
    let campaignProgress = restored.campaignProgress;
    if (!campaignProgress) {
      const unlockedLevel = restored.unlockedLevel;
      if (unlockedLevel === undefined) throw new Error('Missing legacy level progress.');
      campaignProgress = newCampaignProgress({
        rewardClaims: restored.rewardClaims ?? {},
        unlockedLevel,
        completedLevels: restored.completedLevels ?? levels.filter(level => level.id < unlockedLevel).map(level => level.id),
      });
    }
    const history = 'runHistory' in restored ? parseRunHistory(restored.runHistory) : [];
    if (history.some(record => record.official
      && !campaignProgress.difficulties[record.difficulty].completedLevels.includes(record.level))) {
      throw new Error('Official result does not match campaign progress.');
    }
    return { progress: grantCampaignWeapons({
      credits: restored.credits, xp: restored.xp ?? 0,
      campaignProgress: unlockCompletedDifficulties(campaignProgress, levels.map(level => level.id)),
      armor: restored.armor, generator: restored.generator,
      skins: restored.skins, skin: restored.skin, primaryWeapon: restored.primaryWeapon,
      secondaryWeapon: restored.secondaryWeapon, ownedWeapons: restored.ownedWeapons, weaponTiers,
    }), history, error: null };
  } catch (error) {
    console.error('Zyrion save loading failed', error);
    return { progress: initial, history: [], error: 'saveLoadError' };
  }
}

function loadLanguage(): { language: Language; error: TextKey | null } {
  let language: Language = 'hu-HU';
  try {
    const value = localStorage.getItem('zyrion.language');
    if (value === null) return { language, error: null };
    const normalized = normalizeLanguage(value) ?? LEGACY_LANGUAGES[value];
    if (!normalized) throw new Error('Invalid language preference.');
    language = normalized;
    if (value !== language) localStorage.setItem('zyrion.language', language);
    return { language, error: null };
  } catch (error) {
    console.error('Zyrion language loading failed', error);
    return { language, error: 'settingsError' };
  }
}

function loadAudioSettings(): { settings: AudioSettings; error: TextKey | null } {
  try {
    const raw = localStorage.getItem('zyrion.audio.v1');
    if (raw === null) return { settings: DEFAULT_AUDIO_SETTINGS, error: null };
    const settings: unknown = JSON.parse(raw);
    if (!isAudioSettings(settings)) throw new Error('Invalid audio settings.');
    return { settings, error: null };
  } catch (error) {
    console.error('Zyrion audio settings loading failed', error);
    return { settings: DEFAULT_AUDIO_SETTINGS, error: 'settingsError' };
  }
}

interface Store {
  progress: Progress;
  error: TextKey | null;
  language: Language;
  setLanguage: (language: Language) => void;
  audioSettings: AudioSettings;
  setAudioSettings: (settings: AudioSettings) => void;
  saveBlocked: boolean;
  result: RunResult | null;
  history: LocalRunRecord[];
  historySaved: boolean;
  retrySave: () => void;
  finish: (result: RunResult, earnings: RunEarnings, run: RunCampaign) => void;
  buy: (upgrade: Upgrade) => void;
  selectSkin: (skin: Skin) => void;
  buyWeapon: (kind: PlayerWeaponKind) => void;
  selectWeapon: (kind: PlayerWeaponKind | null) => void;
}

const loaded = load();
const preference = loadLanguage();
const audioPreference = loadAudioSettings();
export const useGameStore = create<Store>((set, get) => {
  function save(progress: Progress, history = get().history): boolean {
    set({ progress, history });
    if (get().saveBlocked) {
      set({ historySaved: false });
      return false;
    }
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...progress, runHistory: { version: 1, entries: history } }));
      set(state => ({ historySaved: true, error: state.error === 'saveWriteError' ? null : state.error }));
      return true;
    } catch (error) {
      console.error('Zyrion save writing failed', error);
      set({ error: 'saveWriteError', historySaved: false });
      return false;
    }
  }
  return {
    progress: loaded.progress, history: loaded.history, historySaved: loaded.error === null,
    error: loaded.error ?? preference.error ?? audioPreference.error, saveBlocked: loaded.error !== null, result: null,
    language: preference.language,
    audioSettings: audioPreference.settings,
    setAudioSettings: settings => {
      if (!isAudioSettings(settings)) {
        console.error('Zyrion audio settings are invalid');
        set({ error: 'settingsError' });
        return;
      }
      set({ audioSettings: settings });
      if (audioPreference.error) {
        set({ error: 'settingsError' });
        return;
      }
      try { localStorage.setItem('zyrion.audio.v1', JSON.stringify(settings)); }
      catch (error) {
        console.error('Zyrion audio settings saving failed', error);
        set({ error: 'settingsError' });
      }
    },
    retrySave: () => { if (!get().saveBlocked) save(get().progress); },
    setLanguage: language => {
      set({ language });
      try { localStorage.setItem('zyrion.language', language); }
      catch (error) {
        console.error('Zyrion language saving failed', error);
        set({ error: 'settingsError' });
      }
    },
    finish: (result, earnings, run) => {
      try {
        const current = get().progress;
        const campaign = current.campaignProgress;
        assertPlayable(campaign, run, result.level);
        const difficulty = campaign.difficulties[run.difficulty];
        const record = createRunRecord(result, earnings, run, difficulty.completedLevels.includes(result.level));
        const rewardClaims: DifficultyProgress['rewardClaims'] = { ...difficulty.rewardClaims, [result.level]: earnings.claims };
        if (result.won) delete rewardClaims[result.level];
        const updated = { ...current, credits: current.credits + earnings.credits,
          xp: current.xp + earnings.xp,
          campaignProgress: { ...campaign, difficulties: { ...campaign.difficulties,
            [run.difficulty]: { ...difficulty, rewardClaims } } } };
        save(result.won ? completedProgress(updated, result.level, run) : updated, [...get().history, record]);
        set({ result });
      } catch (error) {
        console.error('Zyrion run saving failed', error);
        set({ error: error instanceof GameRuleError ? error.key : 'saveWriteError' });
      }
    },
    buy: upgrade => {
      try { save(purchase(get().progress, upgrade)); }
      catch (error) {
        console.error('Zyrion purchase failed', error);
        set({ error: error instanceof GameRuleError ? error.key : 'purchaseError' });
      }
    },
    buyWeapon: kind => {
      try { save(purchaseWeapon(get().progress, kind)); }
      catch (error) {
        console.error('Zyrion weapon purchase failed', error);
        set({ error: error instanceof GameRuleError ? error.key : 'purchaseError' });
      }
    },
    selectWeapon: kind => {
      try { save(equipWeapon(get().progress, kind)); }
      catch (error) {
        console.error('Zyrion weapon selection failed', error);
        set({ error: error instanceof GameRuleError ? error.key : 'purchaseError' });
      }
    },
    selectSkin: skin => {
      const progress = get().progress;
      const owned = progress.skins.includes(skin);
      if (!owned && progress.credits < 100) {
        set({ error: 'skinCreditsError' });
        return;
      }
      save({ ...progress, skin, credits: progress.credits - (owned ? 0 : 100), skins: owned ? progress.skins : [...progress.skins, skin] });
    },
  };
});
