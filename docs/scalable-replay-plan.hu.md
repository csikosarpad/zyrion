# Élő jutalmak, ellenfélvédelem és újrajátszható kampány

[English](./scalable-replay-plan.en.md) · [Dokumentáció áttekintése](./README.hu.md)

**Állapot:** az élő jutalomkijelzés, a legyőzési arány és a jutalomszabály,
a nehézségi mentési modell és a
nehézségenkénti elszámolás/feloldás, a hangárbeli választó, valamint az
ellenfelek jóváhagyott kezdeti védése és kitérése megvalósult.
A nehézségi szorzók is megvalósultak; a felhasználó az MK.7–9 bővítés előtti
egyensúlyt mind a négy nehézségen elfogadta, majd 2026-12-15-én új harci
szorzókat adott meg. Az új értékek játékpróbája még szükséges.
A kért szabályokat és a javasolt technikai megoldást külön jelöljük. Az új
játékszabályok bevezetéséig a jelenlegi működés érvényes.

## Kiindulás

- A [RunRewards](../src/game/progression/RunRewards.ts) a futam alatt külön gyűjti a
  kreditet, XP-t és igényeket. Az [App](../src/App.tsx) jelenleg csak a menet
  végén adja át ezeket a [store](../src/store.ts) `finish` műveletének.
  Győzelem és vereség ment; megszakítás eldobja a futam jutalmait.
- A hangár fala a tartós `progress.credits` és `progress.xp` mellett külön
  mutatja a még nem mentett futamjutalmat. A játék HUD-ja imperatív HTML,
  a frame-enkénti szimuláció nem React.
- Az első győzelem előtt egy célpont első igénye teljes, később mindig 35%
  lefelé kerekített kreditet és XP-t ad. Teljesített pályán egyik sem jár.
  A mentési modell és a jutalomelszámolás nehézségenként elkülönül, és a
  teljes kampány feloldja a következő nehézséget. Mind a négy nehézség
  feloldás után indítható.
- A megsemmisített hullámtag azonosítója hullám-ID és pozíció, a kapué kapu-ID;
  az első elpusztított kapuoszlop egyszer kapcsolja ki és jutalmazza a kaput.
  Az elszökött ellenfél nem számít megsemmisítettnek.
- Jelenleg is van felszerelés-, pályaszám- és pályán belüli
  ellenfél-skálázás, továbbá pályafüggő főfegyver-ellenállás. Az új védelem
  ezektől külön fogalom; értékeit és együttes hatásukat mérni kell.

## Kért játékszabályok

1. A menetben szerzett kredit és XP azonnal látszódjon a hangár falán.
2. A `turret` és a `bomber` alacsony kezdeti eséllyel, a pályaszámmal növekvő
   képességgel találatkor láthatóan kivédheti a lövést. Ez nem külön légvédelmi
   lövedékkel történő elfogás.
3. A `scout` és `fighter` ténylegesen kitérhet a lövések elől; a képességük
   pályaszámmal nő.
4. A nehézségek sorrendje **Easy → Normal → Hard → Nightmare**. A teljes
   kampány győzelme feloldja a következőt.
5. Az adott pálya adott nehézségen történt első győzelme után ugyanazon a
   pálya–nehézség páron nincs további kredit- vagy XP-jutalom. Magasabb
   nehézségen az adott pálya ismét jutalmazhat.
6. Az első győzelem előtti, vereség utáni ismétlésen a korábban már legyőzött
   célpont kredit- és XP-jutalma is **35%**; a két szorzó konfigurációból
   legyen szabályozható.
7. Jelenjen meg a teljes pályára ütemezett ellenségek, boss és kapuk legyőzési
   aránya. **Megvalósult**; az eredmény a helyi előzményben is megmarad. A 100%-os
   eredményhez később járhat extra jutalom, de ennek szabálya még nincs eldöntve.
