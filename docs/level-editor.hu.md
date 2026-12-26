# Pályaszerkesztő – állapot és folytatási terv

2026-12-11

[English](./level-editor.en.md)

**Típus:** aktuális használati útmutató és nyitott folytatási terv.
[Dokumentáció áttekintése](./README.hu.md)

## Jelenlegi állapot

Az editor fejlesztői módban és éles buildben is elérhető a `?editor=levels`
címen. A játékosfelületet és annak mentésfolyamatát nem módosítja.
Az új, háromoszlopos nézetben a terepbeállítások, a padlóval megjelenített
pályatérkép és a hullám-/kapuszerkesztő külön helyet kap. A térképen kijelölt
esemény mezői a jobb oldalon jelennek meg; az eseményválasztóval az egymást
fedő jelölők is elérhetők. Keskeny képernyőn a panelek egymás alá kerülnek.
A térkép sematikus: nem szimulálja a mozgást, az alakzatokat vagy a játékot.

## Verziózott kampány

A `levels.json` gyökere `{ "meta": { ... }, "levels": [...] }`.
Az 1-es sémaverzió metaadatai: `schemaVersion`, `editorVersion`,
`generatedBy` (`Zyrion Level Editor`), `validatedAt` (UTC ISO 8601) és
`contentHash` (`sha256:` és 64 kisbetűs hexadecimális számjegy).
Az SHA-256 bemenete kizárólag a `levels` RFC 8785 szerint kanonizált,
UTF-8 JSON-ja; a metaadatok nem részei a hash-nek.

A [közös TypeScript-validátor](../src/shared/campaignValidation.ts) Zod-sémát,
az [üzleti szabályokat](../src/shared/campaignRules.ts) és hash-ellenőrzést
használja. A játék, az editor mentése és az `npm run validate-levels` ugyanazt
futtatja; a build és a tesztek is indítják a parancsot. A böngészőben SHA-256-hoz
biztonságos kontextus (HTTPS vagy localhost) szükséges.
Az editoron kívüli kézi adatmódosítás érvényteleníti a hash-t; mentsd a
kampányt az editorban. Hibás hash-ű verziózott fájlt az editor nem javít
automatikusan.
Mentéskor az editor a betöltött fájl bájtjainak hash-ét is elküldi: ha időközben
más szerkesztő mentett, ütközést jelez és nem írja felül. Újratöltéskor a
nem mentett módosítások elvesznek. Az FTP nem vesz részt ebben a zárolásban.

Az éles tárhely PHP-only: a szerver külön PHP-validátort és hash-ellenőrzést
futtat, nem a Zodot. A TypeScript/PHP paritás a `pnpm run test:php` paranccsal
ellenőrizhető; a két implementáció frissítése együtt szükséges. A hash nem
hitelesítés, a mentési token továbbra is szükséges.
A PHP a `levels` értékét RFC 8785 szerint kanonizálja a hash ellenőrzése előtt.
Az eltérő formázás nem változtatja meg a tartalomazonosítót; az ismétlődő
objektumkulcsokat elutasítja. A fájlütközéshez használt hash továbbra is az
eredeti fájl bájtjait vizsgálja.

Régi tömbformátumú kampány esetén előbb készíts külön mentést a tényleges
szerveres fájlról. Telepítsd az új PHP végpontot és frontendet, majd az editorban
mentsd a migrációt: a meglévő azonosítók megmaradnak, a hiányzók pótlódnak.
A migráció előtt a játék nem indul, az editor nem enged további szerkesztést.
A régi frontend és az új API az átállás alatt nem kompatibilis. A szokásos FTP
deploy nem írja felül a szerveres kampányt.

## Indítás és használat

1. Helyben indítsd el a fejlesztői szervert: `pnpm dev`, majd nyisd meg:
   `http://127.0.0.1:5173/?editor=levels`.
2. Online nyisd meg: `https://delawer.hu/zyrion/?editor=levels`.
3. Válassz pályát, szerkeszd a mezőket, hullámokat és kapukat.
4. A kampány érvényessége minden módosítás után frissül. Hibás kampánynál a
   mentés le van tiltva.
