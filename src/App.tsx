import { useCallback, useEffect, useRef, useState } from 'react';
import { Game } from './game/Game';
import { AudioManager, type AudioScene } from './game/AudioManager';
import { SpriteAssetError } from './game/SpriteAssets';
import { HangarPreview } from './game/HangarPreview';
import levelData from './game/levels.json';
import sourceNotes from '../plan/music_licenses.txt?raw';
import type { Level, Progress, RunPhase, Skin, Upgrade } from './types/game-state';
import type { ShotSound } from './types/weapon';
import { MAX_UPGRADE, upgradePrice } from './game/rules';
import { useGameStore } from './store';
import { biomeName, format, levelName, text, type Language, type TextKey } from './i18n';

function isLevel(value: (typeof levelData)[number]): value is Level {
  return value.waves.every(wave => wave.kind === 'scout' || wave.kind === 'fighter' || wave.kind === 'turret');
}
const levels: Level[] = levelData.filter(isLevel);
if (levels.length !== levelData.length) throw new Error('Invalid level data.');

interface GameViewProps {
  level: Level;
  loadout: Progress;
  language: Language;
  onError: (message: TextKey) => void;
  onPhase: (phase: RunPhase) => void;
  onPause: (paused: boolean) => void;
  onShot: (sound: ShotSound) => void;
}

function GameView({ level, loadout, language, onError, onPhase, onPause, onShot }: GameViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<Game | null>(null);
  useEffect(() => {
    if (!host.current) return;
    const game = new Game(host.current, level, loadout, {
      reward: useGameStore.getState().reward, finish: useGameStore.getState().finish,
      phase: onPhase, pause: onPause, shot: onShot,
    });
    engine.current = game;
    let active = true;
    void game.init().catch(error => {
      console.error('Zyrion initialization failed', error);
      if (active) onError(error instanceof SpriteAssetError ? 'spriteLoadError' : 'engineError');
    });
    return () => { active = false; engine.current = null; game.destroy(); };
  }, [level, loadout, onError, onPhase, onPause, onShot]);
  useEffect(() => { engine.current?.setLanguage(language); }, [language]);
  return <div ref={host} className="game-host" />;
}