8. A helyi nyilvántartásban pályánként és
   nehézségenként az első győztes futam eredménye legyen hivatalos; egy
   későbbi, akár 100%-os ismétlés nem írhatja felül. A futamelőzmény és
   fiókos mentés külön terv: [futameredmények](./run-results-plan.hu.md).

## Megvalósítási sorrend

### 0. Szabályok és mérési alap rögzítése

- A 35% csak a már igényelt célpontokra érvényes, mindkét pénznemben lefelé
  kerekítve. A régi mentések majd Easy besorolást kapnak, a korábban feloldott
  nehézségek kampánybővítéskor is megmaradnak. A
  védelem kezdeti értékei és a nehézségi szorzók jóváhagyottak.
  Ne állítsunk be találomra új játékértékeket.
- Rögzítsük külön a jelenlegi gazdasági és harci regressziókat. A jelenlegi
  boss-, fegyver-, kapu- és ellenségértékeket ne változtassuk meg mellékhatásként.

### 1. Élő hangárfal — megvalósítva

- A `RunRewards` maradjon a futamon belüli elszámolás forrása. Jutalom
  eseményenként adja tovább a **pillanatnyi futamösszeget**; a React csak
  jutalomváltozásra frissüljön, ne frame-enként. A stabil callbackek ne
  hozzák újra létre a futó `Game` példányt.
- A fal mutassa a mentett egyenleget és külön a futamban függő `+CR` / `+XP`
  értéket; szükség esetén a kettő összege is látható lehet. A függő összeg ne
  tűnjön már elkölthető, véglegesen mentett jutalomnak.
- Győzelemkor vagy vereségkor a meglévő `finish` pontosan egyszer ment;
  megszakítás, inicializációs hiba és demó nem ad tartós jutalmat. A függő
  kijelzés törlődik, és az eredmény utáni átmenetben sincs dupla összegzés.
  Szünetben nem képződik jutalom. Nyelvváltásnál a felirat azonnal frissül.
- Teszt: első és ismételt jutalom, győzelem/vereség/abort, dupla esemény,
  demó, nyelvváltás és több egymást követő futam; a tartós mentés menet közben
  nem változik. A vásárlási korlátozások maradjanak érvényben.

### 2. Legyőzési arány — megvalósítva, jutalomtól függetlenül

- A nevező a futam kezdetén rögzített teljes pályaterv: az összes hullámtag
  (`sum(wave.count)`), a boss és minden ütemezett kapu **egy-egy célpont**.
  A következő hullámokra várva és vereségkor is ugyanaz a nevező; nincs
  mesterséges 100% a még meg nem jelent célpontok kihagyásával.
- A számláló minden ütemezett hullámtag és boss tényleges elpusztításakor,
  illetve kapunként egyszer, az első oszlop megsemmisítésével történő
  kikapcsoláskor nő. A második oszlop, a bombázó bombája, a lövedékek és a
  dekorációk nem külön célpontok. Az elszökés vagy jutalom nélküli eltávolítás
  nem növeli a számlálót. Az azonosítókat az újrahasznosított poolpéldányoktól
  függetlenül kell kezelni.
- A számlálás **ne függjön a kredit/XP jóváírásától**: a teljesített pálya
  jutalom nélküli ismétlése és a demó is helyesen mérhető. Jelenjen meg a
  HUD-on és az eredményen; mobilon, nyelvváltással és hozzáférhető címkével
  is maradjon olvasható. Ne keverjük a pontszámmal.
- Javasolt kijelzés: `legyőzött / összes` és egész százalék, lefelé kerekítve;
  így a kijelzett 100% valóban minden célpontot jelent. A boss levezetése ne
  írja felül az előtte már elszökött célpontokat.
- Teszt: nem spawnolt/elszökött egységek, két kapuoszlop, boss, vereség,
  jutalom nélküli ismétlés, demó, azonosító és pool újrahasználat, 99%/100%
  határ és stabil nevező. Pluszjutalom és tartós 100%-os bónusznyilvántartás
  ebben a lépésben **nincs**.

