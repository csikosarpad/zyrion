# Senior-readiness fejlesztési terv

**Típus:** aktív minőségfejlesztési ütemterv; az alapállapot történeti pillanatfelvétel.
[Dokumentáció áttekintése](./README.hu.md)

## Cél és értelmezés

Ez a dokumentum a Zyrion kódbázisának mérhető, fokozatos fejlesztési tervét
rögzíti. A „9/10 senior-readiness” a projekt minőségi és szállítási állapotának
belső célértéke; nem egy fejlesztő személyes teljesítményének objektív
minősítése.

A feladatokat kis, felülvizsgálható változtatásokban kell elvégezni. A játék
egyensúlyát, mentésformátumát vagy felhasználói élményét érintő döntést
implementálás előtt tisztázni kell. Az implementációhoz tartozó teszteket,
útmutatókat és az érintett HU/EN dokumentációt — ahol párhuzamos változat
létezik — ugyanabban a változtatásban kell frissíteni.

Az élő jutalmak, az ellenfélvédelem és a nehézségenként újrajátszható kampány
függőségeit és nyitott szabályait a
[külön megvalósítási terv](./scalable-replay-plan.hu.md) követi.
Az egyszeri hivatalos pályaeredmények és a lehetséges fiókos mentés
adatkonzisztencia- és biztonsági kérdései a
[futameredmények tervében](./run-results-plan.hu.md) szerepelnek.

**2026-12-18 — játékmappák rendezése:** az audio- és assetmodulok külön
almappát kaptak, működésük módosítása nélkül. A `pnpm verify` és a fejlesztői
playtest Chromium-indítása sikeres; ez a részlépés önmagában nem változtatja
meg a projekt pontszámát. A következő lépésben az ellenség-, harci, pálya- és
kampányprogressziós modulok, valamint a közös pool is külön almappába kerültek; a `pnpm verify`,
a lövedékpool-mérő és a Chromium playtest-indítása sikeres. A külön
`pnpm run test:php` ellenőrzést a helyi PHP indulásakor blokkolt sodium
bővítmény figyelmeztetése először megakasztotta; a tiltás feloldása után
az újrafuttatás sikeres. A fiókos integrációs teszthez szükséges helyi
tesztadatbázis-környezet továbbra sem áll rendelkezésre.
Az általános geometriai és swept ütközési függvények külön modulba kerültek,
a korábbi importok megtartásával; a meglévő és kiegészített határesetekkel a
`pnpm verify` sikeres.

**2026-12-22 — felszerelés és progresszió:** a vásárlási, felszerelési és
pályateljesítési szabályok a `game/progression/LoadoutProgress.ts` modulba
kerültek. A store közvetlenül használja, a korábbi `rules.ts` exportok
kompatibilitásból megmaradtak. A meglévő vásárlási és mentési regressziók,
valamint a teljes `pnpm verify` és a helyi fiókos integrációs teszt sikeres;
a projekt pontszáma ettől nem változik.
A többi szabály és a nagyobb rendszerek további bontása nyitott feladat.

**2026-12-17 — helyi fiókos játékbekötés:** külön vendég- és fiókmentés,
tranzakciós futamjutalom, szerveres felszerelésvásárlás és tartós offline
újraküldés került a helyi tesztbe. A kétböngészős regresszió az elveszett
válasz utáni idempotens újraküldést, a jutalomkorrekciót, a felszerelés
visszatöltését és a vendégadatok megőrzését vizsgálja. Ez még nem éles
fiókkiadás: a vendégimport, pontos futamfolytatás, éles helyreállítás és
telepítési próba hiányzik; a teljes projekt pontszámát nem emeljük pusztán
ettől a részlépéstől.

**2026-12-17 — MK.10 védelem:** a páncél és pajzsgenerátor közös kliens-/szerveres
fejlesztési határa MK.10-re nőtt. Regresszió ellenőrzi az árazást, a felső határt,
a régi mentés továbbfejlesztését és a fiókos visszatöltést; a `pnpm verify`
és a helyi fiókos integrációs teszt sikeres. Kézi egyensúlyteszt még nem történt;
ez a változtatás önmagában nem módosítja a projekt pontszámát.

