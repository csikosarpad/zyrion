# Backend: előkészítés és telepítés

[English](./SETUP.en.md) · [Futameredmények terve](../docs/run-results-plan.hu.md)

## Jelenlegi állapot

Az adatbázis-kapcsolat és az első, fióktáblát létrehozó migráció helyben
tesztelhető, ahogy a fiókadatok validálása, mentése, hitelesítése és a belépési
korlátozás, valamint a szerveroldali munkamenet alapja is. Nincs még
regisztrációs vagy bejelentkezési végpont, böngészős integráció, eredmény-API vagy éles telepítés. A meglévő
pályaszerkesztő API-ja és konfigurációja ettől független.

Ez az útmutató a projektben marad: a jelenlegi FTP-parancsok sem ezt, sem az új
adatbázis-kódot nem telepítik. Ne töltsd fel őket kézzel éles használatra, amíg
a későbbi verzió telepítési és visszaállítási lépései nem készülnek el.

## Tárhely ellenőrzése DirectAdminnal

1. A PHP beállításainál ellenőrizd a **webhely által használt** PHP-verziót és
   a `pdo_mysql` bővítményt. Ha a bővítmény nem látható, kérdezd meg a
   szolgáltatót. Ne helyezz ki nyilvános `phpinfo()` oldalt.
2. A phpMyAdminban futtasd: `SELECT VERSION();`, majd `SHOW ENGINES;`. Az
   InnoDB támogatása `YES` vagy `DEFAULT` legyen.
3. Az alkalmazásnak külön adatbázist és saját felhasználót készíts; a szükséges
   jogosultságokat a későbbi migrációk alapján kell meghatározni. Az ellenőrzéshez
   az alkalmazás felhasználójával futtasd: `SHOW GRANTS;`. Ne használj éles
   játékosadatokat teszteléshez.
4. Ellenőrizd a szolgáltatónál, hogy a PHP olvashat-e konfigurációt a nyilvános
   webkönyvtáron kívül. A jelszó nem kerülhet FTP-n közzétett könyvtárba,
   Gitbe, böngészőbe vagy naplóba. Belépési adatokat ne küldj beszélgetésben.

A kapcsolat jelenleg kizárólag `localhost` vagy `127.0.0.1` címet fogad el.
Ha a szolgáltató külön adatbázis-kiszolgálót ír elő, telepítés előtt külön,
tanúsítványt ellenőrző TLS-támogatás szükséges.

## Táblák létrehozása — jelenleg csak tesztelésre

**Éles adatbázison még ne futtasd:** a fiókkezelés és a teljes kiadási,
mentési és helyreállítási eljárás még nem készült el. Az alábbiak a jelenlegi
négy táblát hozzák létre, nem a teljes tervezett eredmény-API adatbázisát.

A DirectAdminban előbb hozz létre külön **tesztadatbázist** és hozzáférést.
Ellenőrizd a kiválasztott adatbázist és hogy egyik tábla sem létezik:

```sql
SELECT DATABASE();
SELECT TABLE_NAME FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('zyrion_accounts', 'zyrion_login_rate_limits', 'zyrion_account_sessions', 'zyrion_campaign_archive');
```

Ha a második lekérdezés bármelyik táblát visszaadja, állj meg és vizsgáld meg
az állapotot. A létrehozás nem ismételhető; a MariaDB DDL automatikusan
commitol, így hiba esetén a már létrejött táblák nem vonhatók vissza
tranzakcióval. Ne törölj adatot hibaelhárításként.

### phpMyAdmin: SQL bemásolása

1. Válaszd ki a tesztadatbázist, majd nyisd meg az **SQL** lapot.
2. A következő négy blokkot külön-külön, a megadott sorrendben futtasd.
   Hiba esetén ne folytasd a következővel.

**1. Fiókok** — [001-accounts.sql](./migrations/001-accounts.sql):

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

**2. Belépési korlátozások** — [002-login-rate-limits.sql](./migrations/002-login-rate-limits.sql):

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

**3. Munkamenetek** — [003-account-sessions.sql](./migrations/003-account-sessions.sql):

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

**4. Kampányarchívum** — [004-campaign-archive.sql](./migrations/004-campaign-archive.sql):