5. A **JSON betöltése** egy másik, már érvényes kampányfájlt importál.
6. A **Pálya mentése** a teljes, érvényes kampányt
   - helyben a projekt `public/levels.json` fájljába írja. Felülírás előtt a
     korábbi fájl a projekt gyökerébe, `levels.json.bak` néven kerül;
   - online a PHP API-n keresztül a szerver `levels.json` fájljába írja, és
     mentés előtt az előző fájlt `levels.json.bak` néven elmenti.
7. Ha a telepítővel szeretnéd frissíteni a szerveres pályát, futtasd:
   `pnpm run deploy:ftp:levels`. A parancs validálja a helyi kampányt,
   majd a szerkesztő HTTPS-végpontján menti; a szerver készíti a
   `levels.json.bak` másolatot. Az `.env.deploy.local` fájlban szükséges
   a `DEPLOY_PUBLIC_URL` és a szerkesztő tokenjével egyező `DEPLOY_EDITOR_TOKEN`.
   A parancs csak bekapcsolt, elérhető kampányarchívummal fut; az archívum
   egyelőre csak külön tesztkörnyezetben állítható be az
   [API-útmutató](../api/SETUP.hu.md) szerint.
   A teljes játék telepítésekor használd a
   `pnpm run deploy:ftp -- --update-levels` parancsot.
   A futó játék kampányfájlja: `https://delawer.hu/zyrion/levels.json`.

### Online PHP API beállítása

1. Egyszeri telepítéskor töltsd fel az `api/save-levels.php` és
   `api/.htaccess` fájlokat a webhely `api/` könyvtárába. A szokásos
   FTP-feltöltés szándékosan nem írja felül ezt a könyvtárat, ezért ezeket
   külön töltsd fel.
2. Helyben másold az `api/config.example.php` fájlt `api/config.php` néven,
   majd a beállított titkot tartalmazó `config.php` fájlt töltsd fel a szerver
   `api/` könyvtárába. A
   `token` értékét cseréld egy legalább 32 karakteres, véletlenszerű titokra,
   például a szerveren a
   `php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"` paranccsal előállítottra.
   A `config.php` nincs verziókezelésben, és közvetlen HTTP-kéréssel tiltott.
3. Telepítsd előbb a Composer-függőségeket a webgyökéren kívül, és állítsd be
   a `ZYRION_COMPOSER_AUTOLOAD` környezeti változót a PHP webes folyamatában;
   szükséges a PHP 8.2+ és az `mbstring`. A pontos lépések az
   [API-útmutatóban](../api/SETUP.hu.md) találhatók. Győződj meg róla, hogy a PHP a webhelyen aktív és HTTPS-en keresztül
   szolgálja ki az API-t, az API írhatja a gyökérben
   lévő `levels.json`-t, és ugyanoda létrehozhatja a `levels.json.bak` fájlt.
   Az API rögzített célfájlra ír, hitelesítést, PHP-kampányvalidálást és
   hash-ellenőrzést végez. Ha a kampányséma vagy a megengedett típusok
   változnak, a PHP-validátort is frissíteni és paritását tesztelni kell.
4. Telepítsd az új frontend buildet. Az online editor mentési mezőjébe a
   beállított tokent kell beírni. A token csak az oldal memóriájában marad,
   frissítéskor törlődik, és nem kerül a frontend buildbe, URL-be vagy
   böngészőtárba.

Az online mentés gombja csak érvényes kampány és nem üres token esetén aktív.
A token helyességét a szerver a mentés indításakor ellenőrzi. A fájlmódok nem
befolyásolják a gomb állapotát: mentéshez a PHP-folyamatnak a `levels.json`
fájlt és az azt tartalmazó könyvtárat is írnia kell, mert a backupot és az
ideiglenes fájlokat ott hozza létre, majd átnevezi. Ne adj mindenkinek írási
jogot (`666` vagy `766`); használj a tárhelyednek megfelelő tulajdonost és
minimális jogosultságokat. A PHP-fájlnak írási vagy végrehajtási jog általában
nem szükséges, a webszervernek/PHP-nak olvasnia kell tudni.

