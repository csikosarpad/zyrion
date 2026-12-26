# Zyrion

Tyrian ihlette, vertikális shoot 'em up prototípus. Vite, React,
TypeScript és PixiJS v8; helyben mentett előrehaladás Zustanddal.
Az eredeti [favicon.jpg](./plan/images/favicon.jpg) alapján készült többméretű
[favicon.ico](./public/favicon.ico) és 32 pixeles PNG adja a böngészőfül statikus ikonját.

## Tervezés / Planning

- [Dokumentáció áttekintése](./docs/README.hu.md) ·
  [Documentation index](./docs/README.en.md): útmutatók, aktív tervek és
  felülvizsgálatra megőrzött archív anyagok.
- [Fegyverfejlesztés és kampányskálázás](./docs/weapon-progression.hu.md):
  magyar állapot és terv a fejlesztési maximum, a tüzelési ütem,
  az ellenfelek és a gazdaság hosszabb kampányhoz igazításáról.
- [Weapon progression and campaign scaling](./docs/weapon-progression.en.md):
  English status and plan for adapting upgrade limits, firing intervals,
  enemies and the economy to a longer campaign.
- [Sprite-atlasz optimalizáció](./docs/sprite-atlas-optimization-plan.hu.md):
  a runtime sprite-betöltés és atlaszösszevonás magyar terv- és állapotdokumentuma.
- [Sprite atlas optimization](./docs/sprite-atlas-optimization-plan.en.md):
  English plan and status for runtime sprite loading and atlas consolidation.
- [Senior-readiness fejlesztési terv](./docs/senior-readiness-roadmap.hu.md):
  mérföldkövek, ellenőrizhető minőségi kapuk és a jelenlegi auditból következő teendők.

## Indítás

Node.js 22.18+, pnpm 12.21.0 és Python 3.12 szükséges (a pnpm-verziót a
`packageManager` mező rögzíti). A sprite-előkészítő tesztekhez telepítsd a
`scripts/requirements.txt` Python-függőségeit.

```sh
pnpm install --frozen-lockfile
python -m pip install -r scripts/requirements.txt
pnpm run dev
```

A terminálban megjelenő helyi címen nyisd meg a játékot.
A mentéstől elkülönített, fejlesztői játékpróbához használd a `pnpm playtest`
parancsot, amely elindítja a fejlesztői szervert és megnyitja a
`playtest.html` oldalt. Már futó `pnpm dev` szervernél az oldal közvetlenül
is megnyitható a kiírt címen. A részleteket és a korlátokat a
[kampányterv](./docs/scalable-replay-plan.hu.md) tartalmazza.
A függőségeket a `pnpm-lock.yaml` rögzíti; ne használj mellé npm- vagy yarn-lockfile-t.
A [pnpm-beállítások](./pnpm-workspace.yaml) kizárólag az esbuild szükséges
telepítési scriptjének futtatását engedélyezik.

```sh
pnpm verify
```

`pnpm verify` futtatja a buildet, játékteszteket, kampányvalidációt,
deploy-teszteket, böngészős UI-teszteket és sprite-előkészítő teszteket;
az első hibánál megáll. A böngészős tesztek első futtatása előtt telepítsd
a Chromium headless shellt: `pnpm exec playwright install --only-shell chromium`.
Ugyanezt a parancsot futtatja a pull request és a `main` ág CI-ja is. A szigorú TypeScript
ellenőrzés és a célzott tesztek mellett jelenleg nincs külön lintelő vagy
formázó eszköz: nem vezetünk be ilyen függőséget önmagáért, visszatérő
stílusprobléma esetén újraértékeljük.

A PHP és TypeScript kampányvalidátorok külön paritástesztje `pnpm run test:php`; ehhez
PHP CLI szükséges a `PATH`-on. Ez a külön parancs nem része a `pnpm verify`
kapunak.

A `pnpm run measure:projectiles` a közös lövedékpool szintetikus terhelését
vizsgálja; a forgatókönyvet, eredményeket és korlátokat a
[senior-readiness terv](./docs/senior-readiness-roadmap.hu.md) tartalmazza.
Ez nem valós játékpróba és nem része a `pnpm verify` kapunak.

A [vite.config.mjs](./vite.config.mjs) külön cache-elhető JavaScript-csomagba
helyezi a React/React DOM/Zustand és a Howler függőségeket. A Pixi renderelők
automatikus darabolása megmarad; az 500 kB-os figyelmeztetési korlátot nem emeljük meg.
Ezt a beállítást a `deploy:ftp` által indított build is használja.

## FTP-telepítés

A `main` ágra kerülő módosítás sikeres ellenőrzés után automatikusan
telepítheti a frontendet. A szükséges GitHub-beállításokat és korlátokat az
[automatikus telepítési útmutató](./docs/DEPLOYMENT.md) ismerteti; az API,
a Composer-függőségek és a szerveres kampány nem frissül automatikusan.

A [deploy-ftp.mjs](./scripts/deploy-ftp.mjs) a `dist` tartalmát tölti fel.
A [példakonfiguráció](./.env.deploy.example) alapján készített `.env.deploy.local`
gitignore-olt; a belépési adatokat ne tedd verziókezelésbe. Környezeti változókkal
felülírhatók a helyi beállítások. A cél `/public_html/zyrion`, az ellenőrzött URL
`https://delawer.hu/zyrion/`. FTPS-nél a tanúsítványhoz illő szervernevet használd.

```sh
pnpm run deploy:ftp
pnpm run deploy:ftp:only
pnpm run deploy:ftp:only --dry-run
pnpm run deploy:ftp:only --create-target
pnpm run deploy:ftp --prune-assets
pnpm run deploy:ftp --update-levels
pnpm run deploy:ftp --archive-reward-rules
pnpm run deploy:api:ftp --dry-run
pnpm run deploy:api:ftp
```

Az első parancs buildel is, a második a meglévő buildet tölti fel.
A `--dry-run` kapcsolódik és listázza a szervert, de nem módosítja.
Az elérhető célmappát és almappáit a script közvetlenül is ellenőrzi, ha a
szülő listájában nem szerepelnek könyvtárként. Ha egy mappa nem ellenőrizhető,
alapértelmezésben leáll. Első telepítéskor a `--create-target` engedélyezi
a cél `zyrion` és hiányzó almappáinak létrehozását; a cél szülőmappáinak már
létezniük és elérhetőnek kell lenniük. A szerver hibája jogosultsági hibát is
jelenthet: a létrehozás sikere után a script újra listáz, és csak akkor tölt fel,
ha a tartalom ellenőrizhető. Ha `--dry-run --create-target` esetén létrehozás
lenne szükséges, a próba hibával leáll: módosítás nélkül nem tudja ellenőrizni
a létrehozás sikerét és a mappa tartalmát.
A kapcsoló nem használható a kizárólag API- vagy kampányfrissítő parancsokkal.
Alapértelmezésben nincs törlés; a `--prune-assets` csak a cél `assets` mappájának
elavult fájljait törli. A szokásos frontend-telepítés az `api`, `lib`,
`config.php` és `.htaccess` fájlokat nem írja felül.
Az assetek a HTML előtt töltődnek fel, a változatlan hash-elt fájlokat kihagyja.
A már létező szerveres `levels.json` normál telepítéskor megmarad; a
`--update-levels` a szerkesztő HTTPS-végpontján frissíti a buildelt helyi
változattal. Ehhez a `DEPLOY_PUBLIC_URL` és a szerkesztő tokenjét tartalmazó
`DEPLOY_EDITOR_TOKEN` szükséges; a token ne kerüljön Gitbe vagy beszélgetésbe.
A `--archive-reward-rules` frontend-feltöltés előtt archiválja a build
jutalomszabályait; hiba esetén nem kezd feltöltést. Az archiválás egyelőre
opcionális, csak külön tesztkörnyezetben használd.
A telepítő csak a szerveren bekapcsolt, elérhető kampányarchívummal folytatja;
ennek tesztlépéseit az [API-útmutató](./api/SETUP.hu.md) tartalmazza.
A szerver készíti a `.bak` fájlt. Hiányzó kampánynál meglévő célmappába a
telepítő biztonsági okból nem tölt fel újat; az első kampányt a kezdeti
telepítéskor, az archiválás bekapcsolása előtt kell előkészíteni.
A külön `deploy:api:ftp` csak a már létező szerveres
[save-levels.php](./api/save-levels.php) végpontot frissíti; a szerveres
`config.php`, `.htaccess`, kampány és egyéb fájlok érintetlenek maradnak.
A készülő fiókos backend külön [API-útmutatóban](./api/SETUP.hu.md) szerepel;
ez a parancs az új adatbázis-kódot még nem telepíti.
A parancs nem készít biztonsági másolatot: a szerveres PHP-fájlt előtte
töltsd le biztonságos helyre. Az első API-telepítést továbbra is kézzel végezd
el a [pályaszerkesztő útmutatója](./docs/level-editor.hu.md) szerint.
A célmappa utolsó eleme kizárólag `zyrion` lehet. A frontend sikeres feltöltése után
a script ellenőrzi az élő `index.html` tartalmát; API-frissítéskor ezt kihagyja.
A Vite relatív asset-URL-jei
miatt a build alkönyvtárban is működik.