### 3. Nehézségi modell és mentésmigráció — alap megvalósítva

- A verziózott `campaignProgress` mind a négy nehézség feloldását és külön
  pályahaladását/igényeit tárolja. A régi mentést betöltéskor Easy-re
  alakítjuk, az eredeti csak a következő sikeres mentéskor cserélődik le.
  Hibás vagy részleges új adat blokkolja az írást. A futam induláskor
  pillanatképet kap a nehézségről és pályaazonosítókról; a következő nehézség
  a teljes kampány után feloldódik. Betöltéskor a korábban már teljesített
  kampány is feloldja a következő nehézséget a memóriában; ez a következő
  sikeres mentéskor rögzül. A hangár a feloldott és jóváhagyott nehézségeket
  engedi indítani; az oldal újratöltésekor Easy az alapértelmezés.

- Vezessünk be típusos, rögzített nehézségazonosítókat és pálya–nehézség
  szerinti teljesítést, feloldást és szükséges igénynyilvántartást. A futam
  induláskor pillanatképet kap a választott nehézségről, kampányról és
  felszerelésről. Ne a nehézség megjelenített, fordított neve legyen a mentési
  kulcs.
- A korábbi kredit, XP, felszerelés, fejlesztések, feloldások és esemény-ID-k
  nem veszhetnek el. A régi `completedLevels` és `rewardClaims` besorolása
  csak jóváhagyott migrációs szabály szerint történhet. Hibás vagy részleges
  új formátum ne írja felül az eredeti mentést. Az utolsó feloldott régi pálya
  jelenleg nem számít automatikusan teljesítettnek.
- A nehézségi sémát a [futameredmények és fiókok tervével](./run-results-plan.hu.md)
  együtt kell megtervezni; a régi mentések ismeretlen pontszáma és százaléka
  nem állítható elő utólag.
- A következő nehézség csak akkor nyíljon meg, ha az aktuálison **minden,
  az ellenőrzött kampányban szereplő pálya** teljesült. A pályalistát ne
  helyettesítse fix darabszám. Kampánybővítéskor a korábban feloldott
  nehézségek maradjanak feloldva.
- A 3–4. lépés együtt vezesse be a játékos számára a nehézségi rendszert,
  vagy kiadásig legyen kikapcsolva: félkész migrációval és régi jutalmazással
  ne váljon választhatóvá a nehézség.
- Teszt: régi és hibás mentések, minden feloldási határ, nem sorrendben
  teljesített pályák, utolsó boss, lezárt pálya, kampánybővítés és újratöltés.

### 4. Nehézségenkénti jutalomelszámolás — alap megvalósítva

- A jutalom jogosultságát a `(nehézség, pálya)` párhoz kössük, a hullámtag- és
  kapuazonosítókat megőrizve. Első győzelem után ugyanazon a páron a kredit
  **és az XP is nulla**; másik feloldott nehézségen külön elszámolás indul.
- Az első győzelmet megelőző, vereség utáni ismétlésnél külön konfigurált
  35% kredit- és XP-szorzó érvényes, lefelé kerekítve.
  Az addig még sosem megsemmisített célpont teljes jutalmat ad.
  A 35%-os ismétlés önmagában — amíg nincs győzelem — további jutalmat
  jelenthet; ez nem ugyanaz, mint a már teljesített pálya farmtilalma.
- Győzelem/vereség mentése és abort eldobása maradjon atomi az adott futamra;
  a pontszámot külön kezeljük. A nehézségváltás vagy kliensoldali kijelzés ne
  írja újra visszamenőleg a megszerzett egyenleget. A helyi mentés nem csalásbiztos.
