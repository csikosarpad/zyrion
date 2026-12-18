import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AudioManager } from '@/game/audio/AudioManager';
import { CORE_CONFIG } from '@/game/config/config';
import { Game } from '@/game/Game';
import { getCampaignContentHash, levels, loadLevelCatalog } from '@/game/levels';
import { createPlaytestSession, playtestPresets, type PlaytestLoadout, type PlaytestSession } from '@/game/PlaytestSession';
import { RunRewards } from '@/game/progression/RunRewards';
import { MAX_WEAPON_UPGRADE } from '@/game/rules';
import { format, formatDefeats, languageLabels, languages, levelName, text, type Language, type TextKey } from '@/i18n';
import { difficultyIds, type Difficulty, type RunEarnings, type RunResult } from '@/types/game-state';
import { isPrimaryWeapon, isSecondaryWeapon, primaryWeaponKinds, secondaryWeaponKinds, type PrimaryWeaponKind, type SecondaryWeaponKind } from '@/types/weapon';
import './playtest.css';

if (!import.meta.env.DEV) throw new Error('Playtest is available only in the development server.');

const difficultyLabels: Record<Difficulty, TextKey> = {
  easy: 'difficultyEasy', normal: 'difficultyNormal', hard: 'difficultyHard', nightmare: 'difficultyNightmare',
};

function TierSelect({ label, value, maximum, disabled, onChange }: {
  label: string; value: number; maximum: number; disabled?: boolean; onChange: (value: number) => void;
}) {
  return <label>{label}
    <select value={value} disabled={disabled} onChange={event => {
      const tier = Number(event.target.value);
      if (!Number.isInteger(tier) || tier < 0 || tier > maximum) throw new Error('Invalid playtest upgrade.');
      onChange(tier);
    }}>
      {Array.from({ length: maximum + 1 }, (_, tier) => <option key={tier} value={tier}>MK.{tier + 1}</option>)}
    </select>
  </label>;
}