A deploy-tesztek mockolt FTP-klienssel futnak, nem kapcsolódnak az éles szerverhez:

```sh
pnpm run build
pnpm run test:deploy
```

## Játékmenet

- A küldetések, a hangármodulok, a hangbeállítások és az irányítás blokkjai
  a fejlécükre kattintva vagy Enter/Space billentyűvel nyithatók és zárhatók.
  Alapértelmezésben nyitva vannak; összecsukásuk nem módosítja a beállításokat.
- A hangárban megnyitható a játékszabályok és a teljes stáblista ablaka.
  A játékszabály ismerteti a nehézségek feloldási sorrendjét.
  A tartalom rövid várakozás után lassan görög; egérrel, érintéssel vagy a
  görgetőbillentyűkkel beavatkozva az automatikus görgetés leáll. ESC vagy
  az X bezárja az ablakot. Csökkentett mozgás esetén nincs automatikus görgetés.
- WASD / nyilak: mozgás. Bal vagy jobb CTRL: főfegyver és energiahullám.
  Szóköz: bomba, külön lenyomásonként, nem folyamatosan. P / Esc: szünet.
  M: némítás / feloldás. CTRL mellett a nyilakkal elkerülhetők a böngésző
  saját CTRL+betű gyorsbillentyűi.
- Érintés vagy egérgomb lenyomása és húzás: mozgás és főfegyver/energiahullám;
  a játéktéren külön szünet/folytatás gomb található. A felszerelt másodlagos
  fegyvertől függően bomba- vagy hullámiránygomb is megjelenik. A bomba a gomb
  megérintésekor indul, mozgás közben másik ujjal is; újratöltés alatt letiltott.
  T oldalirányt választ; V lenyomásonként az egyenes és 45 fokos előre/hátra,
  valamint a két vegyes irány között léptet. A hullámiránygomb mind a hét módot
  sorra veszi. Az egyenes módok egyetlen középső hullámfrontot indítanak.
  A módosítás csak a következő hullámra hat; a HUD nyilai az aktuális irányt mutatják.
- Négy pálya, pályánként eltérő ellenségkészlettel és boss-harccal.
- A boss előtti szakasz hossza az 1–4. pályán 60 / 90 / 120 / 150 másodperc; a boss-harc ezen felül értendő.
- A frissített kampány pályánkénti szerkezete: 1. 19 hullám és 5 kapu, 2200 boss-páncél;
  2. 21 hullám és 4 kapu, 3600 boss-páncél; 3. 19 hullám és 5 kapu, 4700 boss-páncél;
  4. 21 hullám és 5 kapu, 6000 boss-páncél. A hullámok és kapuk pontos időpontját,
  összeállítását és azonosítóit a [levels.json](./public/levels.json) tartalmazza.
- A csomagok a 12. másodperctől az első pályán 12, később 18 másodpercenként jelennek meg, csak ha
  felvételük hasznos: az energia 25 páncélt, a pajzs 25 pajzsot tölt vissza,
  és a hasznos csomagok a boss-harc alatt is érkezhetnek. Felvételüket rövid,
  lokalizált HUD-jelzés erősíti meg. Külön XP-csomag jelenleg nincs.
  Ezen felül az első pályán legfeljebb 20, később 30 másodpercenként segélycsomag jelenik meg a hajó
  fölött, ha a páncél legfeljebb 30%, a pajzs legfeljebb 25%, vagy egy
  ellenséges lövedék jelenlegi pályája egy másodpercen belül keresztezi a hajót.
  Kritikus páncélnál javító-, egyébként pajzscsomag érkezik. A lövedékbecslés
  álló játékost feltételez, nem jósolja a mozgást, bombát vagy energiasugarat.
  A segélyt is fel kell venni; ha a megfelelő védelem még teljes, a csomag
  tovább sodródik a pályán, amíg hasznossá nem válik vagy el nem hagyja azt.
- Az 1–2. pálya két, a 3–4. pálya három légvédelmi hullámban ütemez
  turreteket; a hullámonkénti darabszámot a kampány JSON `count` mezője adja.
  Az egyszerű ágyúk a tereppel görögnek, és élve is elhagyhatják a képet.
  Az első pályán 180 az alappáncéljuk, pályánként további 30-cal nő; erre a
  felszerelés és a nehézség életerő-szorzója is hat. Nincs külön pajzsuk.
  Megsemmisítésük 35 CR-t ad; kikerülésük nem ad jutalmat, de nem gátolja a továbbjutást.
- A turret és bomber a főfegyver találatát véletlenszerűen kivédheti: kék
  villanás és rövid, önálló kék jelzés látható akkor is, ha az egység közben
  megsemmisül. Az 1. pályán az esélyük 3%, illetve 2%; pályánként
  2 százalékponttal nő, legfeljebb 15%, illetve 12%. A scout és fighter
  várható találat elől kitérhet: esélyük 10%, pályánként +5 százalékpont,
  legfeljebb 30%. A kitérés 5 px/delta sebességgel, legfeljebb 0,35 másodpercig
  tart; két próbálkozás között 3 másodperc telik el. A bomba és az energiahullám
  nem védhető ki.
- A földi lövegek vörösen izzó, fehér fényes magú és külön additív glow-jú
  lövedéket lőnek 7,6 pixel/delta sebességgel (456 virtuális pixel/mp).
  Ez az 1., 2. és 4. pályán kétszeres, a 3. pályán kb. 2,7-szeres sebesség.
  Az egyes/két párhuzamos/hármas legyezős lövésminta, sebzés, újratöltés és hang
  megmarad; a bossok sárga flakja és a többi ellenség lövedékei nem változnak.
- JSON-ban tervezett energiakapuk görögnek a tereppel. Át lehet rajtuk repülni,
  de aktív sugárban 90 sebzés/másodperc éri a hajót: először a pajzs fogy,
  majd a páncél. A lövedéktalálat utáni sérthetetlenség nem véd a sugártól.
  Az állandó kapuk legfeljebb 60% szélesek, oldalirányú kitérővel.
  Az időszakos, akár teljes szélességű kapuk ciklusa: 3 másodperc kikapcsolva,
  1 másodperc halvány előjelzés, 2 másodperc aktív. Nem állítják meg a pályaórát,
  és szünetben a görgetésük, ciklusuk és sebzésük is megáll.
  Csak a két telepített oszlop sebezhető, a sugár nem fogja meg a saját lövedékeket.
  Oszloponként 150 alappáncél jár, pajzs nélkül, a hajófegyverzet szerinti
  életerő-skálázással (legfeljebb 2,25×); pályaidő szerinti erősödés nincs.
  Minden saját főfegyver, bomba és energiahullám sebezheti; az ellenség lövései nem.
  Bármelyik oszlop pusztulásakor a kapu végleg kikapcsol, azonnal megszűnik a sugár
  és annak sebzése, valamint egyszer 35 CR jutalom jár. A másik oszlop tovább görög
  és elpusztítható, de további jutalmat nem ad; a távozó kapu sem ad kreditet.
  A közös kapuhang csak akkor áll le, ha nincs más látható, aktív sugár.
- A megsemmisített földi löveg és a külön-külön elpusztított kapuoszlopok
  helyén nem sebezhető rom marad. A rom a talajjal együtt görög le a képernyőről;
  nem változtatja a harcot vagy a jutalmat, szünetben megáll.
- A következő pálya a főellenfél legyőzését követő, három másodperces robbanásos
  levezetés végén nyílik meg. A levezetés alatt nincs további harc vagy sérülés.
- A saját hajó megsemmisülésekor ugyanilyen, három másodperces robbanásos
  levezetés előzi meg a vereségképernyőt; ez nem oldja fel a következő pályát.
- A HUD és az eredmény a teljes pályára ütemezett ellenségek, a boss és a
  kapuk legyőzött arányát mutatja. Egy kapu az első megsemmisített oszlopával
  számít; az elszökött célpontok rontják az arányt. A 100% jelenleg nem ad
  külön jutalmat. A lezárt futamok eredménye a helyi előzménybe kerül.
- A teljesített pálya újrajátszható, de azon már nem jár kredit vagy XP. Az első győzelem
  előtt az adott ellenség és kapu először teljes, utána minden alkalommal 35%-os,
  lefelé kerekített kreditet és XP-t ad, így a győzelem előtt jutalom farmolható.
  Ez a korábbi mentésekben már kimerített jutalmakra is érvényes. A különböző hullámtagokat
  külön tartjuk nyilván; az elszökött célpont nem ad jutalmat. A bossért csak
  legyőzésekor jár jutalom. Vereségkor és győzelemkor a futam kreditje és XP-je
  mentődik; megszakításkor mindkettő elvész, és erről megerősítés figyelmeztet.
  A hangár egyenlege mellett a még nem mentett futamjutalom élőben látható;
  kis képernyőn a játéktér felett is megjelenik.
  Az XP a hangárban látható, de nem költhető el. A pontszám változatlan.
  A korábbi mentésekben az XP nulláról indul, a régi megsemmisítések nem
  állapíthatók meg. Az utolsó feloldott pálya régi mentésnél a következő
  győzelemig nem teljesítettnek számít. A helyi mentés nem csalásbiztos.
