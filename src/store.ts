import { create } from 'zustand';
import type { Progress, RunEarnings, RunResult, Skin, Upgrade } from '@/types/game-state';
import { completedProgress, defaultWeapons, equipWeapon, grantCampaignWeapons, MAX_UPGRADE, MAX_WEAPON_UPGRADE, purchase, purchaseWeapon } from '@/game/rules';
import { isPlayerWeapon, isPrimaryWeapon, isSecondaryWeapon, playerWeaponKinds, type PlayerWeaponKind, type WeaponTiers } from '@/types/weapon';
import { GameRuleError, normalizeLanguage, type Language, type TextKey } from '@/i18n';
import { levels } from '@/game/levels';

const SAVE_KEY = 'zyrion.progress.v1';
const LEGACY_LANGUAGES: Record<string, Language> = { hu: 'hu-HU', en: 'en-US', de: 'de-DE' };
const initial: Progress = {
  credits: 0, xp: 0, rewardClaims: {}, unlockedLevel: 1, completedLevels: [], armor: 0, generator: 0, skins: ['cyan'], skin: 'cyan',
  ...defaultWeapons,
};
const isSkin = (value: unknown): value is Skin => value === 'cyan' || value === 'violet' || value === 'gold';

type LegacyFields = { completedLevels?: number[]; xp?: number; rewardClaims?: Progress['rewardClaims'] };
type SavedProgress = Omit<Progress, 'primaryWeapon' | 'secondaryWeapon' | 'ownedWeapons' | 'weaponTiers' | keyof LegacyFields>
  & LegacyFields;
type SavedLoadout = Omit<Progress, 'weaponTiers' | keyof LegacyFields> & LegacyFields;

function isRewardClaims(value: unknown): value is Progress['rewardClaims'] {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.entries(value).every(([level, claims]) =>
      /^[1-9]\d*$/.test(level) && Number.isSafeInteger(Number(level))
      && typeof claims === 'object' && claims !== null && !Array.isArray(claims)
      && Object.entries(claims).every(([id, count]) =>
        /^(boss|enemy:[a-zA-Z0-9_-]{1,48}:\d+|gate:[a-zA-Z0-9_-]{1,48})$/.test(id)
        && (count === 1 || count === 2)));
}

function isProgress(value: unknown): value is SavedProgress {
  if (typeof value !== 'object' || value === null) return false;
  return 'credits' in value && Number.isSafeInteger(value.credits) && Number(value.credits) >= 0
    && (!('xp' in value) || (Number.isSafeInteger(value.xp) && Number(value.xp) >= 0))
    && (!('rewardClaims' in value) || isRewardClaims(value.rewardClaims))
    && 'unlockedLevel' in value && Number.isSafeInteger(value.unlockedLevel)
    && Number(value.unlockedLevel) >= 1
    && (!('completedLevels' in value) || (Array.isArray(value.completedLevels)
      && value.completedLevels.every((level: unknown) =>
        Number.isSafeInteger(level) && Number(level) >= 1)
      && new Set(value.completedLevels).size === value.completedLevels.length))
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

function load(): { progress: Progress; error: TextKey | null } {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw === null) return { progress: initial, error: null };
    const parsed: unknown = JSON.parse(raw);
    const restored = typeof parsed === 'object' && parsed !== null
      && !('primaryWeapon' in parsed) && !('secondaryWeapon' in parsed) && !('ownedWeapons' in parsed)
      ? { ...parsed, primaryWeapon: defaultWeapons.primaryWeapon,
        secondaryWeapon: defaultWeapons.secondaryWeapon, ownedWeapons: defaultWeapons.ownedWeapons } : parsed;
    if (!isLoadout(restored)) throw new Error('Érvénytelen mentett előrehaladás.');
    let weaponTiers: WeaponTiers;
    if ('weaponTiers' in restored) {
      if (!isWeaponTiers(restored.weaponTiers)) throw new Error('Invalid saved weapon tiers.');
      weaponTiers = restored.weaponTiers;
    } else {
      if (!('weapon' in restored) || !Number.isInteger(restored.weapon)
        || Number(restored.weapon) < 0 || Number(restored.weapon) > MAX_WEAPON_UPGRADE) {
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
    return { progress: grantCampaignWeapons({
      credits: restored.credits, xp: restored.xp ?? 0, rewardClaims: restored.rewardClaims ?? {},
      unlockedLevel: Math.min(restored.unlockedLevel, levels.length),
      completedLevels: restored.completedLevels ?? levels.filter(level => level.id < restored.unlockedLevel).map(level => level.id),
      armor: restored.armor, generator: restored.generator,
      skins: restored.skins, skin: restored.skin, primaryWeapon: restored.primaryWeapon,
      secondaryWeapon: restored.secondaryWeapon, ownedWeapons: restored.ownedWeapons, weaponTiers,
    }), error: null };
  } catch (error) {
    console.error('Zyrion save loading failed', error);
    return { progress: initial, error: 'saveLoadError' };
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

interface Store {
  progress: Progress;
  error: TextKey | null;
  language: Language;
  setLanguage: (language: Language) => void;
  saveBlocked: boolean;
  result: RunResult | null;
  finish: (result: RunResult, earnings: RunEarnings) => void;
  buy: (upgrade: Upgrade) => void;
  selectSkin: (skin: Skin) => void;
  buyWeapon: (kind: PlayerWeaponKind) => void;
  selectWeapon: (kind: PlayerWeaponKind | null) => void;
}

const loaded = load();
const preference = loadLanguage();
export const useGameStore = create<Store>((set, get) => {
  function save(progress: Progress): void {
    set({ progress });
    if (get().saveBlocked) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
    } catch (error) {
      console.error('Zyrion save writing failed', error);
      set({ error: 'saveWriteError' });
    }
  }
  return {
    progress: loaded.progress, error: loaded.error ?? preference.error, saveBlocked: loaded.error !== null, result: null,
    language: preference.language,
    setLanguage: language => {
      set({ language });
      try { localStorage.setItem('zyrion.language', language); }
      catch (error) {
        console.error('Zyrion language saving failed', error);
        set({ error: 'settingsError' });
      }
    },
    finish: (result, earnings) => {
      const current = get().progress;
      const rewardClaims: Progress['rewardClaims'] = { ...current.rewardClaims, [result.level]: earnings.claims };
      if (result.won) delete rewardClaims[result.level];
      const updated = { ...current, credits: current.credits + earnings.credits,
        xp: current.xp + earnings.xp, rewardClaims };
      save(result.won ? completedProgress(updated, result.level, levels.length) : updated);
      set({ result });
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