## Követési pontozás

Minden mérföldkő után pontozd újra az alábbi öt területet. A pontszám
bizonyítékhoz kötött: **0** = hiányzik vagy nem ellenőrzött, **1** = részben
megvan, **2** = automatizáltan vagy reprodukálható módon igazolt.

| Terület | Jelenlegi pont | Cél |
| --- | ---: | ---: |
| Helyesség és adatkonzisztencia | — | 2 |
| Tesztek és CI-minőségi kapuk | — | 2 |
| Architektúra és erőforrás-életciklus | — | 2 |
| Dokumentáció és fejlesztői reprodukálhatóság | — | 2 |
| Mért teljesítmény és felhasználói folyamatok | — | 2 |

Az összpont legfeljebb 10. A **9/10** célhoz legalább 9 pont, nulla
nullapontos terület és nyitott P0/P1 feladat nélküli állapot szükséges. A
„jelenlegi pont” csak friss ellenőrzési eredmény alapján tölthető ki; bizonyíték
nélkül maradjon „—”.

## Alapállapot

Rögzítve: **2026-12-11**. Kiindulási audit: a `677f39a` commit.

- A production build és a kampányvalidáció sikeres.
- A 2026-12-11-i kampányfrissítés után a harcipont-teszt az akkori
  193 / 266 / 351 / 422 pontos kampányértékeket rögzíti; a validáció és
  az aktuális tesztkészletet minden kampányváltozásnál újra ellenőrizni kell.
- Az FTP-deploy tesztek 9/9, a sprite-előkészítő tesztek 26/26 eredménnyel
  futottak le.
- A kódban négy pálya szerepel, 60/90/120/150 másodperces boss előtti
  időtartammal; a korábbi kampány- és gazdasági leírásokat egységesítettük.
- A hullámok `variant` mezője korábban szerkeszthető volt, de a runtime
  figyelmen kívül hagyta; a szerkesztőmezőt a döntés alapján elrejtettük.
- A `Game.ts` körülbelül 1120 soros, és több játékrendszerért felel.
- Az audit idején a sprite-optimalizálási státusz 2026-11-30-i, három pályás
  állapotot írt le. Azóta készült 2026-12-11-i négypályás fájlméret-leltár
  és RGBA8-becslés; a valós eszközös GPU-mérés továbbra is nyitott.

Az alapállapot csak tájékoztató pillanatfelvétel. Minden feladat megkezdésekor
ellenőrizd újra a kódot, a kampányt és az aktuális teszteredményeket.

## Végrehajtási sorrend

### P0 — Helyesség és közös igazságforrás

- [x] Döntsd el és rögzítsd a kampány pályaszámát, a pályák boss előtti
  időtartamát és a boss-harcra vonatkozó elvárásokat. Tartsd összhangban a
  `public/levels.json`, a projektirányelvek, a README és a státuszdokumentumok
  értékeit. Jóváhagyva 2026-12-11: négy pálya, 60/90/120/150 másodperc.
- [x] Javítsd a harcipont-teszt elvárását vagy a kampányt a jóváhagyott
  egyensúlyi döntés szerint. Különböztesd meg a tervezési referenciaértéket
  a jelenlegi pálya tényleges pontszámától. A frissített kampányértékek
  2026-12-15-én 193 / 266 / 351 / 417 pont volt, és akkor a teszt ezt rögzítette.
  A 2026-12-17-én szerkesztett kampányban ezek 193 / 266 / 353 / 409 pont;
  a kampányértékek irányadók, a tesztet és a dokumentációt hozzájuk igazítjuk.