- A helyi mentés külön tárolja az Easy, Normal, Hard és Nightmare nehézség
  pályahaladását és igényeit. A régi haladás Easy-re kerül, először
  memóriában, majd a következő sikeres mentéskor az új formátumban.
  A teljes kampány győzelme feloldja a következő nehézséget; a már teljes
  régi kampány feloldása betöltéskor rendeződik, majd a következő mentéskor
  rögzül. A hangár választója és a pályák jutalomjogosultsága HU/EN/DE
  nyelven látható. Mind a négy nehézség feloldás után indítható; a Nightmare
  továbbra is csak a Hard teljesítése után érhető el. Hibás vagy
  részleges új mentést a játék nem ír felül.
- A nehézségek jóváhagyott szorzói:
  Easy 1,00×/1,00×/1,00×, Normal 2,00×/1,85×/1,15×, Hard
  3,20×/3,00×/1,30×, Nightmare 4,40×/4,10×/1,50×
  (ellenségpáncél és bosspajzs / ellenségsebzés / kredit és XP).
  Ezek a meglévő skálázásra rakódnak; a kapu harci tulajdonságai és a
  pontszám nem változnak. A szorzott célpontjutalom előbb lefelé kerekül,
  és a korábban igényelt jutalom 35%-a ebből, külön lefelé kerekítve jár.
  A 2026-12-15-én megadott harci szorzók játékpróbája még hátravan.
- A hangárból demó indítható, és 20 másodperc inaktivitás után automatikusan
  elindul az első pályán. Menetenként véletlenszerűen kezdő, haladó vagy profi pilóta
  irányítja a saját fejlesztett demóhajót; a szint rövid ideig látható. A pilóták
  céloznak, kitérnek és szükség esetén segélycsomagot keresnek, de veszíthetnek is.
  A demó nem ad kreditet vagy XP-t és nem módosítja a mentést.
  Egérmozgás, érintés vagy billentyűnyomás szünetelteti,
  és a kérdésnél a hangárba lehet visszatérni vagy folytatni a demót.
- Sikeres pályateljesítés után a hangár „KÜLDETÉS INDÍTÁSA” gombja a következő
  pályát indítja, az utolsó pálya után pedig az utolsót ismétli. Ez korábbi pálya
  újrajátszásakor is a ténylegesen teljesített pályát követi. Vereség vagy
  megszakítás nem lépteti tovább az indítás célját; a pályalistából továbbra is
  bármely feloldott pálya kiválasztható.
- A régi, kétpályás mentések változatlanul betöltődnek. A korábban feloldott
  második pálya bossának legyőzése (újrajátszáskor is) megnyitja a harmadikat.
  A régi mentés nem jelölte külön a második boss teljesítését, ezért nem
  oldjuk fel automatikusan a harmadik pályát.
- A hangárban fegyver, páncél, pajzsgenerátor és festések vásárolhatók.
  A FESTÉS sorban látható 100 CR az új festés vásárlási ára; a már megvett
  festés újbóli kiválasztása ingyenes.
- Legfeljebb két fegyver szerelhető fel: egy főfegyver és egy opcionális
  másodlagos. Csere csak a hangárban, a birtokolt fegyverek között ingyenes;
  a készlet és a kiválasztás mentődik. Nincs fogyó lőszer.
  A lövedékes fegyver alapból megvan, a plazma a 2., az impulzuslézer a 3.
  pálya feloldásakor ingyen jár, de nem szerelődik fel automatikusan.
  Az energiahullám 500 CR, a bomba 750 CR; vásárláskor a saját helyére kerül.
  Az energiahullám és a bomba továbbra is az 1. pályától elérhető. A korábban
  már megvásárolt fegyverek minden mentésben használhatók és fejleszthetők,
  a feloldott felszerelés pedig a korábbi pályák újrajátszásakor is megmarad.
  A még fel nem oldott és nem birtokolt fegyverek nem jelennek meg a hangárban.
  Mind az öt fegyver külön MK.1–MK.9 szinttel rendelkezik. Az MK.7, MK.8 és
  MK.9 rendre a Normal, Hard és Nightmare feloldásával válik megvásárolhatóvá;
  az elért szint minden nehézségen használható. A lövedék/plazma/lézer
  alapsebzése 6 / 8 / 10; fejlesztésenként +2 sebzést kapnak.
  Az alap újratöltés 12-ről 7 deltaegységre csökken, MK.3-tól két helyett
  három csővel lőnek; sebességük 20 / 16 / 26 pixel/delta.
  A lövedék folyamatos tüzeléssel 1,5 másodperc alatt 6 deltaegységes időközig
  gyorsul, szórása közben nő; MK.3-tól szélső csövei eleve széttartanak.
  A plazma egyenes lövései 50 pixelen belül 50% sebzéssel érintik a többi
  ellenfelet, és a pajzsnak 25% bónuszt okoznak. A lézer a célpont pajzsa és
  páncélja után fennmaradó sebzéssel áthatol; öt egymást követő, azonos
  célpontot érő találat után további találatai 15%-kal erősebbek. A lézer
  impulzusa fejlesztésenként látványban szélesedik, nem folyamatos sugár.
  Az ellenállás a 2. pályán a lövedék sebzését 30%-ra, a 3. pályától a
  lövedékét 15%-ra, a plazmáét 20%-ra csökkenti. Ez minden ellenségre és kapuoszlopra
  hat, de a másodlagos fegyverekre nem. A korábbi pályák újrajátszásakor
  azok saját ellenállása érvényes; a régi fegyverrel a győzelem nem kizárt.
  A küldetéslista jelzi a választott főfegyverre érvényes csökkentést.
- A fő- és másodlagos fejlesztési sor mindig a kiválasztott fegyvert fejleszti;
  üres másodlagos hely esetén nincs másodlagos fejlesztési sor. Az egyéni szintek
  csere és újrajátszás után is megmaradnak. A nyolc fejlesztés ára fegyverenként
  150 / 300 / 450 / 600 / 750 / 900 / 1050 / 1200 CR; az újonnan vásárolt fegyver MK.1-ről indul.
  A fegyverszintek felső határát külön `MAX_WEAPON_UPGRADE` kezeli, a páncél és
  pajzsgenerátor határától függetlenül.
  A páncélzat és a pajzsgenerátor MK.1–MK.10 között fejleszthető, nehézségi
  feloldás nélkül. A kilenc fejlesztés ára modulonként 150 / 300 / 450 / 600 /
  750 / 900 / 1050 / 1200 / 1350 CR. A meglévő mentések fejlesztései megmaradnak;
  szintenként továbbra is +30 páncél, illetve +25 pajzs jár.
  A gombokon az MK-felirat és a szegmensek a saját fejlesztési szintet mutatják,
  a halvány háttércsík pedig kategórián belül közös skálán a tényleges erőt.
  Főfegyvernél ez az összesített sebzés/mp, másodlagosnál a sebzés/aktiválás;
  a pontos érték a gomb súgójában olvasható.
  A gombok fölött a kiválasztott fő- és másodlagos fegyver elméleti, egy célpontra
  számolt sebzése/mp külön látszik. A másodlagos érték a sebzés/aktiválás osztva
  az újratöltés másodperceivel; üres hely esetén 0. A HUD e két érték összegét
  mutatja a menet elején rögzített fegyverzetből, az adott pálya ellenállásával,
  újratöltés közben változatlanul. A hangár értékei ellenállás nélküliek;
  mindkettő elméleti érték, minden cső folyamatos találatát feltételezi, és
  nem tartalmazza a túlpörgetés, pajzsbónusz, területi sebzés vagy hőfókusz hatását.
- Az energiahullám a kilövési ponttól két oldalra 320-320 pixelig terjed,
  célpontonként hullámonként egyszer 30 alapsebzést okoz, 3 másodperces újratöltéssel.
  A folyamatos cián-fehér energiafrontot indítási villanás és rövid életű,
  poolozott részecskék kísérik; a látvány nem késlelteti a fegyvert.
  A bomber célkövető bombáját már az előjelzés alatt is semlegesíti, ha magát
  a bombát találja el; a célkereszt eltalálása nem elegendő. A semlegesített
  bomba nem robban és nem sebez. Ez minden hullámirányra igaz.
  A bomba 180 pixellel a hajó elé kerül, a tereppel görgetődik, 0,6 másodperc múlva
  robban 220 pixeles sugárral és 80 alapsebzéssel; újratöltése 8 másodperc.
  Fejlesztésenként az alapsebzés további 25%-át kapják, MK.9-nél 90 / 240 sebzésig;
  a hatótáv, késleltetés és újratöltés változatlan. A menet elején számított
  fegyverkonfigurációt használjuk, nem hozunk létre új konfigurációt képkockánként.
  Mindkettő a légi/földi ellenfeleket és a bosst sebzi, pajzsra először,
  a játékost nem. A HUD mutatja a választott fegyvert és a másodlagos újratöltését;
  stílusuk a [hud.css](./src/game/hud.css) fájlban állítható.
  A poolozott hatások szünetben megállnak, levezetéskor és kilépéskor törlődnek.
