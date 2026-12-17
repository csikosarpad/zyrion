# Run results and player accounts plan

**New request — 2026-12-17:** account-linked progress and settings across
devices, plus exact run resumption after a pause-menu “save and exit”.
Intentional abort still discards the run; device conflicts must not silently
overwrite an existing save. Exact mid-run resumption is not implemented yet. Volume
and mute persist locally by default. A separate migration and
internal session-protected settings module provide revision conflict handling
for account language and audio settings. The local test applies saved settings
automatically at sign-in; without saved settings, the current language and audio
values remain. Manual saving and loading are also available. Gameplay synchronization is available only in the
local test, not through a production API.

[Magyar](./run-results-plan.hu.md) · [Campaign plan](./scalable-replay-plan.en.md)

**Status:** progress and finished guest-run history live in browser
`localStorage`. The first win per level and difficulty is official locally.
Accounts and account settings can be tried in a local-only test; production
player accounts and server-side results do not exist yet.
Signing in to the local test now automatically selects separate account
progress, run history and equipment saves while preserving guest progress.

## Approved direction — 2026-12-14

- Accounts are optional; guest play remains available. Initial account sign-in
  uses a username and password; email-based password recovery is required.
- Finished real runs are saved automatically, with retries after network failure.
  History includes wins and defeats, but excludes aborts and demos.
- Account play is available offline. On conflict, the first victory accepted
  by the server is official; this does not establish the actual order of
  offline wins. Offline rewards are pending, and account purchases require
  synchronization first.
- The server recalculates offline run rewards in arrival order using its own
  reward claims and completed levels; show any difference between estimated and
  credited amounts. The current rule remains: previously claimed targets give
  35% credits and XP, rounded down, and completed levels give neither reward.
- Preserve campaign and reward-rule versions; offline runs with an unknown
  version remain pending until they can be reconciled safely.
- An account can retain a separate suspended run per level and difficulty.
  Existing saves must not be silently overwritten, including across devices.
- The first link of existing local progress to an account requires a preview
  and confirmation. Import is allowed only into an account without progress or
  results; otherwise both the guest save and account remain unchanged, without
  merging or overwriting.
- Finished guest runs are saved automatically in the browser until its data
  is cleared. Results of previously completed levels remain unknown; later
  replays cannot become their official results.
- An email address can belong to one account. The account is usable before
  email verification. Password recovery uses SMTP and a single-use link valid
  for 60 minutes; email verification remains open.
- Account results are retained until account deletion. No run date, time or
  duration is stored.
- Usernames are 3–32 ASCII letters, digits, `_` or `-`; email and username
  uniqueness is case-insensitive. Passwords are at least 12 characters and at
  most 72 UTF-8 bytes.
- After 5 failed logins the account name is limited for 15 minutes; after 30
  failures the IP address is limited for 15 minutes.
- Sessions last at most 30 days, with a 7-day inactivity expiry.

These decisions do not authorize automatic guest/account data merging, a bonus
or leaderboard. Production SMTP configuration and secure recovery delivery
still need implementation.

**Local foundation:** campaign hash, result and rewards are saved together with
progress in one write. History is available in batches in the hangar. Browser
quota limits storage; a write error offers a retry, and unsaved data remains
only in the tab's memory. Corrupt history blocks writes. Only one tab can run
the normal game at a time; Web Locks and a secure context are required. The local
account test stores a separate account cache and durable pending queue. Victories
and defeats upload automatically; retries retain the original run IDs.

### Account integration: remaining work — 2026-12-14

Account data, login throttling, sessions and password recovery have locally
testable internal foundations. Registration, login and settings also have a
local HTTP and browser test, but no usable public API. The
following work must not overwrite existing guest saves:

1. **Account API:** registration, sign-in, sign-out, session checks and
   password recovery HTTP endpoints. Wire secure cookies, CSRF and origin
   checks, throttling and error responses; verify actual SMTP delivery in a
   separate test environment.
2. **Account UI:** HU/EN/DE forms, errors and session status; retain guest
   play. In the local test, signing in automatically loads account progress
   and saved settings; the UI separately reports synchronization success or failure.
