import { useEffect, useMemo, useRef, useState } from 'react';
import type { Level, LocalizedText, TerrainPropKind, TerrainStructureKind, Wave } from '@/types/game-state';
import { enemyFleetKinds } from '@/types/enemy';
import {
  getLevelCatalogIssues, isValidLevel, validateLevelCatalog, type LevelValidationIssueCode,
} from '@/game/levels';
import { createCampaign, serializeCampaign, sha256Bytes, validateCampaign } from '@/shared/campaignValidation';
import { version as editorVersion } from '../../package.json';
import { calculateLevelCombatPoints, combatBudgetRange } from '@/game/level-budget';
import { format, languageLabels, languages, text, type Language, type TextKey } from '@/i18n';
import { spawnZones, terrainFloorKinds, terrainPropKinds, terrainStructureKinds } from '@/types/game-state';
import industrialFloor from '@/assets/sprites/neon-forge-floor.png?url';
import crystallineFloor from '@/assets/sprites/crystal-rift-floor.png?url';
import volcanicFloor from '@/assets/sprites/magma-core-floor.png?url';
import antarcticFloor from '@/assets/sprites/antarctic-floor.png?url';
import './level-editor.css';

const floorImages: Record<Level['terrain']['floor'], string> = {
  industrial: industrialFloor,
  crystalline: crystallineFloor,
  volcanic: volcanicFloor,
  antarctic: antarcticFloor,
};

function NumberField({ label, value, min, max, step = 1, onChange }: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return <label className="level-editor-field">
    <span>{label}</span>
    <input type="number" value={Number.isFinite(value) ? value : ''} min={min} max={max} step={step}
      onChange={event => onChange(event.currentTarget.value === '' ? Number.NaN : Number(event.currentTarget.value))} />
  </label>;
}

function TextField({ label, value, onChange }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return <label className="level-editor-field">
    <span>{label}</span>
    <input value={value} onChange={event => onChange(event.currentTarget.value)} />
  </label>;
}

function colorValue(value: number): string {
  return `#${Math.max(0, Math.min(0xffffff, value)).toString(16).padStart(6, '0')}`;
}

function newLevelName(id: number): LocalizedText {
  return { hu: `Új pálya ${id}`, en: `New level ${id}`, de: `Neuer Level ${id}` };
}

function newBiomeName(id: number): LocalizedText {
  return { hu: `ÚJ BIÓMA ${id}`, en: `NEW BIOME ${id}`, de: `NEUES BIOM ${id}` };
}

function previewPosition(at: number, duration: number): string {
  const progress = Math.max(0, Math.min(1, at / Math.max(1, duration)));
  return `${90 - progress * 82}%`;
}

const antarcticProps = new Set<TerrainPropKind>([
  'ice_rock', 'ice_cluster', 'ice_spire', 'snow_bank', 'ice_arch', 'research_station',
  'camp_tent', 'communications', 'solar_station', 'cargo_containers', 'ice_barrier',
]);

function propsForFloor(floor: Level['terrain']['floor']): TerrainPropKind[] {
  return terrainPropKinds.filter(kind => floor === 'antarctic' ? antarcticProps.has(kind) : !antarcticProps.has(kind));
}

