import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = fileURLToPath(new URL('..', import.meta.url));
const assets = join(root, 'dist', 'assets');
const unchanged = readdirSync(assets).find(name => /-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/.test(name));
assert.ok(unchanged, 'Run pnpm run build before deployment tests.');
const size = statSync(join(assets, unchanged)).size;
const scriptUrl = new URL('./deploy-ftp.mjs', import.meta.url).href;

function run(args = [], overrides = {}) {
  const mock = `
    const emit = (action, path) => console.log('FTP_TEST ' + JSON.stringify({ action, path }));
    export class Client {
      constructor() { this.created = new Set(); this.cwd = '/'; }
      async access() { emit('access'); }
      async list(path) {
        emit('list', path);
        if (process.env.TEST_LIST_ERROR === 'true' && path.endsWith('/zyrion'))
          throw new Error('Listing denied');
        if (process.env.TEST_CREATED_LIST_ERROR === 'true' && this.created.has(path))
          throw new Error('Created directory listing denied');
        if (path === '/') return [{ name: 'public_html',
          isDirectory: process.env.TEST_SYMLINK_PARENT !== 'true',
          isSymbolicLink: process.env.TEST_SYMLINK_PARENT === 'true' }];
        if (path === '/public_html') return process.env.TEST_NEW_TARGET === 'true' || process.env.TEST_HIDDEN_TARGET === 'true'
          ? [] : [{ name: 'zyrion', isDirectory: true }];
        if (path === '/public_html/zyrion' && process.env.TEST_NEW_TARGET === 'true')
          return this.created.has(path + '/assets') ? [{ name: 'assets', isDirectory: true }] : [];
        if (path === '/public_html/zyrion')
          return [{ name: 'assets', isDirectory: true },
            ...(process.env.TEST_MISSING_API === 'true' ? [] : [{ name: 'api', isDirectory: true }]),
            { name: 'index.html', isFile: true, size: 1 },
            ...(process.env.TEST_MISSING_LEVELS === 'true' ? [] : [{ name: 'levels.json', isFile: true, size: 20 }])];
        if (path === '/public_html/zyrion/api') {
          if (process.env.TEST_API_LIST_ERROR === 'true') throw new Error('API listing denied');
          return [{ name: 'config.php', isFile: true, size: 40 }, { name: '.htaccess', isFile: true, size: 20 },
            ...(process.env.TEST_MISSING_API_ENDPOINT === 'true' ? [] : [{ name: 'save-levels.php', isFile: true, size: 50 }])];
        }
        if (path === '/public_html/zyrion/assets' && process.env.TEST_NEW_TARGET === 'true') return [];
        if (path === '/public_html/zyrion/assets')
          return [{ name: ${JSON.stringify(unchanged)}, isFile: true, size: ${size} },
            { name: 'old-build.js', isFile: true, size: 1 }];
        throw new Error('Unexpected remote path: ' + path);
      }
      async pwd() { emit('pwd', this.cwd); return this.cwd; }
      async cd(path) {
        emit('cd', path);
        const missing = (process.env.TEST_NEW_TARGET === 'true'
          && (path === '/public_html/zyrion' || path === '/public_html/zyrion/assets')
          && !this.created.has(path))
          || (process.env.TEST_MISSING_API === 'true' && path === '/public_html/zyrion/api');
        if (missing || (process.env.TEST_CWD_ERROR === 'true' && path === '/public_html/zyrion')
          || (process.env.TEST_PARENT_CWD_ERROR === 'true' && path === '/public_html')) {
          const error = new Error('Directory unavailable');
          error.code = 550;
          throw error;
        }
        if (process.env.TEST_RESTORE_ERROR === 'true' && path === '/')
          throw new Error('Restore failed');
        this.cwd = path;
      }
      async send(command) {
        const path = command.slice(4);
        emit('mkdir', path);
        if (process.env.TEST_MKDIR_ERROR === 'true' || process.env.TEST_HIDDEN_TARGET === 'true')
          throw new Error('Cannot create existing or inaccessible directory');
        this.created.add(path);
        return { code: process.env.TEST_MKD_WRONG_RESPONSE === 'true' ? 250 : 257 };
      }
      async downloadTo(local, path) {
        emit('download', path);
        if (process.env.TEST_BACKUP_ERROR === 'true') throw new Error('Backup download denied');
        const { writeFile } = await import('node:fs/promises');
        await writeFile(local, 'previous remote campaign');
      }
      async uploadFrom(local, path) { emit('upload', path); }
      async remove(path) { emit('remove', path); }
      close() { emit('close'); }
    }
  `;
  const loader = `
    import { registerHooks } from 'node:module';
    if (process.env.TEST_STALE_RULES === 'true') {
      const fs = await import('node:fs');
      const original = fs.default.readFileSync;
      fs.default.readFileSync = (path, ...args) =>
        path === ${JSON.stringify(join(root, 'dist', 'reward-rules.json'))}
          ? Buffer.from('stale') : original(path, ...args);
      (await import('node:module')).syncBuiltinESMExports();
    }
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).endsWith('/api/archive-reward-rules.php')) {
        const hash = 'sha256:' + (await import('node:crypto')).createHash('sha256').update(options.body).digest('hex');
        console.log('FTP_TEST ' + JSON.stringify({ action: 'rules-post', path: String(url),
          authenticated: options.headers.Authorization === 'Bearer ' + process.env.DEPLOY_EDITOR_TOKEN,
          redirect: options.redirect }));
        return { ok: process.env.TEST_RULES_REJECT !== 'true', status: 503,
          headers: { get: () => process.env.TEST_RULES_BAD_HASH === 'true' ? null : hash } };
      }
      if (options.headers?.Authorization && options.method !== 'POST') {
        console.log('FTP_TEST ' + JSON.stringify({ action: 'campaign-check', path: String(url),
          authenticated: options.headers.Authorization === 'Bearer ' + process.env.DEPLOY_EDITOR_TOKEN }));
        if (process.env.TEST_HTTP_ERROR === 'true') throw new Error('Network failed');
        return { ok: process.env.TEST_HTTP_REJECT !== 'true', status: 503,
          headers: { get: () => process.env.TEST_MISSING_ARCHIVE === 'true' ? null : 'required' } };
      }
      if (options.method === 'POST') {
        console.log('FTP_TEST ' + JSON.stringify({
          action: 'campaign-post', path: String(url),
          base: options.headers['X-Campaign-Base'],
          authenticated: options.headers.Authorization === 'Bearer ' + process.env.DEPLOY_EDITOR_TOKEN,
          redirect: options.redirect,
          requireArchive: options.headers['X-Require-Campaign-Archive'],
          archiveOnly: options.headers['X-Campaign-Archive-Only'] === '1',
        }));
        if (process.env.TEST_POST_ERROR === 'true') throw new Error('Network failed');
        return { ok: process.env.TEST_POST_REJECT !== 'true', status: 503 };
      }
      const { readFile } = await import('node:fs/promises');
      return { ok: true, status: 200, text: () => readFile(${JSON.stringify(join(root, 'dist', 'index.html'))}, 'utf8') };
    };
    registerHooks({ resolve(specifier, context, next) {
      return specifier === 'basic-ftp'
        ? { url: ${JSON.stringify(`data:text/javascript,${encodeURIComponent(mock)}`)}, shortCircuit: true }
        : next(specifier, context);
    } });
    process.argv = ['node', ${JSON.stringify(scriptUrl)}, ...${JSON.stringify(args)}];
    await import(${JSON.stringify(scriptUrl)});
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', loader], {
    cwd: root, encoding: 'utf8', timeout: 15_000,
    env: {
      ...process.env,
      FTP_HOST: 'localhost', FTP_USER: 'test', FTP_PASSWORD: 'test',
      FTP_REMOTE_DIR: '/public_html/zyrion', FTP_SECURE: 'true', FTP_PORT: '21',
      DEPLOY_PUBLIC_URL: 'https://example.invalid/zyrion/',
      DEPLOY_EDITOR_TOKEN: 'test-editor-token-that-is-at-least-32-characters',
      TEST_HTTP_ERROR: 'false', TEST_HTTP_REJECT: 'false', TEST_MISSING_ARCHIVE: 'false',
      TEST_POST_ERROR: 'false', TEST_POST_REJECT: 'false',
      TEST_RULES_REJECT: 'false', TEST_RULES_BAD_HASH: 'false',
      TEST_STALE_RULES: 'false',
      TEST_LIST_ERROR: 'false', TEST_NEW_TARGET: 'false', TEST_BACKUP_ERROR: 'false',
      TEST_MISSING_API: 'false', TEST_MISSING_API_ENDPOINT: 'false', TEST_API_LIST_ERROR: 'false',
      TEST_MISSING_LEVELS: 'false', TEST_SYMLINK_PARENT: 'false', TEST_HIDDEN_TARGET: 'false',
      TEST_CWD_ERROR: 'false', TEST_MKDIR_ERROR: 'false', TEST_RESTORE_ERROR: 'false',
      TEST_CREATED_LIST_ERROR: 'false', TEST_PARENT_CWD_ERROR: 'false', TEST_MKD_WRONG_RESPONSE: 'false',
      ...overrides,
    },
  });
  assert.ifError(result.error);
  const operations = result.stdout.split('\n').filter(line => line.startsWith('FTP_TEST '))
    .map(line => JSON.parse(line.slice('FTP_TEST '.length)));
  return { ...result, operations };
}

test('dry-run plans uploads and pruning without changing the remote server', () => {
  const result = run(['--dry-run', '--prune-assets']);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes('[próba] ↑ index.html'));
  assert.ok(result.stdout.includes('[próba] ✖ assets/old-build.js'));
  assert.match(result.stdout, /levels\.json megtartva/);
  assert.ok(!result.operations.some(op => ['mkdir', 'upload', 'remove'].includes(op.action)));
  assert.equal(result.operations.at(-1).action, 'close');
  const update = run(['--dry-run', '--update-levels']);
  assert.equal(update.status, 0, update.stderr);
  assert.ok(update.stdout.includes('[próba] HTTPS kampányfrissítés'));
  assert.ok(!update.operations.some(op => ['mkdir', 'upload', 'remove'].includes(op.action)));
  assert.ok(!update.operations.some(op => op.action === 'download'));
});

test('default frontend deployment preserves the campaign, backend and old assets', () => {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const uploads = result.operations.filter(op => op.action === 'upload');
  assert.ok(uploads.some(op => op.path === '/public_html/zyrion/index.html'));
  for (const name of ['levels.json', 'config.php', '.htaccess']) {
    assert.ok(!uploads.some(op => op.path === `/public_html/zyrion/${name}`));
  }
  for (const name of ['api', 'lib']) {
    assert.ok(!uploads.some(op => op.path.startsWith(`/public_html/zyrion/${name}/`)));
  }
  assert.ok(!result.operations.some(op => ['remove', 'rules-post', 'campaign-post'].includes(op.action)));
});

test('uploads assets before HTML, skips unchanged hashes and prunes only stale assets', () => {
  const result = run(['--prune-assets']);
  assert.equal(result.status, 0, result.stderr);
  const uploads = result.operations.filter(op => op.action === 'upload');
  assert.ok(uploads.length > 1);
  assert.equal(uploads.at(-1).path, '/public_html/zyrion/index.html');
  assert.ok(uploads.every(op => op.path.startsWith('/public_html/zyrion/')));
  assert.ok(!uploads.some(op => op.path.endsWith('/' + unchanged)));
  assert.ok(!uploads.some(op => op.path.endsWith('/levels.json')));
  assert.deepEqual(result.operations.filter(op => op.action === 'remove'),
    [{ action: 'remove', path: '/public_html/zyrion/assets/old-build.js' }]);
});

test('archives build reward rules before uploading and stops if archival is unconfirmed', () => {
  const result = run(['--archive-reward-rules']);
  assert.equal(result.status, 0, result.stderr);
  const archive = result.operations.findIndex(op => op.action === 'rules-post');
  const upload = result.operations.findIndex(op => op.action === 'upload');
  assert.ok(archive >= 0 && upload > archive);
  assert.equal(result.operations[archive].authenticated, true);
  assert.equal(result.operations[archive].redirect, 'error');
  for (const overrides of [{ TEST_RULES_REJECT: 'true' }, { TEST_RULES_BAD_HASH: 'true' }]) {
    const failed = run(['--archive-reward-rules'], overrides);
    assert.notEqual(failed.status, 0);
    assert.ok(!failed.operations.some(op => ['access', 'upload', 'mkdir'].includes(op.action)));
  }
  const stale = run(['--archive-reward-rules'], { TEST_STALE_RULES: 'true' });
  assert.notEqual(stale.status, 0);
  assert.ok(!stale.operations.some(op => ['rules-post', 'access', 'upload'].includes(op.action)));
  const dryRun = run(['--archive-reward-rules', '--dry-run']);
  assert.equal(dryRun.status, 0, dryRun.stderr);
  assert.ok(!dryRun.operations.some(op => op.action === 'rules-post' || op.action === 'upload'));
});

test('preserves a server-edited campaign unless explicitly requested', () => {
  const normal = run();
  assert.equal(normal.status, 0, normal.stderr);
  assert.match(normal.stdout, /levels\.json megtartva/);
  assert.ok(!normal.operations.some(op => op.action === 'upload' && op.path.endsWith('/levels.json')));
  const update = run(['--update-levels']);
  assert.equal(update.status, 0, update.stderr);
  const downloadIndex = update.operations.findIndex(op => op.action === 'download'
    && op.path.endsWith('/levels.json'));
  const campaignIndex = update.operations.findIndex(op => op.action === 'campaign-post');
  assert.ok(downloadIndex >= 0);
  assert.ok(campaignIndex > downloadIndex);
  assert.ok(!update.operations.some(op => op.action === 'upload' && op.path.endsWith('/levels.json')));
  const fresh = run(['--create-target'], { TEST_NEW_TARGET: 'true' });
  assert.equal(fresh.status, 0, fresh.stderr);
  assert.ok(fresh.operations.some(op => op.action === 'upload' && op.path.endsWith('/levels.json')));
});

test('updates only the campaign through the authenticated HTTPS editor', () => {
  const result = run(['--levels-only', '--update-levels']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.operations.filter(op => op.action === 'download'),
    [{ action: 'download', path: '/public_html/zyrion/levels.json' }]);
  assert.deepEqual(result.operations.filter(op => op.action === 'upload'), []);
  const post = result.operations.find(op => op.action === 'campaign-post');
  const check = result.operations.find(op => op.action === 'campaign-check');
  assert.equal(check.authenticated, true);
  assert.equal(post.path, 'https://example.invalid/zyrion/api/save-levels.php');
  assert.equal(post.base, 'sha256:' + createHash('sha256').update('previous remote campaign').digest('hex'));
  assert.equal(post.authenticated, true);
  assert.equal(post.redirect, 'error');
  assert.equal(post.requireArchive, '1');
  assert.equal(post.archiveOnly, false);
  assert.ok(!result.stdout.includes('test-editor-token-that-is-at-least-32-characters'));

  const missingConfirmation = run(['--levels-only']);
  assert.equal(missingConfirmation.status, 1);
  assert.equal(missingConfirmation.operations.length, 0);

  const missingRemoteCampaign = run(['--levels-only', '--update-levels'], { TEST_MISSING_LEVELS: 'true' });
  assert.equal(missingRemoteCampaign.status, 1);
  assert.match(missingRemoteCampaign.stderr, /Nem található távoli levels\.json/);
  assert.ok(!missingRemoteCampaign.operations.some(op => op.action === 'upload'));
});

test('archives the current server campaign without replacing it', () => {
  const result = run(['--archive-current']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.operations.filter(op => op.action === 'upload'), []);
  const post = result.operations.find(op => op.action === 'campaign-post');
  assert.equal(post.archiveOnly, true);
  assert.equal(post.requireArchive, '1');
  assert.equal(post.base, 'sha256:' + createHash('sha256').update('previous remote campaign').digest('hex'));
  const dryRun = run(['--archive-current', '--dry-run']);
  assert.equal(dryRun.status, 0, dryRun.stderr);
  assert.ok(!dryRun.operations.some(op => ['download', 'upload', 'campaign-post'].includes(op.action)));
  const badFlags = run(['--archive-current', '--update-levels']);
  assert.equal(badFlags.status, 1);
  assert.equal(badFlags.operations.length, 0);
});

test('aborts campaign replacement on download, configuration or HTTPS failure', () => {
  const result = run(['--levels-only', '--update-levels'], { TEST_BACKUP_ERROR: 'true' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Backup download denied/);
  assert.ok(!result.operations.some(op => op.action === 'upload'));
  for (const override of [
    { TEST_HTTP_ERROR: 'true' }, { TEST_HTTP_REJECT: 'true' }, { TEST_MISSING_ARCHIVE: 'true' },
    { TEST_POST_ERROR: 'true' }, { TEST_POST_REJECT: 'true' },
    { DEPLOY_EDITOR_TOKEN: '' }, { DEPLOY_PUBLIC_URL: 'http://example.invalid/zyrion/' },
  ]) {
    const failed = run(['--levels-only', '--update-levels'], override);
    assert.equal(failed.status, 1);
    assert.ok(!failed.operations.some(op => op.action === 'upload'));
  }
});

test('API deployment uploads only the PHP endpoint without touching configuration or campaign', () => {
  const result = run(['--api-only'], { DEPLOY_PUBLIC_URL: 'https://example.invalid/' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.operations.filter(op => op.action === 'upload'),
    [{ action: 'upload', path: '/public_html/zyrion/api/save-levels.php' }]);
  assert.ok(!result.operations.some(op => ['download', 'remove'].includes(op.action)));
  const dryRun = run(['--api-only', '--dry-run']);
  assert.equal(dryRun.status, 0, dryRun.stderr);
  assert.match(dryRun.stdout, /\[próba\] ↑ api\/save-levels\.php/);
  assert.ok(!dryRun.operations.some(op => ['mkdir', 'upload', 'remove'].includes(op.action)));
});

test('API deployment rejects unsafe flags, missing endpoints and listing failures', () => {
  for (const flags of [['--api-only', '--prune-assets'], ['--api-only', '--update-levels'],
    ['--api-only', '--levels-only', '--update-levels'], ['--api-only', '--create-target'],
    ['--levels-only', '--update-levels', '--create-target']]) {
    const result = run(flags);
    assert.equal(result.status, 1);
    assert.equal(result.operations.length, 0);
  }
  for (const override of [{ TEST_MISSING_API: 'true' }, { TEST_MISSING_API_ENDPOINT: 'true' },
    { TEST_API_LIST_ERROR: 'true' }]) {
    const result = run(['--api-only'], override);
    assert.equal(result.status, 1);
    assert.ok(!result.operations.some(op => ['mkdir', 'upload', 'remove'].includes(op.action)));
  }
});

test('rejects other projects, traversal paths and invalid ports before connecting', () => {
  for (const target of ['/public_html/solvyr-prime', '/public_html/zyrion-old', '/public_html/zyrion/assets',
    '/public_html/../zyrion', '/public_html\\zyrion']) {
    const result = run([], { FTP_REMOTE_DIR: target });
    assert.equal(result.status, 1);
    assert.equal(result.operations.length, 0);
  }
  for (const port of ['0', '65536', '1.5']) {
    const result = run([], { FTP_PORT: port });
    assert.equal(result.status, 1);
    assert.equal(result.operations.length, 0);
  }
});

test('listing failures abort instead of silently treating existing directories as empty', () => {
  const result = run([], { TEST_LIST_ERROR: 'true' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Listing denied/);
  assert.ok(!result.operations.some(op => op.action === 'upload'));
  assert.equal(result.operations.at(-1).action, 'close');
});

test('a new target requires explicit permission and is listed before uploads', () => {
  const result = run([], { TEST_NEW_TARGET: 'true' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--create-target/);
  assert.ok(!result.operations.some(op => ['mkdir', 'upload', 'remove'].includes(op.action)));
  const created = run(['--create-target'], { TEST_NEW_TARGET: 'true' });
  assert.equal(created.status, 0, created.stderr);
  const mkdir = created.operations.findIndex(op => op.action === 'mkdir' && op.path === '/public_html/zyrion');
  const list = created.operations.findIndex((op, i) => i > mkdir && op.action === 'list' && op.path === '/public_html/zyrion');
  const upload = created.operations.findIndex(op => op.action === 'upload');
  assert.ok(mkdir >= 0 && list > mkdir && upload > list);
  assert.ok(!created.operations.some(op => op.action === 'remove'));
  const dryRun = run(['--dry-run', '--create-target'], { TEST_NEW_TARGET: 'true' });
  assert.equal(dryRun.status, 1);
  assert.match(dryRun.stdout, /Létrehozási kísérlet/);
  assert.match(dryRun.stderr, /Próbafutásban nem igazolható/);
  assert.doesNotMatch(dryRun.stdout, /↑ levels\.json/);
  assert.ok(!dryRun.operations.some(op => ['mkdir', 'upload', 'remove'].includes(op.action)));
});

test('directly checks symlinked and unlisted directories and preserves existing campaigns', () => {
  for (const override of [{ TEST_SYMLINK_PARENT: 'true' }, { TEST_HIDDEN_TARGET: 'true' }]) {
    const result = run(['--create-target'], override);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.operations.some(op => op.action === 'cd' && op.path !== '/'));
    assert.ok(result.operations.some(op => op.action === 'cd' && op.path === '/'));
    assert.match(result.stdout, /levels\.json megtartva/);
    assert.ok(!result.operations.some(op => op.action === 'upload' && op.path.endsWith('/levels.json')));
  }
});

test('unverifiable directories and failed listings stop before uploads, even with creation enabled', () => {
  for (const [args, override, message] of [
    [[], { TEST_HIDDEN_TARGET: 'true', TEST_CWD_ERROR: 'true' }, /Nem ellenőrizhető/],
    [['--create-target'], { TEST_HIDDEN_TARGET: 'true', TEST_CWD_ERROR: 'true' }, /Cannot create/],
    [['--create-target'], { TEST_NEW_TARGET: 'true', TEST_MKDIR_ERROR: 'true' }, /Cannot create/],
    [['--create-target'], { TEST_NEW_TARGET: 'true', TEST_MKD_WRONG_RESPONSE: 'true' }, /nem igazolta/],
    [['--create-target'], { TEST_NEW_TARGET: 'true', TEST_CREATED_LIST_ERROR: 'true' }, /listing denied/],
    [['--create-target'], { TEST_SYMLINK_PARENT: 'true', TEST_PARENT_CWD_ERROR: 'true' }, /Nem ellenőrizhető/],
    [[], { TEST_HIDDEN_TARGET: 'true', TEST_RESTORE_ERROR: 'true' }, /Restore failed/],
  ]) {
    const result = run(args, override);
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
    assert.ok(!result.operations.some(op => ['upload', 'remove'].includes(op.action)));
  }
});

test('built HTML uses relative asset paths for deployment below /zyrion/', () => {
  const html = readFileSync(join(root, 'dist', 'index.html'), 'utf8');
  assert.match(html, /src="\.\/assets\//);
  assert.match(html, /href="\.\/assets\//);
  assert.doesNotMatch(html, /(?:src|href)="\/assets\//);
});

test('isolated playtest launcher is excluded from production build', () => {
  assert.equal(existsSync(join(root, 'dist', 'playtest.html')), false);
  for (const name of readdirSync(assets).filter(name => name.endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(join(assets, name), 'utf8'), /playtest-root|Playtest is available only in the development server/);
  }
});