function ShipPreview({ skin, label, onError }: { skin: Skin; label: string; onError: (key: TextKey) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const preview = useRef<HangarPreview | null>(null);
  useEffect(() => {
    if (!host.current) return;
    const view = new HangarPreview(host.current, skin);
    preview.current = view;
    let active = true;
    void view.init().catch(error => {
      console.error('Zyrion hangar preview failed', error);
      if (active) onError(error instanceof SpriteAssetError ? 'spriteLoadError' : 'engineError');
    });
    return () => { active = false; preview.current = null; view.destroy(); };
  }, [onError]);
  useEffect(() => { preview.current?.setSkin(skin); }, [skin]);
  return <div ref={host} className="ship-preview" role="img" aria-label={label} />;
}

export function App() {
  const { progress, error, result, buy, selectSkin, language, setLanguage } = useGameStore();
  const [run, setRun] = useState<{ level: Level; loadout: Progress } | null>(null);
  const [engineError, setEngineError] = useState<TextKey | null>(null);
  const [previewError, setPreviewError] = useState<TextKey | null>(null);
  const [phase, setPhase] = useState<RunPhase>('waves');
  const [paused, setPaused] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [audioError, setAudioError] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.3);
  const [effectsVolume, setEffectsVolume] = useState(0.25);
  const audio = useRef<AudioManager | null>(null);
  const creditsDialog = useRef<HTMLDialogElement>(null);
  const t = (key: TextKey) => text(language, key);
  const locale = language === 'hu' ? 'hu-HU' : 'en-US';
  const playShot = useCallback((sound: ShotSound) => audio.current?.playShot(sound), []);
  const toggleSound = useCallback(() => {
    const manager = audio.current;
    if (!manager) return;
    const enabled = !manager.soundEnabled;
    setAudioError(false);
    manager.setEnabled(enabled);
    setAudioEnabled(enabled);
  }, []);

  useEffect(() => {
    const manager = new AudioManager(() => { setAudioError(true); setAudioEnabled(false); }, setAudioBlocked);
    audio.current = manager;
    manager.setEnabled(true);
    return () => { audio.current = null; manager.destroy(); };
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  useEffect(() => {
    const scene: AudioScene = !run ? 'hangar' : result || engineError ? 'silent' : phase === 'outro' ? 'outro' : phase === 'boss' ? 'boss' : 'gameplay';
    audio.current?.setScene(scene);
    audio.current?.setPaused(run !== null && paused);
  }, [run, phase, result, engineError, paused]);
  useEffect(() => { audio.current?.setVolumes(musicVolume, effectsVolume); }, [musicVolume, effectsVolume]);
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

  function start(level: Level): void {
    if (level.id > progress.unlockedLevel) return;
    useGameStore.setState({ result: null });
    setEngineError(null);
    setPhase('waves');
    setPaused(false);
    setRun({ level, loadout: { ...progress } });
  }

  return (
    <main className="app">
      <aside className="sidebar">
        <div className="brand-row">
          <a className="brand" href="./" aria-label={t('home')}>ZYR<span>I</span>ON<span className="brand-dot">.</span></a>
          <div className="language-switch" role="group" aria-label={t('languageLabel')}>
            {(['hu', 'en'] as const).map(value => <button key={value} aria-pressed={language === value}
              onClick={() => setLanguage(value)}>{value.toUpperCase()}</button>)}
          </div>
        </div>
        <div className="eyebrow">{t('program')}</div>
        <h1>{t('headline1')}<br />{t('headline2')}<br /><em>{t('headline3')}</em></h1>
        <p className="intro">{t('intro1')}<br />{t('intro2')}</p>
        <div className="wallet"><span>{t('credits')}</span><strong>{progress.credits.toLocaleString(locale)} <small>CR</small></strong></div>
        <section aria-label={t('missions')}>
          <div className="section-heading"><h2>{t('missions')}</h2><span>{t('sectors')}</span></div>
          {levels.map(level => {
            const locked = level.id > progress.unlockedLevel;
            return <button key={level.id} className={`mission ${run?.level.id === level.id ? 'selected' : ''}`}
              disabled={locked || run !== null} onClick={() => start(level)}>
              <span className="mission-number">0{level.id}</span>
              <span><strong>{levelName(language, level.id)}</strong><small>{biomeName(language, level.id)}</small></span>
              <span className="mission-arrow">{locked ? t('locked') : '→'}</span>
            </button>;
          })}
        </section>
        <section aria-label={t('hangar')}>
          <div className="section-heading"><h2>{t('hangar')}</h2><span>{t('modules')}</span></div>
          {(['weapon', 'armor', 'generator'] satisfies Upgrade[]).map(key =>
            <div className="upgrade" key={key}>
              <div><strong>{t(key)}</strong><small>MK.{progress[key] + 1} <span className="tier">{'▰'.repeat(progress[key] + 1)}{'▱'.repeat(MAX_UPGRADE - progress[key])}</span></small></div>
              <button disabled={run !== null || progress[key] >= MAX_UPGRADE || progress.credits < upgradePrice(progress[key])}
                onClick={() => buy(key)}>{progress[key] >= MAX_UPGRADE ? 'MAX' : `${upgradePrice(progress[key])} CR +`}</button>
            </div>)}
          <div className="skins"><span>{t('paint')}</span>{(['cyan', 'violet', 'gold'] satisfies Skin[]).map(skin =>
            <button key={skin} className={`swatch ${skin} ${progress.skin === skin ? 'active' : ''}`}
              aria-label={`${format(language, 'skinLabel', { color: t(skin) })}${progress.skins.includes(skin) ? '' : t('skinCost')}`}
              title={progress.skins.includes(skin) ? t('select') : '100 CR'}
              disabled={run !== null || (!progress.skins.includes(skin) && progress.credits < 100)}
              onClick={() => selectSkin(skin)} />)}</div>
        </section>
        <section className="audio-controls" aria-label={t('soundOn')}>
          <button className="sound-toggle" aria-pressed={audioEnabled} onClick={toggleSound}>{t(audioEnabled ? 'soundOff' : 'soundOn')}</button>
          <label>{t('musicVolume')}<input type="range" min="0" max="1" step="0.05" value={musicVolume}
            onChange={event => setMusicVolume(Number(event.target.value))} /></label>
          <label>{t('effectsVolume')}<input type="range" min="0" max="1" step="0.05" value={effectsVolume}
            onChange={event => setEffectsVolume(Number(event.target.value))} /></label>
          {audioBlocked && <p className="audio-hint" role="status">{t('audioBlocked')}</p>}
          <button className="credits-button" disabled={run !== null} onClick={() => creditsDialog.current?.showModal()}>{t('creditsButton')}</button>
        </section>
        <div className="controls"><span>{t('controls')}</span><p><kbd>W A S D</kbd> / {t('arrows')} · {t('movement')}<br />
          <kbd>SPACE</kbd> · {t('shooting')} &nbsp; <kbd>P</kbd> · {t('pause')}<br />
          <kbd>M</kbd> · {t('mute')}<br />{t('pointerControls')}</p></div>
        <footer><span className="status-dot" /> {t('prototype')} <span>{t('localSave')}</span></footer>
      </aside>
      <section className="arena" aria-label={t('canvasLabel')}>
        <div className="arena-top"><span>{t('combat')} / {run ? `${t('sector')} 0${run.level.id}` : t('standby')}</span><span>720 × 1280</span></div>
        <div className="viewport">
          {run && <GameView level={run.level} loadout={run.loadout} language={language} onError={setEngineError}
            onPhase={setPhase} onPause={setPaused} onShot={playShot} />}
          {!run && <div className="standby">
            <div className={`orbit ${progress.skin}`}><ShipPreview skin={progress.skin} label={t('shipPreview')}
              onError={setPreviewError} /></div>
            <div className="eyebrow">{t('systemsReady')}</div><h2>{t('ready1')}<br />{t('ready2')}</h2>
            <p>{t('chooseMission')}</p>
            <button className="primary" onClick={() => { const level = levels[0]; if (level) start(level); }}>{t('startMission')} <span>↗</span></button>
            <small>{t('endlessNote')}</small>
          </div>}
          {run && (result || engineError) && <div className="result-overlay">
            <div className="eyebrow">{t(engineError ? 'systemError' : result?.won ? 'sectorCleared' : 'disconnected')}</div>
            <h2>{t(engineError ? 'launchFailed' : result?.won ? 'victory' : 'defeat')}</h2>
            <p>{engineError ? t(engineError) : format(language, 'result', { score: result?.score.toLocaleString(locale) ?? '0' })}</p>
            <button className="primary" onClick={() => setRun(null)}>{t('backHangar')} →</button>
          </div>}
        </div>
        <div className="arena-bottom"><span>{t('assault')}</span>{run && <button onClick={() => setRun(null)}>{t('abortMission')}</button>}<span>ZYRION / 2089</span></div>
      </section>
      <dialog className="credits-dialog" ref={creditsDialog} aria-labelledby="credits-heading"
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.currentTarget.close();
          }
        }}>
        <h2 id="credits-heading">{t('creditsTitle')}</h2>
        <p>{t('sourceNotes')}</p>
        <ul>
          <li><a href="https://pixabay.com/hu/users/energysound-41316904/" target="_blank" rel="noreferrer">EnergySound / Pavel Prakapovich — Pixabay</a></li>
          <li><a href="https://pixabay.com/hu/music/szintihull%C3%A1m-cyberpunk-cyberpunk-music-632727/" target="_blank" rel="noreferrer">Andrii Poradovskyi — Pixabay</a></li>
          <li><a href="https://pixabay.com/hu/users/kaazoom-448850/" target="_blank" rel="noreferrer">kaazoom — Pixabay</a></li>
          <li><a href="https://sfxengine.com/sound-effects/sci-fi?categories=weapons&page=2" target="_blank" rel="noreferrer">SFX Engine — Sci-fi weapons</a></li>
        </ul>
        <pre>{sourceNotes}</pre>
        <button className="primary" onClick={() => creditsDialog.current?.close()}>{t('close')}</button>
      </dialog>
      {(error || audioError || previewError) && <div className="notification" role="alert">{error && <div>{t(error)}</div>}{audioError && <div>{t('audioError')}</div>}{previewError && <div>{t(previewError)}</div>}</div>}
    </main>
  );
}
