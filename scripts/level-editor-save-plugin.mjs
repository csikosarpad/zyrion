import { copyFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const LEVELS_FILE = fileURLToPath(new URL('../public/levels.json', import.meta.url));
const BACKUP_FILE = fileURLToPath(new URL('../levels.json.bak', import.meta.url));
const MAX_BODY_BYTES = 1_048_576;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

function send(response, status, message) {
  response.statusCode = status;
  response.setHeader('content-type', 'text/plain; charset=utf-8');
  response.end(message);
}

function isLocalSameOrigin(request) {
  const host = request.headers.host;
  const origin = request.headers.origin;
  if (!host || !origin) return false;

  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && url.host === host && LOOPBACK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export default function levelEditorSavePlugin() {
  return {
    name: 'level-editor-local-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__level-editor/save', (request, response, next) => {
        if (request.method !== 'POST') {
          send(response, 405, 'Only POST is supported.');
          return;
        }
        if (!isLocalSameOrigin(request)) {
          send(response, 403, 'Local same-origin requests only.');
          return;
        }
        if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] ?? '')) {
          send(response, 415, 'Content-Type must be application/json.');
          return;
        }

        const chunks = [];
        let bodyBytes = 0;
        let tooLarge = false;
        request.on('data', chunk => {
          bodyBytes += chunk.length;
          if (bodyBytes > MAX_BODY_BYTES) {
            tooLarge = true;
          } else if (!tooLarge) {
            chunks.push(chunk);
          }
        });
        request.on('end', async () => {
          if (tooLarge) {
            send(response, 413, 'Campaign JSON exceeds the 1 MiB limit.');
            return;
          }

          let parsed;
          try {
            parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          } catch (error) {
            send(response, 400, error instanceof Error ? error.message : String(error));
            return;
          }

          let validateLevelCatalog;
          try {
            ({ validateLevelCatalog } = await server.ssrLoadModule('/src/game/levels.ts'));
          } catch (error) {
            server.config.logger.error('Level editor validator loading failed', { error });
            send(response, 500, 'Could not load the campaign validator.');
            return;
          }

          let campaign;
          try {
            campaign = validateLevelCatalog(parsed);
          } catch (error) {
            send(response, 400, error instanceof Error ? error.message : String(error));
            return;
          }

          try {
            const output = `${JSON.stringify(campaign, null, 2)}\n`;
            await copyFile(LEVELS_FILE, BACKUP_FILE);
            await writeFile(LEVELS_FILE, output, 'utf8');
            send(response, 200, 'Saved public/levels.json; previous version: levels.json.bak.');
          } catch (error) {
            server.config.logger.error('Level editor local save failed', { error });
            send(response, 500, error instanceof Error ? error.message : String(error));
          }
        });

        request.on('error', error => {
          server.config.logger.error('Level editor save request failed', { error });
          if (!response.headersSent) send(response, 400, 'Could not read the save request.');
        });
      });
    },
  };
}
