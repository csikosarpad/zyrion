import { create } from 'zustand';
import type { CampaignProgress, DifficultyProgress, LocalRunRecord, Progress, RunCampaign, RunEarnings, RunResult, RunRewardEvidence, Skin, Upgrade } from '@/types/game-state';
import { assertPlayable, isCampaignProgress, isCompletedLevels, isRewardClaims, newCampaignProgress, unlockCompletedDifficulties } from '@/game/progression/CampaignProgress';
import { completedProgress, defaultWeapons, equipWeapon, grantCampaignWeapons, MAX_UPGRADE, MAX_WEAPON_UPGRADE, purchase, purchaseWeapon } from '@/game/rules';
import { isPlayerWeapon, isPrimaryWeapon, isSecondaryWeapon, playerWeaponKinds, type PlayerWeaponKind, type WeaponTiers } from '@/types/weapon';
import { GameRuleError, normalizeLanguage, type Language, type TextKey } from '@/i18n';
import { levels } from '@/game/levels';
import { createRunRecord, parseRunHistory } from '@/game/progression/RunHistory';
import { CORE_CONFIG } from '@/game/config/config';
import { DEFAULT_AUDIO_SETTINGS, isAudioSettings, type AudioSettings } from '@/game/audio/AudioSettings';
import { accountCacheSchema, accountRequest, accountSnapshotSchema, AccountRequestError, runPayload, type PendingAccountRun, type AccountAdjustment } from '@/account';
import { serializeRewardRules } from '@/game/progression/RewardRules';
import shopRules from '@/shared/shopRules.json';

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
    && (value.ownedWeapons.includes('kinetic') || value.ownedWeapons.includes('plasma'))
    && value.ownedWeapons.includes(value.primaryWeapon)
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
  accountName: string | null;
  accountRevision: string | null;
  pendingRuns: PendingAccountRun[];
  accountBusy: boolean;
  accountError: TextKey | null;
  accountAdjustment: AccountAdjustment;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  openAccount: (username: string) => Promise<void>;
  leaveAccount: () => boolean;
  syncAccount: () => Promise<void>;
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
  finish: (result: RunResult, earnings: RunEarnings, run: RunCampaign, evidence?: RunRewardEvidence) => void;
  buy: (upgrade: Upgrade) => void;
  selectSkin: (skin: Skin) => void;
  buyWeapon: (kind: PlayerWeaponKind) => void;
  selectWeapon: (kind: PlayerWeaponKind | null) => void;
}