- A korábbi fegyverkészlet nélküli mentés lövedékes főfegyverrel és üres
  másodlagos hellyel töltődik be, a kreditek, fejlesztések és pályák megtartásával.
  A régi közös főfegyver-MK minden már megvásárolt főfegyverhez átkerül;
  a másodlagosak és a még meg nem vásárolt fegyverek MK.1-ről indulnak.
  A mentés következő írásakor a fegyverenkénti `weaponTiers` váltja fel a régi `weapon` mezőt.
  Hiányos vagy érvénytelen új készletnél a meglévő mentést nem írjuk felül.
  A már feloldott pályák ingyenes fegyvereit régi mentés is megkapja; korábbi
  vásárlásért nem jár visszatérítés, a meglévő fejlesztések megmaradnak.
  A régi, már plazmát tartalmazó készlet megtartja a plazmát, felszerelését és
  szintjét, és megkapja az alap lövedékes fegyvert. A szerveres fiók ugyanezt
  a szabályt követi a helyi tesztkörnyezetben. A fiókos backend még nem
  élesíthető; a frontend feltöltése nem frissíti a fiók API-ját vagy annak
  közös shop-szabályait. A `deploy:api:ftp` is csak a pályaszerkesztő végpontját
  frissíti, nem a fiókkezelést.
- A hangár előnézete a tényleges hajómodellt mutatja; a festésváltás azonnal
  frissíti a színmaszkot, az előnézet újraindítása nélkül.
  A hajtómű finoman pulzál, a hajó enyhén előre-hátra és oldalirányban lebeg;
  az animációt a Pixi delta idő alapú ciklusa kezeli.
  A készenléti háttér a [hangárképet](./plan/images/image_67937eed.jpg) használja;
  az éles build a [runtime példányt](./src/assets/hangar-background.jpg) tartalmazza.
- A HU / EN / DE gombokkal a teljes felület és a játék HUD-ja nyelvet vált; a választás
  `hu-HU`, `en-US` vagy `de-DE` BCP 47 címkeként marad meg a böngészőben.
  A régi `hu`, `en` és `de` értékek betöltéskor automatikusan migrálódnak.
  Pályamenet közben a nyelvváltás nem indítja újra a játékot.
- A zene automatikusan indul, ha a böngésző engedélyezi; egyébként az első
  kattintás vagy billentyűnyomás oldja fel a hangindítást. A hangok az M
  billentyűvel vagy a hanggombbal némíthatók. Alapértelmezésben a zene 15%-os;
  a zene és az effektek külön hangereje és a némítás a böngészőben megmarad.
- Az előrehaladás a böngésző `localStorage` tárában marad, az adott originhez kötve.
  Indításkor az Easy nehézség legmagasabb feloldott, még nem teljesített pályája
  az alapértelmezett; nehézségváltáskor az adott nehézség szerint választunk.
  Ha mind teljesült, a legmagasabb feloldott pálya indítható újra.
  A hangárban a győzelmek és vereségek előzménye is látható; az első győzelem
  hivatalos, a régi, ismeretlen eredményű teljesítés nem pótolható ismétléssel.
  Az adatokat a böngésző törlése vagy kvótája érintheti. Mentési hiba esetén
  újrapróbálás lehetséges, addig a nem mentett adatok csak a fülben élnek.
  Az éles játék egyszerre egy fülön fut; biztonságos kontextus és Web Locks
  támogatás szükséges.
  Ha a szerveres kampány átmenetileg kevesebb pályát tartalmaz, mint a korábban
  feloldott legmagasabb pálya, a mentés továbbra is érvényes marad. A futó játék
  a feloldást a betöltött pályalista felső korlátjához igazítja.
  Nincs szükség PHP-ra vagy adatbázisra ehhez a prototípushoz.

## Felépítés és korlátok

A React a hangárt és a játék életciklusát kezeli. A szimuláció és
PixiJS-renderelés a [src/game](./src/game) TypeScript-osztályaiban található;
a közös típusok a [src/types](./src/types) könyvtárban.
A `src/` alatti, szülőkönyvtárat átlépő importok az `@/` aliast használják.
Például `@/types/game-state` a `src/types/game-state.ts` fájlra mutat; a TypeScript
és a Vite beállítás ugyanazt az útvonalat oldja fel.
Az önálló nyelvi szótárak a [hu.ts](./src/locales/hu.ts), [en.ts](./src/locales/en.ts)
és [de.ts](./src/locales/de.ts) fájlokban vannak; a közös segédfüggvények az
[i18n.ts](./src/i18n.ts) fájlban maradnak. A magyar szótár kulcsai adják a
típusbiztos fordítási szerződést; az angol és német szótárnak minden kulcsot tartalmaznia kell.
Az ellenséghullámokat a [levels.json](./public/levels.json) definiálja.
A [campaignValidation.ts](./src/shared/campaignValidation.ts) közösen ellenőrzi,
a [levels.ts](./src/game/levels.ts) betölti és exportálja a pályalistát;
a menü, a mentés és a továbbjutás ennek elemszámát használja.
A pályanevek és biomnevek pályánként tartalmazzák a magyar, angol és német szöveget,
ezért új pálya felvétele nem igényel azonosítóhoz kötött fordítási táblát.

## Pályák szerkesztése build nélkül

A kampány egyetlen, a szerverről indításkor letöltött `levels.json` objektum:
`meta` fejlécet és `levels` pályatömböt tartalmaz.
A build a [helyi példányt](./public/levels.json) a `dist/levels.json` fájlba másolja;
éles üzemben a játék `index.html` fájlja melletti szerveres példányt használja.
A pályákat a beépített pályaszerkesztővel mentsd; az FTP a már szerkesztővel
mentett fájlt telepítheti. A betöltés
`no-store` kéréssel történik; futó játék nem változik, az új adat oldalfrissítéskor
érvényes. Ügyelj arra is, hogy a szerver/CDN ne szolgáljon ki régi fájlt.

Az 1-es sémaverzióban a `meta` mező a szerkesztő verzióját, az ellenőrzés
UTC-időpontját, a generátor nevét és a `levels` RFC 8785 kanonikus JSON-jából
számolt SHA-256 hash-t tartalmazza. A játék, az editor és a CLI ugyanazzal a
Zod- és üzleti validációval ellenőriz. A hash nem hitelesítés: a PHP tokenes
mentési jogosultsága ettől független.

Régi, tömbformátumú szerveres kampánynál készíts külön biztonsági másolatot,
telepítsd az új PHP API-t és frontendet, majd a szerkesztőben mentsd a felajánlott
migrációt. A meglévő pálya- és eseményazonosítók, valamint a kampányadatok
megmaradnak; csak hiányzó régi eseményazonosítók pótlódnak. Mentés előtt nincs
további szerkesztés; az előző fájl `levels.json.bak` néven megmarad.
Az átállás alatt a régi frontend és az új API nem kompatibilis. A migráció nem
automatikus, a normál FTP deploy megőrzi a szerveres kampányt.

Az esemény-ID-k pályánként és eseménytípusonként egyediek, 1–48 ASCII betűből,
számjegyből, kötőjelből vagy aláhúzásból állnak. A szerkesztő új eseménynél
véletlen ID-t hoz létre; meglévő esemény ID-jét átrendezéskor, időpontváltoztatáskor
is meg kell őrizni. Törölt esemény ID-jét ne használd újra. Hullámtagonként
a hullám ID-je és a tag helye azonosítja a jutalmat, ezért a darabszám vagy a
tagok jelentésének módosítása befolyásolhatja a korábbi igényeket.

1. A szerkesztőben módosítsd és mentsd a kampányt; új pályát a beépített
   másolás gombbal vegyél fel. Ne írd át kézzel a hash-elt adatokat.
2. Szükség esetén ellenőrizd a mentett fájlt:

   ```sh
   npm run validate-levels -- "C:\utvonal\levels.json"
   ```

   Paraméter nélkül a helyi `public/levels.json` ellenőrződik. A parancs ugyanazt
   a validátort használja, mint a játék; hibán nem nulla kilépési kódot ad.
   A sorszám és az elvárt ID segít megkeresni a hibás pályát.
3. Az online editor közvetlenül a szerverre ment. Helyben mentett kampányt csak
   szándékos felülíráskor telepíts FTP-vel, a szerveres példány mentése után.

Meglévő pályát is így módosíthatsz, de a mentések numerikus pályaazonosítót
tárolnak: meglévő ID-t ne számozz át, ne használj új pályához, és ne törölj.
Ha a lista rövidebb a már feloldott szintnél, a futó játék a betöltött lista
végéhez igazítja az elérhető pályát.
Hiányzó, hibás vagy nem elérhető fájlnál lokalizált indítási hiba és újrapróbálás
jelenik meg, a mentés érintetlen marad.

### A JSON mezői