```sql
CREATE TABLE zyrion_campaign_archive (
    content_hash BINARY(32) NOT NULL,
    levels_json MEDIUMBLOB NOT NULL,
    PRIMARY KEY (content_hash)
) ENGINE=InnoDB;
```

Ezek a blokkok azonosak a hivatkozott migrációkkal. Változtatáskor a
migrációkat és mindkét nyelvű útmutatót együtt kell frissíteni.

### MySQL-parancssor: migrációs fájlok

Az SQL ugyanaz, mint fent. A következő példa a **helyi** Windows PowerShellben,
a projekt gyökeréből futtatható, ha a `mysql` kliens elérhető. A két helyőrzőt
cseréld a helyi tesztfelhasználó és tesztadatbázis nevére, a portot pedig a
helyi beállításra; a kliens minden
migrációnál külön bekéri a jelszót. A parancs hiba esetén megáll.
Az éles tárhelyen SSH nélkül a fenti phpMyAdmin-módszert használd.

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

Mindkét módszer után ellenőrizd a táblákat, az indexeket és az idegen kulcsot
a phpMyAdmin **Szerkezet** nézetében vagy az alábbi SQL-lel:

```sql
SHOW CREATE TABLE zyrion_accounts;
SHOW CREATE TABLE zyrion_login_rate_limits;
SHOW CREATE TABLE zyrion_account_sessions;
SHOW CREATE TABLE zyrion_campaign_archive;
```

A [kampányarchívum modulja](./lib/campaign-archive.php) tranzakcióban,
validálás után a `contentHash` alatt megőrzi a pontos `levels` JSON-t; olvasáskor
újra ellenőrzi a hash-t. Azonos tartalom nem hoz létre új bejegyzést. A
validálás nem igazolja, hogy a kampány megbízható forrásból származik:
archiválást csak a későbbi megbízható szerkesztési/telepítési folyamat végezhet.
A jutalomszabályok verziózása és a hiányzó verziójú offline futamok teljes
kezelése még nincs kész.

### Archiválás kipróbálása külön tesztkörnyezetben

1. Importáld a fenti migrációkat a tesztadatbázisba. A PHP `pdo_mysql`
   bővítménye és a PHP által olvasható, **webgyökéren kívüli** privát
   adatbázis-konfiguráció szükséges; kiindulás a
   [példakonfiguráció](./database-config.example.php). Titkot ne másolj a
   projektbe, webkönyvtárba vagy beszélgetésbe.
2. Külön tesztwebhelyen a szerkesztővégpont mellett a
   `lib/database.php` és `lib/campaign-archive.php` modulnak is elérhetőnek
   kell lennie az `api` alatt. A meglévő `deploy:api:ftp` csak a végpontot
   tölti fel, ezeket a modulokat **nem**.
3. A tesztwebhely szerkesztő-konfigurációjában a `campaign_archive_config`
   értéke legyen a privát konfiguráció abszolút szerveroldali útvonala.
   `null` vagy hiányzó kulcs esetén az archiválás **ki van kapcsolva**.
   A régi, még nem validált kampányt az archiválás bekapcsolása előtt kell
   migrálni; különben a mentés nem tudja archiválni a korábbi állapotot.
4. A kampányfrissítő telepítőhöz állítsd be a tesztwebhely HTTPS-címét
   `DEPLOY_PUBLIC_URL` és a szerkesztő tokenjét `DEPLOY_EDITOR_TOKEN` néven
   a helyi `.env.deploy.local` fájlban. Ne oszd meg a token értékét.
5. Próbálj menteni egy érvényes tesztkampányt. A szerver a régi és új
   változatot a fájl cseréje előtt archiválja; adatbázis- vagy validációs
   hiba esetén nem cseréli ki a fájlt. A kampányfrissítő parancs ugyanazt a
   HTTPS-végpontot használja, és csak az archívum igazolt rendelkezésre
   állásakor folytatja; nem tölti fel közvetlenül a meglévő kampányt.

Az első mentés előtti aktuális verziót is rögzíteni kell a fiókos játék
indítása előtt; ez a bootstrap, a jutalomszabályok verziózása és az ismeretlen
verziójú futamok kezelése még nincs kész. Kézi FTP-felülírás megkerüli a
védelmet, ezért nem használható. **Élesítés még nem jóváhagyott.**

## Helyi teszt Windows alatt

