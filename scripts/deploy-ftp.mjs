// A dist/ tartalmát FTP(S)-en feltölti az éles mappába. Semmit nem töröl, kivéve --prune-assets esetén
// a távoli assets/ mappa már nem használt fájljait; így a mellette lévő api/, lib/ és config.php érintetlen.
//
//   pnpm run deploy:ftp              build + feltöltés
//   pnpm run deploy:ftp:only         feltöltés a meglévő dist/-ből
//   pnpm run deploy:ftp:levels       kampányfrissítés a szerkesztő HTTPS-végpontján
//   pnpm run deploy:api:ftp          csak a meglévő API-végpont frissítése
//   ... -- --dry-run                 csak kiírja, mit töltene fel / törölne
//   ... -- --prune-assets            a feltöltés után törli a régi assets/ fájlokat
//   ... -- --update-levels           a meglévő szerveres pályalistát is felülírja
//   ... -- --create-target           engedélyezi a hiányzó célmappák létrehozását
//   ... -- --archive-current         a jelenlegi szerveres kampány archiválása módosítás nélkül
//   ... -- --archive-reward-rules    a build jutalomszabályainak archiválása feltöltés előtt
//
// Beállítások: .env.deploy.local (minta: .env.deploy.example) vagy környezeti változók.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { join, posix, relative, sep } from "node:path";
import { tmpdir } from "node:os";
import { argv, env, exit, loadEnvFile, stdin, stdout } from "node:process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { Client } from "basic-ftp";
import { archiveRewardRules } from "./reward-rules-archive.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIST = join(ROOT, "dist");
const ENV_FILE = join(ROOT, ".env.deploy.local");
/** A szerveren a frontend mellett élő backend-fájlok; a dist/ ezeket soha nem írhatja felül. */
const BACKEND_ENTRIES = new Set(["api", "lib", "config.php", ".htaccess"]);
/** A Vite tartalom-hash-es fájlnevei: azonos név és méret esetén a fájl nem változott. */
const HASHED_NAME = /-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/;
const createdDirectories = new Set();

const args = new Set(argv.slice(2).filter((arg) => arg !== "--"));
const dryRun = args.has("--dry-run");
const pruneAssets = args.has("--prune-assets");
const updateLevels = args.has("--update-levels");
const levelsOnly = args.has("--levels-only");
const apiOnly = args.has("--api-only");
const createTarget = args.has("--create-target");
const archiveCurrent = args.has("--archive-current");
const archiveRules = args.has("--archive-reward-rules");
for (const arg of args) {
  if (arg !== "--dry-run" && arg !== "--prune-assets" && arg !== "--update-levels"
    && arg !== "--levels-only" && arg !== "--api-only" && arg !== "--create-target" && arg !== "--archive-current"
    && arg !== "--archive-reward-rules")
    fail(`Ismeretlen kapcsoló: ${arg}`);
}
if (levelsOnly && !updateLevels) fail("--levels-only csak --update-levels kapcsolóval használható.");
if (apiOnly && (levelsOnly || updateLevels || pruneAssets))
  fail("--api-only nem kombinálható kampányfrissítéssel vagy assets-törléssel.");
if (createTarget && (apiOnly || levelsOnly))
  fail("--create-target csak frontend-telepítéssel használható.");
if (archiveCurrent && (apiOnly || levelsOnly || updateLevels || pruneAssets || createTarget))
  fail("--archive-current csak --dry-run kapcsolóval kombinálható.");
if (archiveRules && (apiOnly || levelsOnly || archiveCurrent || createTarget))
  fail("--archive-reward-rules csak meglévő frontendcél telepítésével használható.");

function fail(message) {
  console.error(`\n✖ ${message}`);
  exit(1);
}

function listLocalFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? listLocalFiles(path) : [path];
  });
}

function promptHidden(question) {
  if (!stdin.isTTY) return Promise.reject(new Error("Az FTP_PASSWORD nincs megadva, és nincs interaktív terminál."));
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  stdin.resume();
  let value = "";
  return new Promise((resolve, reject) => {
    const done = (error) => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") return done();
        if (char === "\u0003") return done(new Error("Megszakítva."));
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else value += char;
      }
    };
    stdin.on("data", onData);
  });
}