const loaded = load();
const preference = loadLanguage();
const audioPreference = loadAudioSettings();
export const useGameStore = create<Store>((set, get) => {
  const accountKey = (name: string) => `zyrion.account.v1.${name.toLowerCase()}`;
  function reportAccount(error: unknown): void {
    console.error('Zyrion account synchronization failed', error);
    const code = error instanceof AccountRequestError ? error.code : null;
    const gameErrors: TextKey[] = ['weaponNotOwned', 'weaponOwned', 'weaponLevelLocked', 'maxUpgrade',
      'weaponUpgradeLocked', 'skinCreditsError', 'insufficientCredits'];
    const key = gameErrors.find(key => key === code)
      ?? (code === 'unauthorized' ? 'accountExpired' : code === 'unknown_version' ? 'accountUnknownVersion'
        : code === 'conflict' ? 'accountProgressConflict' : code === 'run_conflict' || code === 'locked'
          ? 'accountRunConflict' : 'accountSyncError');
    set({ accountError: key });
  }
  function persistAccount(): boolean {
    const state = get();
    if (!state.accountName || !state.accountRevision) return false;
    try {
      const cache = accountCacheSchema.parse({
        version: 1, snapshot: { status: 'ok', revision: state.accountRevision, progress: state.progress, history: state.history },
        pending: state.pendingRuns, adjustment: state.accountAdjustment,
      });
      localStorage.setItem(accountKey(state.accountName), JSON.stringify(cache));
      set({ historySaved: true });
      return true;
    } catch (error) {
      console.error('Zyrion account cache writing failed', error);
      set({ accountError: 'accountCacheError', historySaved: false });
      return false;
    }
  }
  async function changeEquipment(kind: string, value: unknown): Promise<void> {
    const state = get();
    if (!state.accountName || state.accountBusy || state.playing || state.pendingRuns.length > 0) {
      set({ accountError: 'accountSyncRequired' });
      return;
    }
    const username = state.accountName;
    set({ accountBusy: true, accountError: null });
    try {
      const snapshot = accountSnapshotSchema.parse(await accountRequest('equipment_change', {
        expectedUsername: username, revision: state.accountRevision, command: { kind, value },
      }));
      set({ progress: snapshot.progress, history: snapshot.history, accountRevision: snapshot.revision });
      persistAccount();
    } catch (error) { reportAccount(error); }
    finally { set({ accountBusy: false }); }
  }
  function save(progress: Progress, history = get().history): boolean {
    set({ progress, history });
    if (get().accountName) return persistAccount();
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
    accountName: null, accountRevision: null, pendingRuns: [], accountBusy: false,
    accountError: null, accountAdjustment: null, playing: false,
    setPlaying: playing => set({ playing }),
    openAccount: async username => {
      if (get().playing || get().accountBusy) return;
      if (!/^[a-zA-Z0-9_-]{3,32}$/.test(username)) {
        set({ accountError: 'accountInvalidUsername' });
        return;
      }
      if (!get().historySaved) {
        set({ accountError: 'accountCacheError' });
        return;
      }
      if (get().accountName) {
        if (get().accountName?.toLowerCase() === username.toLowerCase()) { await get().syncAccount(); return; }
        set({ accountError: 'accountSwitchGuest' });
        return;
      }
      set({ accountBusy: true, accountError: null });
      try {
        const raw = localStorage.getItem(accountKey(username));
        const cached = raw === null ? null : accountCacheSchema.parse(JSON.parse(raw));
        let snapshot = cached?.snapshot;
        let offline = false;
        try {
          const current = accountSnapshotSchema.parse(await accountRequest('progress_read', { expectedUsername: username }));
          if (!cached?.pending.length) snapshot = current;
        } catch (error) {
          if (!(error instanceof AccountRequestError) || error.code !== 'unavailable' || !cached) throw error;
          offline = true;
        }
        if (!snapshot) throw new Error('Account snapshot is unavailable.');
        const remaining = cached?.pending ?? [];
        const adjustment = cached?.adjustment ?? null;
        const cache = accountCacheSchema.parse({ version: 1, snapshot, pending: remaining, adjustment });
        localStorage.setItem(accountKey(username), JSON.stringify(cache));
        localStorage.setItem('zyrion.account.active', username);
        set({
          accountName: username, accountRevision: snapshot.revision, progress: snapshot.progress, history: snapshot.history,
          pendingRuns: remaining, accountAdjustment: adjustment,
          result: null, saveBlocked: false, error: null, historySaved: true,
          accountError: offline ? 'accountSyncError' : null,
        });
        persistAccount();
      } catch (error) { reportAccount(error); }
      finally { set({ accountBusy: false }); }
      if (get().accountName && !get().accountError) await get().syncAccount();
    },
    leaveAccount: () => {
      if (get().playing || get().accountBusy) return false;
      if (!get().accountName) return true;
      if (!persistAccount()) return false;
      const guest = load();
      try { localStorage.removeItem('zyrion.account.active'); }
      catch (error) { reportAccount(error); return false; }
      set({
        accountName: null, accountRevision: null, pendingRuns: [], accountError: null, accountAdjustment: null,
        progress: guest.progress, history: guest.history, error: guest.error, saveBlocked: guest.error !== null,
        historySaved: guest.error === null, result: null,
      });
      return true;
    },
    syncAccount: async () => {
      const state = get();
      if (!state.accountName || state.accountBusy || state.playing) return;
      const username = state.accountName;
      set({ accountBusy: true, accountError: null });
      try {
        if (!persistAccount()) return;
        for (const pending of get().pendingRuns) {
          const payload = await runPayload(pending);
          const response = await accountRequest('run_submit', { expectedUsername: username, run: payload });
          if (typeof response !== 'object' || response === null || !('status' in response) || response.status !== 'saved'
            || !('id' in response) || response.id !== pending.id
            || !('credits' in response) || !Number.isSafeInteger(response.credits) || Number(response.credits) < 0
            || !('xp' in response) || !Number.isSafeInteger(response.xp) || Number(response.xp) < 0) {
            throw new Error('Invalid run response.');
          }
          if (response.credits !== pending.estimatedCredits || response.xp !== pending.estimatedXp) {
            set({ accountAdjustment: {
              estimatedCredits: pending.estimatedCredits, estimatedXp: pending.estimatedXp,
              credits: Number(response.credits), xp: Number(response.xp),
            } });
          }
        }
        // Keep the entire queue until the authoritative snapshot is durably cached.
        // A lost response or failed cache write is safe to retry with the same IDs.
        const snapshot = accountSnapshotSchema.parse(await accountRequest('progress_read', { expectedUsername: username }));
        const previous = get();
        set({ progress: snapshot.progress, history: snapshot.history, accountRevision: snapshot.revision, pendingRuns: [] });
        if (!persistAccount()) {
          set({ pendingRuns: previous.pendingRuns });
        }
      } catch (error) { reportAccount(error); }
      finally { set({ accountBusy: false }); }
    },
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
    retrySave: () => {
      if (get().accountName) { void get().syncAccount(); return; }
      if (!get().saveBlocked) save(get().progress);
    },
    setLanguage: language => {
      set({ language });
      try { localStorage.setItem('zyrion.language', language); }
      catch (error) {
        console.error('Zyrion language saving failed', error);
        set({ error: 'settingsError' });
      }
    },
    finish: (result, earnings, run, evidence) => {
      try {
        if (get().accountName && !evidence) throw new Error('Account run evidence is missing.');
        const current = get().progress;
        const campaign = current.campaignProgress;
        assertPlayable(campaign, run, result.level);
        const difficulty = campaign.difficulties[run.difficulty];
        const record = createRunRecord(result, earnings, run, difficulty.completedLevels.includes(result.level));
        if (get().accountName && evidence) {
          set({ pendingRuns: [...get().pendingRuns, {
            id: record.id, campaignHash: run.contentHash, rulesHash: null, rulesJson: serializeRewardRules(evidence.rules),
            difficulty: run.difficulty, level: result.level, won: result.won, score: result.score,
            defeatedTargets: evidence.defeatedTargets, estimatedCredits: earnings.credits, estimatedXp: earnings.xp,
          }] });
        }
        const rewardClaims: DifficultyProgress['rewardClaims'] = { ...difficulty.rewardClaims, [result.level]: earnings.claims };
        if (result.won) delete rewardClaims[result.level];
        const updated = { ...current, credits: current.credits + earnings.credits,
          xp: current.xp + earnings.xp,
          campaignProgress: { ...campaign, difficulties: { ...campaign.difficulties,
            [run.difficulty]: { ...difficulty, rewardClaims } } } };
        save(result.won ? completedProgress(updated, result.level, run) : updated, [...get().history, record]);
        set({ result });
        set({ playing: false });
        if (get().accountName && get().historySaved) void get().syncAccount();
      } catch (error) {
        console.error('Zyrion run saving failed', error);
        set({ error: error instanceof GameRuleError ? error.key : 'saveWriteError' });
      }
    },
    buy: upgrade => {
      if (get().accountName) { void changeEquipment('upgrade', upgrade); return; }
      try { save(purchase(get().progress, upgrade)); }
      catch (error) {
        console.error('Zyrion purchase failed', error);
        set({ error: error instanceof GameRuleError ? error.key : 'purchaseError' });
      }
    },
    buyWeapon: kind => {
      if (get().accountName) { void changeEquipment('weapon', kind); return; }
      try { save(purchaseWeapon(get().progress, kind)); }
      catch (error) {
        console.error('Zyrion weapon purchase failed', error);
        set({ error: error instanceof GameRuleError ? error.key : 'purchaseError' });
      }
    },
    selectWeapon: kind => {
      if (get().accountName) { void changeEquipment('equip', kind); return; }
      try { save(equipWeapon(get().progress, kind)); }
      catch (error) {
        console.error('Zyrion weapon selection failed', error);
        set({ error: error instanceof GameRuleError ? error.key : 'purchaseError' });
      }
    },
    selectSkin: skin => {
      if (get().accountName) { void changeEquipment('skin', skin); return; }
      const progress = get().progress;
      const owned = progress.skins.includes(skin);
      if (!owned && progress.credits < shopRules.skinPrice) {
        set({ error: 'skinCreditsError' });
        return;
      }
      save({ ...progress, skin, credits: progress.credits - (owned ? 0 : shopRules.skinPrice), skins: owned ? progress.skins : [...progress.skins, skin] });
    },
  };
});
