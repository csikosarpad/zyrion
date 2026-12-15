import { createRoot } from 'react-dom/client';
import { LegacyCampaignError, loadLevelCatalog } from '@/game/levels';
import { normalizeLanguage, text, type Language } from '@/i18n';
import { acquireSaveSession } from '@/game/SaveSession';
import './style.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root.');
const appRoot = createRoot(root);

class SaveSessionError extends Error {
  constructor(readonly key: 'saveInUse' | 'saveLockUnsupported') { super(key); }
}

async function start(): Promise<void> {
  if (new URLSearchParams(window.location.search).get('editor') === 'levels') {
    const { LevelEditor } = await import('@/editor/LevelEditor');
    appRoot.render(<LevelEditor />);
    return;
  }

  let loadingLevels = true;
  const lifetime = new AbortController();
  try {
    if (!navigator.locks) throw new SaveSessionError('saveLockUnsupported');
    window.addEventListener('pagehide', () => lifetime.abort(), { once: true });
    window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
    if (!await acquireSaveSession(navigator.locks, lifetime.signal)) throw new SaveSessionError('saveInUse');
    await loadLevelCatalog(`${import.meta.env.BASE_URL}levels.json`);
    loadingLevels = false;
    const { App } = await import('@/App');
    appRoot.render(<App />);
  } catch (error) {
    lifetime.abort();
    console.error('Zyrion startup failed', error);
    let language: Language = 'hu-HU';
    try {
      const saved = localStorage.getItem('zyrion.language');
      language = normalizeLanguage(saved) ?? (saved === 'en' ? 'en-US' : saved === 'de' ? 'de-DE' : 'hu-HU');
    } catch (storageError) {
      console.error('Zyrion language loading failed', storageError);
    }
    appRoot.render(<main className="startup-error" role="alert">
      <h1>{text(language, 'systemError')}</h1>
      <p>{text(language, error instanceof SaveSessionError ? error.key : error instanceof LegacyCampaignError ? 'levelMigrationRequired'
        : loadingLevels ? 'levelLoadError' : 'appLoadError')}</p>
      {loadingLevels && !(error instanceof LegacyCampaignError) && !(error instanceof SaveSessionError) && error instanceof Error && <pre>{error.message}</pre>}
      {error instanceof LegacyCampaignError && <p>
        <a href={`${import.meta.env.BASE_URL}?editor=levels`}>{text(language, 'levelMigrationEditor')}</a>
      </p>}
      <button className="primary" onClick={() => window.location.reload()}>{text(language, 'retry')}</button>
    </main>);
  }
}

void start();