3. **Server progression and results:** new migrations and authenticated APIs
   for runs, first victories, equipment, unlocks and reward claims. Commit the
   result, recalculated reward and progression in one transaction; retries
   with the same run ID must not duplicate credit.
   Run, reward, equipment and client integration can now be tried through a
   local-only endpoint and isolated database.
4. **Client synchronization:** persist pending runs for retry and show their
   status and conflicts; prohibit offline account purchases as approved.
   Import guest data only into an empty account after preview and confirmation.
   Durable pending runs, retries, server reward adjustment and revision-protected
   purchases work in the local test. Guest import is not implemented: account
   progress activates automatically at sign-in and guest saves remain unchanged.
   Account purchases require synchronization.
5. **Release verification:** local PHP/MySQL integration, authorization,
   concurrency, recovery and offline tests; check production SMTP and hosting
   permissions, and rehearse backup and restoration. The
   [API guide](../api/SETUP.en.md) documents current test setup; complete the missing
   production deployment and rollback sequence before release.

Email-verification details remain open; the approved rule permits account use
before verification. Production SQL deployment and account activation are
not yet complete or approved.

## Requested rule: one official completion

- A player's **first victory on a given level and difficulty** defines the
  official result: `player + difficulty + level`. Defeat is not a completion.
- The defeated and total target counts, percentage and score belong to that
  winning run. Later replays cannot modify or replace it, even with 100% or a
  higher score. Another difficulty has a separate official result.
- Example: the first Normal/1 victory is 78%, then a replay reaches 100%. The
  official Normal/1 result remains 78%; Hard/1 is independent.
- No result date/time or run duration is stored. The 100% bonus remains undefined.

## Run history versus official results

Two separate concepts can reconcile the request to save every run with the
one-completion rule:

1. **Run history:** separate entries for every finished real run,
   including defeats and completed-level replays. A replay may appear here as
   practice, never as the official level completion.
2. **Official completion:** at most one entry per level–difficulty pair,
   referencing the first accepted winning run and never overwritten by a later
   run.

Aborted and crash-incomplete runs and demos are excluded from history.
Aborting still discards the run rewards.

Local history shows the newest run first in batches of 20; filtering is not
available. Account results are retained until account deletion; the deletion
process is not implemented yet. History is
not a leaderboard or permission to replace a result. If a future 100% bonus is tied
to the official result, 100% on a replay cannot by itself award that bonus;
the actual bonus rules require a separate decision.

## Save strategy

| Option | Benefit | Consequence |
| --- | --- | --- |
| **Automatic save** — recommended | Each finished, identified run can be submitted without relying on the player to remember. | Show `pending / saved / failed` and the error on the result screen; retry network failures. |
| **Player-initiated save** | The player controls server submission. | Skipped runs cannot form a complete server history. Deferring a save must not permit choosing a later, better replay as the first victory. |

Automatic saving and guest play are approved. Linking local results to an
account requires preview and confirmation; data-handling details remain open.

## Proposed PHP/MySQL architecture

The host supports PHP; verify MySQL availability, version, transaction and
PHP database-driver support, and runtime/write permissions before
implementation. This conceptual model is not a finished database schema:

The user reports PHP 8.5, MariaDB 10.6.17 and InnoDB on the host; production
`pdo_mysql` and the required permissions remain unverified. An isolated local
PHP 8.5 and MariaDB 10.6.17 test environment has been set up; its PDO
connection and InnoDB transaction rollback were verified.
The database connection and instructions are in the [API guide](../api/SETUP.en.md).
Account creation, authentication and the session foundation are locally tested against the database;
public account endpoints, production deployment and the results API are not implemented.
Password reset tokens, session revocation and encrypted SMTP are locally tested
with a fake server. The internal limit of 5 requests per email and 30 per IP
per 15 minutes is database-tested, including concurrency and atomic token
issuance, but is not connected to a public endpoint. Real delivery, the endpoint and complete abuse protection
are still missing.