Az alábbiak a külön létrehozott helyi tesztkörnyezetre vonatkoznak; az éles
tárhelyet nem érik el.

1. Indítsd az adatbázist egy PowerShell-ablakban:

   ```powershell
   & "$env:LOCALAPPDATA\Zyrion\test-tools\start-db.ps1"
   ```

2. Egy másik ablakban, a projekt gyökeréből:

   ```powershell
   . "$env:LOCALAPPDATA\Zyrion\test-tools\use-php.ps1"
   php scripts\test-database.php "$env:LOCALAPPDATA\Zyrion\test-tools\database-test-config.php"
   php scripts\test-backend-integration.php "$env:LOCALAPPDATA\Zyrion\test-tools\database-test-config.php"
   pnpm run test:php
   ```

   Az első teszt csak a `zyrion_test` adatbázist fogadja el. Ideiglenes
   táblákon ellenőrzi a visszagörgetést, a fiók mentését, az egyediséget
   és a hitelesítést. Hibás adatbázisjelszóval a kapcsolatnak el kell buknia;
   a teszt ezt is ellenőrzi. A backend integrációs teszt egy véletlen nevű külön
   tesztadatbázist létrehoz, majd töröl; ehhez helyi adatbázis-létrehozási
   jogosultság kell. Ne futtasd éles kiszolgálón. A `test:php` a kampányvalidátor
   és a fiókadatok validálásának tesztjeit futtatja.
3. A teszt végén állítsd le az adatbázist:

   ```powershell
   & "$env:LOCALAPPDATA\Zyrion\test-tools\stop-db.ps1"
   ```

Másik helyi környezetben a [példakonfiguráció](./database-config.example.php)
másolata használható a webkönyvtáron és a projekten kívül. A privát példányba
kerülnek az adott **tesztadatbázis** adatai; a tesztnek annak elérési útját add meg.

## Fióktábla-migráció

Az [001-accounts.sql](./migrations/001-accounts.sql) a fiókok üres tábláját
hozza létre. Az adatbázis az azonos normalizált felhasználónév- és e-mail-kulcsot
elutasítja. A kulcsokat a helyben tesztelt validáló állítja elő; a regisztráció
és az e-mail megerősítésének végpontja még nincs megvalósítva. Az új cím `email_verified = 0` értékkel indul; a későbbi
alkalmazásnak a még nem megerősített fiók használatát is engednie kell.

## Fiókadatok szabályai

- A felhasználónév 3–32 karakter: angol betű, szám, `_` vagy `-`. Az
  egyediség kis- és nagybetűtől független, a megadott írásmód megmarad.
- Az e-mail-cím egyedisége kis- és nagybetűtől független; a pontok és `+`
  aliasok változatlanok. A validátor jelenleg ASCII-címeket fogad el,
  legfeljebb 254 bájtban; nemzetközi domain csak ASCII/Punycode alakban adható meg.
- A jelszó legalább 12 Unicode-kódpont, legfeljebb 72 UTF-8 bájt, NUL nélkül.
  A PHP `PASSWORD_DEFAULT` algoritmusával hash-eljük; az ellenőrzés a 72 bájtnál
  hosszabb bemenetet is elutasítja, hogy a bcrypt ne csonkíthassa észrevétlenül.
  Jelszót és hash-t nem szabad naplózni vagy a kliensnek visszaküldeni.

Ezek még nem jelentenek kész fiókkezelést: a munkamenet és a belépési
korlátozás HTTP-integrációja, a kérések védelme és az e-mailes helyreállítás
is szükséges.

Az adatbázis-műveletek a [fiókkezelő modulban](./lib/accounts.php) találhatók;
a fiók létrehozója a hívó által indított tranzakciót igényel, és sem jelszót,
sem hash-t nem ad vissza. A hitelesítés is csak azonosítót, felhasználónevet
és megerősítési állapotot ad vissza, hibás adatokra `null` értéket.
Ismeretlen névnél külön, az aktuális PHP `PASSWORD_DEFAULT` szerint előállított
dummy hash szükséges; ezt a későbbi kiszolgálókonfigurációnak kell biztosítania
és algoritmusváltozáskor cserélnie. A dummy ellenőrzés önmagában nem
időzítési támadások elleni garancia. Adatbázishibát vagy hash-t soha ne küldj
közvetlenül a kliensnek.