- [x] Döntsd el a `variant` mező szerepét. Jóváhagyva 2026-12-11: a runtime- és
  variáns-artwork-támogatás elhalasztva; az editor nem kínálja fel a mezőt, a
  típus és a validáció kompatibilitásból megmarad, a dokumentáció jelzi a korlátot.
- [x] Frissítsd az elavult atlasz-, pálya- és fegyverstátuszokat. Minden
  számszerű mérésnél legyen dátum, mérési módszer és annak jelzése, hogy
  becslésről vagy valós eszközön végzett mérésről van-e szó. A 2026-12-11-i
  atlaszleltár fájlméreteket mér és RGBA8-at becsül; valós GPU-profilozás a P3
  mérési feladat része, nem tekintjük elvégzettnek.

**Elfogadás:** a kampány és az összes „jelenlegi állapotot” leíró dokumentum
egyezzen; ne legyen ismert, működő funkcióként bemutatott, de hatástalan mező;
a kampányvalidáció és a tesztek hibamentesek.

### P1 — Megbízható minőségi kapuk

- [ ] **Fontos: a kampánytesztek függetlenítése a szerkeszthető adatoktól.**
  A [játékszabály-teszt](../src/game/rules.test.ts) jelenleg a
  `public/levels.json` konkrét harcipontértékeit és más tartalmi
  feltételezéseket is használja. Ez helyi szerkesztés vagy az online szerkesztett
  kampány letöltése után érvényes módosítás esetén is elbuktathatja a CI-t;
  a 2026-12-12-i pályamódosítás már okozott ilyen hibát. A pontos működést
  ellenőrző tesztek használjanak önálló, stabil tesztadatokat, az aktuális
  kampányt pedig általános szabályai szerint ellenőrizzük, ne rögzített
  hullámokhoz vagy pontszámokhoz kötve. Maradjon meg az ID-k, a hullám- és
  poolkapacitás, a harci keret és a teljes kampányséma validálása, a PHP- és
  TypeScript-szabályok összhangjával.
  **Elfogadás:** érvényes, eltérő pontszámú és opcionális zónákat használó
  kampányok átmennek a teszteken; a hibás kampányok továbbra is megbuknak.
  Helyi mentés és online mentésből letöltött kampány esetén is ellenőrizendő a
  `pnpm verify`, szükség esetén a külön PHP-paritásteszt is.
- [x] Pull requestenként futó CI-folyamat készült a
  [quality-gates workflow-ban](../.github/workflows/quality-gates.yml).
  Node.js 22.18.0 és pnpm 12.21.0 mellett a buildet, `pnpm test`-et,
  kampányvalidációt, deploy-teszteket és sprite-előkészítő teszteket futtatja.
- [x] Dokumentált, reprodukálható `pnpm verify` parancs futtatja ugyanezeket a
  kapukat sorrendben, az első hibánál leállva. A CI ezt az egy parancsot hívja.
- [x] Lintelő/formázó eszköz most nem indokolt: a build szigorú TypeScript-,
  nem használt változó- és paraméterellenőrzést végez, a célzott tesztek pedig
  lefedik a viselkedést. Külön függőséget visszatérő, igazolt stílusprobléma
  nélkül nem vezetünk be; ezt a döntést a README és a Copilot-utasítások rögzítik.
- [x] Magas kockázatú tesztek fedik a régi/hibás mentés migrációját és
  megőrzését, a kampány betöltési hibáit, pályateljesítést/újrajátszást,
  poolkimerülést és diagnosztikáját, az `Input.destroy()` utáni inputot, valamint a
  nyelvváltást.
- [x] Teszteld az aszinkron asset-betöltés megszakítását, a futam- és hangár
  asset-életciklusát, valamint a megosztott PixiJS-források biztonságos
  megőrzését. A `SharedSheetOwner` idempotens `destroy(false)` viselkedését és
  a képernyő megszűnése után beérkező assetek felszabadítását célzott teszt fedi.
- [x] A meglévő és új tesztek megfigyelhető eredményeket és határokat
  ellenőriznek, például a kampány atomikus cseréjét és a pool kimerülésének
  diagnosztikáját.