function readConfig() {
  if (existsSync(ENV_FILE)) loadEnvFile(ENV_FILE);
  const host = env.FTP_HOST;
  const user = env.FTP_USER;
  const remoteDir = env.FTP_REMOTE_DIR?.replace(/\/+$/, "");
  if (!host || !user || !remoteDir) {
    fail(
      "Hiányzó FTP_HOST, FTP_USER vagy FTP_REMOTE_DIR. Másold le a .env.deploy.example fájlt .env.deploy.local néven.",
    );
  }
  if (remoteDir.includes("\\") || remoteDir.split("/").some((part) => part === "." || part === "..")
    || posix.basename(remoteDir) !== "zyrion") {
    fail("Az FTP_REMOTE_DIR nem közvetlenül a zyrion mappára mutat; biztonsági okból leálltam.");
  }
  const secureSetting = (env.FTP_SECURE || "true").toLowerCase();
  if (!["true", "false", "implicit"].includes(secureSetting))
    fail("Az FTP_SECURE értéke true, false vagy implicit lehet.");
  const secure = secureSetting === "implicit" ? "implicit" : secureSetting === "true";
  const port = env.FTP_PORT ? Number(env.FTP_PORT) : undefined;
  if (port !== undefined && (!Number.isInteger(port) || port < 1 || port > 65535))
    fail("Az FTP_PORT 1 és 65535 közötti egész szám lehet.");
  return {
    host,
    user,
    password: env.FTP_PASSWORD || undefined,
    remoteDir,
    secure,
    port,
    publicUrl: env.DEPLOY_PUBLIC_URL,
    editorToken: env.DEPLOY_EDITOR_TOKEN,
  };
}

function localPlan() {
  if (archiveCurrent) return [{ path: null, rel: "levels.json", dir: "", name: "levels.json", size: 0 }];
  if (apiOnly) {
    const path = join(ROOT, "api", "save-levels.php");
    if (!existsSync(path)) fail("Nem található az api/save-levels.php fájl.");
    return [{ path, rel: "api/save-levels.php", dir: "api", name: "save-levels.php", size: statSync(path).size }];
  }
  if (levelsOnly) {
    const path = join(ROOT, "public", "levels.json");
    if (!existsSync(path)) fail("Nem található a public/levels.json kampányfájl.");
    return [{ path, rel: "levels.json", dir: "", name: "levels.json", size: statSync(path).size }];
  }
  if (!existsSync(join(DIST, "index.html"))) fail("Nincs dist/index.html. Futtasd előbb: pnpm run build");
  for (const entry of readdirSync(DIST)) {
    if (BACKEND_ENTRIES.has(entry)) fail(`A dist/${entry} felülírná a szerver backendjét; feltöltés megszakítva.`);
  }
  const files = listLocalFiles(DIST).map((path) => {
    const rel = relative(DIST, path).split(sep).join("/");
    const slash = rel.lastIndexOf("/");
    return {
      path,
      rel,
      dir: slash === -1 ? "" : rel.slice(0, slash),
      name: rel.slice(slash + 1),
      size: statSync(path).size,
    };
  });
  // Előbb az eszközök, utoljára a HTML: az élő oldal így sosem hivatkozik még fel nem töltött fájlra.
  return files.sort(
    (a, b) => Number(a.name.endsWith(".html")) - Number(b.name.endsWith(".html")) || a.rel.localeCompare(b.rel),
  );
}

async function remoteSizes(client, dir, target, listings) {
  async function entries(path) {
    if (listings.has(path)) return listings.get(path);
    if (path !== "/" && path !== ".") {
      const parentPath = posix.dirname(path);
      const parent = await entries(parentPath);
      const entry = parent.find((item) => item.name === posix.basename(path));
      if (!entry?.isDirectory) {
        const original = await client.pwd();
        let accessible = false;
        let error;
        try {
          await client.cd(path);
          accessible = true;
        } catch (caught) {
          error = caught;
        }
        if (accessible) {
          await client.cd(original);
        } else {
          const withinTarget = path === target || path.startsWith(`${target}/`);
          if (entry || error?.code !== 550 || !createTarget || !withinTarget) {
            throw new Error(`Nem ellenőrizhető a távoli mappa (${path}): ${error?.message ?? String(error)}. `
              + (!entry && error?.code === 550 && withinTarget
                ? "Új célmappa létrehozásához használd a --create-target kapcsolót." : "A telepítés leállt."));
          }
          console.log(`${dryRun ? "[próba] " : ""}Létrehozási kísérlet a nem ellenőrizhető távoli mappánál: ${path}`);
          if (dryRun) {
            throw new Error("Próbafutásban nem igazolható a létrehozás és a mappa tartalma; a telepítés leállt.");
          }
          const response = await client.send(`MKD ${path}`);
          if (response.code !== 257) throw new Error(`A szerver nem igazolta a mappa létrehozását: ${path}`);
          createdDirectories.add(path);
        }
      }
    }
    const result = await client.list(path);
    listings.set(path, result);
    return result;
  }
  return new Map((await entries(dir)).filter((entry) => entry.isFile).map((entry) => [entry.name, entry.size]));
}

