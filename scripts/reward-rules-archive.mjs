import { createHash } from 'node:crypto';

export async function archiveRewardRules(publicUrl, token, rules) {
  let base;
  try {
    base = new URL(publicUrl);
  } catch {
    throw new Error('Érvényes DEPLOY_PUBLIC_URL szükséges.');
  }
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash
    || !base.pathname.endsWith('/')) {
    throw new Error('A DEPLOY_PUBLIC_URL HTTPS-cím legyen, végén / jellel, felhasználó és paraméterek nélkül.');
  }
  if (!token || token.length < 32) throw new Error('Legalább 32 karakteres DEPLOY_EDITOR_TOKEN szükséges.');
  const hash = `sha256:${createHash('sha256').update(rules).digest('hex')}`;
  let response;
  try {
    response = await fetch(new URL('api/archive-reward-rules.php', base), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: rules,
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new Error('A jutalomszabályok HTTPS-archiválása sikertelen.');
  }
  if (!response.ok || response.headers.get('X-Reward-Rules-Hash') !== hash) {
    throw new Error(`A szerver nem igazolta a jutalomszabályok archiválását (HTTP ${response.status}).`);
  }
  return hash;
}
