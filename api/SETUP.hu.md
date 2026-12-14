# Backend: előkészítés és telepítés

[English](./SETUP.en.md) · [Futameredmények terve](../docs/run-results-plan.hu.md)

## Jelenlegi állapot

Az adatbázis-kapcsolat és az első, fióktáblát létrehozó migráció helyben
tesztelhető, ahogy a fiókadatok validálása és jelszóhash-elése is. Nincs még
regisztráció, bejelentkezés, eredmény-API vagy éles telepítés. A meglévő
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
   pnpm run test:php
   ```

   Az első teszt csak a `zyrion_test` adatbázist fogadja el. Ideiglenes
   táblákon ellenőrzi a visszagörgetést, valamint a migráció fióktáblájának
   egyediségi szabályait. Hibás jelszóval a kapcsolatnak el kell buknia; a
   teszt ezt is ellenőrzi. A második a kampányvalidátor és a fiókadatok
   validálásának tesztjeit futtatja.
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
és az e-mail megerősítése még nincs megvalósítva. Az új cím `email_verified = 0` értékkel indul; a későbbi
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

Ezek még nem jelentenek kész fiókkezelést: munkamenet, kérések védelme,
belépési korlátozás és e-mailes helyreállítás is szükséges.

## Migráció kipróbálása

Az SQL-t phpMyAdminban az **erre kijelölt tesztadatbázist kiválasztva**, az
Importálás lapon lehet egyszer lefuttatni. Előtte ellenőrizd a kiválasztott
adatbázist és hogy nincs benne `zyrion_accounts` tábla. A siker után a tábla
és az egyedi indexek a Szerkezet nézetben ellenőrizhetők. Második futtatás
hibával leáll, nem írja felül a táblát. A MariaDB DDL automatikusan commitol,
nem tranzakcióval visszavonható; ütközésnél vagy hibánál ne törölj adatot,
hanem előbb vizsgáld meg az állapotot.

**Éles adatbázison még ne futtasd:** a fiókkezelés és a teljes kiadási,
mentési és helyreállítási eljárás még nem készült el.

## Kiadás előtt

Külön szükséges az éles konfiguráció és jogosultságok ellenőrzése, a további
migrációk és API elkészítése, biztonsági mentés és helyreállítási próba, majd a pontos
FTP-s telepítési és visszaállítási sorrend dokumentálása. Ezek még nincsenek kész.