- Teszt: első próbálkozás, ismételt vereségek, első győzelem, ugyanazon és
  magasabb nehézségen ismétlés, abort, régi igények, boss/kapu, eltérő
  konfigurált szorzók és kerekítési határok.

### 5. Kivédekezés és kitérés — kezdeti értékekkel megvalósítva

- A turret 3%, a bomber 2% eséllyel védi ki az első pályán a főfegyver
  találatát; pályánként +2 százalékponttal, 15%, illetve 12% maximumig.
  A felhasználó jóváhagyásával a turret első pályás alappáncélja 90-ről
  180-ra nőtt minden nehézségen; a pályánkénti +30, a meglévő felszerelés-
  és nehézségskálázás, valamint a 35 CR alapjutalom változatlan. Az egységnek
  nincs külön pajzsa. A módosított Easy-egyensúlyhoz új játékpróba szükséges.
  A kivédett lövedék eltűnik, sebzés és jutalom nincs, a jelzés kék
  felvillanás. Más találat a jelzés rövid időtartama alatt nem írja felül a
  kék színt, amíg az egység életben marad. A védést két rövid, kék oldalsó
  jelzés is mutatja 0,6 másodpercig; ez az egység megsemmisítése után is
  látható, és a tereppel vagy a bombázóval közel azonos sebességgel sodródik.
  Szünetben megáll, levezetéskor törlődik. Bombára, energiahullámra és kapura
  nem érvényes.
- Scout és fighter esetén a következő 0,5 másodpercre becsült ütközés
  kitérési próbát indít: 10% az első pályán, pályánként +5 százalékpont,
  maximum 30%. A próbák között 3 másodperc telik el sikertelen döntéskor is;
  siker esetén a kitérés legfeljebb 0,35 másodpercig, 5 px/delta sebességgel
  tart. A becslés egyenes lövedékpályával és a hajó lefelé haladásával számol,
  nem garantálja az elkerülést.
- A felhasználó a jelenlegi állapotot a pályák végigjátszása után elfogadta;
  reprezentatív eszközös teljesítménymérés még szükséges.

- A `turret`/`bomber` találatkor, kis eséllyel védi ki a jogosult lövést.
- A `scout`/`fighter` a közeli, várhatóan eltaláló saját lövedékre
  korlátozott sebességgel és ideig térjen ki; a mozgás delta-idős, a meglévő
  pályahatárokat, ütközést, szünetet és pool-resetet tiszteletben tartja.
  A képesség növekedjen pályaszámmal, de ne legyen minden lövést elkerülő
  folyamatos manőver. A véletlen döntés tesztelhetően injektálható legyen.
- Minden új effekt poolozott vagy meglévő erőforrást használjon. A lövedékek
  magja/glow-ja szinkronban marad; a swept ütközés, célpontok sorrendje és a
  jelenlegi fegyverek működése nem sérülhet véletlenül.
- Külön vizsgáljuk a főfegyvereket és — csak jóváhagyott szabály alapján — a
  bombát, energiahullámot és kapukat. Mérjük a sok lövedék × sok ellenség
  helyzetet; szükségtelen, frame-enkénti allokáció ne keletkezzen.
- Teszt: nulla és maximális jóváhagyott esély, siker/sikertelen védés,
  különböző deltaidők, kitérés határai, pause, pool reuse, ütközési sorrend,
  speciális fegyverek és az előző fázis számlálási/jutalmazási regressziói.

#### Ellenőrzési minta — 2026-12-13

- Automatikus demó, 45-45 másodperc falióra, MK.6 plazma és energiahullám,
  véletlen döntések módosítása nélkül. Az 1. pályán 42 kitérési próbából 4
  indult el, 52 bomber-/turrettalálatból 2-t védtek ki. A validált 4. pálya
  külön indított demójában 31 próbából 8 indult el, 277 találatból 15-öt
  védtek ki. Szünetben két másodpercig nem változtak a számlálók. Ezek
  eseményszámok, nem ténylegesen elkerült találatok vagy statisztikai
  egyensúlyi bizonyítékok; ez az automatikus minta nem ellenőrizte a teljes
  pályákat vagy a játékosi élményt.