Visszaállításhoz helyben a `levels.json.bak` fájlt másold a
`public/levels.json` helyére. Szerveren töltsd le a `levels.json.bak` fájlt,
majd helyezd a helyi `public/levels.json` helyére és futtasd a
`pnpm run deploy:ftp:levels` parancsot; ne írd felül közvetlen FTP-vel.
A normál FTP telepítő megőrzi az `api/`
fájlokat. A már telepített PHP API frissítésére használd a
`pnpm run deploy:api:ftp` parancsot; előnézet: `pnpm run deploy:api:ftp --dry-run`.
Csak a meglévő `api/save-levels.php` íródik felül; a `config.php`, `.htaccess`
és a kampány érintetlen, a Composer-függőségeket nem tölti fel és nem ellenőrzi.
Az új végpont feltöltése előtt ezeket külön telepíteni kell, különben a mentés
503 hibával leáll. A parancs nem készít másolatot: előtte töltsd le
a szerveres PHP-fájlt biztonságos helyre. Hiányzó API esetén a parancs leáll;
az első telepítés a fenti kézi lépéseket igényli.

A pályaazonosító csak olvasható. Új pálya a kiválasztott másolatából, a lista
végén jön létre; törölni csak az utolsó pályát lehet. Így a meglévő azonosítók
nem számozódnak át. A pályalistát továbbra is a játékban használt
[validátor](../src/shared/campaignValidation.ts) ellenőrzi.

## Mit tud most?

- Az alapadatok, terep, hullámok, kapuk és pályatérkép blokkjai a fejlécükkel
  külön nyithatók és zárhatók, billentyűzettel is. Kezdetben minden blokk nyitott;
  az összecsukás a szerkesztett adatokat nem módosítja.
- Az előnézet fölötti harcipont-sáv mutatja a pálya felhasznált és még elkölthető
  harci keretét; a tartományon kívüli kampány mentése tiltott.
- Szerkeszthető a három nyelvű pályanév és bióma, az időtartam, a boss alap-páncélja,
  a flotta, a padló, a díszítési mód és a két szín.
- A tereptárgyak jelölőnégyzetekkel, a hat struktúra külön legördülő listával
  választható ki.
- Az ellenséghullámok ideje, darabszáma, szerepe és opcionális spawn-zónája,
  valamint a kapuk ideje, szélei és működési módja szerkeszthető.
- Az **Eredeti** spawn-kiosztás változatlan; a bal, középső, jobb vagy teljes
  zónát választva a hullám egésze futamonként seedelt véletlen helyre kerül.
  A sprite-ok vízszintesen legalább 12 px távolságra indulnak, a kétsoros
  indulási magasság megmarad. A validátor helyet követel a teljes alakzatnak
  és a véletlen eltolásnak; túl nagy hullámnál csökkentsd a darabszámot vagy
  válassz más zónát. A zóna csak az indulást határozza meg, később a mozgás
  kiviheti belőle a hajót. A seed nem állítható be a felületen.
- A jobb oldali sematikus 720×1280 előnézet a hullámok és kapuk időbeli /
  képernyőbeli helyét mutatja, de a véletlen spawn-pozíciókat nem jeleníti meg.
  Ez még nem sprite-alapú játékmenet-előnézet.
- A felület magyar, angol és német nyelvre váltható.

### A harci keret számítása

Ellenőrizve **2026-12-12-én**. A referenciaértékek a
[`level-budget.ts`](../src/game/level-budget.ts) tervezési konstansai, nem
játékpróbából mért eredmények; a kampányérték ugyanennek a fájlnak a képletével
számolható a `public/levels.json` adataiból.

A pontértékek súlyozott szerkesztői mérőszámok, nem közvetlen játékmeneti
szimuláció: felderítő 1, vadász 2, nehéz 4, bombázó 3, löveg 8 pont;
boss-életerőnként 100 pont jár, minden állandó kapu 4, időszakos kapu 3 pont.
Az első négy pálya referenciaértéke a jelenlegi kampány sorrendjében 169, 233,
307 és 367 pont. Az engedélyezett sáv a referencia +/-15%-a; az ötödik pályától
a referencia pályánként 16%-kal nő. Ezek kiinduló egyensúlyi értékek, amelyeket
játékpróbák alapján kell finomítani. A frontend és az `api/save-levels.php`
validátorában ugyanazokat az értékeket kell tartani.
2026-12-17-i állapot: a frissített kampány számított értékei
193 / 266 / 353 / 409 pont. Az első pálya továbbra is a referencia sávjában,
a második és a negyedik a saját határán belül, a harmadik pedig a megengedett
260–353 pontos sáv felső határán van. Az értékek a `public/levels.json` hullámaira,
boss-életerejére és kapuira az [editor súlyozási képletét](../src/game/level-budget.ts)
alkalmazva adódnak. Ez adatból számolt editor-mérőszám, nem játékpróba vagy
eszközmérés.