function TestRun({ session, language, onExit }: { session: PlaytestSession; language: Language; onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<Game | null>(null);
  const audio = useRef<AudioManager | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [audioError, setAudioError] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [earnings, setEarnings] = useState<Pick<RunEarnings, 'credits' | 'xp'>>({ credits: 0, xp: 0 });
  const [result, setResult] = useState<RunResult | null>(null);

  useEffect(() => {
    if (!host.current) return;
    let active = true;
    const rewards = new RunRewards(session.level.id, session.progress, session.campaign);
    const manager = new AudioManager(() => { setAudioError(true); setSoundEnabled(false); }, setAudioBlocked);
    audio.current = manager;
    manager.setScene('gameplay');
    manager.setEnabled(true);
    const game = new Game(host.current, session.level, session.progress, session.campaign.difficulty, {
      reward: (value, id) => setEarnings(rewards.award(id, value)),
      finish: value => { setResult(value); manager.setScene('silent'); },
      phase: phase => manager.setScene(phase === 'boss' ? 'boss' : phase === 'outro' ? 'outro'
        : phase === 'waves' ? 'gameplay' : 'silent'),
      pause: paused => manager.setPaused(paused),
      shot: sound => manager.playShot(sound),
      gate: activeGate => manager.setGateActive(activeGate),
    }, language);
    engine.current = game;
    void game.init().catch(reason => {
      console.error('Playtest initialization failed', reason);
      if (active) { setError(reason instanceof Error ? reason.message : String(reason)); manager.setScene('silent'); }
    });
    return () => { active = false; engine.current = null; audio.current = null; game.destroy(); manager.destroy(); };
  }, [session]);

  useEffect(() => { engine.current?.setLanguage(language); }, [language]);
  function toggleSound(): void {
    const next = !soundEnabled;
    audio.current?.setEnabled(next);
    setSoundEnabled(next);
    setAudioError(false);
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.code !== 'KeyM' || event.repeat) return;
      if (event.target instanceof HTMLElement && event.target.closest('button, a, input, select, textarea')) return;
      event.preventDefault();
      const next = !soundEnabled;
      audio.current?.setEnabled(next);
      setSoundEnabled(next);
      setAudioError(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [soundEnabled]);

  return <>
    <div className="playtest-toolbar">
      <button type="button" onClick={onExit}>{text(language, 'playtestExit')}</button>
      <button type="button" onClick={toggleSound}>{text(language, soundEnabled ? 'soundOff' : 'soundOn')}</button>
      <span>{text(language, difficultyLabels[session.campaign.difficulty])} · {levelName(language, session.level.name)}</span>
      <span>{format(language, 'playtestRewards', earnings)}</span>
      <span>{text(language, session.progress.primaryWeapon)} MK.{session.progress.weaponTiers[session.progress.primaryWeapon] + 1}
        {` + ${text(language, session.progress.secondaryWeapon ?? 'noWeapon')}`}
        {session.progress.secondaryWeapon && ` MK.${session.progress.weaponTiers[session.progress.secondaryWeapon] + 1}`}
        {` · ${text(language, 'armor')} MK.${session.progress.armor + 1} · ${text(language, 'generator')} MK.${session.progress.generator + 1}`}
      </span>
    </div>
    {audioBlocked && <p role="status">{text(language, 'audioBlocked')}</p>}
    {audioError && <p role="alert">{text(language, 'audioError')}</p>}
    {error && <p role="alert">{text(language, 'engineError')} {error}</p>}
    {result && <p role="status">{format(language, 'playtestResult', {
      result: text(language, result.won ? 'victory' : 'defeat'), score: result.score,
    })} · {formatDefeats(language, result.defeats)}</p>}
    <div className="playtest-game" ref={host} />
  </>;
}

function Playtest() {
  const [language, setLanguage] = useState<Language>('hu-HU');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [levelId, setLevelId] = useState(1);
  const [loadout, setLoadout] = useState<PlaytestLoadout>(() => ({ ...playtestPresets.advanced }));
  const [primary, setPrimary] = useState<PrimaryWeaponKind>('plasma');
  const [secondary, setSecondary] = useState<SecondaryWeaponKind | null>('energyWave');
  const [session, setSession] = useState<PlaytestSession | null>(null);

  useEffect(() => { document.documentElement.lang = language; }, [language]);
  useEffect(() => {
    let active = true;
    void loadLevelCatalog(`${import.meta.env.BASE_URL}levels.json`).then(() => {
      if (active) { setLevelId(levels[0]!.id); setReady(true); }
    }).catch(reason => {
      console.error('Playtest campaign loading failed', reason);
      if (active) setError(reason instanceof Error ? reason.message : String(reason));
    });
    return () => { active = false; };
  }, []);

  function start(): void {
    const level = levels.find(item => item.id === levelId);
    if (!level) { setError(text(language, 'invalidLevel')); return; }
    setSession(createPlaytestSession(level, levels, difficulty, loadout, primary, secondary, getCampaignContentHash()));
  }

  const matchesPreset = (preset: Readonly<PlaytestLoadout>): boolean =>
    loadout.primaryTier === preset.primaryTier && loadout.secondaryTier === preset.secondaryTier
    && loadout.armor === preset.armor && loadout.generator === preset.generator;
  const preset = matchesPreset(playtestPresets.basic) ? 'basic'
    : matchesPreset(playtestPresets.advanced) ? 'advanced' : 'custom';

  return <main className="playtest">
    <header>
      <h1>{text(language, 'playtestTitle')}</h1>
      <select aria-label={text(language, 'languageLabel')} value={language} onChange={event => {
        const selected = languages.find(item => item === event.target.value);
        if (!selected) throw new Error('Invalid playtest language.');
        setLanguage(selected);
      }}>
        {languages.map(item => <option key={item} value={item}>{languageLabels[item]}</option>)}
      </select>
    </header>
    <p>{text(language, 'playtestWarning')}</p>
    <p>{text(language, 'playtestCalibration')}</p>
    {error && <p role="alert">{text(language, 'levelLoadError')} {error}</p>}
    {!ready && !error && <p role="status">{text(language, 'playtestLoading')}</p>}
    {ready && !session && <form onSubmit={event => { event.preventDefault(); start(); }}>
      <label>{text(language, 'difficultyLabel')}
        <select value={difficulty} onChange={event => {
          const selected = difficultyIds.find(item => item === event.target.value);
          if (!selected) throw new Error('Invalid playtest difficulty.');
          setDifficulty(selected);
        }}>
          {difficultyIds.map(item => <option key={item} value={item}>{text(language, difficultyLabels[item])}</option>)}
        </select>
      </label>
      <label>{text(language, 'sector')}
        <select value={levelId} onChange={event => setLevelId(Number(event.target.value))}>
          {levels.map(item => <option key={item.id} value={item.id}>{item.id} · {levelName(language, item.name)}</option>)}
        </select>
      </label>
      <label>{text(language, 'playtestLoadout')}
        <select value={preset} onChange={event => {
          if (event.target.value !== 'advanced' && event.target.value !== 'basic') throw new Error('Invalid playtest loadout.');
          setLoadout({ ...playtestPresets[event.target.value] });
        }}>
          <option value="basic">{text(language, 'playtestBasic')}</option>
          <option value="advanced">{text(language, 'playtestAdvanced')}</option>
          <option value="custom" disabled>{text(language, 'playtestCustom')}</option>
        </select>
      </label>
      <label>{text(language, 'primaryWeapon')}
        <select value={primary} onChange={event => {
          if (!isPrimaryWeapon(event.target.value)) throw new Error('Invalid playtest primary weapon.');
          setPrimary(event.target.value);
        }}>
          {primaryWeaponKinds.map(item => <option key={item} value={item}>{text(language, item)}</option>)}
        </select>
      </label>
      <label>{text(language, 'secondaryWeapon')}
        <select value={secondary ?? ''} onChange={event => {
          const value = event.target.value;
          if (value !== '' && !isSecondaryWeapon(value)) throw new Error('Invalid playtest secondary weapon.');
          setSecondary(value === '' ? null : value);
        }}>
          <option value="">{text(language, 'noWeapon')}</option>
          {secondaryWeaponKinds.map(item => <option key={item} value={item}>{text(language, item)}</option>)}
        </select>
      </label>
      <TierSelect label={format(language, 'playtestTier', { item: text(language, 'primaryWeapon') })}
        value={loadout.primaryTier} maximum={MAX_WEAPON_UPGRADE}
        onChange={primaryTier => setLoadout(current => ({ ...current, primaryTier }))} />
      <TierSelect label={format(language, 'playtestTier', { item: text(language, 'secondaryWeapon') })}
        value={loadout.secondaryTier} maximum={MAX_WEAPON_UPGRADE} disabled={secondary === null}
        onChange={secondaryTier => setLoadout(current => ({ ...current, secondaryTier }))} />
      <TierSelect label={format(language, 'playtestTier', { item: text(language, 'armor') })}
        value={loadout.armor} maximum={CORE_CONFIG.upgrades.defenseLimit}
        onChange={armor => setLoadout(current => ({ ...current, armor }))} />
      <TierSelect label={format(language, 'playtestTier', { item: text(language, 'generator') })}
        value={loadout.generator} maximum={CORE_CONFIG.upgrades.defenseLimit}
        onChange={generator => setLoadout(current => ({ ...current, generator }))} />
      <button type="submit">{text(language, 'playtestStart')}</button>
      <p>{text(language, 'rulesControls')}</p>
    </form>}
    {session && <TestRun session={session} language={language} onExit={() => setSession(null)} />}
  </main>;
}

const root = document.getElementById('playtest-root');
if (!root) throw new Error('Missing playtest root.');
createRoot(root).render(<Playtest />);