- A 4. pálya első, a hangárral párhuzamosan indított kísérleti példányánál
  Pixi-renderelési hiba jelent meg. Az elkülönített, másik aktív példány
  nélküli ismétlés 45 másodperce alatt nem volt oldalszintű kivétel; az első
  próba nem alkalmas a normál játékfolyamat hibájának megállapítására.
- Szintetikus böngészős mikromérés: Windows, Ryzen 5 5600, VS Code Electron
  43.8.13 / Chromium 150, `performance.now()`, 150 bemelegítő frame után
  9 × 150 frame. Frame-enként 40 álló scout/fighter egyenként 320 aktív,
  elkerülő játékoslövedéket vizsgált; minden hajó minden frame-ben kész volt
  új próbára. A `move` hívások mediánja 0,134 ms/frame volt, a kilenc mérés
  tartománya 0,078–0,136 ms/frame. Nincs renderelés, lövedékmozgatás vagy
  ütközéskezelés a mérésben; ez egyetlen asztali gép mesterséges, nem
  reprezentatív mérése, nem FPS- vagy mobilmérés.
- A felhasználó 2026-12-13-án jelezte, hogy végigment a pályákon és elfogadja
  a jelenlegi állapotot. Az eszköz és a részletes vizsgálati kör nem ismert.

### 6. Nehézségi egyensúly és lezárás

Megvalósított, elfogadott szorzók:

| Nehézség | Ellenségpáncél és bosspajzs | Ellenségsebzés | CR/XP |
|---|---:|---:|---:|
| Easy | 1,00× | 1,00× | 1,00× |
| Normal | 2,00× | 1,85× | 1,15× |
| Hard | 3,20× | 3,00× | 1,30× |
| Nightmare | 4,40× | 4,10× | 1,50× |

- A szorzók az ellenfelek, turret és boss meglévő felszerelés-, pályaszám-
  és pályán belüli skálázására rakódnak. A boss pajzsa a felfelé kerekített
  páncél 25%-a, szintén felfelé kerekítve. Nightmare esetén a felszereléses
  páncélszorzó 2,25×-es korlátjával együtt 9,90× adódik, és a kis hajók
  pályán belüli növekedése ezen felül hat.
- A kapuoszlopok életereje és a sugár sebzése, valamint a kivédési/kitérési
  esélyek nem változnak; a kapu jutalma viszont megkapja a CR/XP-szorzót.
  Előbb a szorzott célpontjutalom, majd ismételt igénynél annak 35%-a
  kerekül lefelé. A pontszám nem kap szorzót.
- A korábbi, `e0ef19c7` hash-kezdetű négy pályán az összes célpont
  első igényének elméleti összege nehézségenként 8510 / 9619 / 10933 /
  12635 CR és ugyanennyi XP. Ez a bossokat és kapukat is számolja, minden
  célpont elpusztítását feltételezi, és nem becslés egy átlagos futamra.
- A 2026-12-15-én másodszor megemelt harci szorzók játékpróbája még hátravan;
  az Easy-menet és a jutalomszorzók változatlanok.
- A páncélzat és pajzsgenerátor külön-külön MK.1–MK.10 között fejleszthető,
  nehézségi feloldás nélkül. Egy fejlesztés ára 150 CR szorozva a cél
  nullától számított szintjével, MK.10-nél 1350 CR. A szintenkénti +30 páncél
  és +25 pajzs, valamint a meglévő mentések fejlesztései változatlanok.
- A rögzített MK.5 kalibrált védelemnél a 456 összes páncél és pajzs mellett a
  Nightmare boss érintési sebzése elméletileg 553,5/mp; ez megközelítőleg
  0,82 másodperc folyamatos érintkezés alatt kimeríti a védelmet. Ez számítás,
  nem játékpróba, és a pajzs regenerációját nem számolja.