### Jövőbeli kampányváltozás-elemzés — felmérés

**Állapot:** javaslat, még nincs megvalósítva. A szerkesztővel mentett,
validált `public/levels.json` az irányadó; az elemzés nem írhatja felül a
szándékosan módosított pályát. A „jelentős” változás határai és a lehetséges
korrekciók még nincsenek jóváhagyva.

A jelenlegi harcipont nem méri például a hullámok időbeli sűrűségét vagy a
tényleges harci nehézséget. A 2026-12-17-i szerkesztésnél a 3. boss páncélja
5000-ről 4700-ra csökkent (−6%), miközben a hullámváltozásokkal együtt a
harcipont 351-ről 353-ra nőtt. Ezért egyetlen összpontszám nem elég az
egyensúlyi hatás megítéléséhez.

**Javasolt első lépés:** mentés előtt az editor hasonlítsa össze a betöltött
és a menteni kívánt kampányt, pálya-, hullám- és kapuazonosító alapján. A
jelentés mutassa a hozzáadott, törölt és módosított eseményeket, a boss
páncélját, pályaidőt, hullámösszetételt és -időzítést, kapukat, harcipontot,
valamint megfelelően megadott felszereléssel és nehézséggel a becsült
boss-harcidőt és elérhető jutalmat. Az abszolút és százalékos eltéréseket,
az új vagy hiányzó összehasonlítási alapot és a számítás feltételezéseit
egyértelműen jelezze. Az elméleti becslés nem játékpróba.

Az elemzés különbözzön a jelenlegi, mentést blokkoló validációtól: kezdetben
csak tájékoztatást és esetleges javaslatot adjon, automatikus játékmeneti
korrekció és a már jóváhagyott értékek átírása nélkül. Ha más szerkesztő
közben mentett, a meglévő verzióütközés-kezelés maradjon érvényben; az
összehasonlítást az új alaphoz újra el kell készíteni. A helyi és online
mentést, valamint a szerverről később letöltött kampány elemzését is figyelembe
kell venni; nem feltételezhető, hogy a PHP-s szerveren a CI vagy a fejlesztői
eszközök futnak.

**Tárolási lehetőségek:**

- **Külön tároló nélkül:** a jelentés az összehasonlított kampányokból
  újraszámolható. Ha nincs megbízható korábbi verzió, ezt jelezni kell, nem
  szabad változatlanságot feltételezni.
- **Verziózott konfigurációs fájl:** később jóváhagyott küszöböket vagy
  balanszparamétereket tartalmazhat. A szerveren módosítható beállítás külön
  validálást, jogosultságkezelést és betöltést igényel; a jelenlegi harci
  konfiguráció egy része a buildbe fordul. Ha a játék és a PHP is használja,
  egyező szabályok és paritástesztek szükségesek.
- **Adatbázis:** indokolt lehet verziótörténethez, jóváhagyásokhoz, több
  szerkesztőhöz vagy későbbi fiókos elszámoláshoz. A meglévő opcionális
  kampányarchívum alap lehet, de a teljes fiókos mentés még nem kész.

Ha később a konfiguráció játékmenetet befolyásol, a kampány és a konfiguráció
összetartozó verzióját biztonságosan, egymással összhangban kell közzétenni,
és a futam elején rögzíteni; félbeszakadt mentés, ütközés vagy hibás betöltés
nem eredményezhet észrevétlen vegyes verziót. A korábbi futamokhoz szükséges
kampány- és szabályverziókat meg kell őrizni; a mentett haladás és jutalom
nem módosítható automatikusan. Részletek: [futameredmények és fiókok](./run-results-plan.hu.md).

A későbbi megvalósításnál a képleteket stabil tesztadatokkal, az aktuális
kampányt általános validációval érdemes ellenőrizni. Adatból generált
összefoglaló készülhet a dokumentációhoz, de regressziós elvárásokat ne
fogadjon el automatikusan; a történeti mérések dátummal maradjanak meg.
Nyitott döntés a jelentőség küszöbe, a számítási forgatókönyvek, a jelentés
megjelenítése és tárolása, valamint hogy később milyen korrekciót lehessen
egyáltalán jóváhagyni.

## Jelenlegi korlátok

