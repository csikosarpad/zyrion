# Backend preparation and deployment

[Magyar](./SETUP.hu.md) · [Run results plan](../docs/run-results-plan.en.md)

## Current status

The database connection, first account-table migration, identity validation,
account storage, authentication, login limits and session foundations can be tested locally. Registration and
sign-in endpoints, browser integration, the results API and production deployment are not
implemented. The existing level editor API and its configuration are independent.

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
commands create the current four tables, not the complete planned results API.

First create a separate **test database** and access in DirectAdmin. Check the
selected database and that none of the tables exists:

```sql
SELECT DATABASE();
SELECT TABLE_NAME FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('zyrion_accounts', 'zyrion_login_rate_limits', 'zyrion_account_sessions', 'zyrion_campaign_archive');
```

If the second query returns any table, stop and inspect the state. Creation
cannot be repeated; MariaDB DDL commits implicitly, so tables created before a
failure cannot be rolled back in a transaction. Do not delete data to resolve
an error.

### phpMyAdmin: paste SQL

1. Select the test database and open the **SQL** tab.
2. Run the following four blocks separately, in order. Stop on any error.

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
    '.\api\migrations\004-campaign-archive.sql'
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
```

The [campaign archive module](./lib/campaign-archive.php) validates and stores
the exact `levels` JSON under its `contentHash` in a transaction; reads verify
the hash again. Identical content shares an entry. Validation does not prove a
campaign comes from a trusted source: only the future trusted editing/deployment
process may archive it. Complete handling of offline runs with missing versions
is not implemented yet.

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
5. Save a valid test campaign. The server archives both versions before file
   replacement; database or validation failures leave the file unchanged. The
   campaign deploy command verifies that archival is available and uses the
   same HTTPS endpoint rather than uploading an existing campaign directly.

The current version must also be registered before account play starts; that
bootstrap, reward-rule versioning and handling unknown versions are not ready.
Manual FTP replacement bypasses protection and must not be used. **Production
release is not yet approved.**

## Local test on Windows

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
   pnpm run test:php
   ```

   The first test accepts only the `zyrion_test` database. It checks rollback
   account storage, authentication and the migration's uniqueness rules using temporary tables. It also checks
   that incorrect credentials fail. The backend integration test creates and drops a
   separate randomly named test database and needs local database-creation
   permission. Do not run it on a production server. `test:php` runs the
   campaign validator and account credential tests.
3. Stop the database after testing:

   ```powershell
   & "$env:LOCALAPPDATA\Zyrion\test-tools\stop-db.ps1"
   ```

For another local environment, copy the [example configuration](./database-config.example.php)
outside the web directory and project. Fill the private copy with that **test
database's** credentials and pass its path to the test.

## Account-table migration

[001-accounts.sql](./migrations/001-accounts.sql) creates the empty account
table. The database rejects identical normalized username and email keys; the
locally tested validator generates these keys. Registration and email verification
are not implemented yet. New addresses start with `email_verified = 0`; the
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

These rules do not constitute account management: HTTP integration for sessions
and login limits, request protection and email recovery are still required.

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