- A beállítások, állapotok, hibák és HUD-szövegek HU/EN/DE nyelven, menet
  közbeni nyelvváltással működjenek. A választható nehézséget és a várható
  jutalomjogosultságot a hangárban egyértelműen jelezzük.
- Csak jóváhagyott értékekkel készüljön kiegyensúlyozási próba és elméleti
  gazdasági összesítés. Ez nem helyettesíti a valós játékpróbát. Végül
  `pnpm verify`, érintett regressziók és kézi asztali/mobil ellenőrzés.

#### Elkülönített kézi játékpróba

- Helyben indítsd a `pnpm playtest` parancsot; ez elindítja a fejlesztői
  szervert és megnyitja a `playtest.html` oldalt. Már futó `pnpm dev`
  szervernél az oldal közvetlenül is megnyitható a Vite által kiírt címen
  (például `http://127.0.0.1:5173/playtest.html`).
  Ha a böngésző nem nyílik meg, a kiírt helyi címhez fűzd hozzá a
  `playtest.html` útvonalat.
  Válaszd ki a pályát, nehézséget és a tesztfelszerelést.
  A kezelőszervek, a HUD és a hang a játékmotort használják.
- Az indító kizárólag a fejlesztői kiszolgálón érhető el, nem része a
  production buildnek. A normál hangárban továbbra is érvényes a feloldási
  sorrend. A teszt nem olvassa és nem írja a játékos mentését: minden futam
  külön, új jutalomigényekkel indul, eredménye és jutalma nem marad meg.
- Mindhárom főfegyver és az opcionális energiahullám vagy bomba választható.
  Az alap profil MK.1 fegyvereket és fejlesztés nélküli védelmet, a
  fejlesztett változatlanul MK.6 főfegyvert, MK.4 másodlagos fegyvert és MK.5
  páncél-/generátorfejlesztést használ. A páncél és generátor MK.10-ig
  választható. A négy szint egyénileg is állítható;
  az indító a kiválasztott összeállítás elérhetőségét és árát nem ellenőrzi.
  A frontkalibráció minden tesztben aktív. Saját mentett felszerelés, hangárbeli vásárlás és
  ismételt igények ebben az elkülönített módban nem vizsgálhatók.
- Normal/1 összehasonlításhoz kiinduló páros: **MK.3 lézer, MK.2 hullám,
  MK.3 páncél és generátor**, illetve a már próbált **MK.6 lézer, MK.4 hullám,
  MK.5 páncél és generátor**. Az alapfelszerelésből számolt minimumköltségük
  2000, illetve 6650 CR; a lézer az Easy kampányban ingyen feloldható.
  Ez nem bizonyítja, hogy egy adott játékos ennyi kreditet szerzett: a
  8510 CR az összes Easy-célpont egyszeri, első igényének elméleti összege;
  győzelem előtt a vereség utáni ismétlések további jutalmat adhatnak.
  A teszt nem szimulál vásárlást vagy korábban elköltött kreditet.
- A próbákon külön rögzítsd a legyőzési arányt, a megmaradt páncélt/pajzsot,
  a futam jutalmát és a boss megjelenésétől a legyőzéséig eltelt időt.
  A bossig el nem jutó vagy vereséggel végződő menetet is jegyezd fel;
  ismételd meg a próbákat, és ne tekintsd az elméleti értékeket játékpróbának.

#### Elkülönített motorminta — 2026-12-13

- A validált, `e0ef19c7` hash-kezdetű kampány 4. pályájából nehézségenként
  egy-egy 32 másodperces demó futott külön újratöltött böngészőoldalon,
  mentés és a hangárbeli zárolás módosítása nélkül. Mindegyik ugyanazt az
  expert demópilótát és a demó MK.6 plazma / MK.4 energiahullám felszerelését
  használta; a játékmenet véletlen eseményei nem voltak rögzítve.
