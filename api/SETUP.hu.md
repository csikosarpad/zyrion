# Telepítés lépésről lépésre és backend-előkészítés

[English](./SETUP.en.md) · [Futameredmények terve](../docs/run-results-plan.hu.md)

## Kezdőbarát útmutató — itt kezdd

**Fontos:** jelenleg a játék **vendégmódú változata telepíthető élesre**.
A fiókos belépés és szerveres mentés még csak helyben tesztelhető.
Az útmutató követése nem kapcsolja be ezeket élesben; ehhez még programozási
munka szükséges. A helyi tesztkorlátozásokat ne kapcsold ki a szerveren.

| Mit szeretnél? | Melyik részt kövesd? | Mi lesz az eredmény? |
| --- | --- | --- |
| A meglévő éles játék frissítése | A rész, 1–8. lépés | Új játékverzió, helyi böngészős mentéssel, fiókos belépés nélkül. |
| Első telepítés új tárhelyre | A rész, külön jelölt első telepítési eltéréssel | Vendégjáték HTTPS-en; a pályaszerkesztő külön telepítés. |
| Fiókos mentés élesítése | B rész | Előkészítési lista és kötelező megállási pont; még nem végrehajtható éles telepítés. |
| Helyi fiókpróba vagy fejlesztői részletek | Az útmutató további részei | Elkülönített teszt; nem éles játékosadatokkal. |

### A. A játék telepítése fiókos belépés nélkül

#### 1. Nyisd meg a projektet és ellenőrizd az eszközöket

1. A VS Code-ban nyisd meg a `zyrion` projektmappát.
2. Válaszd a **Terminal → New Terminal** menüpontot, PowerShell terminállal.
3. Az alábbi parancsokat a projekt gyökeréből futtasd: ez az a mappa, ahol
   a [package.json](../package.json) található.

   ```powershell
   node --version
   pnpm --version
   python --version
   ```