## Belépési korlátozás

A [002-login-rate-limits.sql](./migrations/002-login-rate-limits.sql) az első
migráció utáni üres korlátozási táblát hozza létre. A
[belépési modul](./lib/login.php) 15 percen belüli 5 sikertelen próbálkozás
után a nevet, 30 után az IP-címet tiltja 15 percre, az utolsó sikertelen
próbálkozástól számítva. A következő próbálkozás már várakozást kap. A
sikeres belépés csak az adott név számlálóját törli, a közös IP-jét nem.
Ismeretlen névre is ugyanígy számol. A két számláló tranzakcióban, zárolással
frissül; a párhuzamossági teszt a határokat ellenőrzi.

A táblába nem nyers név vagy IP, hanem külön titkos kulccsal képzett HMAC kerül.
A leendő szervernek külön, véletlenül generált, legalább 32 bájtos kulcsot kell
biztonságosan tárolnia a webkönyvtáron kívül; minden kiszolgálófolyamat ugyanazt
használja. A kulcs cseréje a korábbi korlátozásokat érvényteleníti.
A lejárt rekordokból belépésenként legfeljebb 100 törlődik; forgalom nélkül a
régi rekordok megmaradhatnak. Az adatmegőrzést és takarítást élesítés előtt
külön rendezni kell.

A kliens IP-jét a későbbi végpont csak megbízható szerverváltozóból veheti;
önkényes `X-Forwarded-For` fejlécet nem fogadhat el. Proxy mögött előbb külön
megbízhatóproxy-beállítás szükséges. Nyilvános végpont és biztonságos HTTP-
hibakezelés még nincs; az éles PHP `display_errors=Off` és
`zend.exception_ignore_args=On` beállítást igényel. Nyers adatbázishibát,
jelszót, hash-t vagy személyes adatot ne naplózz és ne küldj a kliensnek.

## Munkamenetek

A [003-account-sessions.sql](./migrations/003-account-sessions.sql) és a
[munkamenet-modul](./lib/sessions.php) a 30 napos maximális és 7 napos
tétlenségi lejáratot valósítja meg. A szerver adatbázisórát használ; az
érvényes kérés a tétlenségi időt legfeljebb az eredeti maximális lejáratig
kitolja. Csak a véletlen munkamenet- és CSRF-token hash-e tárolódik. A törölt
fiók munkameneteit az adatbázis törli.

A létrehozás és ellenőrzés hívói tranzakciót igényelnek. A hívó az ellenőrzést
és a védett műveletet ugyanabban a tranzakcióban végezze, majd commitoljon vagy
hiba esetén rollbackeljen. A CSRF-token cseréjét csak szigorúan ellenőrzött,
azonos eredetű kérés után szabad meghívni; a modul önmagában nem ellenőrzi az
HTTP-eredetet. A lejárt munkamenetekhez van legfeljebb 100 rekordos
`cleanup_account_sessions` művelet, de automatikus ütemezés még nincs.

A `login_account` opcionális utolsó `true` argumentummal sikeres hitelesítéskor
ugyanabban a tranzakcióban hoz létre munkamenetet. A sikeres eredmény `session`
mezője tartalmazza a tokeneket; sikertelen vagy korlátozott belépés nem hoz
létre munkamenetet. Munkamenet-létrehozási hiba esetén a belépési tranzakció
visszagördül. A hívó feladata a tokenek biztonságos HTTP-kezelése.

A későbbi HTTP-rétegnek HTTPS-t, `Secure`, `HttpOnly`, `SameSite` sütit,
helyes útvonalat, CSRF- és eredetellenőrzést, valamint kijelentkezéskori
visszavonást kell biztosítania. Ne naplózz vagy küldj beszélgetésbe tokent,
hash-t vagy jelszót. A `.gitignore` nem véd FTP-feltöltés vagy közvetlen webes
hozzáférés ellen: az éles titkoknak a nyilvános webkönyvtáron kívül kell lenniük.

## Kiadás előtt

Külön szükséges az éles konfiguráció és jogosultságok ellenőrzése, a további
migrációk és API elkészítése, biztonsági mentés és helyreállítási próba, majd a pontos
FTP-s telepítési és visszaállítási sorrend dokumentálása. Ezek még nincsenek kész.
