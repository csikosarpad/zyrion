import { useEffect, useRef, useState, type FormEvent } from 'react';
import { isLanguage, text, type Language, type TextKey } from '@/i18n';
import { isAudioSettings, type AudioSettings } from '@/game/audio/AudioSettings';
import { accountRequest as request, AccountRequestError as RequestError, csrfCookie } from '@/account';
import { useGameStore } from '@/store';

type Settings = { language: Language; audio: AudioSettings };
type SettingsSnapshot = { revision: string | null; settings: Settings | null };
type AccountError = 'invalid_username' | 'invalid_email' | 'invalid_password' | 'invalid_login'
  | 'duplicate' | 'rate_limited' | 'conflict' | 'unauthorized' | 'unavailable';

function accountName(value: unknown): string {
  if (typeof value !== 'object' || value === null || !('status' in value) || value.status !== 'ok'
    || !('username' in value) || typeof value.username !== 'string') {
    throw new Error('Invalid account response.');
  }
  return value.username;
}

function snapshot(value: unknown): SettingsSnapshot {
  if (typeof value !== 'object' || value === null || !('status' in value) || value.status !== 'ok'
    || !('revision' in value) || !('settings' in value)
    || !(value.revision === null || (typeof value.revision === 'string' && /^[a-f0-9]{64}$/.test(value.revision)))) {
    throw new Error('Invalid account settings response.');
  }
  if (value.settings === null && value.revision === null) return { revision: null, settings: null };
  if (value.revision === null || typeof value.settings !== 'object' || value.settings === null
    || !('language' in value.settings) || !isLanguage(value.settings.language)
    || !('audio' in value.settings) || !isAudioSettings(value.settings.audio)) {
    throw new Error('Invalid account settings response.');
  }
  return { revision: value.revision, settings: { language: value.settings.language, audio: value.settings.audio } };
}

const errorKeys: Record<AccountError, TextKey> = {
  invalid_username: 'accountInvalidUsername', invalid_email: 'accountInvalidEmail',
  invalid_password: 'accountInvalidPassword', invalid_login: 'accountInvalidLogin',
  duplicate: 'accountDuplicate', rate_limited: 'accountRateLimited', conflict: 'accountConflict',
  unauthorized: 'accountExpired', unavailable: 'accountUnavailable',
};