- [x] A GitHub repository szabályaiban kötelezővé vált a `verify` státusz.
  Beállítva 2026-12-12-én; a [PR #9 minőségi kapuja](https://github.com/csikosarpad/zyrion/actions/runs/48995342511/job/150699085147?pr=9)
  sikeresen lefutott 58 másodperc alatt.

**Elfogadás:** a helyi `pnpm verify` ellenőrzés sikeres, a PR workflow
kötelező státuszellenőrzésként van beállítva, és a PR-en sikeresen lefut.

### P2 — Moduláris, tesztelhető játékmotor

- [ ] Bontsd kisebb, egyértelmű felelősségű egységekre a `Game` osztályt:
  például run lifecycle, hullámütemezés, ellenségszimuláció, lövedékütközés,
  felvétel és outro. A `Game` maradjon koordinátor; a szétbontás legyen
  fokozatos, ne egyszeri nagy átírás. **Első lépések elkészültek:** a
  `WaveScheduler` az esedékes hullámokat ütemezi, a `PickupSystem` a felvételek
  ütemezését, poolját, mozgását és ütközését kezeli. A `Game` koordinálja a
  hullámokból érkező spawnokat és a felvételhez kapcsolódó HUD-/store-hatásokat.
  Harmadik lépésként az `EnemySimulation` kezeli az ellenségek delta-idős
  mozgását, turret-célzását, sprite-szinkronját, fegyver- és cooldown-
  ütemezését, valamint a boss támadási fázisait és kontaktját. Negyedik
  lépésként az `EnemySpawner` birtokolja az enemy poolt, az asset-alapú Pixi
  nézethierarchiát, és inicializálja a szerep-, loadout- és skálázási adatokat.
  Ötödik lépésként az `EnemyCombat` kezeli a pajzsot előbb fogyasztó sebzést,
  a találati fényhatást, az ellenfél inaktiválását és a halálhoz tartozó
  jutalom-/hatás callbackeket. Hatodik lépésként a `ProjectileSystem` kezeli
  a lövedék poolt, létrehozását, delta-idős mozgását, swept célpontkeresését,
  kapuval való találatelsőbbségét, játékosütközését, energia-hullám általi
  törlését és saját generált textúráinak felszabadítását. A `Game` koordinálja
  a fegyverek tüzelési mintáit, és biztosítja a játékállapothoz kötött
  sebzés-, robbanás-, roncs- és boss-outro callbackeket. Hetedik lépésként a
  `RunLifecycle` kezeli a futamfázis-átmeneteket, a szünetet, a futamidőt és
  az outro időzítését; a `Game` koordinálja az ezekhez kötődő vizuális
  takarítást és callbackeket. Nyolcadik lépésként a `PlayerSimulation` kezeli
  a játékos delta-idős mozgását, cooldownjait, shield-regenerációját és
  sebzését; a `Game` marad a Pixi-sprite és a találati effektek tulajdonosa.
  Kilencedik lépésként a `HostileBombSystem` birtokolja az ellenséges bombák
  figyelmeztetését, célkövetését, poolját és detonációját; a játékos sebzését
  és robbanási effektet a `Game` callbackeken keresztül biztosítja. Tizedik
  lépésként a `SpecialHitSystem` oldja fel a játékos energiahullámának és
  bombájának találatait; a `Game` a sebzés-, kill-, kapu- és lövedék-takarítási
  callbackeket biztosítja. Tizenegyedik lépésként az `OutroPresentation`
  végzi a levezetés alatti takarítást, robbanásos látványt, kamerarázást,
  fade-et és futamlezárást; a `Game` csak az állapotot és a callbackeket köti
  össze. Tizenkettedik lépésként az `ExplosionSystem` és a `WreckSystem`
  kezeli a poolozott robbanásokat és roncsokat; a `Game` megtartja a
  frissítési sorrend, a szünet és a levezetés koordinálását. A sprite-okat
  továbbra is a Pixi-réteghierarchia, a közös atlasznézeteket az asset-tulajdonos
  szabadítja fel. Tizenharmadik lépésként az `EnemyFire` végzi az ellenséges
  fegyverek lövedék- és hangkibocsátásának számítását; az ütemezés és a
  lövedékpool továbbra is a meglévő rendszerek felelőssége.
- [ ] A kódmozgatás minden lépéséhez adj viselkedést védő tesztet, és ne
  változtasd meg észrevétlenül a delta-idő, ütközés, jutalom vagy szünet
  szemantikáját. **Az első két lépés regressziós tesztjei:** a hullámütemező időhatárai
  és felzárkózása, valamint a felvételek delta-idős mozgása, swept ütközése,
  egyszeri jutalma és levezetéskori törlése. A harmadik lépés regressziós
  tesztjei ellenőrzik az ellenség delta-idős mozgását, cooldownját és a boss
  üldözési/támadási ütemezését, valamint a normál és swept boss-kontaktot. A
  negyedik lépés teszteli a pool újrahasználatát és a szerepspecifikus
  inicializálást. Az ötödik lépés a pajzs/armor sebzés sorrendjét, a halál
  jutalmazását, a turret/boss-specifikus következményeket és a menekülő
  ellenfél jutalom nélküli eltávolítását ellenőrzi. A hatodik lépés
  regressziós tesztjei a swept mozgást, a legközelebbi célpontot, a kapu
  találati elsőbbségét, az ellenséges lövedékek játékosütközését és energia-
  hullám általi törlését ellenőrzik. A hetedik lépés teszteli a fázisátmenetek
  idempotenciáját, a szünet alatti időfagyasztást, valamint az outro egyszeri
  lezárását. A nyolcadik lépés regressziós tesztjei védik a billentyűzetes és
  pointeres mozgást, a pályahatárokat, a cooldownokat, a shield-first sebzést
  és a folyamatos sebzés invulnerabilityt megkerülő viselkedését. A kilencedik
  lépés teszteli a célpontot követő figyelmeztető jelölőt, a figyelmeztetés
  utáni mozgást, a skálázott egyszeri találatot és a takarítást. A tizedik
  lépés teszteli az egyszeri spawnonkénti sebzést, az energiahullám
  lövedéktakarítását és a végzetes találat utáni leállítási sorrendet. A
  tizenegyedik lépés ellenőrzi a levezetéskori entity-takarítást, a loss
  hajórejtését és a 180 delta-egységnél történő befejezést. A tizenkettedik
  lépés teszteli a robbanás frame-váltását, elhalványulását, talajhoz kötött
  mozgását és újrahasználatát, valamint a roncsrétegek szinkronját,
  képernyőn kívüli eltávolítását és újrahasználatát. A tizenharmadik lépés
  teszteli a toronycsövek pozícióját, a párhuzamos lövéseket, a célzott és
  sugárirányú mintát, a skálázott sebzést és a hangok sorrendjét.
- [ ] Tartsd a játékciklust Reacttől és tartós store-frissítésektől függetlenül;
  a React/store csak életciklust és jelentős állapotváltozást kezeljen.
- [ ] Minden poolozott entitásnál legyen egyértelmű aktiválási, reset- és
  felszabadítási útvonal. Aszinkron betöltés megszakításakor ne maradjon élő
  ticker, listener, hang vagy menet-tulajdonú texture.
- [ ] Ha egy pool kifogyhat, legyen szándékos, tesztelt viselkedés és
  megfigyelhető diagnosztika; ne legyen csendes, részleges játékmenet.
  **Részben javítva:** a boss külön előre létrehozott helyet kapott, ezért a
  normál ellenségpool telítettsége nem akadályozza az érkezését. Regressziós
  teszt védi a telített poolt, az újrahasználatot és a boss/kapu találati
  indexeinek függetlenségét. A frontend és a PHP mentési API a felhasználó által
  választott konzervatív hullámkapacitás-validációt alkalmazza: lelövés nélküli
  képernyőelhagyással és időzítési ráhagyással számol. Korábban elfogadott
  egyedi kampányt is elutasíthat. A többi pool kimerülésének kezelése továbbra
  is vizsgálandó. A poolkimerülés naplója azonosítja az érintett poolt,
  kapacitását és a kimerülések számát. A PHP és TypeScript validátorok
  hullámkapacitási paritástesztje a `pnpm run test:php` külön parancsban fut,
  PHP CLI mellett; nem része a `pnpm verify` kapunak.
- **2026-12-13:** a verziózott kampányt a játék, az editor és a CLI közös
  Zod-validátorral és SHA-256-tal ellenőrzi. Az éles PHP-only tárhely külön
  validátort használ; a paritás és a kanonikus hash szerveroldali korlátai a
  [pályaszerkesztő útmutatójában](./level-editor.hu.md) szerepelnek. Az éles
  átállás és migráció külön üzemeltetési lépés.

#### Közös lövedékpool: szintetikus terhelésvizsgálat

**2026-12-14:** a mérőprogram a jelenlegi mentésmodellel és MK.9 főfegyverekkel
ismét futtatható. A 72 ütközés nélküli, statikus forgatókönyv legnagyobb
foglaltsága 178/320 volt, eldobott lövedék nélkül. Ez szintetikus poolvizsgálat,
nem valós játékbeli teljesítmény- vagy egyensúlymérés.

**2026-12-11; módszer:** `pnpm run measure:projectiles`, determinisztikus Node/Pixi
headless szimuláció, nem valós eszközön végzett játékmeneti vagy
teljesítménymérés. A jelenlegi validált kampány négy flottájának fegyvereit,
az `EnemyFire` és a `ProjectileSystem` tényleges lövedékeit, mozgását és
képernyőn kívüli újrahasználatát használja. Az aktív lövedékek számát minden
egyes létrehozási kísérlet után, a következő mozgatás előtt méri; külön számolja
a játékos és az ellenség sikertelen foglalásait.

Mind a 72 forgatókönyv 60 szimulált másodpercig, delta=1 lépésekkel futott.
Flottánként a három MK.6 elsődleges fegyvert, három rögzített játékospozíciót
(x=120/360/600, y=1110), valamint a teljes és a 30%-os boss-páncélhoz tartozó
fegyverütemezést vizsgáltuk. A terhelés szándékosan mesterséges: 40 helyhez
kötött torony és egy helyhez kötött boss egyszerre aktív és kezdetben egyszerre
tüzel; a játékos folyamatosan lő. A szimuláció nem futtatja a kampányhullámokat,
az ellenségek mozgását és lelövését, az ütközéseket, a játékos halálát vagy az
energiahullám lövedéktakarítását; a sprite-ok helyőrző textúrát használnak.
Nem vizsgálja a többi poolt, és a boss külön energiakitörése sem lövedékpool-elem.
Ezek a forgatókönyvek nem bizonyított felső korlátok, és nem helyettesítik a
tényleges játékpróbát vagy az összes lehetséges mozgás és hullám vizsgálatát.

| Flotta | Boss-páncél | Csúcs / kapacitás | Csúcshoz tartozó fegyver és x |
| --- | ---: | ---: | --- |
| harbor | 100% | 120 / 320 | plasma, 600 |
| harbor | 30% | 136 / 320 | plasma, 600 |
| fortress | 100% | 132 / 320 | plasma, 600 |
| fortress | 30% | 140 / 320 | plasma, 600 |
| reactor | 100% | 169 / 320 | plasma, 360 |
| reactor | 30% | 178 / 320 | plasma, 360 |
| antarctic | 100% | 140 / 320 | plasma, 360 |
| antarctic | 30% | 154 / 320 | plasma, 360 |

A 72 vizsgált esetben sem játékos-, sem ellenséges lövedékfoglalás nem hiúsult
meg. Ez csak a fenti mintára igaz; a pool mérete és telítődési viselkedése
változatlan. Külön regressziós teszt igazolja, hogy tényleges telítődéskor a
közös pool naplózza a sikertelen lövést, majd felszabadulás után újra fogad.

**Elfogadás:** a felelősségi határok olvashatóak, az alrendszerek célzottan
tesztelhetők, és a refaktor előtti/utáni ellenőrzések azonos játékmenetet
igazolnak.

> **Tisztázott specifikáció/runtime-eltérés:** 2026-12-11-én a jelenlegi 75 px-es
> bomber-bomba 75 px-es sebzési távolsághatára jóváhagyva, és a sebzést a
> tényleges robbanás helyétől mérjük. A mozgás előtti 54 px-es közelségi
> robbanási határ és az 55 px sugarú figyelmeztető jelzés változatlan.
> A projektutasítások és a README ehhez igazodnak; regressziós teszt védi a
> mozgó robbanás középpontját és a sebzési határt.

### P3 — Mért teljesítmény, hozzáférhetőség és üzemeltethetőség

Az ellenfélkitérés 2026-12-13-i, egyetlen asztali gépen végzett szintetikus
mikromérése és a korlátai a [kampánytervben](./scalable-replay-plan.hu.md)
szerepelnek. Ez nem helyettesíti a reprezentatív eszközös méréseket.

- [ ] Mérd meg a betöltési időt, a futásidejű memóriahasználatot és a
  képkockasebességet reprezentatív asztali és mobil eszközökön. Különítsd el a
  fájlméretből becsült GPU-memóriát a tényleges méréstől.
- [ ] A poolméreteket és atlaszokat a mérés alapján hangold; rögzítsd a
  tesztkörnyezetet, a mérési módszert és az elfogadott regressziós határt.
- [ ] Ellenőrizd a billentyűzetes és érintéses kezelést, a HUD olvashatóságát,
  a kontrasztot, a lokalizációkat és a hibaállapotokat. A HU/EN/DE kulcsok és
  placeholder-ek maradjanak szinkronban.
- [ ] A telepítési és pályaszerkesztési útmutatókat teszteld a tényleges
  parancsokkal és az aktuális API-/sémaállapottal. Az elkészült funkciókat
  különítsd el a tervektől.
- [ ] A release-előnézetben ellenőrizd a hangárat, minden kampánypályát,
  szünetet, újrajátszást, vereséget/győzelmet és a hibás kampányból történő
  visszaállást.

**Elfogadás:** a teljesítményállítások méréshez kötöttek; dokumentált a
célhardver és a regressziós határ; a kritikus felhasználói folyamatokat
automatikus teszt vagy ismételhető kézi ellenőrzőlista fedi.

## 9/10-es cél ellenőrzőkapuja

Ne tekintsd a feladatlisták kipipálását önmagában 9/10-es eredménynek. A
célérték akkor vállalható, ha mindegyik feltétel teljesül:

- nincs nyitott kritikus vagy magas prioritású, ismert helyességi hiba;
- minden kötelező CI-kapu zöld tiszta checkouton;
- az aktív funkciók, kampányadatok és státuszdokumentáció egyeznek;
- a mentés, kampánybetöltés, játékmenet és asset-életciklus kockázatos
  útvonalai automatizáltan vagy dokumentált release-próbával ellenőrzöttek;
- a nagyobb architekturális módosítások fokozatosak, visszagörgethetők és
  regressziós tesztekkel védettek;
- a teljesítményre és memóriahasználatra vonatkozó állításokat valós mérés
  támasztja alá;
- minden változtatás leírja az ellenőrzött parancsokat és a fennmaradó
  korlátozásokat.

Minden mérföldkő után frissítsd az alapállapotot, a kipipált feladatokat és az
ellenőrzések eredményét. A hiányzó adatot „nem mérve” jelöléssel kezeld, ne
feltételezéssel vagy becsült pontszámmal.