| Data | Purpose and key fields |
| --- | --- |
| Player account | Internal ID and the minimum data needed by the selected secure sign-in method. |
| Run | Unique run ID, player, difficulty, level ID, status, score, defeated and total targets, actual rewards; no time fields. |
| Official completion | Unique player–difficulty–level record referencing the first accepted winning run. |

- Compute the displayed percentage from saved integer `defeated / total`,
  rounded down; 100% means all targets. Snapshot the validated campaign's
  `contentHash` at run start to identify the content. It does not prove the
  player result or preserve the old campaign by itself. Configurable archival
  through the editor, campaign deploy tool and initial registration is locally
  testable. A runtime-derived reward-rule snapshot and hash-checked archive
  are locally tested with authenticated archival. Pre-upload archival remains
  optional. Reconciliation and transactional storage are locally tested
  against archived targets and rules, but there is no production results API yet.
  In the local account test, finishing a run durably saves and submits defeated
  target IDs and the reward-rule snapshot hash.
- Do **not** include `contentHash` in official-result uniqueness: a server
  campaign edit or FTP deploy must not create another official completion for
  the same player–difficulty–level. Editable `public/levels.json` remains the
  campaign source; result storage must not overwrite it.
- The server derives ownership from the authenticated player, not a
  client-supplied player ID. Handle the new run, unique first-victory entry
  and relevant server progression/reward changes in one transaction. A
  database uniqueness constraint protects against parallel first victories;
  the conflicting run cannot replace the existing official result.
- Repeating a network request with the same run ID must be idempotent: no
  duplicate run or rewards. Reject a different payload with the same ID. The
  client may retain a pending submission, but must not present it as a
  successful server save.
- Implement versioned PHP API and database migrations. Use a test database in
  development and separate server configuration, least privilege, backups
  and a restore test in production. Secrets must not enter the client,
  repository or public web directory.

### Accounts and trust

Use HTTPS, secure sessions, server-side authorization and input validation.
If password login is chosen, use modern individually salted password hashing,
login throttling and secure account recovery; cookie sessions also need CSRF
protection and appropriate `Secure`, `HttpOnly` and `SameSite` settings. Agree
player-data access, export/deletion and retention policies before release.

The game still runs client-side: submitted score, hits and duration do not by
themselves prove fair play. Database transactions and uniqueness prevent
duplicate crediting and replacement; they are **not complete anti-cheat**.
A trusted public leaderboard needs a separate verification approach.

## Offline and multiple devices: important limitation

- Preserve existing local progression, equipment and rewards during migration,
  but simply adding local and server balances can duplicate rewards. Allow
  import only into an empty account after preview and confirmation.
- An offline device cannot know whether another device has already won.
  Client clocks cannot prove the globally first victory across devices. The
  local result remains pending until server acceptance; on conflict, the first
  server-accepted victory is official. No acceptance timestamp is stored.
- Automatic retries are safe only with the retained run ID. On rejection or
  conflict, show which result is official, what happened to the pending one,
  and any reward/progression conflict. Do not silently discard local saves or
  unlocks. Offline account rewards remain pending and purchases require
  synchronization; reward conflicts follow the server rules above.

## Delivery order and verification

1. Decide the remaining email verification details.
   Mapping legacy saves to Easy is implemented in the local difficulty save model.
2. Design difficulty and result models together with
   [campaign steps 3–4](./scalable-replay-plan.en.md), preserving old credits,
   XP, equipment, unlocks and claims. Do not invent unknown historical
   percentages or scores for legacy saves.
3. Verify PHP/MySQL availability; add migrations, accounts and secure sessions,
   followed by a transactional run and official-result API.
4. Add client save states, approved synchronization and HU/EN/DE results and
   history UI. Keep the campaign file and editor separate.
5. Automated integration and manual tests, migration and restoration drills;
   before release run `pnpm verify` and the future separate PHP/MySQL tests.

**Minimum test matrix:** first 78% victory then 100% replay; another difficulty;
defeat and abort; two concurrent victories; repeated run ID with same/different
payload; network failure/retry; two devices and offline conflict; legacy save
and malformed data; edited campaign with the same level ID; access to another
player's data denied; backup restoration. Verify rewards are not duplicated
and results/language switching do not alter the official record.
