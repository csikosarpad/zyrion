# Step-by-step deployment and backend preparation

[Magyar](./SETUP.hu.md) · [Run results plan](../docs/run-results-plan.en.md)

## Beginner guide — start here

**Important:** only the **guest-mode game is currently deployable to production**.
Account sign-in and server-side saves can only be tested locally.
Following this guide does not enable them in production; implementation work
is still required. Do not remove the local endpoint's test restrictions.

| Your goal | Follow | Result |
| --- | --- | --- |
| Update the existing live game | Part A, steps 1–8 | Updated game with browser-local saves, without account sign-in. |
| First deployment to a new host | Part A, using the marked first-deployment alternative | Guest game over HTTPS; the level editor needs separate installation. |
| Enable production account saves | Part B | Preparation checklist and mandatory stop point; not an executable production rollout yet. |
| Test accounts locally or read implementation details | The remaining sections | Isolated testing, without production player data. |

### A. Deploy the game without account sign-in

#### 1. Open the project and check the tools

1. Open the `zyrion` project folder in VS Code.
2. Select **Terminal → New Terminal**, using PowerShell.
3. Run the following commands in the project root: the folder containing
   [package.json](../package.json).

   ```powershell
   node --version
   pnpm --version
   python --version
   ```

Node.js 22.18 or newer and Python 3.12 are required. The exact pnpm version
is specified by `packageManager` in `package.json`. If a command is not found,
install that tool using its official instructions first:
[Node.js](https://nodejs.org/en/download),
[pnpm](https://pnpm.io/installation),
[Python](https://www.python.org/downloads/).
Then open a new terminal. These tools run on your computer; the static game
does not require Node.js or Python on the web host.

**Check the result after every command below. Stop on any error instead of
continuing to the next step.**

#### 2. Install project dependencies

During initial preparation, or when dependency manifests have changed:

```powershell
pnpm install --frozen-lockfile
```

```powershell
python -m pip install -r scripts\requirements.txt
```

Before running browser tests for the first time:

```powershell
pnpm exec playwright install --only-shell chromium
```

These commands neither upload the game nor create a production database.

#### 3. Back up the server

1. Using DirectAdmin's file manager or an FTPS client, locate the current
   game directory, for example `/public_html/zyrion`.
2. Download the entire existing directory to a separate, non-public backup
   location. Confirm that `index.html`, `assets` and `levels.json` are in
   the copy. A backup may contain private configuration; do not commit or
   share it.
3. Do not delete anything from the original server directory.

The uploader **does not automatically create a complete backup**.
For a first deployment with no existing game at the destination, this backup
is unnecessary. Browser-local guest saves are not part of the server copy.

#### 4. Configure the upload

If `.env.deploy.local` already exists in the project root, review it;
**do not overwrite it with the template**. Otherwise run:

```powershell
Copy-Item -LiteralPath '.env.deploy.example' -Destination '.env.deploy.local'
```

Open the new file in VS Code. Fill in the
[template](../.env.deploy.example) fields using information from your host:

| Field | What to enter |
| --- | --- |
| `FTP_HOST` | The FTPS hostname matching the certificate, not an arbitrary IP address. |
| `FTP_USER` | The FTP username supplied by the host. |
| `FTP_PASSWORD` | Leave empty; the terminal prompts without displaying it during upload. |
| `FTP_REMOTE_DIR` | The game's server directory, for example `/public_html/zyrion`. The final directory name must be `zyrion`. |
| `FTP_SECURE` | Usually `true`; use `implicit` for implicit FTPS as instructed by the host. Do not switch to unencrypted FTP to bypass certificate errors. |
| `FTP_PORT` | Only if specified by the host; the template leaves this commented out. |
| `DEPLOY_PUBLIC_URL` | The game's actual HTTPS URL with a trailing `/`. Replace the template URL when deploying to another website. |

`DEPLOY_EDITOR_TOKEN` is not required for a normal game update.
Never send passwords or tokens in conversation, or upload this private file
to the website or Git.

#### 5. Verify and build the game

```powershell
pnpm verify
```

**Expected result:** the command completes without errors. It runs the build
and automated test suite, placing production files in `dist`.
Nothing is deployed yet. If any check fails, do not continue.

`pnpm run build` can also create a production build separately, but does not
run the full test suite.

#### 6. Preview the upload

For an existing deployment:

```powershell
pnpm run deploy:ftp:only --dry-run
```

This signs in to the server and lists files without modifying them.
Check the destination. It should report that the existing `levels.json`
is preserved, protecting the campaign edited on the server. A dry run does
not verify write permissions or replace browser checks.

**First deployment:** if the destination `zyrion` directory and its
subdirectories do not exist yet, use the next step's first-deployment
command. A dry run cannot verify directory creation. If the destination
already exists but has no `levels.json`, the uploader stops: prepare a
separately verified initial campaign first, rather than bypassing this guard.

#### 7. Upload the verified build

Update an existing deployment:

```powershell
pnpm run deploy:ftp:only
```

Only for a **first deployment** requiring missing destination directories,
use this instead:

```powershell
pnpm run deploy:ftp:only --create-target
```

The parent directory must already exist. Run only the command appropriate to
your situation. Do not modify sources after step 5; if anything changes,
restart verification there.

**Do not add `--update-levels` or `--prune-assets`.**
A normal upload preserves the existing campaign and backend files; a first
deployment into a newly created destination also uploads the build's campaign.
This procedure installs neither the level editor nor PHP account APIs or
a database. First-time level editor installation has its own
[guide](../docs/level-editor.en.md).

**Expected result:** the uploader confirms that the live URL serves the
new `index.html`, then completes successfully. An error after upload may mean
the server was already partially or fully changed; do not assume an automatic
rollback occurred.

#### 8. Check the website and know how to roll back

1. Open the configured HTTPS URL. Use `Ctrl+F5` if necessary;
   **do not clear site data**, as this can remove local guest saves.
2. Check the hangar, level list, language switching and audio settings.
3. Start a short game. Check rendering on a phone as well.
4. In the same browser, confirm that earlier progress remains.
   Another domain, protocol or browser does not automatically inherit saves.
5. Account sign-in is not expected in this guest-mode production release.

To roll back, upload the frontend `assets` and other frontend files from
step 3's backup using FTPS, with `index.html` last. Do not overwrite the
campaign, `api`, `lib`, `.htaccess` or private configuration during a frontend
rollback. Do not delete new assets to troubleshoot.
This does not restore browser-local guest saves; if the new version already
changed the save format, backward compatibility needs separate verification.
Refresh and check the website again. This frontend rollback alone will not
be sufficient for a future database-backed account release.

### B. Production accounts — preparation and stop point

Read this part if you also want sign-in and server-side saves.
**Do not run the SQL examples below on a production database yet.**

1. **Check the host:** HTTPS, 64-bit PHP 8.2 or newer, `pdo_mysql`, `mbstring`,
   `openssl`, InnoDB-capable MySQL/MariaDB and PHP-readable configuration
   outside the public directory are required. Check the website's PHP
   configuration, not just your computer's.
2. **Isolate the trial:** arrange a separate test website and test database
   with the provider, without real player data. This alone does not make
   the loopback-only local account endpoint deployable there.
3. **Prepare access:** a separate application database user, private
   configuration location, SMTP access, backups and restoration capability.
   Store secrets only in your own private location.
4. **Stop here.** The following still needs implementation in the program
   and deployer, not configuration in the hosting control panel:
   - Production HTTPS account, settings, progress and results APIs, with
     secure cookies, origin/CSRF checks, limits and error handling.
   - Password recovery page and endpoint, and an actual SMTP delivery test.
   - Production installation and version alignment of the full migration
     sequence, PHP dependencies, shared rules and campaign/reward archives.
   - Production account UI connected to the production API.
     `VITE_LOCAL_ACCOUNT=1` **does not** enable the local test UI in production.
   - Multi-device, offline and failure checks on the test website, database
     backup and restoration trials, and a final production rollout sequence.

**Account deployment can continue only once this work is implemented and
verified.** No current command or configuration flag replaces the missing
implementation. The following sections are technical and local testing
references, not production migrations to execute after the steps above.

## Current status

The database connection, first account-table migration, identity validation,
account storage, authentication, login limits and session foundations can be tested locally.
An explicitly enabled local-only account endpoint and UI are available for
testing; public account and results APIs and production deployment are not
implemented. The existing level editor API and its configuration are independent.

The [run results plan](../docs/run-results-plan.en.md#account-integration-remaining-work--2026-12-14)
summarizes the remaining account integration and approved guest/synchronization
rules. The SQL below is currently for local or isolated testing and does not
yet include the future result tables.

The separate [008 migration](./migrations/008-account-settings.sql) and
[settings module](./lib/account-settings.php) are internal, testable foundations
only. They handle language, mute and both volume values in a transaction with
session and CSRF validation, session-derived ownership and revision conflict
detection. Sign-in automatically loads saved account settings; without saved
settings, the language and audio values at sign-in remain. Manual loading and
saving remain available with conflict detection. Migration 008 can be applied separately after
the seven tables below in an isolated test environment; it is not production-ready.

Migrations 009–013, the [run module](./lib/account-runs.php) and the
[progress module](./lib/account-progress.php) are connected to the game in the
local account test. PHP and TypeScript read equipment prices and limits from
the same [rules file](../src/shared/shopRules.json), applying the same limits.
The SQL below does not install them; production results APIs and deployment are not ready.

This guide stays in the project: the current FTP commands deploy neither this
guide nor the new database code. Do not upload them manually for production
use until the later release and rollback procedures are ready.

## Check the host using DirectAdmin

1. Check the PHP version used by the **website** and the `pdo_mysql` extension
   in PHP settings. If the extension is not listed, ask the provider. Do not
   expose a public `phpinfo()` page.
2. In phpMyAdmin run `SELECT VERSION();` and `SHOW ENGINES;`. InnoDB support
   must be `YES` or `DEFAULT`.
3. Prepare a separate database and user for the application; determine the
   required privileges from the future migrations. Check with `SHOW GRANTS;`
   while logged in as that application user. Never use production player data
   for tests.
4. Confirm with the provider that PHP can read configuration outside the public
   web directory. Passwords must not go into a public FTP directory, Git,
   browser or logs. Do not send credentials in conversation.

The connection currently accepts only `localhost` or `127.0.0.1`. If the
provider requires a separate database host, TLS with certificate verification
must be implemented before deployment.

## Creating the tables — testing only

**Do not run this on the production database yet:** account functionality and
the complete release, backup and recovery procedures are not ready. These
commands create the current seven tables, not the complete planned results API.

First create a separate **test database** and access in DirectAdmin. Check the
selected database and that none of the tables exists:

```sql
SELECT DATABASE();
SELECT TABLE_NAME FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('zyrion_accounts', 'zyrion_login_rate_limits', 'zyrion_account_sessions', 'zyrion_campaign_archive', 'zyrion_reward_rules_archive', 'zyrion_password_resets', 'zyrion_password_reset_rate_limits');
```

If the second query returns any table, stop and inspect the state. Creation
cannot be repeated; MariaDB DDL commits implicitly, so tables created before a
failure cannot be rolled back in a transaction. Do not delete data to resolve
an error.

### phpMyAdmin: paste SQL

1. Select the test database and open the **SQL** tab.
2. Run the following seven blocks separately, in order. Stop on any error.

**1. Accounts** — [001-accounts.sql](./migrations/001-accounts.sql):

```sql
CREATE TABLE zyrion_accounts (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    username VARCHAR(255) NOT NULL,
    username_key VARBINARY(1020) NOT NULL,
    email VARCHAR(320) NOT NULL,
    email_key VARBINARY(1280) NOT NULL,
    password_hash VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    email_verified TINYINT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY zyrion_accounts_username_key (username_key),
    UNIQUE KEY zyrion_accounts_email_key (email_key),
    CONSTRAINT zyrion_accounts_email_verified_check CHECK (email_verified IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
```

**2. Login limits** — [002-login-rate-limits.sql](./migrations/002-login-rate-limits.sql):

```sql
CREATE TABLE zyrion_login_rate_limits (
    scope TINYINT UNSIGNED NOT NULL,
    subject_key BINARY(32) NOT NULL,
    failures SMALLINT UNSIGNED NOT NULL,
    expires_at BIGINT UNSIGNED NOT NULL,
    blocked_until BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (scope, subject_key),
    KEY zyrion_login_rate_limits_expiry (expires_at),
    CONSTRAINT zyrion_login_rate_limits_scope_check CHECK (scope IN (0, 1))
) ENGINE=InnoDB;
```

**3. Sessions** — [003-account-sessions.sql](./migrations/003-account-sessions.sql):

```sql
CREATE TABLE zyrion_account_sessions (
    token_hash BINARY(32) NOT NULL,
    account_id BIGINT UNSIGNED NOT NULL,
    csrf_hash BINARY(32) NOT NULL,
    expires_at BIGINT UNSIGNED NOT NULL,
    idle_expires_at BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (token_hash),
    KEY zyrion_account_sessions_idle_expiry (idle_expires_at),
    CONSTRAINT zyrion_account_sessions_account_fk
        FOREIGN KEY (account_id) REFERENCES zyrion_accounts (id) ON DELETE CASCADE,
    CONSTRAINT zyrion_account_sessions_expiry_check CHECK (idle_expires_at <= expires_at)
) ENGINE=InnoDB;
```

**4. Campaign archive** — [004-campaign-archive.sql](./migrations/004-campaign-archive.sql):

```sql
CREATE TABLE zyrion_campaign_archive (
    content_hash BINARY(32) NOT NULL,
    levels_json MEDIUMBLOB NOT NULL,
    PRIMARY KEY (content_hash)
) ENGINE=InnoDB;
```

**5. Reward rules archive** — [005-reward-rules-archive.sql](./migrations/005-reward-rules-archive.sql):

```sql
CREATE TABLE zyrion_reward_rules_archive (
    content_hash BINARY(32) NOT NULL,
    rules_json BLOB NOT NULL,
    PRIMARY KEY (content_hash)
) ENGINE=InnoDB;
```

**6. Password recovery** — [006-password-resets.sql](./migrations/006-password-resets.sql):

```sql
CREATE TABLE zyrion_password_resets (
    account_id BIGINT UNSIGNED NOT NULL,
    token_hash BINARY(32) NOT NULL,
    expires_at BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (account_id),
    UNIQUE KEY zyrion_password_resets_token_hash (token_hash),
    CONSTRAINT zyrion_password_resets_account_fk
        FOREIGN KEY (account_id) REFERENCES zyrion_accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;
```

**7. Recovery limits** — [007-password-reset-rate-limits.sql](./migrations/007-password-reset-rate-limits.sql):

```sql
CREATE TABLE zyrion_password_reset_rate_limits (
    scope TINYINT UNSIGNED NOT NULL,
    subject_key BINARY(32) NOT NULL,
    requests SMALLINT UNSIGNED NOT NULL,
    expires_at BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (scope, subject_key),
    KEY zyrion_password_reset_rate_limits_expiry (expires_at),
    CONSTRAINT zyrion_password_reset_rate_limits_scope_check CHECK (scope IN (0, 1))
) ENGINE=InnoDB;
```

These blocks match the linked migrations. When changing them, update the
migrations and both language versions of this guide together.

### MySQL command line: migration files

The SQL is the same as above. The following example runs in **local** Windows
PowerShell from the project root if the `mysql` client is available. Replace
the two placeholders with the local test username and database, and set the
local port. The client prompts for the password for each migration. The
command stops on error. Use phpMyAdmin above on the host without SSH.

```powershell
$dbUser = 'TEST_USER'
$database = 'TEST_DATABASE'
$dbPort = 3306
$migrations = @(
    '.\api\migrations\001-accounts.sql',
    '.\api\migrations\002-login-rate-limits.sql',
    '.\api\migrations\003-account-sessions.sql',
    '.\api\migrations\004-campaign-archive.sql',
    '.\api\migrations\005-reward-rules-archive.sql',
    '.\api\migrations\006-password-resets.sql',
    '.\api\migrations\007-password-reset-rate-limits.sql'
)
foreach ($migration in $migrations) {
    $sql = Get-Content -Raw -Encoding UTF8 -LiteralPath $migration -ErrorAction Stop
    $sql | mysql --host=127.0.0.1 --port=$dbPort --user=$dbUser --password $database
    if ($LASTEXITCODE -ne 0) { throw "Migration failed: $migration" }
}
```

After either method, check the tables, indexes and foreign key in phpMyAdmin's
**Structure** view or using:

```sql
SHOW CREATE TABLE zyrion_accounts;
SHOW CREATE TABLE zyrion_login_rate_limits;
SHOW CREATE TABLE zyrion_account_sessions;
SHOW CREATE TABLE zyrion_campaign_archive;
SHOW CREATE TABLE zyrion_reward_rules_archive;
SHOW CREATE TABLE zyrion_password_resets;
SHOW CREATE TABLE zyrion_password_reset_rate_limits;
```

The [campaign archive module](./lib/campaign-archive.php) validates and stores
the RFC 8785 canonical `levels` JSON under its `contentHash` in a transaction;
reads verify the hash again. Previously archived canonical entries remain
usable; identical content shares an entry. Validation does not prove a
campaign comes from a trusted source: only the future trusted editing/deployment
process may archive it.

The [reward rules archive](./lib/reward-rules-archive.php) stores the exact
generated JSON including its final newline in a transaction and checks its hash
on reads. `pnpm run generate:reward-rules` generates the snapshot from the
runtime configuration; the build checks it matches. Regenerate it when values
change; algorithm changes also require new backward-compatible version handling.
Validation does not establish trusted provenance: only a trusted operator may
archive rules. Archival is opt-in. Keeping unknown-version offline runs
pending works in the local account test; a production results API is not ready.

The [server reconciliation module](./lib/run-reconciliation.php) is a locally
tested foundation: it requires 64-bit PHP, uses targets from the archived
campaign and server-owned claims, and does not calculate for unknown hashes.
It has no public production endpoint. The local account test's
[run module](./lib/account-runs.php) locks and saves the run, reward and claims
together in a transaction. Client-reported
destructions are not proof of actual gameplay.

The [password recovery foundation](./lib/password-resets.php) stores only a
token hash, issues a single-use token valid for 60 minutes, and revokes all
account sessions on successful password change. A new token invalidates the
previous one; changes roll back transactionally.

The [request limiter](./lib/password-reset-limits.php) uses HMAC identifiers
in a separate table to allow at most 5 requests per email address and 30 per IP
per 15 minutes. Use a separate, random key of at least 32 bytes, identical
across server processes and stored outside the web root; rotation invalidates
existing limits. Use the direct connection's IP unless an explicitly trusted
proxy is configured. The [internal preparation function](./lib/password-recovery.php)
cleans expired rows outside the transaction, then records limits and issues
any token atomically. It commits counters for blocked
and unknown addresses. Its returned address and token are for internal delivery
only, never for responses or logs. Delivery must happen after commit; SMTP
failures must not roll back the recorded request. The future public response's
content and timing must not reveal account existence or the applicable limit;
this still requires a secure delivery design. A public endpoint and actual SMTP delivery are not
implemented yet. Do not put tokens or SMTP passwords in Git, the web root,
logs or conversations.

### Campaign validation dependencies

PHP campaign saves and archival require PHP 8.2 or newer, `mbstring`, and the
Composer packages pinned by `api/composer.lock`. Locally enable `mbstring` and
`openssl`, then run:

```powershell
composer --working-dir=api install --no-dev --no-scripts --no-plugins
pnpm run test:php
```

For production, install or copy the complete resulting `api/vendor` directory
outside the web root and set `ZYRION_COMPOSER_AUTOLOAD` in the trusted web PHP
process environment to the absolute path of the copied `vendor/autoload.php`.
PHP must be able to read it; it must not be publicly downloadable. Without
this setting, the local `api/vendor/autoload.php` is the development default.
Before uploading the new endpoint, verify the web PHP version, extension and
environment setting; FTP does not install dependencies. Missing dependencies
cause saves to fail with 503. The optional archive's additional modules must
be installed separately in a test environment as described below.

### Test SMTP locally

1. Enable the `openssl` extension in development PHP and install
   [Composer](https://getcomposer.org/download/). `api/composer.lock` pins the
   package versions and licenses; installation also requires `mbstring`.
2. From the project root run:

   ```powershell
   composer --working-dir=api install --no-dev --no-scripts --no-plugins
   pnpm run test:smtp
   ```

   The test uses a temporary certificate and a local fake SMTP server only;
   it does not send real mail. It checks all three languages, STARTTLS/SMTPS,
   and rejection of invalid certificates and plaintext downgrades.
3. The [example](./smtp-config.example.php) shows the fields for a future
   private SMTP configuration. Real credentials belong outside the web root;
   a Git ignore rule is not access control. Install the server dependencies and
   Composer autoloader outside the web root and load them from trusted
   configuration; that integration is not implemented yet.
4. `reset_url` is a fixed HTTPS URL; the token is placed in the `#token=...`
   fragment, which is not sent to the web server. The future page must remove
   the fragment from the browser address, load no third-party resources and
   never log the token. The recovery page, endpoint, limit integration and live
   SMTP test are not implemented yet.

### Archive reward rules in a separate test environment

1. Create the fifth table in the test database above. Configure the private
   database file outside the web root and the editor token as described in the
   campaign archival section below.
2. Copy [archive-reward-rules.php](./archive-reward-rules.php),
   [save-levels.php](./save-levels.php), [database.php](./lib/database.php) and
   [reward-rules-archive.php](./lib/reward-rules-archive.php) to the test site's
   `api` directory and its `lib` subdirectory. Do not upload or overwrite the
   server's `config.php` or private database configuration.
3. In local `.env.deploy.local`, set `DEPLOY_PUBLIC_URL` to the test site's
   HTTPS URL with a trailing `/`, and `DEPLOY_EDITOR_TOKEN` to the editor token.
   Do not publish this file.
4. From the project root run:

   ```powershell
   pnpm run validate:reward-rules
   pnpm run archive:reward-rules
   ```

   The second command also validates the snapshot, sends an authenticated
   HTTPS request and checks the returned hash against the local file. Repeating
   it does not create another row. On failure stop; do not substitute a manual
   database write or client-submitted rules.
5. **Before** changing rule values, archive the old build's snapshot. After
   the change, run `pnpm run generate:reward-rules` and archive the new
   snapshot too; deploy the new build only after verification succeeds. In
   testing, `pnpm run deploy:ftp --archive-reward-rules` archives the new
   build before upload and stops if archival fails. The prebuilt
   `deploy:ftp:only --archive-reward-rules` checks that the build snapshot
   matches the source. `--dry-run` does not test the HTTPS request. The flag is
   optional for now; make it mandatory before enabling results synchronization.

### Test archival in a separate environment

1. Import the migrations above into the test database. PHP needs `pdo_mysql`
   and a private database configuration **outside the web root**, readable by
   PHP; start with the [example configuration](./database-config.example.php).
   Do not copy secrets into the project, web directory or conversation.
2. On a separate test website, the editor endpoint also needs
   `lib/database.php` and `lib/campaign-archive.php` under `api`. The existing
   `deploy:api:ftp` uploads only the endpoint, **not** these modules.
3. Set `campaign_archive_config` in the test website's editor configuration to
   the absolute server-side path of the private configuration. A `null` or
   missing key **disables** archival.
   Migrate any legacy unvalidated campaign before enabling archival; otherwise
   the previous state cannot be archived and saving is blocked.
4. Configure the test website's HTTPS address as `DEPLOY_PUBLIC_URL` and its
   editor token as `DEPLOY_EDITOR_TOKEN` in local `.env.deploy.local`. Do not
   share the token.
5. Archive the current server campaign without replacing its file:

   ```powershell
   node scripts\deploy-ftp.mjs --archive-current
   ```

   The command downloads the server file and checks that it has not changed.
   It can be repeated; on conflict, stop and retry.
6. Save a valid test campaign. The server archives both versions before file
   replacement; database or validation failures leave the file unchanged. The
   campaign deploy command verifies that archival is available and uses the
   same HTTPS endpoint rather than uploading an existing campaign directly.

The current version must be registered before account play starts. The
reward-rule archive and keeping unknown-version runs pending are locally
testable, but mandatory production pre-upload archival is not ready. Manual FTP replacement
bypasses protection and must not be used. **Production release is not yet approved.**

## Local test on Windows

### Try the account UI

On this machine the dedicated `zyrion_test_account_dev` database's private configuration is outside the web root at
`%LOCALAPPDATA%\Zyrion\test-tools\database-account-dev-config.php`.
The preparation command below creates missing account, archive, progress and
equipment tables without deleting existing accounts or saves, then archives the
current campaign and reward rules from trusted server files.
The account endpoint requires explicit enablement, loopback, same-origin
requests and a local database whose name begins with `zyrion_test_`. **It is
not a production API; do not deploy it.** Password recovery and exact mid-run
resumption are not implemented; guest progress remains local.

Start the database as described below, then in a second terminal:

```powershell
. "$env:LOCALAPPDATA\Zyrion\test-tools\use-php.ps1"
php -d extension=mbstring scripts\prepare-local-account.php "$env:LOCALAPPDATA\Zyrion\test-tools\database-account-dev-config.php"
# Start the server only after successful preparation.
$env:ZYRION_LOCAL_ACCOUNT = '1'
$env:ZYRION_LOCAL_ACCOUNT_CONFIG = "$env:LOCALAPPDATA\Zyrion\test-tools\database-account-dev-config.php"
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
$env:ZYRION_LOCAL_ACCOUNT_RATE_KEY = [BitConverter]::ToString($bytes).Replace('-', '')
php -d extension=mbstring -S 127.0.0.1:18888 scripts\local-account-router.php
```

In a third terminal run `pnpm dev` with `$env:VITE_LOCAL_ACCOUNT = '1'`, then
open Vite's local URL. Register or sign in from the hangar.
Signing in automatically selects separate account progress without requiring
**Play with account** or copying guest data. **Return to guest** or logout restores the guest save. The selected
account is restored on the next visit. The server stores victories, defeats,
credits, XP, level unlocks and equipment. A separate local queue retains pending
runs during connection failures, with retries on reconnect, every 30 seconds in
the hangar, or through **Sync / retry**. Pending rewards cannot be spent.
Repeated run IDs cannot duplicate rewards. Cross-device reconciliation shows
estimated versus credited rewards; stale purchases require synchronization.
Offline play requires a previously loaded account cache. Guest import and exact
mid-run resumption remain unimplemented; this is a local test, not a production release.
Sign-in applies saved account language, mute and both volume values. Without saved
settings, the language and audio values at sign-in remain. Restoring the selected
account's session also loads its saved settings. Manual saving and loading remain
available. If another session changes them, load the current account settings
before saving again. The automated HTTP and browser test uses a separate,
randomly named database:

```powershell
pnpm run test:account:local "$env:LOCALAPPDATA\Zyrion\test-tools\database-test-config.php"
```

Never use test databases for production player data. Ctrl+C stops the local
servers; stopping MariaDB can affect other local tests.

On this machine, the separate `zyrion_local` database on MariaDB
`127.0.0.1:13316` has migrations 001–007 and archived snapshots of the campaign
and reward rules at setup time. Its private configuration is
`%LOCALAPPDATA%\Zyrion\test-tools\database-local-config.php`; it uses local test
privileges and is not for production. Do not rerun these migrations on this
database. The archive does not automatically track later file changes, and the
application is not connected to this database yet.

These commands use the separately prepared local test environment; they do not
connect to the production host.

1. Start the database in a PowerShell window:

   ```powershell
   & "$env:LOCALAPPDATA\Zyrion\test-tools\start-db.ps1"
   ```

2. In another window, from the project root:

   ```powershell
   . "$env:LOCALAPPDATA\Zyrion\test-tools\use-php.ps1"
   php scripts\test-database.php "$env:LOCALAPPDATA\Zyrion\test-tools\database-test-config.php"
   php scripts\test-backend-integration.php "$env:LOCALAPPDATA\Zyrion\test-tools\database-test-config.php"
   php scripts\test-backend-integration.php "$env:LOCALAPPDATA\Zyrion\test-tools\database-test-config.php" --settings-only
   pnpm run test:php
   ```

   The first test accepts only the `zyrion_test` database. It checks rollback
   account storage, authentication and the migration's uniqueness rules using temporary tables. It also checks
   that incorrect credentials fail. The backend integration test creates and drops a
   separate randomly named test database and needs local database-creation
   permission. Do not run it on a production server. `test:php` runs the
   campaign validator and account credential tests.
3. Stop the database server after testing; this also stops access to other
   local databases on the same server:

   ```powershell
   & "$env:LOCALAPPDATA\Zyrion\test-tools\stop-db.ps1"
   ```

For another local environment, copy the [example configuration](./database-config.example.php)
outside the web directory and project. Fill the private copy with that **test
database's** credentials and pass its path to the test.

## Account-table migration

[001-accounts.sql](./migrations/001-accounts.sql) creates the empty account
table. The database rejects identical normalized username and email keys; the
locally tested validator generates these keys. Registration is available only
through the local test endpoint; email verification is not implemented. New addresses start with `email_verified = 0`; the
future application must allow use of an unverified account.

## Account credential rules

- Usernames contain 3–32 ASCII letters, numbers, `_` or `-`. Uniqueness is
  case-insensitive; the original spelling is retained.
- Email uniqueness is case-insensitive; dots and `+` aliases are preserved.
  The current validator accepts ASCII addresses up to 254 bytes; international
  domains must use their ASCII/Punycode form.
- Passwords contain at least 12 Unicode code points and at most 72 UTF-8 bytes,
  with no NUL. PHP's `PASSWORD_DEFAULT` hashes them; verification also rejects
  inputs over 72 bytes to prevent silent bcrypt truncation. Never log passwords
  or hashes or return them to the client.

These rules and the local HTTP test do not constitute production account
management: public HTTP integration and email recovery are still required.

Database operations live in the [accounts module](./lib/accounts.php).
Creating an account requires a caller-owned transaction and returns neither a
password nor a hash. Authentication returns only the account ID, username and
verification state, or `null` for invalid credentials. Unknown usernames require
a separate dummy hash generated using the current PHP `PASSWORD_DEFAULT`;
future server configuration must supply it and replace it when the algorithm
changes. Dummy verification alone does not guarantee resistance to timing
attacks. Never return database errors or password hashes directly to clients.

## Login limits

[002-login-rate-limits.sql](./migrations/002-login-rate-limits.sql) creates the
empty limit table after the first migration. The [login module](./lib/login.php)
blocks a username after 5 failed attempts within 15 minutes, and an IP address
after 30, for 15 minutes from the last failure. The following attempt receives
the limit response. A successful login clears only the username counter, not a
shared IP counter. Unknown usernames are counted too. Both counters are locked
and updated in one transaction; the concurrency test checks the boundaries.

The table stores HMACs rather than raw names or IP addresses. The future server
must use a separate randomly generated key of at least 32 bytes stored outside
the web directory; all server processes must use the same key. Rotating it
invalidates existing limits. Up to 100 expired records are removed per login;
old records may remain when there is no traffic. Retention and cleanup need
separate review before release.

The future endpoint must get the client IP from a trusted server variable,
never an arbitrary `X-Forwarded-For` header. Behind a proxy, explicit trusted
proxy configuration is required first. There is no public endpoint or secure
HTTP error handling yet; production PHP requires `display_errors=Off` and
`zend.exception_ignore_args=On`. Never log or return raw database errors,
passwords, hashes or personal data.

## Sessions

[003-account-sessions.sql](./migrations/003-account-sessions.sql) and the
[session module](./lib/sessions.php) implement a 30-day absolute expiry and a
7-day idle expiry using the database clock. A valid request extends idle expiry
only up to the original absolute expiry. Only hashes of random session and CSRF
tokens are stored. Deleting an account cascades to its sessions.

Creation and authorization require a caller-owned transaction. Authorize and
perform the protected operation in that same transaction, then commit or roll
back on error. CSRF token rotation must be called only after strict same-origin
request validation; the module does not validate HTTP origins. The
`cleanup_account_sessions` operation removes up to 100 expired sessions, but
there is no automatic scheduling yet.

With the optional final argument set to `true`, `login_account` creates a
session in the same transaction after successful authentication. The successful
result contains its tokens in `session`; invalid and rate-limited logins create
none. If session creation fails, the login transaction rolls back. The caller
must handle the tokens securely over HTTP.

The future HTTP layer must provide HTTPS, a `Secure`, `HttpOnly`, `SameSite`
cookie with the correct path, CSRF and origin checks, and revocation on logout.
Never log or share tokens, hashes or passwords. `.gitignore` does not prevent
FTP uploads or direct web access: production secrets must remain outside the
public web directory.

## Before release

Production configuration and permissions must be checked, remaining migrations and API
implemented, backups and restoration tested, and exact FTP deployment and
rollback steps documented. These steps are not yet complete.