const validationMessageKeys: Record<LevelValidationIssueCode, TextKey> = {
  'catalog-array': 'editorIssueCatalogArray',
  'catalog-empty': 'editorIssueCatalogEmpty',
  'object-required': 'editorIssueObjectRequired',
  'id-positive': 'editorIssueIdPositive',
  'id-sequence': 'editorIssueIdSequence',
  'localized-object': 'editorIssueLocalizedObject',
  'text-required': 'editorIssueTextRequired',
  'fleet-invalid': 'editorIssueFleetInvalid',
  'accent-range': 'editorIssueAccentRange',
  'color-format': 'editorIssueColorFormat',
  'positive-number': 'editorIssuePositiveNumber',
  'floor-invalid': 'editorIssueFloorInvalid',
  'decoration-invalid': 'editorIssueDecorationInvalid',
  'array-required': 'editorIssueArrayRequired',
  'terrain-kind-invalid': 'editorIssueTerrainKindInvalid',
  'clouds-empty': 'editorIssueCloudsEmpty',
  'props-required': 'editorIssuePropsRequired',
  'structure-count': 'editorIssueStructureCount',
  'event-object': 'editorIssueEventObject',
  'event-time-number': 'editorIssueEventTimeNumber',
  'event-time-negative': 'editorIssueEventTimeNegative',
  'event-time-range': 'editorIssueEventTimeRange',
  'event-order': 'editorIssueEventOrder',
  'event-id': 'editorIssueEventId',
  'event-id-duplicate': 'editorIssueEventIdDuplicate',
  'wave-count': 'editorIssueWaveCount',
  'wave-capacity': 'editorIssueWaveCapacity',
  'wave-kind': 'editorIssueWaveKind',
  'wave-variant': 'editorIssueWaveVariant',
  'wave-zone': 'editorIssueWaveZone',
  'wave-zone-capacity': 'editorIssueWaveZoneCapacity',
  'gate-mode': 'editorIssueGateMode',
  'gate-left': 'editorIssueGateLeft',
  'gate-right': 'editorIssueGateRight',
  'constant-gate-width': 'editorIssueConstantGateWidth',
  'combat-budget-low': 'editorIssueCombatBudgetLow',
  'combat-budget-high': 'editorIssueCombatBudgetHigh',
};