- Gyökér: `meta` és `levels`; a pályamezők a `levels` tömb elemeiben vannak.
- `name`, `biome`: nem üres magyar, angol és német szöveg; `accent`:
  egész RGB-szín 0 és 16777215 között; `backgroundColor`: `#RRGGBB`.
- `fleet`: `harbor`, `fortress`, `reactor` vagy `antarctic`; az adott készlet a kis
  ellenségeket, a lövegeket és a boss kinézetét és támadásait is meghatározza.
- `terrain.floor`: `industrial`, `crystalline`, `volcanic` vagy `antarctic`. `props` dekorációnál a
  `props` nem üres, a `structures` pontosan hat elemet tartalmaz; `clouds`
  esetén mindkettő üres. Az engedélyezett nevek a
  [típusokban](./src/types/game-state.ts) és a mintában szerepelnek.
- `duration`: pozitív másodperc a boss megérkezéséig; `bossHealth`: pozitív
  boss-alappáncél (a pajzs és a skálázás játéklogika). A kis hajók ereje a
  pályaszámmal és az eltelt idővel is nő.
- `waves`: időrendben `at` másodperc, `count` 1–40, `kind` pedig `scout`,
  `fighter`, `heavy`, `bomber` vagy `turret`. Az idő nemnegatív és kisebb a
  `duration` értékénél. A bomber külön célkövető bombamechanikát használ.
  Az opcionális `zone` értéke `left`, `center`, `right` vagy `full`: a teljes
  hullám véletlen kezdőpozíciót kap a bal, középső, jobb harmadban vagy a
  teljes szélességben. A hullám tagjai egy alakzatként mozognak, sprite-szélességük
  között 12 px kezdőréssel; a validátor elutasítja, ha nincs hely az alakzatnak
  és a véletlen eltolásnak. A mozgás később kivetheti őket a zónából.
  A zóna nélküli hullámok régi elosztása változatlan. A játék futamonként
  új seedet használ a spawnokhoz; azonos seed és hullámsorrend ugyanazokat a
  spawnokat adja, de a seedet a játékos nem állíthatja be, és ez nem teszi
  a teljes játékot determinisztikussá.
  A normál ellenfelek közös poolja legfeljebb 40 aktív entitást tartalmaz;
  a validátor a hullámok lehetséges átfedését konzervatívan, lelövés nélküli
  képernyőelhagyással és időzítési ráhagyással ellenőrzi. Ez biztonságosan
  játszható, de kizárólag gyors lelövésre építő hullámokat is elutasíthat.
  A korábban validált egyedi kampányokat az új szabály alapján újra kell
  ellenőrizni. A boss külön foglalt helyet használ.
  A `variant` opcionális, csak `reactor` esetén és a megfelelő szerepkörrel
  validálódik, de a runtime jelenleg figyelmen kívül hagyja; az editor nem
  kínálja fel, amíg a hozzá tartozó artwork- és runtime-támogatás el nem készül.
- `gates`: időrendi `at`, `left`, `right`, `mode`: `constant` vagy `periodic`.
  A szélek 32–688 közötti virtuális koordináták, `left < right`; az állandó
  kapu teljes szélessége a pólusokkal együtt legfeljebb 432 pixel
  (`right - left + 68 <= 432`). Az idő itt is kisebb a pálya hosszánál.

### Új ellenség vagy boss fejlesztése

A JSON meglévő készleteket kombinál, nem definiál új AI-t, fegyvert, sprite-ot
vagy bossviselkedést. Ezekhez kódmódosítás és új build kell:

1. Bővítsd az [ellenségtípusokat](./src/types/enemy.ts), a
   [pályatípust](./src/types/game-state.ts) és a [validátort](./src/game/levels.ts);
   új mezőknél gondoskodj a régi JSON-ok kompatibilitásáról.
2. Állítsd be a fegyvereket, mozgást, sebzést és bossmintákat a
   [szabályokban](./src/game/rules.ts); a speciális hullámok a
   [SpectralWaves](./src/game/combat/SpectralWaves.ts), a játékbeli létrehozás és
   bossmozgás a [Game](./src/game/Game.ts) része.
3. Az új képeket a [sprite-előkészítővel](./scripts/prepare_sprites.py)
   alakítsd át és az atlaszokat a [SpriteAssets](./src/game/assets/SpriteAssets.ts)
   betöltéséhez, medencéihez és a megfelelő megjelenítéshez kapcsold. Új hanghoz
   a hangkezelést és a három nyelvű forrásmegjelölést is frissítsd.
4. Adj célzott validációs, harci és mentési teszteket, ellenőrizd a három
   nyelvet, futtasd a teszteket és a buildet. A deploy megőrzi a régi szerveres
   JSON-t, ezért az új sémát használó kampányt külön, ellenőrzötten telepítsd.

A [plan](./plan) gameplay-képei vizuális referenciák; a hajó- és tereptárgyképekből
előkészített PNG-atlaszok adják a hajók, ágyúk, terepdekorációk és pajzs grafikáját.
A lövedékek procedurálisak; a robbanások közös atlasztextúrákat használó,
újrahasznosított sprite-animációk. A háttérszakaszok és lövedékek szintén
újrahasznosított készletekből származnak. A skinek egyelőre
neonszín-változatok; cserélhető skintextúrák és pályán belüli biómátmenetek még nincsenek.
A terep neonfényei külön, additív fényrétegen jelennek meg, finom, delta idő alapú,
eltolt fázisú `alpha`-pulzálással. A fényréteg együtt mozog az újrahasznosított
háttérszakaszokkal, és a hajók, illetve lövedékek mögött marad.
A játéktér fix 720 × 1280 felbontású, képaránytartó méretezéssel.
A tereptárgyak a teljes szélességben, véletlen típusokkal, méretekkel és
cellán belüli pozíciókkal jelennek meg. A chunk újrahasznosításakor új elrendezést
kapnak, ugyanazon sprite-ok és fény-/árnyékrétegek megtartásával.
Chunkonként hat véletlen dekoráció és hat strukturált elem váltakozik:
padlópanelek, irányjelzők és kétféle szellőző. A dokksávok, visszafogott sárga
figyelmeztető csíkok, mélyebb aknák és hidak a varratmentes alaprétegen vannak.
A tereptárgyakat 15/18 pixellel eltolt, 0,5 alpha értékű árnyék és vékony
neon padlókeret horgonyozza le. Hat újrahasznosított, 0,25 alpha értékű
ködfoszlány gyorsabban görög a dekorációknál, de a hajók és lövedékek mögött marad.
Az új ipari dekorációk: rakományláda, hűtőtorony, tartálycsoport,
napelempár és csővezetékes padlóplatform. A meglévő véletlen dekorációk
közé kerülnek, ugyanazzal a méretezéssel, árnyékkal, padlókerettel és
finoman pulzáló fénymaszkkal; nem okoznak ütközést vagy sebzést.

### Pályánkénti környezet

| Pálya | Alapszín | Főbb dekorációk | Boss páncél / pajzs |
| --- | --- | --- | --- |
| Neonkohó / Neon Forge | `#132d4e`, orbitális ipari zóna | lassú köd és gyorsabb, magas felhők | 2200 / 550 |
| Kristályhasadék / Crystal Rift | `#160f24`, kristályos hegyvilág | lassú folyóköd és gyorsabb, magas felhők | 3600 / 900 |
| Magmamag / Magma Core | `#0b1c19`, vulkanikus reaktorkomplexum | generátor, hűtőtorony, tartályok, csőplatform, rakományláda | 4700 / 1175 |
| Sarkvidéki Front / Polar Front | `#10232c`, antarktiszi kutatóbázis | jégsziklák, jégcsúcsok, hótorlaszok, kutatóállomás és sátrak | 6000 / 1500 |

A bossértékek alapértékek, ezekre kerül a meglévő hajófüggő skálázás.
A JSON `backgroundColor` mezője a renderelő hatjegyű hex alapszíne;
az `accent` a külön neonfények színe. A `terrain.floor` választja ki a
képes, függőlegesen ismétlődő alapot: `industrial` az első pályán
([terrain-bg-05.jpg](./plan/images/terrain-bg-05.jpg)) → `neon-forge-floor`; az ipari zóna,
a kristályos hegyvilág ([terrain-bg-04.jpg](./plan/images/terrain-bg-04.jpg)) → `crystal-rift-floor`,
a vulkanikus zóna ([terrain-bg-03.jpg](./plan/images/terrain-bg-03.jpg)) → `magma-core-floor`;
a negyedik pálya az `antarctic-floor` textúrát használja.
Az előkészítés aránytartó képkivágással, enyhe lágyítással, csökkentett
telítettséggel és fényerővel készít 720×1152-es runtime frame-eket.
A felső/alsó képrész 128 pixeles átkeverése és az azonos peremsor
eltünteti a görgetési illesztést; a háttér RGB-csúcsai legfeljebb 120/255-ösek.
A `TilingSprite`, a földi dekorációk, a lövegek és az energiakapuk közös,
1,3 pixel/delta talajsebességgel görgetnek, a háttér a tényleges
textúramagasságnál fordul körbe. A talaj és a földi objektumok külön
konténerben vannak a levegőbeli ködtől, felhőktől és szálló részecskéktől;
a felhők a földi lövegek fölött, de a hajók és lövedékek alatt jelennek meg.
Az alapképre rajzolt terep csak díszlet:
nem változtatja meg az ütközést, sebzést vagy pályaórát.
A `terrain.props` a pályán engedélyezett dekorációk listája, a
`terrain.structures` hat elemű padlóminta `terrain.decorations: "props"` esetén.
A jelenlegi 1. és 2. pálya `"clouds"` módot használ: a két dekorációlista üres, így nem rajzolunk
lebegő ládákat, platformokat, árnyékokat vagy neon padlókereteket.
A [terrain-clouds-sprites-01.jpg](./plan/images/terrain-clouds-sprites-01.jpg) négy
feliratmentes frame-jéből öt széles ködfoszlány (0,9 pixel/delta, alpha 0,10)
úszik az alap felett, a folyó középső sávjában; fölöttük hat könnyebb felhő
(4,6 pixel/delta, alpha 0,18) mozog. Mindkét réteg a hajók/lövedékek mögött
marad, a sprite-ok újrahasznosulnak, szünetben a mozgás megáll. A harci lövegek,
energiakapuk és pályaidő ettől nem változnak; a 3. és 4. pálya `props` módot használ.
A neveket a
[game-state.ts](./src/types/game-state.ts) típusai rögzítik.
A kezdeti elhelyezés és minden chunk-újrahasznosítás csak az adott pálya
listáiból választ; az atlaszok és sprite-készletek továbbra is megosztottak/újrahasznosítottak.