- A 32. másodpercben Easy: 5/133 legyőzött célpont, kb. 220/156
  páncél/pajzs; Normal: 1/133, 220/114; Hard: 0/133, 207/0; Nightmare:
  0/133, 220/134. A pilóta mindegyikben életben volt, de egyik menet sem
  jutott el a bossig. Egyetlen rövid minta nem bizonyít nehézségi sorrendet
  vagy egyensúlyhibát, és az eredmény nem emberi játékpróba.
- Windows, Ryzen 5 5600, Radeon RX 5700 XT, VS Code Electron 43.8.13 /
  Chromium 150, DPR 1; a játékot tartalmazó elem 425×756 CSS-pixel volt.
  A tényleges játékszimuláció és Pixi-renderelés futott, de hang és hangár
  nélkül. Három másodperc bemelegítés után mindegyik mintában 2175
  ticker-frame szerepelt: a frame-időköz mediánja 13,3 ms, 95. percentilise
  13,4 ms volt, 33,33 ms feletti időköz nem fordult elő. Ez időköz, nem
  elkülönített CPU/GPU-költség; a kb. 75 Hz-es mintából önmagában nem
  következik teljesítménytartalék vagy más eszközökön várható FPS.
- Az első kísérletet elvetettük, mert a pilótaválasztást rögzítő mérőkód
  véletlenül a védekezés véletlen döntéseit is befolyásolta. A fenti
  ismétlésben csak a pilóta kiválasztását rögzítettük, a játékmenet
  véletlenszám-generátorát nem módosítottuk.
- A mintákban nem jelentkezett `window`-hibaesemény. A rövidség, a véletlen
  lefolyás, az egyetlen asztali eszköz és a hiányzó hang miatt továbbra is
  szükséges a teljes kézi játékpróba és a reprezentatív eszközös mérés.
- A felhasználó 2026-12-13-án jelezte, hogy az Easy nehézséget asztali
  gépen kézzel kipróbálta, és a harci és jutalmazási egyensúlyt elfogadhatónak
  találta.
- A 2026-12-14-i Normal/Neonkohó kézi próba szerint az MK.6 lézeres,
  MK.4 hullámos felszerelés aránytalanul erős volt. A képletek elemzése és
  az elfogadott, teljes felszerelést megtartó nehézségi ciklus iránya a
  [fegyverfejlesztési tervben](./weapon-progression.hu.md) szerepelnek.
- A felhasználó 2026-12-14-én jelezte, hogy a Normal és Nightmare szintet
  kipróbálta, és jelenlegi egyensúlyukat elfogadhatónak találja. A próba
  eszköze és részletes terjedelme nem ismert; a Hardra ez nem terjed ki.
- A felhasználó 2026-12-14-én a Hard jelenlegi egyensúlyát is elfogadta;
  külön Hard-játékpróbáról és annak részleteiről nem érkezett információ.

## Rögzített szabályok és nyitott döntések

1. Az abortált futam továbbra sem ment jutalmat vagy igényt.
2. A meglévő teljesítések és részleges igények Easy besorolást kapnak.
3. Az elfogadott jelenlegi védekezési/kitérési értékek reprezentatív eszközös
   teljesítménymérése és szükség esetén újabb egyensúlyi döntés.
4. Az új pályák feloldási sorrendje, illetve a Nightmare utáni további ciklus
   szükségessége.
5. A 100%-os bónusz sem értékben, sem megszerzési szabályban nincs
   meghatározva. A mentési mód, futamelőzmények, fiókok és offline ütközések
   további nyitott kérdései a [külön tervben](./run-results-plan.hu.md) szerepelnek.

## Fejlesztési teendők és állapot

### Elkészült