async function updateRemoteLevels(client, remotePath, localPath, config, archiveOnly = false) {
  let baseUrl;
  try {
    baseUrl = new URL(config.publicUrl);
  } catch {
    throw new Error("A kampányfrissítéshez érvényes DEPLOY_PUBLIC_URL szükséges.");
  }
  if (baseUrl.protocol !== "https:" || baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash
    || !baseUrl.pathname.endsWith("/")) {
    throw new Error("A DEPLOY_PUBLIC_URL HTTPS-cím legyen, végén / jellel, felhasználó és paraméterek nélkül.");
  }
  if (!config.editorToken || config.editorToken.length < 32) {
    throw new Error("A kampányfrissítéshez legalább 32 karakteres DEPLOY_EDITOR_TOKEN szükséges.");
  }
  const tempDir = await mkdtemp(join(tmpdir(), "zyrion-levels-"));
  const localBackup = join(tempDir, "levels.json");
  try {
    const endpoint = new URL("api/save-levels.php", baseUrl);
    let check;
    try {
      check = await fetch(endpoint, {
        headers: { "Authorization": `Bearer ${config.editorToken}` },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new Error("A kampányarchívum HTTPS-ellenőrzése sikertelen; a frissítés leállt.");
    }
    if (!check.ok || check.headers.get("X-Campaign-Archive") !== "required") {
      throw new Error("A szerver nem igazolta a kötelező kampányarchívumot; a frissítés leállt.");
    }
    await client.downloadTo(localBackup, remotePath);
    const base = `sha256:${createHash("sha256").update(readFileSync(localBackup)).digest("hex")}`;
    let response;
    try {
      const headers = {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${config.editorToken}`,
        "X-Campaign-Base": base,
        "X-Require-Campaign-Archive": "1",
      };
      if (archiveOnly) headers["X-Campaign-Archive-Only"] = "1";
      response = await fetch(endpoint, {
        method: "POST",
        headers,
        body: readFileSync(archiveOnly ? localBackup : localPath),
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new Error("A kampányfrissítés HTTPS-kérése sikertelen; közvetlen FTP-feltöltés nem történt.");
    }
    if (!response.ok) {
      throw new Error(`A kampányfrissítést a szerkesztő elutasította (HTTP ${response.status}); `
        + "közvetlen FTP-feltöltés nem történt.");
    }
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

const formatSize = (bytes) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} kB`;

async function main() {
  const config = readConfig();
  const files = localPlan();
  if (archiveRules) {
    const builtRulesPath = join(DIST, "reward-rules.json");
    const sourceRulesPath = join(ROOT, "public", "reward-rules.json");
    if (!existsSync(builtRulesPath) || !existsSync(sourceRulesPath)
      || !readFileSync(builtRulesPath).equals(readFileSync(sourceRulesPath))) {
      throw new Error("A build jutalomszabályai nem egyeznek a forrással; készíts új buildet.");
    }
    console.log(`${dryRun ? "[próba] " : ""}A build jutalomszabályainak archiválása HTTPS-en`);
    if (!dryRun) {
      const hash = await archiveRewardRules(config.publicUrl, config.editorToken, readFileSync(builtRulesPath));
      console.log(`Jutalomszabályok archiválva: ${hash}`);
    }
  }
  const password = config.password ?? (await promptHidden(`FTP jelszó (${config.user}@${config.host}): `));

  const client = new Client(60_000);
  console.log(`Kapcsolódás: ${config.host} (${config.secure === false ? "titkosítás nélkül" : "FTPS"})…`);
  try {
    try {
      await client.access({ host: config.host, port: config.port, user: config.user, password, secure: config.secure });
    } catch (error) {
      if (error?.code === "ERR_TLS_CERT_ALTNAME_INVALID") {
        const names = error.cert?.subjectaltname?.replace(/DNS:/g, "") ?? "ismeretlen";
        throw new Error(`A szerver tanúsítványa erre a névre szól: ${names}. Állítsd az FTP_HOST értékét erre (nem IP-címre).`);
      }
      throw error;
    }
    const target = config.remoteDir;
    const dirs = [...new Set(files.map((file) => file.dir))];
    const existing = new Map();
    const listings = new Map();
    for (const dir of dirs) {
      existing.set(dir, await remoteSizes(client, dir ? `${target}/${dir}` : target, target, listings));
    }
    if ((levelsOnly || archiveCurrent) && !existing.get("")?.has("levels.json")) {
      throw new Error(`Nem található távoli levels.json a megadott FTP_REMOTE_DIR-ben (${target}); feltöltés leállt.`);
    }
    if (apiOnly && !existing.get("api")?.has("save-levels.php")) {
      throw new Error(`Nem található távoli api/save-levels.php a megadott FTP_REMOTE_DIR-ben (${target}); feltöltés leállt.`);
    }

    let uploaded = 0;
    let skipped = 0;
    let bytes = 0;
    for (const file of files) {
      const remoteSize = existing.get(file.dir)?.get(file.name);
      const remoteHasLevels = file.rel === "levels.json"
        && listings.get(target)?.some(entry => entry.name === "levels.json");
      if (archiveCurrent) {
        console.log(`${dryRun ? "[próba] " : ""}A jelenlegi kampány archiválása HTTPS-en, fájlcsere nélkül`);
        if (!dryRun) await updateRemoteLevels(client, `${target}/levels.json`, null, config, true);
        continue;
      }
      if (file.rel === "levels.json" && !remoteHasLevels && !createdDirectories.has(target)) {
        throw new Error("A meglévő célmappából hiányzik a levels.json; a telepítés leállt.");
      }
      if (remoteHasLevels && !updateLevels) {
        console.log("Meglévő szerveres levels.json megtartva (felülírás: --update-levels).");
        skipped += 1;
        continue;
      }
      if (remoteHasLevels && updateLevels) {
        const remotePath = `${target}/levels.json`;
        console.log(`${dryRun ? "[próba] " : ""}HTTPS kampányfrissítés, szerveroldali levels.json.bak`);
        if (!dryRun) await updateRemoteLevels(client, remotePath, file.path, config);
        uploaded += 1;
        bytes += file.size;
        continue;
      }
      if (HASHED_NAME.test(file.name) && remoteSize === file.size) {
        skipped += 1;
        continue;
      }
      const remoteFolder = file.dir ? `${target}/${file.dir}` : target;
      console.log(`${dryRun ? "[próba] " : ""}↑ ${file.rel} (${formatSize(file.size)})`);
      if (!dryRun) {
        await client.uploadFrom(file.path, `${remoteFolder}/${file.name}`);
      }
      uploaded += 1;
      bytes += file.size;
    }
    if (!archiveCurrent) {
      console.log(`\n${dryRun ? "Feltöltendő" : "Feltöltve"}: ${uploaded} fájl (${formatSize(bytes)}), változatlan, kihagyva: ${skipped}.`);
    }

    const localAssets = new Set(files.filter((file) => file.dir === "assets").map((file) => file.name));
    const stale = [...(existing.get("assets")?.keys() ?? [])].filter((name) => !localAssets.has(name));
    if (pruneAssets) {
      for (const name of stale) {
        console.log(`${dryRun ? "[próba] " : ""}✖ assets/${name}`);
        if (!dryRun) await client.remove(`${target}/assets/${name}`);
      }
      console.log(`${dryRun ? "Törlendő" : "Törölve"} a régi assets/ fájlok közül: ${stale.length}.`);
    } else if (stale.length > 0) {
      console.log(`A távoli assets/ mappában ${stale.length} már nem használt fájl van (törlés: --prune-assets).`);
    }
  } finally {
    client.close();
  }

  if (config.publicUrl && !dryRun && !apiOnly && !levelsOnly && !archiveCurrent) {
    let response;
    try {
      response = await fetch(config.publicUrl, { cache: "no-store" });
    } catch (error) {
      fail(
        `A feltöltés kész, de az élő oldal (${config.publicUrl}) nem érhető el: ${error.cause?.message ?? error.message}`,
      );
    }
    const live = await response.text();
    const local = readFileSync(join(DIST, "index.html"), "utf8");
    if (!response.ok || live.trim() !== local.trim()) {
      fail(`Az élő oldal (${config.publicUrl}) nem a most feltöltött index.html-t adja (HTTP ${response.status}).`);
    }
    console.log(`Ellenőrizve: ${config.publicUrl} a friss buildet szolgálja ki.`);
  }
  console.log(dryRun ? "\nPróbafutás vége, semmi nem változott." : "\n✔ Kész.");
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