Node.js 22.18 vagy újabb és Python 3.12 szükséges. A pnpm pontos verzióját
a `package.json` `packageManager` mezője adja meg. Ha valamelyik parancs
nem található, előbb telepítsd az adott eszközt a hivatalos útmutatója szerint:
[Node.js](https://nodejs.org/en/download),
[pnpm](https://pnpm.io/installation),
[Python](https://www.python.org/downloads/).
Utána nyiss új terminált. Ezek a saját gépedre kellenek; a statikus játékhoz
nem kell Node.js vagy Python a tárhelyre.

**Minden alábbi parancs után ellenőrizd az eredményt. Hiba esetén állj meg,
ne futtasd a következő lépést.**

#### 2. Telepítsd a projekt függőségeit

Első előkészítéskor, illetve megváltozott függőséglista esetén:

```powershell
pnpm install --frozen-lockfile
```

```powershell
python -m pip install -r scripts\requirements.txt
```

A böngészőtesztek első futtatása előtt:

```powershell
pnpm exec playwright install --only-shell chromium
```

Ezek nem töltenek fel játékot, és nem hoznak létre éles adatbázist.

#### 3. Készíts biztonsági másolatot a szerverről

1. DirectAdmin fájlkezelővel vagy FTPS-klienssel keresd meg a jelenlegi játék
   mappáját, például `/public_html/zyrion`.
2. A teljes jelenlegi mappát töltsd le egy külön, nem nyilvános mentési
   helyre. Ellenőrizd, hogy az `index.html`, `assets` és `levels.json`
   valóban szerepel a másolatban. A mentés tartalmazhat privát konfigurációt;
   ne töltsd Gitbe, és ne oszd meg.
3. Az eredeti szervermappából semmit ne törölj.

A feltöltő **nem készít automatikus teljes biztonsági mentést**.
Első telepítésnél, ha még nincs játék a célmappában, ez a mentés nem szükséges.
A böngészőben tárolt vendégmentés nem része a szerver másolatának.

#### 4. Állítsd be a feltöltés adatait

Ha a projekt gyökerében már létezik `.env.deploy.local`, azt ellenőrizd;
**ne írd felül a mintával**. Ha még nincs, futtasd:

```powershell
Copy-Item -LiteralPath '.env.deploy.example' -Destination '.env.deploy.local'
```

Nyisd meg a létrejött fájlt a VS Code-ban. A
[minta](../.env.deploy.example) mezőit a tárhelyszolgáltatótól kapott adatokkal
töltsd ki:

| Mező | Mit írj bele? |
| --- | --- |
| `FTP_HOST` | A tanúsítványhoz tartozó FTPS-szervernév; ne találomra választott IP-cím legyen. |
| `FTP_USER` | A tárhelyhez kapott FTP-felhasználónév. |
| `FTP_PASSWORD` | Hagyd üresen; feltöltéskor rejtetten bekéri a terminál. |
| `FTP_REMOTE_DIR` | A játék szerveroldali mappája, például `/public_html/zyrion`. Az utolsó mappanév kötelezően `zyrion`. |
| `FTP_SECURE` | Általában `true`; implicit FTPS-nél `implicit`, a szolgáltató útmutatója szerint. Tanúsítványhiba miatt ne válts titkosítatlan FTP-re. |
| `FTP_PORT` | Csak ha a szolgáltató külön megadja; a mintában megjegyzésként szerepel. |
| `DEPLOY_PUBLIC_URL` | A játék tényleges HTTPS-címe, záró `/` jellel. A minta címét cseréld a sajátodra, ha másik webhelyre telepítesz. |

A `DEPLOY_EDITOR_TOKEN` normál játékfrissítéshez nem szükséges.
Jelszót és tokent ne küldj beszélgetésben, és ezt a privát fájlt ne töltsd
fel a webhelyre vagy Gitbe.

#### 5. Ellenőrizd és építsd meg a játékot

```powershell
pnpm verify
```

**Várt eredmény:** a parancs hiba nélkül befejeződik. Lefut a build és az
automatizált tesztcsomag, az éles fájlok a `dist` mappába kerülnek.
Ez még nem telepítés. Ha bármelyik ellenőrzés hibás, ne folytasd.

A production buildhez később külön is használható a `pnpm run build`,
de ez önmagában nem futtatja a teljes tesztcsomagot.

#### 6. Nézd meg, mit töltene fel

Meglévő telepítés frissítésénél:

```powershell
pnpm run deploy:ftp:only --dry-run
```

A parancs bejelentkezik a szerverre és listáz, de nem módosít fájlt.
Ellenőrizd a célmappát. A meglévő `levels.json` megtartását kell jeleznie.
Ez a szerveren szerkesztett pályalistát védi. A próbafutás nem ellenőrzi
az írási jogosultságot és nem helyettesíti a böngészős próbát.

**Első telepítés:** ha a cél `zyrion` mappa és almappái még nincsenek
előkészítve, a következő lépés első telepítési parancsát használd.
A hiányzó mappák létrehozását a próbafutás nem tudja igazolni. Ha a
célmappa már létezik, de hiányzik belőle a `levels.json`, a telepítő leáll:
előbb külön ellenőrzött kezdeti kampány kell, ne kerüld meg a védelmet.

#### 7. Töltsd fel az ellenőrzött buildet

Meglévő telepítés frissítése:

```powershell
pnpm run deploy:ftp:only
```

Csak **első telepítéshez**, hiányzó célmappák létrehozásával, helyette:

```powershell
pnpm run deploy:ftp:only --create-target
```

A cél szülőmappájának már léteznie kell. A két parancs közül csak a helyzetedhez
illőt futtasd. Az 5. lépés óta ne módosítsd a forrásokat; módosítás esetén
onnan kezdd újra az ellenőrzést.

**Ne add hozzá a `--update-levels` vagy `--prune-assets` kapcsolót.**
A normál feltöltés megőrzi a meglévő kampányt és backendfájlokat; az első
telepítés a hiányzó új célmappába a build kampányát is felteszi. Ez a folyamat
nem telepít pályaszerkesztőt, PHP-fiók-API-t vagy adatbázist.
A pályaszerkesztő első telepítéséhez külön
[útmutató](../docs/level-editor.hu.md) tartozik.

**Várt eredmény:** a feltöltő jelzi, hogy az élő cím a friss `index.html`
fájlt szolgálja ki, majd sikerrel befejeződik. Ha a feltöltés után hibát jelez,
az már részben vagy egészben módosult szervert is jelenthet; ne feltételezd,
hogy minden automatikusan visszaállt.

#### 8. Ellenőrizd a webhelyet, és tudd, hogyan állsz vissza

1. Nyisd meg a beállított HTTPS-címet. Szükség esetén `Ctrl+F5`-tel frissíts;
   **ne töröld a webhely adatait**, mert ezzel a helyi vendégmentés is elveszhet.
2. Ellenőrizd a hangárt, a pályalistát, a nyelvváltást és a hangbeállításokat.
3. Indíts egy rövid játékot. Telefonon is ellenőrizd a megjelenést.
4. Ugyanabban a böngészőben nézd meg, hogy a korábbi haladás megmaradt-e.
   Másik domain, protokoll vagy böngésző nem veszi át automatikusan a mentést.
5. Vendégmódú éles kiadásban nem várható fiókos bejelentkezés.

Ha vissza kell állni: a 3. lépésben lementett frontend `assets` fájljait
és további frontendfájljait töltsd vissza FTPS-sel, az `index.html`-t utoljára.
A kampányt, `api`, `lib`, `.htaccess` és privát konfigurációs fájlokat
frontend-visszaállításkor ne írd felül. Ne törölj új asseteket hibaelhárításként.
Ez a böngésző vendégmentését nem állítja vissza; ha az új verzió már
mentésformátumot változtatott, a visszafelé kompatibilitást külön ellenőrizni kell.
Frissítsd és ellenőrizd újra az oldalt. Adatbázisos fiókkiadáshoz ez a
frontend-visszaállítás önmagában nem lesz elegendő.

### B. Fiókos élesítés — előkészítés és megállási pont

Ezt a részt akkor olvasd, ha a belépést és szerveres mentést is szeretnéd.
**A további SQL-példákat most ne futtasd éles adatbázison.**

1. **Ellenőriztesd a tárhelyet:** HTTPS, 64 bites PHP 8.2 vagy újabb,
   `pdo_mysql`, `mbstring`, `openssl`, InnoDB-képes MySQL/MariaDB és
   a webkönyvtáron kívül tárolható, PHP-ból olvasható konfiguráció szükséges.
   A webhely PHP-beállításai számítanak, nem csak a saját gépedéi.
2. **Különítsd el a próbát:** a szolgáltatóval készíttess külön tesztwebhelyet
   és tesztadatbázist, valódi játékosadatok nélkül. Ez önmagában még nem
   teszi telepíthetővé a csak loopbacken működő helyi fiókvégpontot.
3. **Készítsd elő a hozzáféréseket:** külön alkalmazás-adatbázisfelhasználó,
   privát konfiguráció helye, SMTP-hozzáférés, biztonsági mentés és annak
   visszaállítási lehetősége. A titkokat csak saját privát helyen tárold.
4. **Itt állj meg.** A következő feladatokat még a programban és a
   telepítőben kell elkészíteni, nem a tárhely kezelőfelületén:
   - Éles HTTPS fiók-, beállítás-, haladás- és eredmény-API; biztonságos
     sütik, eredet-/CSRF-ellenőrzés, korlátozások és hibakezelés.
   - Jelszó-helyreállítási oldal és végpont, valódi SMTP-kézbesítési próba.
   - A teljes migrációs sorrend, PHP-függőségek, közös szabályok és
     kampány-/jutalomarchívumok éles telepítése, verzióegyeztetése.
   - Production fiókfelület és az éles API bekötése. A `VITE_LOCAL_ACCOUNT=1`
     **nem** teszi elérhetővé production buildben a helyi tesztfelületet.
   - Tesztwebhelyes többeszközös, offline és hibahelyzeti ellenőrzés,
     adatbázis-mentési és visszaállítási próba, végleges élesítési sorrend.

**A fiókos telepítés csak ezek elkészülte és ellenőrzése után folytatható.**
Nincs olyan jelenlegi parancs vagy konfigurációs kapcsoló, amely ezt a hiányzó
fejlesztést pótolná. A következő fejezetek műszaki és helyi tesztelési
referenciák, nem a fenti lépések után végrehajtandó éles migrációk.

## Jelenlegi állapot

Az adatbázis-kapcsolat és az első, fióktáblát létrehozó migráció helyben
tesztelhető, ahogy a fiókadatok validálása, mentése, hitelesítése és a belépési
korlátozás, valamint a szerveroldali munkamenet alapja is. A kizárólag helyi
teszthez készült fiókvégpont és bejelentkezési felület már kipróbálható;
nyilvános fiók-API, eredmény-API és éles telepítés még nincs. A meglévő
pályaszerkesztő API-ja és konfigurációja ettől független.

A fiókbekötés hátralévő feladatait és az elfogadott vendég/szinkronizálási
szabályokat a [futameredmények terve](../docs/run-results-plan.hu.md#fiókbekötés-hátralévő-munka--2026-12-14)
foglalja össze. A lenti SQL jelenleg helyi vagy elkülönített tesztkörnyezethez
való; a későbbi eredménytáblákat még nem tartalmazza.

A külön [008-as migráció](./migrations/008-account-settings.sql) és a
[beállításkezelő](./lib/account-settings.php) egyelőre csak belső, tesztelhető
alap: a nyelvet, némítást és két hangerőt munkamenet- és CSRF-ellenőrzéssel,
tranzakcióban kezeli. Az ütközésvizsgálat revízióhoz kötött, a tulajdonost
a munkamenet adja. Belépéskor a felület automatikusan betölti a mentett
beállításokat; mentés nélkül a belépéskori nyelv és hangbeállítás marad.
Külön betöltés és mentés is elérhető; ütközésnél nem írja felül az újabb verziót. Az alábbi hét táblához külön,
kizárólag tesztkörnyezetben telepíthető a 008-as migráció; éles használatra
ez még nem kész.

A 009–013-as migráció, a [futamkezelő](./lib/account-runs.php) és a
[haladáskezelő](./lib/account-progress.php) a helyi fióktesztben már össze van
kötve a játékkal. A felszerelés árait és korlátait a PHP és TypeScript közös
[szabályfájlból](../src/shared/shopRules.json) olvassa, így ugyanazokat a korlátokat alkalmazzák.
Ezeket a lenti SQL nem telepíti; éles eredmény-API és telepítés még nincs.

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
hét táblát hozzák létre, nem a teljes tervezett eredmény-API adatbázisát.

A DirectAdminban előbb hozz létre külön **tesztadatbázist** és hozzáférést.
Ellenőrizd a kiválasztott adatbázist és hogy egyik tábla sem létezik:

```sql
SELECT DATABASE();
SELECT TABLE_NAME FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('zyrion_accounts', 'zyrion_login_rate_limits', 'zyrion_account_sessions', 'zyrion_campaign_archive', 'zyrion_reward_rules_archive', 'zyrion_password_resets', 'zyrion_password_reset_rate_limits');
```

Ha a második lekérdezés bármelyik táblát visszaadja, állj meg és vizsgáld meg
az állapotot. A létrehozás nem ismételhető; a MariaDB DDL automatikusan
commitol, így hiba esetén a már létrejött táblák nem vonhatók vissza
tranzakcióval. Ne törölj adatot hibaelhárításként.

### phpMyAdmin: SQL bemásolása

1. Válaszd ki a tesztadatbázist, majd nyisd meg az **SQL** lapot.
2. A következő hét blokkot külön-külön, a megadott sorrendben futtasd.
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

**5. Jutalomszabály-archívum** — [005-reward-rules-archive.sql](./migrations/005-reward-rules-archive.sql):

```sql
CREATE TABLE zyrion_reward_rules_archive (
    content_hash BINARY(32) NOT NULL,
    rules_json BLOB NOT NULL,
    PRIMARY KEY (content_hash)
) ENGINE=InnoDB;
```

**6. Jelszó-helyreállítás** — [006-password-resets.sql](./migrations/006-password-resets.sql):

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

**7. Helyreállítási korlátozások** — [007-password-reset-rate-limits.sql](./migrations/007-password-reset-rate-limits.sql):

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

Mindkét módszer után ellenőrizd a táblákat, az indexeket és az idegen kulcsot
a phpMyAdmin **Szerkezet** nézetében vagy az alábbi SQL-lel:

```sql
SHOW CREATE TABLE zyrion_accounts;
SHOW CREATE TABLE zyrion_login_rate_limits;
SHOW CREATE TABLE zyrion_account_sessions;
SHOW CREATE TABLE zyrion_campaign_archive;
SHOW CREATE TABLE zyrion_reward_rules_archive;
SHOW CREATE TABLE zyrion_password_resets;
SHOW CREATE TABLE zyrion_password_reset_rate_limits;
```

A [kampányarchívum modulja](./lib/campaign-archive.php) tranzakcióban,
validálás után a `contentHash` alatt megőrzi az RFC 8785 szerinti kanonikus
`levels` JSON-t; olvasáskor újra ellenőrzi a hash-t. A korábbi kanonikus
bejegyzések továbbra is használhatók, azonos tartalom nem hoz létre új bejegyzést. A
validálás nem igazolja, hogy a kampány megbízható forrásból származik:
archiválást csak a későbbi megbízható szerkesztési/telepítési folyamat végezhet.
A [jutalomszabály-archívum](./lib/reward-rules-archive.php) tranzakcióban
tárolja és hash alapján ellenőrzi a pontos generált JSON-t, a záró újsorral
együtt. A pillanatképet a futásidejű konfigurációból a
`pnpm run generate:reward-rules` készíti; a build ellenőrzi az egyezést.
Értékváltozáskor újra kell generálni, algoritmusváltozáskor pedig új,
visszafelé kompatibilis verziókezelés is szükséges. A validálás itt sem
bizonyít megbízható eredetet: csak a megbízható üzemeltető archiválhat.
Az archiválás csak külön kérésre történik. Az ismeretlen verziójú offline
futamok függőben tartása a helyi fióktesztben működik; éles eredmény-API még nincs.

A [szerveres újraszámoló](./lib/run-reconciliation.php) helyi tesztalap:
64 bites PHP-t igényel, az archív kampányban szereplő célpontokat és a
szerveroldali igényeket használja, ismeretlen hash esetén nem számol. Még
nincs nyilvános éles végpontja. A helyi fiókteszt
[futamkezelője](./lib/account-runs.php) a futamot, a jutalmat és az igényeket
együtt, zárolással és tranzakcióban menti. A
kliens által jelentett megsemmisítések ettől nem válnak hiteles bizonyítékká.

A [jelszó-helyreállítási alap](./lib/password-resets.php) csak tokenhash-t
tárol, 60 percig érvényes, egyszer használható tokent ad, és sikeres
jelszócsere esetén az összes fiókos munkamenetet visszavonja. Az új token
érvényteleníti az előzőt; a változások tranzakcióban visszagörgethetők.
A [kérelemkorlátozó](./lib/password-reset-limits.php) külön táblában,
HMAC-azonosítókkal legfeljebb 5 címenkénti és 30 IP-nkénti kérést enged
15 percenként. A HMAC-hoz külön, véletlen, legalább 32 bájtos, minden
szerverfolyamatban azonos kulcs kell a webgyökéren kívül; cseréje
érvényteleníti a korábbi korlátozásokat. IP-ként a közvetlen kapcsolat címét
használd, proxy mögött csak kifejezetten megbízható proxy konfigurálása után
fogadj el továbbított címet. A [belső előkészítő](./lib/password-recovery.php)
a lejárt sorokat tranzakción kívül takarítja, a korlátozást és a token
kiadását közös tranzakcióban kezeli. Az elutasított
vagy ismeretlen című kérelmek számlálóit is menti. A visszaadott cím és token
csak belső kézbesítésre szolgál, válaszba vagy naplóba nem kerülhet. A
kézbesítés a tranzakció után történjen, SMTP-hiba ne vonja vissza a kérelmet.
A későbbi nyilvános válasz tartalma és időzítése se árulja el, létezik-e a cím
vagy melyik korlát lépett életbe; ehhez még biztonságos kézbesítési megoldás
szükséges. A nyilvános végpont
és a tényleges SMTP-kézbesítés még nincs kész. Tokent vagy SMTP-jelszót ne
tegyél Gitbe, webgyökérbe, naplóba vagy beszélgetésbe.

### Kampányvalidálási függőségek

A PHP-kampánymentés és -archiválás PHP 8.2 vagy újabb verziót, `mbstring`
bővítményt és az `api/composer.lock` szerinti Composer-csomagokat igényli.
Helyben engedélyezd az `mbstring` és `openssl` bővítményt, majd futtasd:

```powershell
composer --working-dir=api install --no-dev --no-scripts --no-plugins
pnpm run test:php
```

Éles környezetben telepítsd vagy másold a teljes létrejött `api/vendor`
könyvtárat a webgyökéren kívülre, és a webes PHP-folyamat megbízható
környezetében állítsd be a `ZYRION_COMPOSER_AUTOLOAD` változót a másolt
`vendor/autoload.php` abszolút útvonalára. A PHP-nak olvasnia kell ezt a
könyvtárat; ne legyen nyilvánosan letölthető. E beállítás nélkül csak a helyi
`api/vendor/autoload.php` az alapértelmezés, fejlesztési célra. Az új PHP
végpont feltöltése előtt ellenőrizd a webes PHP-verziót, bővítményt és
környezeti változót; az FTP-parancs nem telepíti a függőségeket. Hiányukban
a mentés 503 hibával leáll. Az opcionális archívum külön tesztkörnyezethez
tartozó további moduljait az alábbi leírás szerint külön kell telepíteni.

### SMTP kipróbálása helyben

1. A fejlesztői PHP-ban engedélyezd az `openssl` bővítményt, és telepítsd a
   [Composer](https://getcomposer.org/download/) eszközt. Az `api/composer.lock`
   rögzíti a csomagok verzióját és licencét; a telepítéshez `mbstring` is kell.
2. A projekt gyökeréből futtasd:

   ```powershell
   composer --working-dir=api install --no-dev --no-scripts --no-plugins
   pnpm run test:smtp
   ```

   A teszt ideiglenes tanúsítványt és kizárólag helyi ál-SMTP-szervert használ;
   nem küld valódi levelet. Ellenőrzi a három nyelvet, a STARTTLS/SMTPS
   kapcsolatot, valamint a hibás tanúsítvány és a titkosítás nélküli kapcsolat
   elutasítását.
3. A [minta](./smtp-config.example.php) a későbbi privát SMTP-konfiguráció
   mezőit mutatja. Éles adat csak a webgyökéren kívül lehet; a Git-kizárás
   önmagában nem hozzáférés-védelem. A szerveroldali függőségeket és a
   Composer autoloaderét is a webgyökéren kívül kell telepíteni és megbízható
   konfigurációból betölteni; ez a bekötés még nem készült el.
4. A `reset_url` rögzített HTTPS-cím; a token a `#token=...` fragmentumba
   kerül, így nem része a webkiszolgálóhoz küldött URL-nek. A későbbi oldal
   távolítsa el a fragmentumot a böngésző címéből, ne töltsön külső
   erőforrásokat és ne naplózza a tokent. A jelszó-helyreállítási oldal,
   végpont, a korlátozás HTTP-integrációja és éles SMTP-próba még hiányzik.

### Jutalomszabályok archiválása külön tesztkörnyezetben

1. Hozd létre az ötödik táblát is a fenti tesztadatbázisban. Állítsd be az
   alábbi kampányarchiválási rész szerint a webgyökéren kívüli privát
   adatbázis-konfigurációt és az editor tokent.
2. A tesztwebhely `api` könyvtárába másold fel az
   [archive-reward-rules.php](./archive-reward-rules.php),
   [save-levels.php](./save-levels.php), [database.php](./lib/database.php) és
   [reward-rules-archive.php](./lib/reward-rules-archive.php) fájlokat a
   megfelelő `lib` alkönyvtárral. A szerveren lévő `config.php` és a privát
   adatbázis-konfiguráció nem része a feltöltésnek; ne írd felül őket.
3. A helyi `.env.deploy.local` fájlban add meg a tesztwebhely HTTPS-címét
   `DEPLOY_PUBLIC_URL` néven, záró `/` jellel, és a szerkesztő tokenjét
   `DEPLOY_EDITOR_TOKEN` néven. A fájlt ne tedd közzé.
4. A projekt gyökeréből futtasd:

   ```powershell
   pnpm run validate:reward-rules
   pnpm run archive:reward-rules
   ```

   A második parancs is ellenőrzi a pillanatképet, majd hitelesített
   HTTPS-kérést küld, és összeveti a szerver által visszaadott hash-t a helyi
   fájl hash-ével. Ismétlése nem hoz létre új sort. Hibánál állj meg; ne
   helyettesítsd kézi adatbázis-írással vagy kliensoldalról küldött adattal.
5. Szabályérték-változtatás **előtt** archiváld a régi buildhez tartozó
   pillanatképet. A módosítás után futtasd a `pnpm run generate:reward-rules`
   parancsot, majd archiváld az újat is; csak sikeres ellenőrzés után
   telepítsd az új buildet. Tesztkörnyezetben az új build archiválását és
   feltöltését egyben is kérheted: `pnpm run deploy:ftp --archive-reward-rules`.
   A feltöltés archívumhiba esetén nem indul el; a már felépített buildet
   használó `deploy:ftp:only --archive-reward-rules` ellenőrzi a forrás és a
   build pillanatképének egyezését. A `--dry-run` nem teszteli a HTTPS-kérést.
   A kapcsoló használata egyelőre opcionális; eredményszinkronizálás előtt
   kötelezővé kell tenni.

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
5. Az aktuális szerveres kampányt fájlcsere nélkül archiválhatod:

   ```powershell
   node scripts\deploy-ftp.mjs --archive-current
   ```

   A parancs a szerverfájlt tölti le, és ellenőrzi, hogy a szerver közben
   nem módosította. Ismételhető; ütközésnél állj meg és próbáld újra.
6. Próbálj menteni egy érvényes tesztkampányt. A szerver a régi és új
   változatot a fájl cseréje előtt archiválja; adatbázis- vagy validációs
   hiba esetén nem cseréli ki a fájlt. A kampányfrissítő parancs ugyanazt a
   HTTPS-végpontot használja, és csak az archívum igazolt rendelkezésre
   állásakor folytatja; nem tölti fel közvetlenül a meglévő kampányt.

Az aktuális verziót a fiókos játék indítása előtt rögzíteni kell. A
jutalomszabály-archívum és az ismeretlen verziójú futamok függőben tartása
helyben tesztelhető, de a feltöltés előtti kötelező éles archiválás még nincs kész.
Kézi FTP-felülírás megkerüli a védelmet, ezért nem használható.
**Élesítés még nem jóváhagyott.**

## Helyi teszt Windows alatt

Az alábbiak a külön létrehozott helyi tesztkörnyezetre vonatkoznak; az éles
tárhelyet nem érik el.

### Fiókfelület kipróbálása

Ezen a gépen a külön `zyrion_test_account_dev` adatbázis konfigurációja a webgyökéren kívüli
`%LOCALAPPDATA%\Zyrion\test-tools\database-account-dev-config.php`.
A lenti előkészítő a hiányzó fiók-, archívum-, haladás- és felszereléstáblákat
hozza létre, a meglévő fiókok és mentések törlése nélkül. A jelenlegi kampányt
és jutalomszabályokat megbízható szerverfájlból archiválja.
A fiókvégpont csak kifejezett engedélyezéssel, loopback címen, azonos eredetről
és `zyrion_test_` kezdetű helyi adatbázissal működik. **Nem éles API, ne
telepítsd szerverre.** A jelszó-helyreállítás és a félbehagyott futam pontos
folytatása még nem készült el; a vendégmentés helyi marad.

Indítsd az adatbázist az alábbi 1. lépés szerint, majd egy második terminálban:

```powershell
. "$env:LOCALAPPDATA\Zyrion\test-tools\use-php.ps1"
php -d extension=mbstring scripts\prepare-local-account.php "$env:LOCALAPPDATA\Zyrion\test-tools\database-account-dev-config.php"
# Csak sikeres előkészítés után indítsd a kiszolgálót.
$env:ZYRION_LOCAL_ACCOUNT = '1'
$env:ZYRION_LOCAL_ACCOUNT_CONFIG = "$env:LOCALAPPDATA\Zyrion\test-tools\database-account-dev-config.php"
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
$env:ZYRION_LOCAL_ACCOUNT_RATE_KEY = [BitConverter]::ToString($bytes).Replace('-', '')
php -d extension=mbstring -S 127.0.0.1:18888 scripts\local-account-router.php
```

Egy harmadik terminálban futtasd, majd nyisd meg a Vite által kiírt helyi címet:

```powershell
$env:VITE_LOCAL_ACCOUNT = '1'
pnpm dev
```

A hangárban a **Bejelentkezés** gombbal regisztrálhatsz és bejelentkezhetsz.
Belépéskor automatikusan aktiválódik a külön fiókos haladás, a **Játék a fiókkal**
gomb külön megnyomása nélkül; semmit nem másolunk át a vendégmentésből.
A **Vissza vendégmódba** vagy kijelentkezés visszaállítja a
vendégmentést. A kiválasztott fiók a következő megnyitáskor visszatöltődik.
A győzelmet, vereséget, kreditet, XP-t, pályafeloldást és felszerelést a szerver
őrzi; a függő futamok külön helyi sorban maradnak hálózati hiba esetén.
Automatikus újrapróbálás történik kapcsolódáskor és 30 másodpercenként a
hangárban; kézi **Szinkronizálás / újrapróbálás** is elérhető. Függő
jutalom nem költhető el. Ismételt futam-ID nem okoz újabb jóváírást.
Másik eszközön elfogadott eredménnyel való eltérésnél látható a becsült és
jóváírt jutalom; a vásárlási revízióütközés külön szinkronizálást igényel.
Első offline használathoz előzőleg betöltött helyi fiókmentés kell.
Vendégimport és pontos futamfolytatás még nincs; a fiókos játék csak helyben
tesztelhető, nem éles kiadás.
A nyelvet, némítást és mindkét hangerőt belépéskor a mentett fiókbeállításra
állítjuk. Ha még nincs mentett beállítás, a belépéskori nyelv és hangbeállítás
marad. A kiválasztott fiók munkamenetének visszaállítása is betölti a mentett
beállításokat. Külön gombbal továbbra is lehet menteni és betölteni. Két munkamenet
közötti ütközésnél előbb be kell tölteni az aktuális fiókbeállításokat.
Az automatizált HTTP- és böngészőteszt külön, véletlen nevű adatbázist használ:

```powershell
pnpm run test:account:local "$env:LOCALAPPDATA\Zyrion\test-tools\database-test-config.php"
```

A tesztadatbázisokat ne használd éles játékosadatokhoz. A helyi kiszolgálókat
Ctrl+C állítja le; az adatbázis leállítása más helyi teszteket is érinthet.

A jelen gépen a `127.0.0.1:13316` MariaDB-ben létrejött a külön `zyrion_local`
adatbázis az 001–007 migrációkkal, valamint az akkori kampány és jutalomszabályok
archív példányával. Privát konfigurációja a
`%LOCALAPPDATA%\Zyrion\test-tools\database-local-config.php` fájlban van;
helyi tesztjogosultságokat használ, éles környezethez nem való. A migrációkat
ezen az adatbázison ne futtasd újra. Az archívum nem követi automatikusan a
későbbi fájlváltozásokat, és az alkalmazás még nincs ehhez az adatbázishoz kötve.

1. Indítsd az adatbázist egy PowerShell-ablakban:

   ```powershell
   & "$env:LOCALAPPDATA\Zyrion\test-tools\start-db.ps1"
   ```

2. Egy másik ablakban, a projekt gyökeréből:

   ```powershell
   . "$env:LOCALAPPDATA\Zyrion\test-tools\use-php.ps1"
   php scripts\test-database.php "$env:LOCALAPPDATA\Zyrion\test-tools\database-test-config.php"
   php scripts\test-backend-integration.php "$env:LOCALAPPDATA\Zyrion\test-tools\database-test-config.php"
   php scripts\test-backend-integration.php "$env:LOCALAPPDATA\Zyrion\test-tools\database-test-config.php" --settings-only
   pnpm run test:php
   ```

   Az első teszt csak a `zyrion_test` adatbázist fogadja el. Ideiglenes
   táblákon ellenőrzi a visszagörgetést, a fiók mentését, az egyediséget
   és a hitelesítést. Hibás adatbázisjelszóval a kapcsolatnak el kell buknia;
   a teszt ezt is ellenőrzi. A backend integrációs teszt egy véletlen nevű külön
   tesztadatbázist létrehoz, majd töröl; ehhez helyi adatbázis-létrehozási
   jogosultság kell. Ne futtasd éles kiszolgálón. A `test:php` a kampányvalidátor
   és a fiókadatok validálásának tesztjeit futtatja.
3. A teszt végén állítsd le az adatbázis-kiszolgálót; ez az ugyanazon
   kiszolgálón futó többi helyi adatbázist is leállítja:

   ```powershell
   & "$env:LOCALAPPDATA\Zyrion\test-tools\stop-db.ps1"
   ```

Másik helyi környezetben a [példakonfiguráció](./database-config.example.php)
másolata használható a webkönyvtáron és a projekten kívül. A privát példányba
kerülnek az adott **tesztadatbázis** adatai; a tesztnek annak elérési útját add meg.

## Fióktábla-migráció

Az [001-accounts.sql](./migrations/001-accounts.sql) a fiókok üres tábláját
hozza létre. Az adatbázis az azonos normalizált felhasználónév- és e-mail-kulcsot
elutasítja. A kulcsokat a helyben tesztelt validáló állítja elő; regisztráció
csak a helyi tesztvégponton érhető el, e-mail-megerősítés még nincs. Az új cím `email_verified = 0` értékkel indul; a későbbi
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

Ezek és a helyi HTTP-teszt még nem jelentenek éles fiókkezelést: a nyilvános
HTTP-integráció és az e-mailes helyreállítás is szükséges.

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