export function LevelEditor() {
  const [language, setLanguage] = useState<Language>('hu-HU');
  const [levels, setLevels] = useState<Level[] | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedWave, setSelectedWave] = useState(0);
  const [selectedGate, setSelectedGate] = useState(0);
  const [selectedEvent, setSelectedEvent] = useState<'wave' | 'gate'>('wave');
  const [saved, setSaved] = useState(true);
  const [savedOnce, setSavedOnce] = useState(false);
  const [migrationPending, setMigrationPending] = useState(false);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [editorToken, setEditorToken] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const wavePanel = useRef<HTMLDetailsElement>(null);
  const gatePanel = useRef<HTMLDetailsElement>(null);
  const sourceHash = useRef<string | null>(null);
  const currentLevels = useRef(levels);
  currentLevels.current = levels;
  const t = (key: Parameters<typeof text>[1]) => text(language, key);

  useEffect(() => {
    let active = true;
    void fetch(`${import.meta.env.BASE_URL}levels.json`, { cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error(`Campaign request failed: HTTP ${response.status}.`);
        const bytes = await response.arrayBuffer();
        const baseHash = await sha256Bytes(bytes);
        const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
        if (Array.isArray(data)) return { campaign: validateLevelCatalog(data), migration: true, baseHash };
        const campaign = await validateCampaign(data);
        return { campaign: campaign.levels, migration: false, baseHash };
      })
      .then(({ campaign, migration, baseHash }) => {
        if (!active) return;
        sourceHash.current = baseHash;
        setLevels(campaign);
        setMigrationPending(migration);
        setSaved(!migration);
      })
      .catch(error => {
        console.error('Level editor campaign loading failed', error);
        if (active) setOperationError(error instanceof Error ? error.message : String(error));
      });
    return () => { active = false; };
  }, []);

  const campaignIssues = useMemo(() => levels ? getLevelCatalogIssues(levels) : [], [levels]);
  const campaignError = campaignIssues.length > 0;
  const missingToken = import.meta.env.PROD && editorToken.trim().length === 0;

  const level = levels?.[selectedIndex];
  const waveIndex = level ? Math.min(selectedWave, level.waves.length - 1) : -1;
  const gateIndex = level ? Math.min(selectedGate, level.gates.length - 1) : -1;
  const combatPoints = level ? calculateLevelCombatPoints(level) : null;
  const combatRange = level ? combatBudgetRange(level.id) : null;
  const updateLevel = (update: (current: Level) => Level): void => {
    setLevels(current => current?.map((item, index) => index === selectedIndex ? update(item) : item) ?? null);
    setSaved(false);
    setOperationError(null);
  };

  const updateWave = (index: number, update: (wave: Wave) => Wave): void => {
    updateLevel(current => ({
      ...current,
      waves: current.waves.map((wave, waveIndex) => waveIndex === index ? update(wave) : wave),
    }));
  };

  const updateTerrainProp = (kind: TerrainPropKind, checked: boolean): void => {
    updateLevel(current => ({
      ...current,
      terrain: {
        ...current.terrain,
        props: checked
          ? [...new Set([...current.terrain.props, kind])]
          : current.terrain.props.filter(prop => prop !== kind),
      },
    }));
  };

  function addLevel(): void {
    if (!levels || !level) return;
    const id = levels.length + 1;
    const copy = structuredClone(level);
    copy.id = id;
    copy.name = newLevelName(id);
    copy.biome = newBiomeName(id);
    setLevels([...levels, copy]);
    setSelectedIndex(levels.length);
    setSaved(false);
    setOperationError(null);
  }

  function removeLastLevel(): void {
    if (!levels || levels.length <= 1) return;
    const next = levels.slice(0, -1);
    setLevels(next);
    setSelectedIndex(Math.min(selectedIndex, next.length - 1));
    setSaved(false);
    setOperationError(null);
  }

  async function importCampaign(file: File | undefined): Promise<void> {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const legacy = Array.isArray(parsed);
      const campaign = legacy ? validateLevelCatalog(parsed) : (await validateCampaign(parsed)).levels;
      setLevels(campaign);
      setMigrationPending(legacy);
      setSelectedIndex(0);
      setSaved(false);
      setOperationError(null);
    } catch (error) {
      console.error('Level editor campaign import failed', error);
      setOperationError(error instanceof Error ? error.message : String(error));
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function saveCampaign(): Promise<void> {
    if (!levels || campaignError) return;
    try {
      if (!sourceHash.current) throw new Error('Cannot save without a loaded campaign revision.');
      const campaign = await createCampaign(levels, editorVersion);
      const output = serializeCampaign(campaign);
      const savedHash = await sha256Bytes(new TextEncoder().encode(output));
      const localSave = import.meta.env.DEV;
      const url = localSave
        ? '/__level-editor/save'
        : new URL(`${import.meta.env.BASE_URL}api/save-levels.php`, window.location.href).toString();
      const headers: Record<string, string> = {
        'content-type': 'application/json', 'X-Campaign-Base': sourceHash.current,
      };
      if (!localSave) headers.Authorization = `Bearer ${editorToken.trim()}`;
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: output,
      });
      const message = await response.text();
      if (response.status === 409) throw new Error(t('editorConflict'));
      if (!response.ok) throw new Error(message || `Save failed: HTTP ${response.status}.`);
      sourceHash.current = savedHash;
      setSaved(currentLevels.current === levels);
      setSavedOnce(true);
      setMigrationPending(false);
      setOperationError(null);
    } catch (error) {
      console.error('Level editor campaign save failed', error);
      setOperationError(error instanceof Error ? error.message : String(error));
    }
  }

  if (!levels || !level) {
    return <main className="level-editor-shell">
      <header className="level-editor-header">
        <div><p className="level-editor-kicker">ZYRION / EDITOR</p><h1>{t('editorTitle')}</h1></div>
        <LanguagePicker language={language} setLanguage={setLanguage} />
      </header>
      <p className={operationError ? 'level-editor-error' : 'level-editor-message'}>
        {operationError ? `${t('editorLoadFailed')} ${operationError}` : t('editorLoading')}
      </p>
    </main>;
  }

  if (migrationPending) {
    return <main className="level-editor-shell">
      <header className="level-editor-header">
        <div><h1>{t('editorTitle')}</h1></div>
        <LanguagePicker language={language} setLanguage={setLanguage} />
      </header>
      <p role="alert">{t('editorMigrationRequired')}</p>
      {import.meta.env.PROD && <label className="level-editor-token">
        <span>{t('editorTokenLabel')}</span>
        <input type="password" autoComplete="off" value={editorToken}
          onChange={event => setEditorToken(event.currentTarget.value)} />
      </label>}
      <button className="level-editor-button primary" disabled={campaignError || missingToken}
        onClick={() => { void saveCampaign(); }}>{t('editorSave')}</button>
      {operationError && <p className="level-editor-error">{operationError}</p>}
    </main>;
  }

  const validLevel = isValidLevel(level);
  const tLabel = (key: Parameters<typeof text>[1]) => t(key);

  return <main className="level-editor-shell">
    <header className="level-editor-header">
      <div>
        <p className="level-editor-kicker">ZYRION / EDITOR</p>
        <h1>{t('editorTitle')}</h1>
        <p>{t('editorDescription')}</p>
      </div>
      <div className="level-editor-header-actions">
        <LanguagePicker language={language} setLanguage={setLanguage} />
        <a className="level-editor-button secondary" href={import.meta.env.BASE_URL}>{t('editorGameLink')}</a>
      </div>
    </header>

    <section className={`level-editor-status ${campaignError ? 'invalid' : 'valid'}`} aria-live="polite">
      <strong>{campaignError ? t('editorCampaignInvalid') : t('editorCampaignValid')}</strong>
      {campaignError
        ? <ul className="level-editor-validation-issues" aria-label={t('editorValidationIssues')}>
          {campaignIssues.map(issue => <li key={`${issue.path}:${issue.code}`}>
            <code>{issue.path}</code>
            <span>{format(language, validationMessageKeys[issue.code], issue.params ?? {})}</span>
          </li>)}
        </ul>
        : <span>{saved ? t(savedOnce ? 'editorSaved' : 'editorLoaded') : t('editorUnsaved')}</span>}
      {missingToken && <span id="level-editor-token-required" className="level-editor-token-hint">
        {t('editorTokenRequired')}
      </span>}
      {operationError && <span className="level-editor-error">{operationError}</span>}
    </section>

    <div className="level-editor-toolbar">
      <label className="level-editor-select">
        <span>{t('editorSelect')}</span>
        <select value={selectedIndex} onChange={event => setSelectedIndex(Number(event.currentTarget.value))}>
          {levels.map((item, index) => <option key={item.id} value={index}>
            {format(language, 'editorLevel', { id: String(item.id).padStart(3, '0') })} · {item.name[language === 'hu-HU' ? 'hu' : language === 'en-US' ? 'en' : 'de']}
          </option>)}
        </select>
      </label>
      <button className="level-editor-button secondary" onClick={addLevel}>{t('editorAddLevel')}</button>
      <button className="level-editor-button secondary" disabled={levels.length <= 1}
        onClick={removeLastLevel}>{t('editorRemoveLast')}</button>
      <input ref={fileInput} className="level-editor-file-input" type="file" accept=".json,application/json"
        onChange={event => { void importCampaign(event.currentTarget.files?.[0]); }} />
      <button className="level-editor-button secondary" onClick={() => fileInput.current?.click()}>{t('editorImport')}</button>
      {import.meta.env.PROD && <label className="level-editor-token">
        <span>{t('editorTokenLabel')}</span>
        <input type="password" autoComplete="off" spellCheck={false} value={editorToken}
          aria-describedby={missingToken ? 'level-editor-token-required' : undefined}
          onChange={event => {
            setEditorToken(event.currentTarget.value);
            setOperationError(null);
          }} />
      </label>}
      <button className="level-editor-button primary"
        disabled={campaignError || missingToken}
        onClick={() => { void saveCampaign(); }}>
        {t('editorSave')}
      </button>
    </div>

    <div className="level-editor-layout">
      <div className="level-editor-form">
        <details className="level-editor-panel" open>
          <summary><h2>{t('editorBasic')}</h2></summary>
          <div className="level-editor-grid">
            <NumberField label={t('editorId')} value={level.id} min={1} onChange={() => {}} />
            <NumberField label={t('editorDuration')} value={level.duration} min={1}
              onChange={duration => updateLevel(current => ({ ...current, duration }))} />
            <NumberField label={t('editorBossHealth')} value={level.bossHealth} min={1}
              onChange={bossHealth => updateLevel(current => ({ ...current, bossHealth }))} />
            <label className="level-editor-field">
              <span>{t('editorAccent')}</span>
              <input type="color" value={colorValue(level.accent)}
                onChange={event => {
                  const accent = Number.parseInt(event.currentTarget.value.slice(1), 16);
                  updateLevel(current => ({ ...current, accent }));
                }} />
            </label>
            <label className="level-editor-field">
              <span>{t('editorBackground')}</span>
              <input type="color" value={level.backgroundColor}
                onChange={event => {
                  const backgroundColor = event.currentTarget.value;
                  updateLevel(current => ({ ...current, backgroundColor }));
                }} />
            </label>
            <label className="level-editor-field">
              <span>{t('editorFleet')}</span>
              <select value={level.fleet} onChange={event => {
                const fleet = event.currentTarget.value as Level['fleet'];
                updateLevel(current => ({
                  ...current, fleet,
                  waves: fleet === 'reactor' ? current.waves
                    : current.waves.map(wave => {
                      const next = { ...wave };
                      delete next.variant;
                      return next;
                    }),
                }));
              }}>
                {enemyFleetKinds.map(kind => <option key={kind} value={kind}>{kind}</option>)}
              </select>
            </label>
          </div>
          <div className="level-editor-grid">
            {(['hu', 'en', 'de'] as const).map(locale => <TextField key={`name-${locale}`}
              label={tLabel(locale === 'hu' ? 'editorNameHu' : locale === 'en' ? 'editorNameEn' : 'editorNameDe')}
              value={level.name[locale]}
              onChange={value => updateLevel(current => ({ ...current, name: { ...current.name, [locale]: value } }))} />)}
            {(['hu', 'en', 'de'] as const).map(locale => <TextField key={`biome-${locale}`}
              label={tLabel(locale === 'hu' ? 'editorBiomeHu' : locale === 'en' ? 'editorBiomeEn' : 'editorBiomeDe')}
              value={level.biome[locale]}
              onChange={value => updateLevel(current => ({ ...current, biome: { ...current.biome, [locale]: value } }))} />)}
          </div>
        </details>

        <details className="level-editor-panel" open>
          <summary><h2>{t('editorTerrain')}</h2></summary>
          <div className="level-editor-grid">
            <label className="level-editor-field">
              <span>{t('editorFloor')}</span>
              <select value={level.terrain.floor} onChange={event => {
                const floor = event.currentTarget.value as Level['terrain']['floor'];
                const availableProps = propsForFloor(floor);
                updateLevel(current => ({
                  ...current,
                  terrain: {
                    ...current.terrain,
                    floor,
                    props: current.terrain.decorations === 'clouds' ? []
                      : current.terrain.props.filter(kind => availableProps.includes(kind)).length
                        ? current.terrain.props.filter(kind => availableProps.includes(kind))
                        : [floor === 'antarctic' ? 'ice_rock' : 'crate_small'],
                  },
                }));
              }}>
                {terrainFloorKinds.map(kind => <option key={kind} value={kind}>{kind}</option>)}
              </select>
            </label>
            <label className="level-editor-field">
              <span>{t('editorDecorationMode')}</span>
              <select value={level.terrain.decorations} onChange={event => {
                const decorations = event.currentTarget.value as Level['terrain']['decorations'];
                updateLevel(current => ({
                  ...current,
                  terrain: {
                    ...current.terrain,
                    decorations,
                    props: decorations === 'clouds' ? [] : current.terrain.props.length ? current.terrain.props : ['crate_small'],
                    structures: decorations === 'clouds' ? [] : current.terrain.structures.length === 6
                      ? current.terrain.structures : ['arrows', 'panel', 'ventSquare', 'arrows', 'panel', 'ventSquare'],
                  },
                }));
              }}>
                <option value="props">{t('editorPropsMode')}</option>
                <option value="clouds">{t('editorClouds')}</option>
              </select>
            </label>
          </div>
          {level.terrain.decorations === 'props' && <>
            <h3>{t('editorProps')}</h3>
            <div className="level-editor-checks">
              {propsForFloor(level.terrain.floor).map(kind => <label key={kind}>
                <input type="checkbox" checked={level.terrain.props.includes(kind)}
                  onChange={event => updateTerrainProp(kind, event.currentTarget.checked)} />
                <span>{kind}</span>
              </label>)}
            </div>
            <h3>{t('editorStructures')}</h3>
            <div className="level-editor-structures">
              {level.terrain.structures.map((structure, index) => <label key={index}>
                <span>{index + 1}</span>
                <select value={structure} onChange={event => {
                  const nextStructure = event.currentTarget.value as TerrainStructureKind;
                  updateLevel(current => ({
                    ...current,
                    terrain: {
                      ...current.terrain,
                      structures: current.terrain.structures.map((item, slot) => slot === index
                        ? nextStructure : item),
                    },
                  }));
                }}>
                  {terrainStructureKinds.map(kind => <option key={kind} value={kind}>{kind}</option>)}
                </select>
              </label>)}
            </div>
          </>}
        </details>

      </div>

      <aside className="level-editor-inspector">
        <details className="level-editor-panel" open ref={wavePanel}>
          <summary><h2>{t('editorWaves')}</h2></summary>
          <div className="level-editor-panel-heading">
            <button className="level-editor-button small" onClick={() => {
              setSelectedWave(level.waves.length);
              setSelectedEvent('wave');
              updateLevel(current => ({
                ...current,
                waves: [...current.waves, {
                  id: `w-${crypto.randomUUID()}`,
                  at: current.waves.at(-1)?.at ?? Math.min(1, current.duration / 2),
                  count: 1, kind: 'scout',
                }],
              }));
            }}>{t('editorAddWave')}</button>
          </div>
          {level.waves.length > 0 && <label className="level-editor-field level-editor-event-select">
            <span>{t('editorWaves')}</span>
            <select value={waveIndex} onChange={event => {
              setSelectedWave(Number(event.currentTarget.value));
              setSelectedEvent('wave');
            }}>
              {level.waves.map((wave, index) => <option key={wave.id} value={index}>
                {wave.at}s · {wave.count}× {wave.kind} · {wave.id}
              </option>)}
            </select>
          </label>}
          {level.waves.map((wave, index) => index !== waveIndex ? null : <div className="level-editor-row" key={wave.id}>
            <code title="ID">{wave.id}</code>
            <NumberField label={t('editorTime')} value={wave.at} min={0} step={1}
              onChange={at => updateWave(index, current => ({ ...current, at }))} />
            <NumberField label={t('editorCount')} value={wave.count} min={1} max={40}
              onChange={count => updateWave(index, current => ({ ...current, count }))} />
            <label className="level-editor-field">
              <span>{t('editorKind')}</span>
              <select value={wave.kind} onChange={event => {
                const kind = event.currentTarget.value as Wave['kind'];
                updateWave(index, current => {
                  const next = { ...current, kind };
                  delete next.variant;
                  return next;
                });
              }}>
                {(['scout', 'fighter', 'heavy', 'bomber', 'raider', 'backstabber', 'hook', 'turret'] as const).map(kind =>
                  <option key={kind} value={kind}>{kind === 'raider' ? t('editorRaider')
                    : kind === 'backstabber' ? t('editorBackstabber')
                      : kind === 'hook' ? t('editorHook') : kind}</option>)}
              </select>
            </label>
            <label className="level-editor-field">
              <span>{t('editorSpawnZone')}</span>
              <select value={wave.zone ?? ''} onChange={event => {
                const zone = spawnZones.find(item => item === event.currentTarget.value);
                updateWave(index, current => {
                  const next = { ...current };
                  if (zone) next.zone = zone;
                  else delete next.zone;
                  return next;
                });
              }}>
                <option value="">{t('editorSpawnDefault')}</option>
                <option value="left">{t('editorSpawnLeft')}</option>
                <option value="center">{t('editorSpawnCenter')}</option>
                <option value="right">{t('editorSpawnRight')}</option>
                <option value="full">{t('editorSpawnFull')}</option>
              </select>
            </label>
            <button className="level-editor-remove" aria-label={t('editorRemove')}
              onClick={() => {
                setSelectedWave(Math.max(0, index - 1));
                updateLevel(current => ({ ...current, waves: current.waves.filter((_, i) => i !== index) }));
              }}>×</button>
          </div>)}
        </details>

        <details className="level-editor-panel" open ref={gatePanel}>
          <summary><h2>{t('editorGates')}</h2></summary>
          <div className="level-editor-panel-heading">
            <button className="level-editor-button small" onClick={() => {
              setSelectedGate(level.gates.length);
              setSelectedEvent('gate');
              updateLevel(current => ({
                ...current,
                gates: [...current.gates, {
                  id: `g-${crypto.randomUUID()}`,
                  at: current.gates.at(-1)?.at ?? Math.min(1, current.duration / 2),
                  left: 32, right: 688, mode: 'periodic',
                }],
              }));
            }}>{t('editorAddGate')}</button>
          </div>
          {level.gates.length > 0 && <label className="level-editor-field level-editor-event-select">
            <span>{t('editorGates')}</span>
            <select value={gateIndex} onChange={event => {
              setSelectedGate(Number(event.currentTarget.value));
              setSelectedEvent('gate');
            }}>
              {level.gates.map((gate, index) => <option key={gate.id} value={index}>
                {gate.at}s · {gate.mode} · {gate.id}
              </option>)}
            </select>
          </label>}
          {level.gates.map((gate, index) => index !== gateIndex ? null : <div className="level-editor-row" key={gate.id}>
            <code title="ID">{gate.id}</code>
            <NumberField label={t('editorTime')} value={gate.at} min={0}
              onChange={at => updateLevel(current => ({
                ...current, gates: current.gates.map((item, i) => i === index ? { ...item, at } : item),
              }))} />
            <NumberField label={t('editorLeft')} value={gate.left} min={32} max={688}
              onChange={left => updateLevel(current => ({
                ...current, gates: current.gates.map((item, i) => i === index ? { ...item, left } : item),
              }))} />
            <NumberField label={t('editorRight')} value={gate.right} min={32} max={688}
              onChange={right => updateLevel(current => ({
                ...current, gates: current.gates.map((item, i) => i === index ? { ...item, right } : item),
              }))} />
            <label className="level-editor-field">
              <span>{t('editorMode')}</span>
              <select value={gate.mode} onChange={event => {
                const mode = event.currentTarget.value as typeof gate.mode;
                updateLevel(current => ({
                  ...current,
                  gates: current.gates.map((item, i) => i === index ? { ...item, mode } : item),
                }));
              }}>
                <option value="periodic">periodic</option>
                <option value="constant">constant</option>
              </select>
            </label>
            <button className="level-editor-remove" aria-label={t('editorRemove')}
              onClick={() => {
                setSelectedGate(Math.max(0, index - 1));
                updateLevel(current => ({ ...current, gates: current.gates.filter((_, i) => i !== index) }));
              }}>×</button>
          </div>)}
        </details>
      </aside>

      <aside className="level-editor-preview-column">
        <details className="level-editor-panel" open>
          <summary><h2>{t('editorPreview')}</h2></summary>
          <p className="level-editor-hint">{t('editorPreviewHint')}</p>
          <div className={`level-editor-budget ${combatPoints === null || combatRange === null
            ? 'unavailable'
            : combatPoints < combatRange.minimum ? 'under' : combatPoints > combatRange.maximum ? 'over' : 'valid'}`}>
            <div className="level-editor-budget-heading">
              <h3>{t('editorCombatBudget')}</h3>
              {combatPoints !== null && combatRange !== null && <strong>
                {format(language, 'editorBudgetRemaining', {
                  points: String(Math.max(0, combatRange.maximum - combatPoints)),
                })}
              </strong>}
            </div>
            {combatPoints === null || combatRange === null
              ? <p>{t('editorBudgetUnavailable')}</p>
              : <>
                <progress aria-label={t('editorCombatBudget')}
                  aria-valuetext={format(language, 'editorBudgetProgress', {
                    spent: String(combatPoints), maximum: String(combatRange.maximum),
                  })}
                  value={Math.max(0, Math.min(combatPoints, combatRange.maximum))}
                  max={combatRange.maximum} />
                <div className="level-editor-budget-details">
                  <span>{format(language, 'editorBudgetSpent', { points: String(combatPoints) })}</span>
                  <span>{format(language, 'editorBudgetRange', {
                    minimum: String(combatRange.minimum), maximum: String(combatRange.maximum),
                  })}</span>
                </div>
              </>}
          </div>
          <div className="level-editor-preview" style={{
            backgroundColor: level.backgroundColor,
            backgroundImage: `linear-gradient(#07111bc9, #07111b99), url("${floorImages[level.terrain.floor]}")`,
          }}>
            <div className="level-editor-preview-zones" aria-hidden="true">
              <span>{t('editorSpawnLeft')}</span><span>{t('editorSpawnCenter')}</span>
              <span>{t('editorSpawnRight')}</span><span>{t('editorSpawnFull')}</span>
            </div>
            <div className="level-editor-preview-header" style={{ color: colorValue(level.accent) }}>
              {format(language, 'editorLevel', { id: String(level.id).padStart(3, '0') })}
            </div>
            <div className="level-editor-preview-footer">{level.fleet} · {level.terrain.floor}</div>
            {level.gates.map((gate, index) => <button key={`preview-gate-${gate.id}`} type="button"
              className={`level-editor-preview-gate ${gate.mode}${selectedEvent === 'gate' && gateIndex === index ? ' selected' : ''}`}
              aria-label={`${t('editorGates')} · ${gate.id} · ${gate.at}s`}
              aria-pressed={selectedEvent === 'gate' && gateIndex === index}
              onClick={() => {
                setSelectedGate(index); setSelectedEvent('gate');
                if (gatePanel.current) gatePanel.current.open = true;
              }}
              style={{
                top: previewPosition(gate.at, level.duration),
                left: `${gate.left / 720 * 100}%`,
                width: `${(gate.right - gate.left) / 720 * 100}%`,
              }} />)}
            {level.waves.map((wave, index) => <button key={`preview-wave-${wave.id}`} type="button"
              className={`level-editor-preview-wave ${wave.kind}${selectedEvent === 'wave' && waveIndex === index ? ' selected' : ''}`}
              aria-label={`${t('editorWaves')} · ${wave.id} · ${wave.at}s · ${wave.count}× ${wave.kind}`}
              aria-pressed={selectedEvent === 'wave' && waveIndex === index}
              onClick={() => {
                setSelectedWave(index); setSelectedEvent('wave');
                if (wavePanel.current) wavePanel.current.open = true;
              }}
              style={{
                top: previewPosition(wave.at, level.duration),
                left: wave.zone === 'center' ? '26%' : wave.zone === 'right' ? '51%' : wave.zone === 'full' ? '76%' : '1%',
              }}>
              <span>{wave.count}× {wave.kind}</span><small>{wave.at}s</small>
            </button>)}
            <div className="level-editor-preview-player">
              <span className="level-editor-preview-player-ship" aria-hidden="true" />
              <span>{t('editorPlayerStart')}</span>
            </div>
          </div>
          <div className={`level-editor-level-status ${validLevel ? 'valid' : 'invalid'}`}>
            {validLevel ? t('editorLevelValid') : t('editorLevelInvalid')}
          </div>
        </details>
      </aside>
    </div>
  </main>;
}

function LanguagePicker({ language, setLanguage }: {
  language: Language;
  setLanguage: (language: Language) => void;
}) {
  return <div className="level-editor-languages" role="group" aria-label={text(language, 'languageLabel')}>
    {languages.map(value => <button key={value} aria-pressed={language === value}
      onClick={() => setLanguage(value)}>{languageLabels[value]}</button>)}
  </div>;
}