- Csak a már regisztrált flotta-, padló-, tereptárgy- és struktúratípusok
  választhatók. Új grafika vagy típus hozzáadásához a
  [SpriteAssets betöltőjét](../src/game/assets/SpriteAssets.ts), a típusokat és az
  atlaszokat is regisztrálni kell.
- Importálás csak JSON-szintaktikailag és kampánysémában érvényes fájlt fogad el.
- Az átfedő hullámok nem léphetik túl a normál ellenségpool kapacitását.
  A validáció a mozgási profilokból, soronkénti indulási helyből és
  időzítési ráhagyással számol, úgy, mintha semelyik ellenséget nem lőnék le.
  Az ismételten visszatérő elfogók a futam végéig foglalnak helyet;
  ezért minden későbbi hullámmal együtt beleszámítanak a keretbe.
  Emiatt egy gyors kilövésekre építő, egyébként játszható pályát is
  elutasíthat; a korábban elfogadott egyedi kampányokat újra ellenőrizni kell.
  A boss külön helyet kap. A frontend és a PHP mentési API szabályait
  változtatáskor együtt kell frissíteni. A PHP–TypeScript paritásteszt külön futtatható a
  `pnpm run test:php` paranccsal (PHP CLI szükséges a `PATH`-on); nem része
  a `pnpm verify` kapunak.
- A `variant` mezőt az editor nem kínálja fel. A típus és a validáció
  kompatibilitásból megmaradt, de a játék nem használja artwork-választásra;
  variáns-artwork és runtime-támogatás később készülhet.
- A kampányellenőrzés minden hibát felsorol pontos JSON-útvonallal és
  magyar/angol/német magyarázattal. Automatikus javítási javaslatot még nem ad.
- Nincs sprite-csere, atlasz-ellenőrzés, automatikus hullámrendezés vagy a játék
  teljes futtatását utánzó előnézet.

## Folytatási terv

1. **Validáció bővítése:** javítási javaslatok és külön sprite-/atlaszellenőrzés.
2. **Játékközeli előnézet:** az aktuális flotta, terep és kapuk megjelenítése
   a megfelelő sprite-okkal; hullám-idővonalból kiválasztva az adott esemény.
3. **Eszközsablonok:** pályasablon-JSON és `level_00X` sprite-könyvtár sablonja.
   A közös grafikák `core` / `shared`, a pályaspecifikusak saját
   `levels/level_00X` könyvtárba kerüljenek.
4. **Asset-manifeszt:** a `SpriteAssets.ts` pályánkénti, kézzel bővítendő
   elágazásait közös, ellenőrizhető regiszter váltsa fel. Ezt csak az atlaszok
   betöltésének és Vite URL-importjainak tesztelésével együtt érdemes átépíteni.
5. **Próbajáték és telepítés:** külön gombbal indítható tesztmenet a kiválasztott
   kampánnyal; publikálás előtt fusson a `pnpm validate:levels`, a `pnpm test`
   és a `pnpm build`.
6. **Fontos – szerkeszthető kampány és CI:** a jelenlegi tesztek konkrét
   kampánypontszámokra és más pályaadatokra is támaszkodnak, ezért helyi
   szerkesztés vagy az online mentés letöltése után érvényes módosítás is
   elbuktathatja őket. A viselkedést stabil tesztadatokkal, az aktuális
   kampányt pedig általános validációval kell ellenőrizni, a hibás adatok
   elutasításának megtartásával. A feladat részletei és elfogadási feltételei
   a [minőségi ütemtervben](./senior-readiness-roadmap.hu.md) szerepelnek.

## Fontos szabályok

- A kampány gyökérfájlja továbbra is a `public/levels.json`; a játék betöltéskor
  ezt szerverről olvassa és validálja.
- A meglévő pályaazonosítókat nem szabad átszámozni. Új ID csak a kampány végére
  fűzhető, folytonos sorszámmal.
- A hullám- és kapuesemények időpontja másodpercben értendő, és növekvő sorrendben
  kell állnia.
- Éles kampányt csak a teljes lista validálása után szabad lecserélni; FTP-s
  telepítéskor a szerveren szerkesztett kampányt meg kell őrizni, hacsak a
  `levels.json` frissítése nem kifejezett cél. A `--update-levels` a szerkesztő
  HTTPS-végpontját használja; a szerver készíti a `.bak` másolatot.