## Sprite-atlaszok

A [src/assets/sprites](./src/assets/sprites) célhoz kötött RGBA PNG-atlaszokat és
hozzájuk PixiJS v8 `Spritesheet` JSON-leírókat tartalmaz. Az eredeti
[ship_02.jpg](./plan/images/ship_02.jpg), [ships_sprite_01.jpg](./plan/images/ships_sprite_01.jpg)
és [tereptargyak_effektek.jpg](./plan/images/tereptargyak_effektek.jpg), továbbá a
[terrain-features-sprites.jpg](./plan/images/terrain-features-sprites.jpg) és
[terrain-features-sprites-02.jpg](./plan/images/terrain-features-sprites-02.jpg) a `plan/images` alatt marad.
Mind a négy pálya saját, átlátszatlan 720×1152-es `floor` textúrát használ, külön
1024-es atlaszvászon nélkül; ezeket is a
[prepare_sprites.py](./scripts/prepare_sprites.py) generálja. A Neon Forge
`floor-light` csak előkészített opcionális textúra, jelenleg nincs betöltve
runtime-ba a memóriaigény miatt.

A közös `main-fleet` atlasz a Neon Forge négy kishajóját és lövegfejét használja
minden pályán. A `main-ground` a közös platformot, kapuoszlopokat és roncsokat
tartalmazza. A semleges testek külön maszkját a pálya `accent` értéke színezi;
a boss továbbra is pályánként egyedi. Újragenerálásuk a meglévő forrásatlaszokból:
`python scripts\prepare_sprites.py main-fleet main-ground`.

A `boss-fleet-01` a Neon Forge és Crystal Rift, a `boss-fleet-02` a Magma Core
és Antarctic bosst tartalmazza, a hozzájuk tartozó fény-frame-ekkel ugyanabban
az atlaszban. Futás közben csak az aktuális pálya atlasza töltődik be.
4 GB alatti memóriajelzésnél a fény-frame nem jelenik meg, de a közös atlasz
részeként betöltődik. A két atlasz a régi flotta- és fényatlaszokból
újragenerálható: `python scripts\prepare_sprites.py boss-fleet-01 boss-fleet-02`.
A régi flotta- és fényatlaszok, valamint a lövegrom forrásatlasza a
[plan/atlaszok](./plan/atlaszok) mappában maradnak az újrageneráláshoz;
nem részei a játék buildjének. A már nem használt `destroy-sprite` is itt
van archiválva. A szkript az ilyen köztes atlaszokat itt frissíti, nem a
runtime sprite-mappában.

Az új ipari dekorációk forrása a
[tereptargyak_sprite_01.jpg](./plan/images/tereptargyak_sprite_01.jpg); az öt kiválasztott
elem és illeszkedő fénymaszkja külön atlaszt alkot, számozott képfeliratok nélkül.
A második `terrain-features-sprites` kép teljes toronynézeteiből nem készül feltételezett irányanimáció:
az északi fej külön, talp nélküli kivágást kapott, a forgáspontját áttetsző
kitöltéssel a frame közepére igazítottuk. A talp külön platform-sprite.
A kapu két oszlopa a közös földi atlaszban, sugara a terepatlaszban található.
A [destroyed_gate_01.jpg](./plan/images/destroyed_gate_01.jpg) bal és jobb romja
ugyanebbe az atlaszba kerül; a [destroyed_cannon_01.jpg](./plan/images/destroyed_cannon_01.jpg)
cián és vörös lövegromja külön forrásatlaszt kap. A közös lövegrom a fej utolsó
irányát követi, és a pálya színét használja.
A sugár szélekig érő világos magját explicit maszk őrzi meg a fehér matte eltávolításakor.
A Neon Forge forrásflottát a hat frame-es `neon-forge-fleet` atlasz adja:
`scout`, `fighter`, `heavy`, `bomber`, `neon_forge_boss`, `turret_head`.
A második és harmadik pálya a [ship_04.jpg](./plan/images/ship_04.jpg),
[ship_05.jpg](./plan/images/ship_05.jpg), [ship_06.jpg](./plan/images/ship_06.jpg)
és [ship_07.jpg](./plan/images/ship_07.jpg) kiválasztott frame-jeiből készül.
A körgyűrűs Sentinel hét belső ablaka explicit átlátszó
kivágást kapott, a világos reaktormag megmarad. A vörös és zöld löveg fejét
a talptól leválasztjuk, a forgáspont köré kitöltjük és északi irányba forgatjuk;
a zöld hajók szintén a játékbeli irányhoz igazított frame-eket használnak.
A régi flottaatlaszokban szereplő kishajókat a játék már nem tölti be.
A bomber bombája külön `combat-weapon` atlaszból érkezik, és csak akkor töltődik,
ha a validált kampány ténylegesen tartalmaz bomber hullámot.
A három `energy`, `shield` és `xp` csomag forrása a
[packages.png](./plan/packages.png); átlátszó, vágott runtime-atlasza
`python scripts\prepare_sprites.py packages` paranccsal generálható újra.

A [SpriteAssets](./src/game/assets/SpriteAssets.ts) `Assets.load` után `Spritesheet.parse()`
segítségével tölti be a frame-eket. A PNG-k Vite által hash-elt URL-jeit használja;
a JSON bekerül a bundle-be, ezért az éles környezetben nincs szükség a `plan` mappára.
A PNG-források megosztott cache-ben maradnak, a pályamenet saját frame-textúrái
a menet felszabadításakor megszűnnek.

A kivágás és fehérháttér-eltávolítás a [prepare_sprites.py](./scripts/prepare_sprites.py)
szkripttel reprodukálható. A fehér hátterű JPG-ből visszanyert áttetsző glow közelítés;
az átfedő effektcsoportok nem szerepelnek önálló animációs képkockákként.
A hajók kivágásából a szomszédos elemeket leválasztjuk. A külön szín-/fénymaszkok
megőrzik a hajó neonszínezését és a terepfények eltolt fázisú pulzálását.
Floor-generáláskor a `*-floor-light.png` fájl ugyanabban a 720×1152-es
hasznos méretben készül el, a varrat pedig 40 soros átmenettel simul.
Elkészült flottaatlaszhoz a pályaspecifikus light-atlasz képkockánkénti
fényerő- és színküszöböt kap, hogy a vörös/narancs neon ne halványuljon ki.

Python és Pillow csak az atlaszok újragenerálásához kell, a játék futtatásához nem:

```sh
python -m pip install -r scripts\requirements.txt
python scripts\prepare_sprites.py
python -m unittest discover -s scripts -p test_prepare_sprites.py
```

A négy robbanásatlasz külön is újragenerálható:

```sh
python scripts\prepare_sprites.py ship_explosion_sprite_01 ship_explosion_sprite_02 ship_explosion_sprite_03 terrain_explosion_sprite_01
```

A romok atlaszai külön: `python scripts\prepare_sprites.py terrain-features-sprites destroyed_cannon_01`.

A Neon Forge fényatlasz külön is újragenerálható:
`python scripts\prepare_sprites.py neon-forge-fleet-light`.
Minden ilyen `*-fleet-light` cél a vele azonos nevű alap-atlasz meglévő PNG- és
JSON-fájlját használja, és a frame-koordinátákat, valamint a trim-metaadatokat
változatlanul másolja át.
Az első pályás floort és a fényatlaszt így lehet újragenerálni:

```sh
python scripts\prepare_sprites.py neon-forge-floor neon-forge-fleet-light
```

A `combat-weapon.png/.json` külső, kézzel készített kétframe-es atlasz
(`bomber_bomb`, `magma_bomb`). A sprite-generátor csak a jelenlegi fájlokat
ellenőrzi; automatikusan nem írja felül.