export function LocalAccount({ language, audio, onApply, disabled }: {
  language: Language; audio: AudioSettings; onApply: (settings: Settings) => void; disabled: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AccountError | null>(null);
  const [settings, setSettings] = useState<SettingsSnapshot | null>(null);
  const [message, setMessage] = useState<TextKey | null>(null);
  const activeAccount = useGameStore(state => state.accountName);
  const progressError = useGameStore(state => state.accountError);
  const t = (key: TextKey) => text(language, key);

  function report(cause: unknown): void {
    if (!(cause instanceof RequestError)) console.error('Local account request failed', cause);
    if (cause instanceof RequestError && cause.code === 'unauthorized') {
      setUsername(null);
      setSettings(null);
    }
    const code = cause instanceof RequestError ? cause.code : 'unavailable';
    setError(code in errorKeys ? code as AccountError : 'unavailable');
  }

  async function restore(expectedName: string, fallback: Settings): Promise<void> {
    const name = accountName(await request('session'));
    if (name !== expectedName) throw new RequestError('unauthorized');
    setUsername(name);
    const current = snapshot(await request('settings_read', { expectedUsername: name }));
    setSettings(current);
    onApply(current.settings ?? fallback);
    await useGameStore.getState().openAccount(name);
  }

  useEffect(() => {
    if (!csrfCookie()) return;
    let active = true;
    setBusy(true);
    void (async () => {
      try {
        const name = accountName(await request('session'));
        const current = snapshot(await request('settings_read', { expectedUsername: name }));
        if (active) {
          setUsername(name);
          setSettings(current);
          if (current.settings && localStorage.getItem('zyrion.account.active') === name) {
            onApply(current.settings);
          }
        }
      } catch (cause) {
        if (active) report(cause);
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true); setError(null); setMessage(null);
    try {
      const payload = {
        username: String(values.get('username') ?? ''),
        password: String(values.get('password') ?? ''),
        ...(mode === 'register' ? { email: String(values.get('email') ?? '') } : {}),
      };
      const name = accountName(await request(mode, payload));
      form.reset();
      await restore(name, { language, audio });
    } catch (cause) { report(cause); }
    finally { setBusy(false); }
  }

  async function perform(action: 'logout' | 'load' | 'save'): Promise<void> {
    setBusy(true); setError(null); setMessage(null);
    try {
      if (!username) throw new Error('Account session is unavailable.');
      if (action === 'logout') {
        if (!useGameStore.getState().leaveAccount()) throw new Error('Could not restore guest progress.');
        await request('logout', { expectedUsername: username }); setUsername(null); setSettings(null);
      } else if (action === 'load') {
        const current = snapshot(await request('settings_read', { expectedUsername: username }));
        setSettings(current);
        if (current.settings) { onApply(current.settings); setMessage('accountSettingsLoaded'); }
        else setMessage('accountSettingsEmpty');
      } else {
        if (!settings) throw new Error('Account settings revision is unavailable.');
        const result = await request('settings_write', {
          expectedUsername: username, revision: settings.revision, settings: { language, audio },
        });
        if (typeof result !== 'object' || result === null || !('revision' in result)
          || typeof result.revision !== 'string' || !/^[a-f0-9]{64}$/.test(result.revision)) {
          throw new Error('Invalid account settings write response.');
        }
        setSettings({ revision: result.revision, settings: { language, audio } });
        setMessage('accountSettingsSaved');
      }
    } catch (cause) { report(cause); }
    finally { setBusy(false); }
  }

  return <>
    <button type="button" className="account-open" disabled={disabled || busy}
      onClick={() => { setError(null); setMessage(null); dialog.current?.showModal(); }}>
      {username ?? t('accountLogin')}
    </button>
    <dialog ref={dialog} className="account-dialog" aria-labelledby="account-title"
      onKeyDown={event => event.stopPropagation()}>
      <header>
        <h2 id="account-title">{t(username ? 'accountTitle' : mode === 'login' ? 'accountLoginTitle' : 'accountRegisterTitle')}</h2>
        <button type="button" aria-label={t('close')} onClick={() => dialog.current?.close()}>×</button>
      </header>
      <p className="account-notice">{t('accountLocalNotice')}</p>
      {username ? <>
        <p>{t('accountSignedIn')} <strong>{username}</strong></p>
        <div className="account-actions">
          <button type="button" disabled={busy || activeAccount === username}
            onClick={() => {
              if (!username) return;
              setBusy(true);
              void useGameStore.getState().openAccount(username).finally(() => setBusy(false));
            }}>{t('accountPlay')}</button>
          {activeAccount && <button type="button" disabled={busy}
            onClick={() => useGameStore.getState().leaveAccount()}>{t('accountGuest')}</button>}
          <button type="button" disabled={busy} onClick={() => void perform('load')}>{t('accountLoadSettings')}</button>
          <button type="button" disabled={busy || !settings} onClick={() => void perform('save')}>{t('accountSaveSettings')}</button>
          <button type="button" disabled={busy} onClick={() => void perform('logout')}>{t('accountLogout')}</button>
        </div>
      </> : <form onSubmit={event => void submit(event)}>
        <label>{t('accountUsername')}<input name="username" required minLength={3} maxLength={32}
          autoComplete="username" pattern={'[A-Za-z0-9_\\-]+'} /></label>
        {mode === 'register' && <label>{t('accountEmail')}<input name="email" type="email" required
          maxLength={254} autoComplete="email" /></label>}
        <label>{t('accountPassword')}<input name="password" type="password" required
          minLength={mode === 'register' ? 12 : undefined}
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'} /></label>
        <button className="primary" type="submit" disabled={busy}>{t(mode === 'login' ? 'accountLogin' : 'accountRegister')}</button>
        <button className="account-switch" type="button" disabled={busy}
          onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}>
          {t(mode === 'login' ? 'accountRegister' : 'accountLogin')}
        </button>
      </form>}
      {error && <p className="account-error" role="alert">{t(errorKeys[error])}</p>}
      {progressError && <p className="account-error" role="alert">{t(progressError)}</p>}
      {message && <p role="status">{t(message)}</p>}
    </dialog>
  </>;
}