- [x] Élő, a mentett egyenlegtől elkülönített futamkredit- és XP-kijelzés.
- [x] A teljes pályatervhez viszonyított legyőzési arány a HUD-on és az
  eredményképernyőn és a helyi előzményben; a 100% még nem ad bónuszt.
- [x] A korábban igényelt célpont 35%,
  lefelé kerekített kreditet és XP-t ad az első győzelem előtt; az új célpont
  teljes jutalmat ad. Teljesített pálya ismétlése nem ad kreditet vagy XP-t.
- [x] Jóváhagyott irány: a régi teljesítések és igények Easy besorolást kapnak,
  a már feloldott nehézség kampánybővítéskor is feloldva marad.
- [x] Verziózott nehézségi mentési modell, Easy migráció, hibás mentések
  írásvédelme és migrációs/újratöltési regressziós tesztek.
- [x] Futamindítási nehézség- és pályalista-pillanatkép, nehézségenkénti
  jutalomelszámolás és kampánygyőzelemhez kötött feloldás, regressziós tesztekkel.
- [x] HU/EN/DE hangárbeli nehézségválasztó és teljes/csökkentett/nincs
  jutalom jelzése.
- [x] Pályaszámmal növekvő turret/bomber védés és scout/fighter kitérés
  a jóváhagyott kezdeti értékekkel, regressziós tesztekkel.
- [x] A felhasználó végigjátszotta a pályákat, és elfogadta a jelenlegi állapotot.
- [x] Easy kézi játékpróba asztali gépen; a felhasználó elfogadhatónak
  találta a harci és jutalmazási egyensúlyt.
- [x] Fejlesztői, mentéstől elkülönített kézi tesztindító a négy nehézséghez.
- [x] A jóváhagyott kezdeti nehézségi harci és jutalomszorzók, kétlépcsős
  jutalomkerekítéssel, regressziós tesztekkel és elméleti gazdasági összesítéssel.
- [x] A négy nehézség jelenlegi egyensúlyának felhasználói elfogadása;
  ez az MK.7–9 bővítés előtti állapotra vonatkozik. Mind indítható, ha a
  mentésben feloldott.
- [x] MK.7–9 nehézség szerinti fokozatos vásárlási feloldása, mentés- és
  harci regressziókkal; az új egyensúly külön játékpróbát igényel.
- A felhasználó 2026-12-14-én jelezte, hogy a pálya egyelőre jó; nem adta meg
  a pályát, felszerelést vagy a próba terjedelmét, ezért ez nem teljes körű
  egyensúly- vagy kiadási ellenőrzés.

### Hátralévő lépések, megvalósítási sorrendben

- [ ] Az új védekezés és kitérés reprezentatív eszközös teljesítménymérése;
  szükség esetén az értékek újrahangolása.
  Az automatikus demóminták és a szintetikus mikromérés fent szerepelnek.
- [ ] A Hard részletes kézi játékpróbájának és eszközének rögzítése; szükséges
  módosításnál a megszerzett felszerelés megőrzésével az ellenfeleket kell hangolni.
- [ ] Az új MK.7–9 fegyverszintek játékpróbája és gazdasági vizsgálata a
  [fegyverfejlesztési terv](./weapon-progression.hu.md) szerint.
- [ ] Futameredmények és fiókok: a jóváhagyott mentési és offline alapelvek
  mellett a fennmaradó szinkronizálási döntések, majd az első győzelmet
  megőrző nyilvántartás, PHP/MySQL és kliensoldali megjelenítés a
  [külön terv](./run-results-plan.hu.md) szerint.
- [ ] A 100%-os bónusz értékének és jogosultsági szabályának meghatározása,
  majd külön megvalósítása; addig nincs bónusz.
- [ ] Kiadás előtt regressziók, `pnpm verify`, valamint teljes kézi asztali és
  mobilos játékpróba. A választó és a jutalomjelzés böngészős ellenőrzése
  asztali/mobil nézetben, mindhárom nyelven megtörtént.