A [ship_explosion_sprite_01.jpg](./plan/images/ship_explosion_sprite_01.jpg) hajókhoz,
a [terrain_explosion_sprite_01.jpg](./plan/images/terrain_explosion_sprite_01.jpg)
földi lövegekhez, a [ship_explosion_sprite_02.jpg](./plan/images/ship_explosion_sprite_02.jpg)
energiakapu-oszlopok elektromos robbanásához használatos. A
[ship_explosion_sprite_03.jpg](./plan/images/ship_explosion_sprite_03.jpg) zöldplazma-sorozata
előkészített, de jelenleg nincs hozzá új fegyvermechanika bekapcsolva.
A fekete matte és a rácsvonalak eltávolítása után mindegyik atlasz 16 középre
igazított képkockát tartalmaz; egy képkocka négy deltaegységig látszik.
A földi robbanások a talajjal együtt mozognak; szünetben az animációk is megállnak.
A kezdeti négy fényes képkocka után az áttetszőség fokozatosan nő: az alpha
négyzetes lecsengéssel nullához tart, csökkentve a késői képkockák négyzetes szélét.

## Harci látvány és fegyverek

A [gameplay_02.jpg](./plan/images/gameplay_02.jpg) alapján a boss keskeny, szegmentált,
vörös életerősávot kapott cián műszaki kerettel és százalékos kijelzéssel.
A boss alap-páncéléletereje 2200 / 3600 / 4700 / 6000; ezen felül 25% pajzsot
kap (alapértéken 550 / 900 / 1175 / 1500), ugyanazzal a hajófüggő skálázással, regeneráció nélkül.
A lövedék először a pajzsot sebzi, a fennmaradó sebzés a páncélra kerül.
Az alsó HUD és a boss felső kijelzője külön szegmentált pajzs- és páncélsávot
mutat százalékos feliratokkal. Ezek az elsődleges állapotkijelzések; a hajók
körül nincs külön teljes körív. A saját páncél a festésszínt, a boss páncélja
vöröset, a pajzs ciánt használ.

### A HUD formázása

A teljes játéktér-HUD stílusa külön [hud.css](./src/game/hud.css) fájlban
módosítható: betűk, színek, panelek, szegmentált sávok és
szünet/levezetés feliratok. Például `--shield-color`, `--boss-armor-color`,
`--hud-frame-color`, `--hud-background`, `--hud-font` értéke szabályozza a látványt.
A játékos `--armor-color` változóját a kiválasztott festés adja.
A [GameHud](./src/game/GameHud.ts) imperatív HTML-réteget kezel,
a Pixi vászonnal együtt skálázva a 720 × 1280 virtuális térben.
A szöveges/sávos HUD legfeljebb 10 Hz-cel és sebzéskor frissül; nincs
kockánkénti React- vagy store-frissítés.

Elfogadott találatkor rövid, a hajóformát követő additív glow jelenik meg.
Pajzstalálat cián, páncéltalálat sárgás-narancs/vörös. A találati effekt a cél
saját atlasztextúráját használja 4%-os felnagyítással, ezért nincs külön kör,
szünetben megáll, újrahasznosításkor és pusztuláskor eltűnik.
30% alatti páncéléleterőnél a háttér finoman vörösen pulzál (0,35 Hz);
10% alatt gyorsabban (0,9 Hz). A sima pulzus legfeljebb 12%-os fedettségű,
a hajók, lövedékek és HUD fölé nem kerül. Szünetben megáll, a robbanásos
levezetéskor eltűnik; a küszöbök a maximális páncéléleterőhöz viszonyulnak, nem a pajzshoz.

Minden lövedék világos magból és külön, additív glow-sprite-ból áll.
Mindkettő közös objektumkészletből és megosztott textúrákkal működik; a glow
nem igényel képkockánként létrehozott filtert.

- Saját hajó: cián plazma.
- Ellenséges lézer: vékony vörös vagy hosszabb, gyorsabb, lime-zöld lövedék.
- Plazma: lassabb, nagyobb, lila lövedék; nehéz plazma: nagy narancsszínű lövedék.
- Flak: sárga, kerek légvédelmi lövedék.

Az ellenfélkészletet a [levels.json](./public/levels.json) `fleet` mezője választja,
amelyet a [levels.ts](./src/game/levels.ts) validál. A fegyverek és mozgások a
[rules.ts](./src/game/rules.ts) típusos konfigurációjából származnak.

| Pálya / készlet | Boss | Kis hajók és lövegek |
| --- | --- | --- |
| 1. Neonkohó / `harbor` | Új ipari `neon_forge_boss`: 5 lézeres legyező + 2 célzott nehéz plazma | Scout 56×62, fighter 72×78, heavy 92×98, bomber 96×78; az első három hagyományos fegyvermintát, a bomber poolozott célkövető bombát használ |
| 2. Kristályhasadék / `fortress` | A `ship_04` bal oldali körgyűrűje: forgó, 8 lézeres teljes kör + célzott, 3 nehéz plazma | `ship_05` vörös hajók: célzott lézer, illetve cikcakkos vadász 3 plazmás legyezővel; vörös kétcsövű fej, két párhuzamos gyors vörös lövedékkel |
| 3. Magmamag / `reactor` | A `ship_07` középső zöld hajója: célzott, 3 zöld lézer + széles, 5 nehéz plazma | `ship_06` zöld hajója és a `ship_08` három új változata: gyors zöld lézer; zöld löveg, három gyors vörös lövedékes legyezővel |
| 4. Sarkvidéki Front / `antarctic` | 5 lézeres legyező + széles, 5 nehéz plazma; két késleltetett, ellentétesen forgó energiagyűrű | A sarkvidéki flottatlasz szerepkör-frame-jei; a hullámok fegyverzetét az `antarctic` loadout választja |

A körsugár a Sentinel közepéből indul, a lövési iránya delta idővel forog.
A harmadik Sentinel a beérkezés után legfeljebb 22 virtuális pixelt lebeg fel-le;
a cikcakkos vadászok teljes hajóteste a játéktéren belül marad.
Minden boss két, egymástól független delta-idős újratöltést használ.
A lövéshangok továbbra is fegyverhez kötöttek, a meglévő hangkészletből.

A bomber bomba 0,8 másodperces előjelzése alatt a célkereszt a játékos aktuális
pozícióját követi. Ezután a bomba 3,4 pixel/delta sebességgel, korlátozott
fordulással továbbra is a játékost közelíti, miközben a függőleges sprite nem
forog. A figyelmeztető jelzés sugara 55 pixel, a közelségi robbanást a mozgás
előtti 54 pixeles távolság váltja ki. Robbanáskor a robbanás helyétől mért legfeljebb
75 pixeles távolságnál egyszeri 30 alap-sebzést ad, majd eltűnik; a bombázó
pusztulása után is végigfut.

Egy kis ellenség fegyvere az élettartama alatt nem változik; a boss két
alapfegyvert használ. A pályaórát és a görgetést az egyszerű ágyúk nem lassítják.
A földi ágyúk külön platformon állnak, fejüket delta idővel a hajó felé fordítják,
és a cső irányában, annak végétől lőnek. A talp és árnyéka nem forog.
A fej, talp, fénymaszk, árnyék és találati glow együtt hasznosul újra;
a 37 pixeles ütközési sugár és 35 CR jutalom megmaradtak. Az új készletek
csak a jóváhagyott mozgás- és fegyvermintákban térnek el; az életerők, pajzsok,
ütközési méretek, jutalmak és hajófüggő/pályaelőrehaladási skálázás nem változtak.
Későbbi terv: nagyobb, nehezebben legyőzhető ütegek harc közbeni pályalassítással;
ennek mértéke és aktiválási feltétele még egyeztetendő.

### Boss: 50%-os rohamfázis

Mind a négy boss a megmaradt páncéléleterő 50%-ánál vagy alatta rohamozni kezd;
a pajzs nem része a küszöbszámításnak. A két alapfegyvere tovább működik, mellé
célzott, hármas flak kerül saját, 3 másodperces újratöltéssel. A boss a játékost
követi 3 virtuális pixel/delta sebességgel, tehát lassabb a játékos
7 pixel/delta billentyűzetes és 8 pixel/delta mutatós mozgásánál.
Az érintkezés 90 alap sebzés/mp, az eddigi ellenfél-sebzésskálázással, először
pajzsra. Figyelmen kívül hagyja a lövedéktalálat utáni sérthetetlenséget.
Swept körütközésből mért érintkezési idővel számolunk, bármely megközelítési
irányból, nem teljes képkockát számlázva. Szünetben a követés és az extra
újratöltés is megáll; a levezetés megszünteti az aktív támadókat.

### Boss: 30%-os energiafázis

