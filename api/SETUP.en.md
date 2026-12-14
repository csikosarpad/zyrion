# Backend preparation and deployment

[Magyar](./SETUP.hu.md) · [Run results plan](../docs/run-results-plan.en.md)

## Current status

The database connection, first account-table migration, identity validation and
password hashing can be tested locally. Registration, sign-in, the results API
and production deployment are not implemented. The existing level editor API
and its configuration are independent.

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
   pnpm run test:php
   ```

   The first test accepts only the `zyrion_test` database. It checks rollback
   and the migration's uniqueness rules using temporary tables. It also checks
   that incorrect credentials fail. The second runs the existing campaign
   validator and account credential tests.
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

These rules do not constitute account management: sessions, request protection,
login rate limiting and email recovery are still required.

## Testing the migration

In phpMyAdmin, select the **designated test database** and import the SQL file
once. First confirm the selected database and that `zyrion_accounts` does not
exist. After import, check the table and unique indexes in Structure. A second
run fails instead of overwriting the table. MariaDB DDL commits implicitly and
cannot be rolled back as a transaction; on conflict or error, inspect the
state before taking action rather than deleting data.

**Do not run this on the production database yet:** account functionality and
the complete release, backup and recovery procedures are not ready.

## Before release

Production configuration and permissions must be checked, remaining migrations and API
implemented, backups and restoration tested, and exact FTP deployment and
rollback steps documented. These steps are not yet complete.
