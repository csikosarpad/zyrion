import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Game } from '@/game/Game';
import { RunRewards } from '@/game/progression/RunRewards';
import { summarizeRunHistory } from '@/game/progression/RunHistory';
import { defaultLevelId, difficultyAvailability, levelRewardEligibility } from '@/game/progression/CampaignProgress';
import { CORE_CONFIG } from '@/game/config/config';
import { demoLoadout } from '@/game/DemoPilot';
import { AudioManager, type AudioScene } from '@/game/audio/AudioManager';
import { SpriteAssetError } from '@/game/assets/SpriteAssets';
import { HangarPreview } from '@/game/HangarPreview';
import { getCampaignContentHash, levels } from '@/game/levels';
import sourceNotesHu from '@/assets/licenses.hu.txt?raw';
import sourceNotesEn from '@/assets/licenses.en.txt?raw';
import sourceNotesDe from '@/assets/licenses.de.txt?raw';
import loadoutSchematic from '@/assets/loadout-schematic.png';
import { difficultyIds, type Difficulty, type Level, type Progress, type RunCampaign, type RunEarnings, type RunPhase, type RunResult, type RunRewardEvidence, type Skin, type Upgrade } from '@/types/game-state';
import { isPrimaryWeapon, primaryWeaponKinds, secondaryWeaponKinds, type ShotSound } from '@/types/weapon';
import { frontlineCalibrationUnlocked, loadoutDps, MAX_UPGRADE, MAX_WEAPON_UPGRADE, playerDamageMultiplier, playerWeaponPower, playerWeaponPowerFraction, playerWeaponPrices, primaryDamageMultiplier, unlockedWeaponUpgrade, upgradePrice, weaponAvailable } from '@/game/rules';
import { useGameStore } from '@/store';
import { biomeName, format, formatDefeats, languageLabels, languages, levelName, text, type Language, type TextKey } from '@/i18n';
import { InfoDialog } from '@/InfoDialog';
import { LoadoutSummary } from '@/LoadoutSummary';
import { LocalAccount } from '@/LocalAccount';
import shopRules from '@/shared/shopRules.json';

const sourceNotes: Record<Language, string> = {
  'hu-HU': sourceNotesHu, 'en-US': sourceNotesEn, 'de-DE': sourceNotesDe,
};
const difficultyLabels: Record<Difficulty, TextKey> = {
  easy: 'difficultyEasy', normal: 'difficultyNormal', hard: 'difficultyHard', nightmare: 'difficultyNightmare',
};
const ruleSections: { title: TextKey; body: TextKey }[] = [
  { title: 'rulesObjectiveTitle', body: 'rulesObjective' },
  { title: 'rulesControlsTitle', body: 'rulesControls' },
  { title: 'rulesWeaponsTitle', body: 'rulesWeapons' },
  { title: 'rulesDefenseTitle', body: 'rulesDefense' },
  { title: 'rulesEnemiesTitle', body: 'rulesEnemies' },
  { title: 'rulesRewardsTitle', body: 'rulesRewards' },
  { title: 'rulesHangarTitle', body: 'rulesHangar' },
];

interface GameViewProps {
  level: Level;
  loadout: Progress;
  campaign: RunCampaign;
  language: Language;
  onError: (message: TextKey) => void;
  onPhase: (phase: RunPhase) => void;
  onPause: (paused: boolean) => void;
  onShot: (sound: ShotSound) => void;
  onGate: (active: boolean) => void;
  onEarnings: (earnings: Pick<RunEarnings, 'credits' | 'xp'>) => void;
  onFinish: (result: RunResult, earnings: RunEarnings, campaign: RunCampaign, evidence: RunRewardEvidence) => void;
  demo: boolean;
  demoPaused: boolean;
  onDemoFinish: () => void;
  engine: RefObject<Game | null>;
}

function GameView({ level, loadout, campaign, language, onError, onPhase, onPause, onShot, onGate,
  onEarnings, onFinish, demo, demoPaused, onDemoFinish, engine }: GameViewProps) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    const rewards = new RunRewards(level.id, loadout, campaign);
    const game = new Game(host.current, level, loadout, campaign.difficulty, {
      reward: demo ? () => {} : (credits, id) => onEarnings(rewards.award(id, credits)),
      finish: demo ? onDemoFinish : result => onFinish(result, rewards.earnings(), campaign, rewards.evidence()),
      phase: onPhase, pause: onPause, shot: onShot, gate: onGate,
    }, language, demo);
    engine.current = game;
    let active = true;
    void game.init().catch(error => {
      console.error('Zyrion initialization failed', error);
      if (active) onError(error instanceof SpriteAssetError ? 'spriteLoadError' : 'engineError');
    });
    return () => { active = false; engine.current = null; game.destroy(); };
  }, [level, loadout, campaign, onError, onPhase, onPause, onShot, onGate, onEarnings, onFinish, demo, onDemoFinish, engine]);
  useEffect(() => { engine.current?.setLanguage(language); }, [language]);
  useEffect(() => { if (demo) engine.current?.setPaused(demoPaused); }, [demo, demoPaused, engine]);
  return <div ref={host} className="game-host" />;
}