30% megmaradt páncélnál a roham és a korábbi fegyverek mellé küllős,
menekülőrésekkel megszakított energiagyűrű kerül. Saját újratöltése 3 másodperc; minden
hullám előtt 0,8 másodperces, fokozatosan erősödő előjelzés látszik.
A középpont az előjelzés kezdetekor rögzül, nem követi utólag a hajót.
A löket egy pontból, fényes központi robbanással, fehér maggal és a pálya
kiemelőszínét követő additív fénnyel indul, majd a
középponttól távolodva finoman szétszóródó energiarészecskékké porlasztódik.
A porlasztódás vizuális; nem szünteti meg a gyűrű sebzését.
A boss magja minden pályán a kiemelőszínnel pulzál, majd a hajó középpontjában
fehér villanás, rövid méret- és fénypulzus, valamint enyhe képernyőrázás kíséri
a háromrétegű hullámot. A hullám pereméről rövid életű részecskék válnak le.
A szaggatott hullám puha élei egyszer, a közös textúra előállításakor készülnek,
így a játék közben nem fut rajta külön elmosó szűrő. A PixiJS Canvas
megjelenítője nem támogatja ezt a szűrőt, ezért ott az élek élesek maradnak.
Az 1. pályán a sugár és a sebző ütközés együtt, köbös
ease-out görbével tágul: kezdetben gyorsabban, majd fokozatosan lassabban, az
eddigi maximális sugár elérésének idejét megtartva. A többi boss sebessége nem változik.
A támadás kilövését a Braam hangeffekt rövidített, 5,9 másodperces változata
kíséri, kettős hullámnál egyszer; az eredeti hangfájl a `plan/music/` könyvtárban marad.

- 1. pálya: hat fix, egyenként 20°-os menekülőrés.
- 2. pálya: hat 20°-os rés, a gyűrűvel együtt 30°/másodperc sebességgel forogva.
- 3. pálya: két robbanás ugyanabból a rögzített pontból, 0,6 másodperc különbséggel.
  Az első négy 30°-os, a második nyolc 15°-os rést hagy; egyik sem forog.
- 4. pálya: két, egyenként nyolc 15°-os rést hagyó robbanás ugyanabból a pontból,
  0,6 másodperc különbséggel; a gyűrűk ellentétes irányban, 30°/másodperc
  sebességgel forognak.

A rések szögszélessége állandó, fizikai szélességük a robbanás sugarával nő.
Az egyik rés induláskor a játéktér közepe felé mutat.
A hullám 35 alap sebzést okoz az ellenfél-sebzésskálázással, pajzsra először,
hullámonként legfeljebb egyszer, a lövedék-sérthetetlenségtől függetlenül.
A harmadik és negyedik pálya két-két robbanása külön-külön okozhat sebzést.
A mozgó játékos és a táguló gyűrű képkockák közötti keresztezését is ellenőrizzük;
a forgó szektorok köztes érintkezése sem marad ki. Négy újrahasznált gyűrű közös,
egyszer generált energiaatlaszt, központi robbanás-sprite-ot és gyűrűnként 96 előre létrehozott, közös
fehér textúrát használó részecskét használ; minden gyűrű további 32
poolozott részecskét kap, képkockánkénti
grafika-/filterlétrehozás nélkül. A részecskék csak a veszélyes szektorokban mozognak.
Szünetben az előjelzés, a központi robbanás, a gyűrű,
a részecskék és az újratöltés is áll; levezetéskor
és kilépéskor minden hullám törlődik, a futam saját textúrája felszabadul.

### Későbbi interaktív terepelemek

Az ágyúk és energiakapuk interaktívak; a szellőzők, bunkerek, hidak és
platformdekorációk nem okoznak ütközési sebzést. További tervek:

- Generátorok/hordók láncreakcióval és extra kredittel.
- Radartornyok, amelyek az ellenséges célzást vagy hullámgyakoriságot befolyásolják.
- Magas épületek ütközési zónával, valamint lassító/mágneses mezők.

A hatótávokat, sebzést, jutalmakat, időzítést és lassítási szabályokat
megvalósításuk előtt külön egyeztetni kell.

## Nehézség és fejlesztések

A mentett fejlesztéseket, fegyverértékeket és vásárlási árakat nem csökkentjük.
A menet elején rögzített hajókonfiguráció mérsékelt ellenfélskálázást ad:

- Életerő: a fegyver relatív tűzerejének négyzetgyöke, legfeljebb 2,25-szörös szorzóval.
- Sebzés: a páncél és pajzs együttes kapacitásának relatív négyzetgyöke,
  legfeljebb 1,5-szörös szorzóval.
- A kis ellenfelek megjelenésükkor további pályaelőrehaladási szorzót kapnak:
  a bossig fokozatosan legfeljebb 2,2-szeres életerő, 1,4-szeres sebzés
  és 20%-kal rövidebb újratöltés. A már megjelent ellenfelek nem gyógyulnak vagy
  váltanak fegyvert utólag.
- A boss csak a hajófüggő szorzót kapja, a kis ellenfelek pályán belüli erősödését nem.
- A kis űrhajók alappáncélja pályánként 6-tal, alapsebzésük az első pályához
  képest pályánként 15 százalékponttal nő (1× / 1,15× / 1,30×).
  Ez külön szorzó a hajófüggő és pályán belüli skálázás mellett;
  a lövegek és bossok sebzését nem változtatja meg. A jutalmak változatlanok.

A fejlesztések előnye megmarad. Az első boss ideális, folyamatos találatokkal
számolt harcideje a plusz pajzzsal alapfegyverrel kb. 46 másodperc, maximális
fegyverrel kb. 20 másodperc; a tényleges harcidő a manőverezéstől is függ.

## Hangok és források

A Howler.js kezeli a hangot a PixiJS-től külön. A hangár és a normál játékmenet
EnergySound zenéjét használja, a boss-harc kaazoom zenéjére vált.
A zene ismétlődik; szünetben és háttérbe helyezett böngészőlapon elhallgat.
A pályamenet végén leáll, a hangárba visszatérve a hangárzene indul.
A lövéseknél legfeljebb hat hang szól egyszerre; az új hang a legrégebbit váltja.
A kétcsövű plazmafegyver az első, a háromcsövű (MK.3+) a második lövéshangot
használja. A vadászok a második, a boss nehéz plazmája az eredeti negyedik
lövéshanggal lő. Az új hangok hozzárendelése:

- Felderítő lézer: `se_clk3xsdraix4lnbc.mp3`.
- Boss lézer: `se_dleihc4yp4c5gylp.mp3`.
- Forgófejű ágyú: `se_jhnsyquhtpwmeoo2.mp3`.

A hang fegyverhez kötött, nem választható külön. Az ellenséges fegyverhangok
halkabbak a saját fegyvernél.
Az állandó és időszakos energiakapu egyaránt a
`rayon-plasma-laser-fulgurant_se_b4hm5titeabf2diw.mp3` hangot használja.
Egy közös, ismétlődő hang szól, amíg legalább egy aktív sugár látható a
játéktérben; az előjelzés és a kikapcsolt állapot néma. Kikapcsoláskor,
képernyőn kívül, levezetéskor és menetmegszakításkor leáll.
Szünetben, háttérbe helyezéskor és M némításkor szünetel, majd szükség esetén
folytatódik. Az effekthangerő 55%-át használja, és nem foglalja a lövések
hat hanghelyének egyikét. Az eredeti 10 másodperces WAV megmarad,
a 128 kb/s-os MP3 kb. 91%-kal kisebb. A megadott SFX Engine-forrás bekerül a stáblistába.
A boss és a saját hajó megsemmisítése többszörös robbanást, lökéshullámot,
enyhe képernyőrázkódást és elsötétülést indít. A levezetés alatt az aktuális
zene folytatódik. A robbanásnak egyelőre nincs külön hangja.

Az eredeti fájlok és az alkotók jegyzéke a [plan](./plan) könyvtárban maradnak.
A játék a [src/assets/audio](./src/assets/audio) 128 kb/s-os MP3-változatait tölti be:
a zenék körülbelül 50%-kal, a WAV-lövéshangok 91%-kal kisebbek.
A konvertálás FFmpeg segítségével történt; nem szükséges a játék futtatásához.
Új változat készítéséhez például:

```sh
ffmpeg -i input.wav -vn -c:a libmp3lame -b:a 128k -ar 44100 output.mp3
```

A hangár „ZENE / FORRÁSOK” gombja megnyitja az alkotók linkjeit és az aktuális
nyelv teljes forrásjegyzékét:
[licenses.hu.txt](./src/assets/licenses.hu.txt),
[licenses.en.txt](./src/assets/licenses.en.txt) vagy
[licenses.de.txt](./src/assets/licenses.de.txt).
Nyelvváltáskor a jegyzék azonnal frissül. Mindhárom szöveg bekerül a buildbe;
nem szükséges külön a `plan` mappát publikálni.
Az eredeti forrásjegyzék nem helyettesíti az adott szolgáltatók licencfeltételeit.
Az új három fegyverhanghoz megadott SFX Engine-forrás és a fájlnevek szintén
szerepelnek a forrásjegyzékben; ismeretlen alkotói adatot nem tüntetünk fel.
Poradovskyi további zenéje szerepel a jegyzékben, de jelenleg nem szól a játékban.

Projektirányelvek: [English](./.github/copilot-instructions.md) /
[Magyar](./.github/copilot-instructions.hu.md).