function ShipPreview({ skin, primaryWeapon, weaponTier, label, onError }: {
  skin: Skin; primaryWeapon: Progress['primaryWeapon']; weaponTier: number;
  label: string; onError: (key: TextKey) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const preview = useRef<HangarPreview | null>(null);
  useEffect(() => {
    if (!host.current) return;
    const view = new HangarPreview(host.current, skin, { primaryWeapon, weaponTier });
    preview.current = view;
    let active = true;
    void view.init().catch(error => {
      console.error('Zyrion hangar preview failed', error);
      if (active) onError(error instanceof SpriteAssetError ? 'spriteLoadError' : 'engineError');
    });
    return () => { active = false; preview.current = null; view.destroy(); };
  }, [onError]);
  useEffect(() => { preview.current?.setSkin(skin); }, [skin]);
  useEffect(() => {
    preview.current?.setLoadout({ primaryWeapon, weaponTier });
  }, [primaryWeapon, weaponTier]);
  return <div ref={host} className="ship-preview" role="img" aria-label={label} />;
}

function TierIndicator({ tier, maximum }: { tier: number; maximum: number }) {
  return <span className="tier" aria-hidden="true">
    {Array.from({ length: maximum + 1 }, (_, index) => <i key={index} className={index <= tier ? 'filled' : ''} />)}
  </span>;
}

function UpgradeIcon({ kind }: { kind: Upgrade }) {
  const paths: Record<Upgrade, string> = {
    weapon: 'M4 20 20 4M7 17l-3-3 3-3 3 3M14 10l-3-3 3-3 3 3M17 7l3 3',
    secondaryWeapon: 'M3 12c2-5 4-5 6 0s4 5 6 0 4-5 6 0M3 17c2-5 4-5 6 0s4 5 6 0 4-5 6 0',
    armor: 'M12 3 20 6v5c0 5-3 8-8 10-5-2-8-5-8-10V6zM8 11l3 3 5-5',
    generator: 'M13 2 6 13h5l-1 9 8-12h-5z',
  };
  return <span className="upgrade-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]} /></svg></span>;
}

function MobileNavigationIcon({ section }: { section: 'hangar' | 'missions' | 'settings' }) {
  const paths = {
    hangar: 'M12 2 9 10 3 14v4l6-2 1 4h4l1-4 6 2v-4l-6-4-3-8zM10 22h4',
    missions: 'M3 5 9 3l6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
    settings: 'M14 5a5 5 0 0 0-5 6L3 17l4 4 6-6a5 5 0 0 0 6-6l-3 3-4-1-1-4z',
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={paths[section]} /></svg>;
}

export function App() {
  const { progress, error, result, history, historySaved, saveBlocked, retrySave, buy, buyWeapon, selectWeapon, selectSkin, language, setLanguage, audioSettings, setAudioSettings } = useGameStore();
  const { accountName, accountBusy, accountError, pendingRuns, syncAccount, accountAdjustment } = useGameStore();
  const [run, setRun] = useState<{ level: Level; loadout: Progress; campaign: RunCampaign; demo: boolean; id: number } | null>(null);
  const [pendingEarnings, setPendingEarnings] = useState<Pick<RunEarnings, 'credits' | 'xp'> | null>(null);
  const [startLevelId, setStartLevelId] = useState(() => defaultLevelId(progress.campaignProgress.difficulties.easy, levels.map(level => level.id)));
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [rightPanel, setRightPanel] = useState<'hangar' | 'settings'>('hangar');
  const [mobileMenu, setMobileMenu] = useState<'missions' | 'hangar' | 'settings' | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const [historyLimit, setHistoryLimit] = useState(20);
  const [engineError, setEngineError] = useState<TextKey | null>(null);
  const [previewError, setPreviewError] = useState<TextKey | null>(null);
  const [phase, setPhase] = useState<RunPhase>('waves');
  const [paused, setPaused] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(audioSettings.enabled);
  const [audioError, setAudioError] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const { musicVolume, effectsVolume } = audioSettings;
  const audio = useRef<AudioManager | null>(null);
  const demoDialog = useRef<HTMLDialogElement>(null);
  const abortDialog = useRef<HTMLDialogElement>(null);
  const wasPausedBeforeAbort = useRef(false);
  const game = useRef<Game | null>(null);
  const mobileClose = useRef<HTMLButtonElement>(null);
  const mobileTrigger = useRef<HTMLButtonElement | null>(null);
  const [demoPrompt, setDemoPrompt] = useState(false);
  const demoPromptPending = useRef(false);
  const lastPointer = useRef<{ x: number; y: number } | null>(null);
  const t = (key: TextKey) => text(language, key);
  const power = loadoutDps(progress);
  const historySummary = useMemo(() => summarizeRunHistory(history), [history]);
  const damageMultiplier = playerDamageMultiplier(progress);
  const calibrationUnlocked = frontlineCalibrationUnlocked(progress);
  const weaponUpgradeLimit = unlockedWeaponUpgrade(progress);
  const upgrades: { key: Upgrade; label: string; tier: number; maximum: number }[] = [
    { key: 'weapon', label: t(`${progress.primaryWeapon}Upgrade`),
      tier: progress.weaponTiers[progress.primaryWeapon], maximum: MAX_WEAPON_UPGRADE },
    ...(progress.secondaryWeapon ? [{ key: 'secondaryWeapon' as const, label: t(`${progress.secondaryWeapon}Upgrade`),
      tier: progress.weaponTiers[progress.secondaryWeapon], maximum: MAX_WEAPON_UPGRADE }] : []),
    { key: 'armor', label: t('armor'), tier: progress.armor, maximum: MAX_UPGRADE },
    { key: 'generator', label: t('generator'), tier: progress.generator, maximum: MAX_UPGRADE },
  ];
  const playShot = useCallback((sound: ShotSound) => audio.current?.playShot(sound), []);
  const playGate = useCallback((active: boolean) => audio.current?.setGateActive(active), []);
  const finishRun = useCallback((runResult: RunResult, earnings: RunEarnings, campaign: RunCampaign, evidence: RunRewardEvidence) => {
    setPendingEarnings(null);
    useGameStore.getState().finish(runResult, earnings, campaign, evidence);
  }, []);
  const accountRestoring = useRef(false);
  useEffect(() => {
    if (!import.meta.env.DEV || import.meta.env.VITE_LOCAL_ACCOUNT !== '1' || accountRestoring.current) return;
    accountRestoring.current = true;
    try {
      const username = localStorage.getItem('zyrion.account.active');
      if (username) void useGameStore.getState().openAccount(username);
    } catch (error) {
      console.error('Account selection restore failed', error);
      useGameStore.setState({ accountError: 'accountCacheError' });
    }
    const online = () => { void useGameStore.getState().syncAccount(); };
    window.addEventListener('online', online);
    const retry = window.setInterval(online, 30000);
    return () => { window.removeEventListener('online', online); window.clearInterval(retry); };
  }, []);
  useEffect(() => {
    if (run) return;
    const selected = difficultyAvailability(progress.campaignProgress, difficulty) === 'ready' ? difficulty : 'easy';
    setDifficulty(selected);
    setStartLevelId(defaultLevelId(progress.campaignProgress.difficulties[selected], levels.map(level => level.id)));
  }, [accountName, progress.campaignProgress, run, difficulty]);
  useEffect(() => {
    if (historySaved) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [historySaved]);
  const toggleSound = useCallback(() => {
    const manager = audio.current;
    if (!manager) return;
    const enabled = !manager.soundEnabled;
    setAudioError(false);
    manager.setEnabled(enabled);
    setAudioEnabled(enabled);
    setAudioSettings({ ...useGameStore.getState().audioSettings, enabled });
  }, [setAudioSettings]);

  useEffect(() => {
    const manager = new AudioManager(() => { setAudioError(true); setAudioEnabled(false); }, setAudioBlocked);
    audio.current = manager;
    const settings = useGameStore.getState().audioSettings;
    manager.setVolumes(settings.musicVolume, settings.effectsVolume);
    manager.setEnabled(settings.enabled);
    return () => { audio.current = null; manager.destroy(); };
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  useEffect(() => {
    const updateFullscreen = (): void => {
      setFullscreen(document.fullscreenElement === document.documentElement);
    };
    document.addEventListener('fullscreenchange', updateFullscreen);
    return () => document.removeEventListener('fullscreenchange', updateFullscreen);
  }, []);
  useEffect(() => {
    const scene: AudioScene = !run ? 'hangar' : result || engineError ? 'silent' : phase === 'outro' ? 'outro' : phase === 'boss' ? 'boss' : 'gameplay';
    audio.current?.setScene(scene);
    audio.current?.setPaused(run !== null && paused);
  }, [run, phase, result, engineError, paused]);
  useEffect(() => { audio.current?.setVolumes(musicVolume, effectsVolume); }, [musicVolume, effectsVolume]);
  useEffect(() => {
    if (!mobileMenu) {
      mobileTrigger.current?.focus();
      mobileTrigger.current = null;
      return;
    }
    mobileClose.current?.focus();
    const keydown = (event: KeyboardEvent): void => {
      if (event.target instanceof Element && event.target.closest('dialog[open]')) return;
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setMobileMenu(null);
      } else if (event.code === 'KeyP') {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('keydown', keydown, true);
    return () => window.removeEventListener('keydown', keydown, true);
  }, [mobileMenu]);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 700px)');
    const change = (): void => { if (!media.matches) setMobileMenu(null); };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (!run || !window.matchMedia('(max-width: 700px), (max-height: 700px)').matches) return;
    const frame = requestAnimationFrame(() => window.scrollTo({ top: 0 }));
    return () => cancelAnimationFrame(frame);
  }, [run]);
  useEffect(() => {
    const keydown = (event: KeyboardEvent): void => {
      if (event.code !== 'KeyM' || event.repeat) return;
      if (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable="true"]')) return;
      event.preventDefault();
      toggleSound();
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [toggleSound]);

  const startDemo = useCallback(() => {
    const level = levels[0];
    if (!level) return;
    useGameStore.setState({ result: null });
    setPendingEarnings(null);
    setEngineError(null);
    setPhase('waves');
    setPaused(false);
    demoPromptPending.current = false;
    setDemoPrompt(false);
    setRun({ level, loadout: demoLoadout(progress.skin), campaign: {
      difficulty: 'easy', levelIds: levels.map(item => item.id), contentHash: getCampaignContentHash(),
    }, demo: true, id: 0 });
  }, [progress.skin]);

  const restartDemo = useCallback(() => {
    setPhase('waves');
    setPaused(false);
    setRun(current => current?.demo ? { ...current, id: current.id + 1 } : current);
  }, []);

  useEffect(() => {
    if (run) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (): void => {
      clearTimeout(timer);
      if (document.hidden || !document.hasFocus()) return;
      timer = setTimeout(() => {
        if (document.hidden || !document.hasFocus() || document.querySelector('dialog[open]')) {
          schedule();
          return;
        }
        startDemo();
      }, 20_000);
    };
    const activity = (event: Event): void => {
      if (event instanceof PointerEvent) lastPointer.current = { x: event.clientX, y: event.clientY };
      schedule();
    };
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const;
    for (const event of events) window.addEventListener(event, activity);
    window.addEventListener('focus', schedule);
    window.addEventListener('blur', schedule);
    document.addEventListener('visibilitychange', schedule);
    schedule();
    return () => {
      clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, activity);
      window.removeEventListener('focus', schedule);
      window.removeEventListener('blur', schedule);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [run, startDemo]);

  useEffect(() => {
    if (!run?.demo || engineError) return;
    const interrupt = (event: Event): void => {
      if (event instanceof PointerEvent) {
        const previous = lastPointer.current;
        lastPointer.current = { x: event.clientX, y: event.clientY };
        if (event.type === 'pointermove' && previous
          && previous.x === event.clientX && previous.y === event.clientY) return;
      }
      if (demoPromptPending.current) return;
      event.preventDefault();
      event.stopPropagation();
      demoPromptPending.current = true;
      game.current?.setPaused(true);
      setDemoPrompt(true);
    };
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const;
    for (const event of events) window.addEventListener(event, interrupt, true);
    return () => {
      for (const event of events) window.removeEventListener(event, interrupt, true);
    };
  }, [run?.demo, engineError]);

  useEffect(() => {
    const dialog = demoDialog.current;
    if (!dialog) return;
    if (demoPrompt && !dialog.open) dialog.showModal();
    else if (!demoPrompt && dialog.open) dialog.close();
  }, [demoPrompt]);

  function start(level: Level): void {
    if (accountBusy || (accountName !== null && !historySaved)) return;
    if (difficultyAvailability(progress.campaignProgress, difficulty) !== 'ready'
      || level.id > progress.campaignProgress.difficulties[difficulty].unlockedLevel) {
      useGameStore.setState({ error: 'invalidLevel' });
      return;
    }
    useGameStore.setState({ result: null });
    useGameStore.getState().setPlaying(true);
    setPendingEarnings({ credits: 0, xp: 0 });
    setEngineError(null);
    setPhase('waves');
    setPaused(false);
    setMobileMenu(null);
    setRun({ level, loadout: { ...progress }, campaign: {
      difficulty, levelIds: levels.map(item => item.id), contentHash: getCampaignContentHash(),
    }, demo: false, id: 0 });
  }

  function backToHangar(): void {
    useGameStore.getState().setPlaying(false);
    if (!run?.demo && result?.won) setStartLevelId(defaultLevelId(progress.campaignProgress.difficulties[difficulty], levels.map(level => level.id)));
    demoPromptPending.current = false;
    setDemoPrompt(false);
    setPendingEarnings(null);
    setRun(null);
  }

  function continueDemo(): void {
    demoPromptPending.current = false;
    setDemoPrompt(false);
  }

  function requestAbort(): void {
    if (!run || run.demo || result || engineError) { backToHangar(); return; }
    wasPausedBeforeAbort.current = paused;
    game.current?.setPaused(true);
    abortDialog.current?.showModal();
  }

  function cancelAbort(): void {
    abortDialog.current?.close();
    if (!wasPausedBeforeAbort.current && !document.hidden && document.hasFocus()) game.current?.setPaused(false);
  }

  function openMobileMenu(section: 'missions' | 'hangar' | 'settings', trigger: HTMLButtonElement): void {
    mobileTrigger.current = trigger;
    if (section !== 'missions') setRightPanel(section);
    if (run) game.current?.setPaused(true);
    setMobileMenu(section);
  }

  function closeMobileMenu(): void {
    setMobileMenu(null);
  }

  async function toggleFullscreen(): Promise<void> {
    setFullscreenError(false);
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else throw new Error('Fullscreen API is unavailable');
    } catch (error) {
      console.error('Zyrion fullscreen request failed', error);
      setFullscreenError(true);
    }
  }

  const pending = run && !run.demo && !result && !engineError ? pendingEarnings : null;
  const pendingLabel = pending && <>{t('pendingRewards')}:<span className="pending-amounts">
    +{pending.credits.toLocaleString(language)} CR · +{pending.xp.toLocaleString(language)} XP
  </span></>;
  const wallet = () => <div className="wallet">
    <h2 className="panel-title">{t('playerStatus')}</h2>
    <div className="wallet-row"><span>{t('credits')}</span>
      <strong>{progress.credits.toLocaleString(language)} <small>CR</small></strong></div>
    <div className="wallet-row"><span>{t('experience')}</span>
      <strong>{progress.xp.toLocaleString(language)} <small>XP</small></strong></div>
    {pendingLabel && <div className="wallet-pending">{pendingLabel}</div>}
  </div>;
  const languageSwitch = () => <div className="language-switch" role="group" aria-label={t('languageLabel')}>
    {languages.map(value => <button key={value} aria-pressed={language === value}
      onClick={() => setLanguage(value)}>{languageLabels[value]}</button>)}
  </div>;

  return (
    <main className="app">
      <aside id="mobile-menu" className="sidebar" data-mobile-menu={mobileMenu ?? 'closed'}>
        <div className="mobile-menu-header">
          <strong>{mobileMenu ? t(mobileMenu) : ''}</strong>
          <button ref={mobileClose} type="button" onClick={closeMobileMenu} aria-label={t('close')}>×</button>
        </div>
        <div className="left-column">
        <div className="brand-row">
          <a className="brand" href="./" aria-label={t('home')}>ZYR<span>I</span>ON<span className="brand-dot">.</span></a>
          {languageSwitch()}
        </div>
        <div className="eyebrow">{t('program')}</div>
        <h1>{t('headline1')}<br />{t('headline2')}<br /><em>{t('headline3')}</em></h1>
        {/* <p className="intro">{t('intro1')}<br />{t('intro2')}</p> */}
        {wallet()}
        <details className="sidebar-block" open>
          <summary className="section-heading"><h2>{t('missions')}</h2><span>{format(language, 'sectors', { count: String(levels.length).padStart(2, '0') })}</span></summary>
          <label className="difficulty-select">
            <span>{t('difficultyLabel')}</span>
            <select value={difficulty} disabled={run !== null} aria-describedby="difficulty-hint"
              onChange={event => {
                const next = difficultyIds.find(id => id === event.target.value);
                if (!next || difficultyAvailability(progress.campaignProgress, next) !== 'ready') {
                  useGameStore.setState({ error: 'invalidLevel' });
                  return;
                }
                setDifficulty(next);
                setStartLevelId(defaultLevelId(progress.campaignProgress.difficulties[next], levels.map(level => level.id)));
              }}>
              {difficultyIds.map(id => {
                const availability = difficultyAvailability(progress.campaignProgress, id);
                const suffix = availability === 'locked' ? ` · ${t('locked')}`
                  : availability === 'pending' ? ` · ${t('difficultyPending')}` : '';
                return <option key={id} value={id} disabled={availability !== 'ready'}>{t(difficultyLabels[id])}{suffix}</option>;
              })}
            </select>
          </label>
          <p id="difficulty-hint" className="difficulty-hint">{t('difficultyHint')}</p>
          {levels.map(level => {
            const difficultyProgress = progress.campaignProgress.difficulties[difficulty];
            const locked = level.id > difficultyProgress.unlockedLevel;
            const completed = difficultyProgress.completedLevels.includes(level.id);
            const eligibility = levelRewardEligibility(difficultyProgress, level.id);
            const rewardLabel = eligibility === 'none' ? t('replayCredits') : eligibility === 'full'
              ? t('rewardFull') : format(language, 'rewardPartial', {
                credit: CORE_CONFIG.progression.repeatCreditPercent, xp: CORE_CONFIG.progression.repeatXpPercent,
              });
            return <button key={level.id} className={`mission ${locked ? 'mission--locked' : ''} ${run?.level.id === level.id ? 'selected' : ''}`}
              disabled={locked || run !== null || accountBusy || (accountName !== null && !historySaved)} onClick={() => start(level)}>
              <span className="mission-number">0{level.id}</span>
              <span><strong>{levelName(language, level.name)}</strong><small>{biomeName(language, level.biome)}</small>
                {!locked && <small className="mission-reward">{rewardLabel}</small>}
                {completed
                  && !history.some(record => record.official && record.level === level.id && record.difficulty === difficulty)
                  && <small>{t('runHistoryUnknown')}</small>}
                {!locked && primaryDamageMultiplier(progress.primaryWeapon, level.id) < 1 &&
                  <small>{format(language, 'missionResistance', { percent: Math.round(primaryDamageMultiplier(progress.primaryWeapon, level.id) * 100) })}</small>}</span>
              <span className="mission-arrow">
                {locked ? <span aria-label={t('locked')} title={t('locked')}>
                  <svg aria-hidden="true" width="14" height="16" viewBox="0 0 14 16" fill="none">
                    <rect x="2" y="7" width="10" height="8" rx="1" stroke="currentColor" />
                    <path d="M4 7V5a3 3 0 0 1 6 0v2M7 10v2" stroke="currentColor" />
                  </svg>
                </span>
                  : completed ? <span aria-label={t('completed')} title={t('completed')}>✓</span> : '→'}
              </span>
            </button>;
          })}
        </details>
        <section className="sidebar-block quick-stats">
          <div className="section-heading"><h2>{t('quickStats')}</h2></div>
          <div className="quick-stats-row"><span>{t('quickStatsRuns')}</span><strong>{historySummary.runs.toLocaleString(language)}</strong></div>
          <div className="quick-stats-row"><span>{t('quickStatsVictories')}</span><strong>{historySummary.victories.toLocaleString(language)}</strong></div>
          <p className="quick-stats-scope">{t(accountName ? 'accountHistoryScope' : 'quickStatsScope')}</p>
          {!historySaved && <p className="quick-stats-warning" role="alert">{t('runHistoryUnsaved')}</p>}
          {!historySaved && !saveBlocked && <button onClick={retrySave}>{t('retry')}</button>}
        <details className="run-history">
          <summary className="section-heading"><h3>{t('runHistory')}</h3><span>{historySummary.runs.toLocaleString(language)}</span></summary>
          <div className="run-history-content" role="region" aria-label={t('runHistory')} tabIndex={0}>
            <p>{t(accountName ? 'accountHistoryScope' : 'runHistoryLocal')}</p>
            {history.length === 0 ? <p>{t('runHistoryEmpty')}</p> : <ol>
              {history.slice(-historyLimit).reverse().map(record => <li key={record.id}>
                <strong>{t(difficultyLabels[record.difficulty])} · {t('sector')} {record.level} · {t(record.won ? 'victory' : 'defeat')}</strong>
                {pendingRuns.some(pending => pending.id === record.id) ? <span>{t('accountPendingRun')}</span>
                  : record.won && <span>{t(record.official ? 'runHistoryOfficial' : 'runHistoryReplay')}</span>}
                <span>{format(language, 'runHistoryScore', { score: record.score.toLocaleString(language) })}</span>
                <span>{formatDefeats(language, record.defeats)}</span>
                <span>{format(language, 'runHistoryRewards', {
                  credits: record.credits.toLocaleString(language), xp: record.xp.toLocaleString(language),
                })}</span>
              </li>)}
            </ol>}
            {historyLimit < history.length && <button onClick={() => setHistoryLimit(limit => limit + 20)}>{t('runHistoryMore')}</button>}
          </div>
        </details>
        </section>
        </div>
        <div className="right-column">
        <div className="panel-tabs" role="group" aria-label={t('hangar')}>
          {(['hangar', 'settings'] as const).map(panel =>
            <button key={panel} type="button" aria-pressed={rightPanel === panel}
              onClick={() => setRightPanel(panel)}>{t(panel)}</button>)}
          {import.meta.env.DEV && import.meta.env.VITE_LOCAL_ACCOUNT === '1' &&
            <LocalAccount language={language} audio={audioSettings} disabled={run !== null || accountBusy}
              onApply={settings => {
                setLanguage(settings.language);
                setAudioSettings(settings.audio);
                audio.current?.setEnabled(settings.audio.enabled);
                setAudioEnabled(settings.audio.enabled);
              }} />}
        </div>
        {(accountName || accountError) && <section className="account-progress" aria-live="polite">
          {accountName && <strong>{t('accountActive')}: {accountName}</strong>}
          <p>{t(accountBusy ? 'accountSyncing' : pendingRuns.length ? 'accountPendingRun'
            : accountError ? 'accountNotSynced' : accountName ? 'accountSynced' : 'accountGuestActive')}</p>
          {pendingRuns.length > 0 && <p>{format(language, 'accountPendingCount', { count: pendingRuns.length })}</p>}
          {accountError && <p role="alert">{t(accountError)}</p>}
          {accountName && <button type="button" disabled={accountBusy || (run !== null && !result && !engineError)}
            onClick={() => void syncAccount()}>{t('accountSync')}</button>}
          {accountAdjustment && <p>{format(language, 'accountRewardAdjustment', accountAdjustment)}</p>}
        </section>}
        <div hidden={rightPanel === 'settings'}>
        <div className="mobile-hangar-wallet">{wallet()}</div>
        <section className="sidebar-block ship-schematic">
          <div className="section-heading"><h2>{t('schematicTitle')}</h2></div>
          <div className="schematic-art"><div className="schematic-stage">
            <img src={loadoutSchematic} alt="" />
            <LoadoutSummary loadout={progress} language={language} />
          </div></div>
        </section>
        <details className="sidebar-block" open>
          <summary className="section-heading"><h2>{t('hangar')}</h2><span>{t('modules')}</span></summary>
          {(['primaryWeapon', 'secondaryWeapon'] as const).map(slot =>
            <div className="weapon-slot" key={slot} role="group" aria-label={t(slot)}>
              <strong>{t(slot)}<span className="weapon-slot-power" title={t('firepowerHint')}>
                {format(language, 'primaryPower', {
                  power: power[slot === 'primaryWeapon' ? 'primary' : 'secondary'].toLocaleString(language, { maximumFractionDigits: 1 }),
                })}
              </span></strong>
              <div>
                {slot === 'secondaryWeapon' && <button disabled={run !== null || accountBusy || pendingRuns.length > 0} aria-pressed={progress.secondaryWeapon === null}
                  onClick={() => selectWeapon(null)}>{t('noWeapon')}</button>}
                {(slot === 'primaryWeapon' ? primaryWeaponKinds : secondaryWeaponKinds).map(kind => {
                  const owned = progress.ownedWeapons.includes(kind);
                  if (!weaponAvailable(progress, kind)) return null;
                  const tier = progress.weaponTiers[kind];
                  const powerLabel = format(language, isPrimaryWeapon(kind) ? 'primaryPower' : 'secondaryPower', {
                    power: playerWeaponPower(kind, tier, damageMultiplier).toLocaleString(language, { maximumFractionDigits: 1 }),
                  });
                  return <button key={kind} aria-pressed={progress[slot] === kind}
                    title={powerLabel}
                    disabled={run !== null || accountBusy || pendingRuns.length > 0 || (!owned && progress.credits < playerWeaponPrices[kind])}
                    onClick={() => owned ? selectWeapon(kind) : buyWeapon(kind)}>
                    <span className="weapon-power" aria-hidden="true" style={{ width: `${playerWeaponPowerFraction(kind, tier, damageMultiplier) * 100}%` }} />
                    <span>{t(kind)}</span><small>{owned
                      ? <>MK.{tier + 1}<TierIndicator tier={tier} maximum={MAX_WEAPON_UPGRADE} /></>
                      : `${playerWeaponPrices[kind]} CR`}</small>
                  </button>;
                })}
              </div>
            </div>)}
          <div className="skins"><span>{t('paint')} · {shopRules.skinPrice} CR</span>{(['cyan', 'violet', 'gold'] satisfies Skin[]).map(skin =>
            <button key={skin} className={`swatch ${skin} ${progress.skin === skin ? 'active' : ''}`}
              aria-label={`${format(language, 'skinLabel', { color: t(skin) })}${progress.skins.includes(skin) ? '' : t('skinCost')}`}
              title={progress.skins.includes(skin) ? t('select') : `${shopRules.skinPrice} CR`}
              disabled={run !== null || accountBusy || pendingRuns.length > 0 || (!progress.skins.includes(skin) && progress.credits < shopRules.skinPrice)}
              onClick={() => selectSkin(skin)} />)}</div>
          <h3 className="hangar-upgrades-heading">{t('upgrades')}</h3>
          {upgrades.map(({ key, label, tier, maximum }) => {
            const locked = (key === 'weapon' || key === 'secondaryWeapon')
              && tier < maximum && tier >= weaponUpgradeLimit;
            const required = locked
              ? difficultyIds.find(id => CORE_CONFIG.upgrades.weaponLimitByDifficulty[id] > tier) : undefined;
            const buttonLabel = required ? format(language, 'upgradeNeedsDifficulty', { difficulty: t(difficultyLabels[required]) })
              : tier >= maximum ? 'MAX' : `${upgradePrice(tier)} CR +`;
            return <div className="upgrade" key={key}>
              <div className="upgrade-info"><UpgradeIcon kind={key} />
              <div><strong>{label}</strong><small>MK.{tier + 1}<TierIndicator tier={tier} maximum={maximum} /></small></div>
              </div>
              <button aria-label={`${label}: ${buttonLabel}`} title={buttonLabel}
                disabled={run !== null || accountBusy || pendingRuns.length > 0 || locked || tier >= maximum || progress.credits < upgradePrice(tier)}
                onClick={() => buy(key)}>{buttonLabel}</button>
            </div>;
          })}
          <div className={`upgrade calibration ${calibrationUnlocked ? 'active' : ''}`} role="status">
            <div><strong>{t('frontlineCalibration')}</strong>
              <small>{t(calibrationUnlocked ? 'calibrationActive' : 'calibrationLocked')}</small></div>
          </div>
        </details>
        </div>
        <div hidden={rightPanel !== 'settings'}>
        <div className="mobile-language-switch">{languageSwitch()}</div>
        <details className="sidebar-block audio-controls" open>
          <summary className="section-heading"><h2>{t('audioSettings')}</h2></summary>
          <button className="sound-toggle" aria-pressed={audioEnabled} onClick={toggleSound}>{t(audioEnabled ? 'soundOff' : 'soundOn')}</button>
          <label><span>{t('musicVolume')}</span><input type="range" min="0" max="1" step="0.05" value={musicVolume}
            onChange={event => setAudioSettings({ ...audioSettings, musicVolume: Number(event.target.value) })} /><output aria-hidden="true">{Math.round(musicVolume * 100)}%</output></label>
          <label><span>{t('effectsVolume')}</span><input type="range" min="0" max="1" step="0.05" value={effectsVolume}
            onChange={event => setAudioSettings({ ...audioSettings, effectsVolume: Number(event.target.value) })} /><output aria-hidden="true">{Math.round(effectsVolume * 100)}%</output></label>
          {audioBlocked && <p className="audio-hint" role="status">{t('audioBlocked')}</p>}
        </details>
        <details className="sidebar-block controls" open>
          <summary className="section-heading"><h2>{t('controls')}</h2></summary>
          <ul className="control-list">
            <li><span><kbd>W A S D</kbd> / {t('arrows')}</span><span>{t('movement')}</span></li>
            <li><kbd>CTRL</kbd><span>{t('shooting')} / {t('energyWave')}</span></li>
            <li><kbd>P</kbd><span>{t('pause')}</span></li>
            <li><kbd>SPACE</kbd><span>{t('bombControls')}</span></li>
            <li><span><kbd>T</kbd> / <kbd>V</kbd></span><span>{t('waveDirection')}</span></li>
            <li><kbd>M</kbd><span>{t('mute')}</span></li>
          </ul>
          <p>{t('pointerControls')}</p>
        </details>
        <div className="information-buttons">
          <InfoDialog title={t('rulesTitle')} buttonLabel={t('rulesTitle')} closeLabel={t('close')} disabled={run !== null}>
            {ruleSections.map(section => <section key={section.title}>
              <h3>{t(section.title)}</h3>
              {section.title === 'rulesRewardsTitle' && <p><strong>{t('rulesNoFarming')}</strong></p>}
              <p>{t(section.body)}</p>
            </section>)}
          </InfoDialog>
          <InfoDialog title={t('creditsTitle')} buttonLabel={t('creditsButton')} closeLabel={t('close')} disabled={run !== null}>
            <p>{t('sourceNotes')}</p>
            <ul>
              <li><a href="https://pixabay.com/hu/users/energysound-41316904/" target="_blank" rel="noreferrer">EnergySound / Pavel Prakapovich — Pixabay</a></li>
              <li><a href="https://pixabay.com/hu/music/szintihull%C3%A1m-cyberpunk-cyberpunk-music-632727/" target="_blank" rel="noreferrer">Andrii Poradovskyi — Pixabay</a></li>
              <li><a href="https://pixabay.com/hu/users/kaazoom-448850/" target="_blank" rel="noreferrer">kaazoom — Pixabay</a></li>
              <li><a href="https://sfxengine.com/sound-effects/sci-fi?categories=weapons&page=2" target="_blank" rel="noreferrer">SFX Engine — Sci-fi weapons</a></li>
              <li><a href="https://pixabay.com/hu/music/search/laser%20shoot%2C%20plasma%20gun%2C%20sci-fi%20weapon%2C%20blaster/" target="_blank" rel="noreferrer">Pixabay — Laser / Plasma / Blaster</a></li>
            </ul>
            <pre>{sourceNotes[language]}</pre>
          </InfoDialog>
        </div>
        <footer><span className="status-dot" /> {t('prototype')} <span>{t(accountName ? 'accountActive' : 'localSave')}</span></footer>
        </div>
        </div>
      </aside>
      <section className="arena" aria-label={t('canvasLabel')} inert={mobileMenu !== null}>
        <div className="arena-top"><span>{t(run?.demo ? 'demoLabel' : 'combat')} / {run ? `${t('sector')} 0${run.level.id}` : t('standby')}</span><span>720 × 1280</span>
          {pendingLabel && <span className="arena-rewards">{pendingLabel}</span>}</div>
        <div className="viewport">
          {run && <GameView key={run.id} level={run.level} loadout={run.loadout} campaign={run.campaign} language={language} onError={setEngineError}
            onPhase={setPhase} onPause={setPaused} onShot={playShot} onGate={playGate}
            onEarnings={setPendingEarnings} onFinish={finishRun}
            demo={run.demo} demoPaused={demoPrompt} onDemoFinish={restartDemo} engine={game} />}
          {!run && <div className="standby">
            <div className={`orbit ${progress.skin}`}><ShipPreview skin={progress.skin} label={t('shipPreview')}
              primaryWeapon={progress.primaryWeapon}
              weaponTier={progress.weaponTiers[progress.primaryWeapon]}
              onError={setPreviewError} /></div>
            <div className="standby-panel">
              <div className="eyebrow">{t('systemsReady')}</div><h2>{t('ready1')}<br />{t('ready2')}</h2>
              <p>{t('chooseMission')}</p>
              <div className="dialog-buttons flex gap-2">
              <button className="primary button" disabled={accountBusy || (accountName !== null && !historySaved)}
                onClick={() => { const level = levels.find(value => value.id === startLevelId); if (level) start(level); }}>{t('startMission')} <span>↗</span></button>
              <button className="demo-button button" onClick={startDemo}>{t('startDemo')}</button>
              </div>
              <small>{t('endlessNote')}</small>
            </div>
          </div>}
          {run && (result || engineError) && <div className="result-overlay">
            <div className="eyebrow">{t(engineError ? 'systemError' : result?.won ? 'sectorCleared' : 'disconnected')}</div>
            <h2>{t(engineError ? 'launchFailed' : result?.won ? 'victory' : 'defeat')}</h2>
            <p>{engineError ? t(engineError) : format(language, historySaved ? 'result' : 'resultUnsaved', {
              score: result?.score.toLocaleString(language) ?? '0',
            })}</p>
            {!engineError && result && <p>{formatDefeats(language, result.defeats)}</p>}
            {!engineError && accountName && <p>{t(accountBusy ? 'accountSyncing' : pendingRuns.length ? 'accountPendingRun'
              : accountError ? 'accountNotSynced' : 'accountSynced')}</p>}
            {!engineError && !historySaved && !saveBlocked && <button className="button" onClick={retrySave}>{t('retry')}</button>}
            <button className="primary button" onClick={backToHangar}>{t('backHangar')} →</button>
          </div>}
        </div>
        <div className="arena-bottom"><span>{t('assault')}</span>{run && <button onClick={requestAbort}>{t('abortMission')}</button>}<span>ZYRION / 2089</span></div>
        <nav className="mobile-navigation" aria-label={t('mobileNavigation')}>
          {(['hangar', 'missions', 'settings'] as const).map(section =>
            <button key={section} type="button" aria-controls="mobile-menu" aria-expanded={mobileMenu === section}
              onClick={event => openMobileMenu(section, event.currentTarget)}>
              <MobileNavigationIcon section={section} /><span>{t(section)}</span>
            </button>)}
          <button type="button" className="fullscreen-toggle" aria-pressed={fullscreen}
            onClick={() => void toggleFullscreen()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d={fullscreen ? 'M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6' : 'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6'} />
            </svg>
            <span>{t(fullscreen ? 'exitFullscreen' : 'enterFullscreen')}</span>
          </button>
        </nav>
      </section>
      <dialog className="demo-dialog" ref={abortDialog} aria-labelledby="abort-heading"
        onCancel={event => { event.preventDefault(); cancelAbort(); }}
        onKeyDown={event => event.stopPropagation()}>
        <h2 id="abort-heading">{t('abortQuestion')}</h2>
        <p>{t('abortWarning')}</p>
        <div className="dialog-buttons flex gap-2 ">
          <button className="primary button" onClick={() => { abortDialog.current?.close(); backToHangar(); }}>{t('abortConfirm')}</button>
          <button className="demo-button button" autoFocus onClick={cancelAbort}>{t('abortContinue')}</button>
        </div>
      </dialog>
      <dialog className="demo-dialog" ref={demoDialog} aria-labelledby="demo-heading"
        onCancel={event => { event.preventDefault(); continueDemo(); }}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.preventDefault();
            continueDemo();
          }
        }}>
        <h2 id="demo-heading">{t('demoExitQuestion')}</h2>
        <p>{t('demoExitHint')}</p>
        <div className="dialog-buttons flex gap-2">
          <button className="primary button" onClick={backToHangar}>{t('demoExit')}</button>
          <button className="demo-button button" autoFocus onClick={continueDemo}>{t('demoContinue')}</button>
        </div>
      </dialog>
      {(error || audioError || previewError) && <div className="notification" role="alert">{error && <div>{t(error)}</div>}{audioError && <div>{t('audioError')}</div>}{previewError && <div>{t(previewError)}</div>}</div>}
      {fullscreenError && <div className="notification fullscreen-error" role="alert">
        <span>{t('fullscreenError')}</span><button type="button" onClick={() => setFullscreenError(false)} aria-label={t('close')}>×</button>
      </div>}
    </main>
  );
}
