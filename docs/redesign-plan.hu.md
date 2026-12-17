# Felület- és HUD-redesign

[English](./redesign-plan.en.md) · [Dokumentáció áttekintése](./README.hu.md)

**Állapot:** megvalósítás folyamatban, 2026-12-15. A képek vizuális
referenciák, nem a játék aktuális képernyői. A cél a meglévő működés
megőrzése és a felület korszerűsítése, nem a képek pixelpontos másolása.

## Referenciák és alapelvek

- Asztali: [new-design.jpg](../plan/new-design.jpg).
- Mobil: [new-design-mobile.jpg](../plan/new-design-mobile.jpg) és
  [new-design-mobile2.jpg](../plan/new-design-mobile2.jpg). A második terv
  menüstruktúrája jó kiindulás; a végleges mobilviselkedést külön kell
  megtervezni.
- A képeken látható hajók, ellenfelek, lövegek és pályaelemek illusztrációk.
  A meglévő játékbeli grafikákat, pályákat és harci működést nem kell ezekhez
  igazítani.
- A tervet amennyire lehet, különösen a kereteket, paneleket és a középső
  konzol HUD-ját követni kell. Az olvashatóság és a játszhatóság előrébb való
  a képpel való egyezésnél.
- A terveken szereplő példaértékek nem játékadatok. A felület kizárólag a
  tényleges állapotot és a meglévő szabályokat jelenítse meg.

## Asztali elrendezés

Széles képernyőn a referenciához hasonló háromrészes kompozíció készüljön:
bal oldali információs blokkok, középen a játék konzolja, jobb oldalon a
füles hangár- és beállításfelület. A dobozok formája, szögletes kerete,
finom fényhatása és címsora lehetőleg a képet kövesse; különösen a
**Player Status** panel szolgáljon mintául. Kisebb szélességen a panelek
alkalmazkodjanak, ne nyomják össze olvashatatlanra a játékot.

### Bal oldal

- **Player Status:** a tényleges kredit és XP, valamint elkülönítve a futam
  még nem mentett jutalma. Az XP nem elkölthető pénznem; a képen látható
  „Aether” és rang nem új játékfunkció.
- **Mission Selection:** a kampányból származó pályák, a nehézség és a
  meglévő jutalom-/ellenállásinformációk. A teljesített pályát pipa, a zároltat
  lakat jelölje. A jelölések az aktuális nehézség tényleges haladását
  tükrözzék; a zárolt pálya nem indítható. A megjelenítés a validált
  pályalistából készüljön, ne négy rögzített elemből. Az indítógomb az adott
  nehézség legmagasabb feloldott, még teljesítetlen pályáját indítja, vagy ha
  mind teljesült, a legmagasabb feloldott pályát.
- **Quick Stats:** a jelenleg is rendelkezésre álló, valódi adatok és a
  futamelőzmény számára szolgáló blokk. Az előzmény maradjon korlátozott
  magasságú, görgethető és lapozható. Napi jutalom, ranglista vagy kitalált
  érték ne jelenjen meg működő funkcióként.

A képen a pályaválasztás és az indítás külön művelet. A jelenlegi közvetlen
indítást nem szabad észrevétlenül megváltoztatni; ha a kétlépcsős kezelésre
szükség van, azt megvalósítás előtt egyeztetni kell.

### Jobb oldal

- A **Hangár | Beállítások** fülek szervezzék át a meglévő funkciókat.
  A felszerelés kiválasztása és fejlesztése egyaránt a Hangárban legyen;
  külön Fejlesztések fül és mobilmenüpont nincs. A feliratok minden
  támogatott nyelven jelenjenek meg.
- **Interactive Ship:** dekoratív, sematikus hajóábra; nem követelmény, hogy
  alakja megegyezzen a tényleges játékoshajóéval. A képből történő kinyerés
  elfogadott, ha megfelelő minőségben megoldható. A kép nem réteges asset,
  ezért a háttér és a ráírt példafeliratok eltávolíthatóságát, valamint a
  rendelkezésre álló felbontást előbb ellenőrizni kell. Ha a kivágás nem ad
  használható eredményt, az alternatíváról egyeztetni kell.
- Az ábra melletti feliratok vagy jelölések a ténylegesen felszerelt
  fegyvereket és fejlesztési szintjeiket mutassák; a díszítő ábra ne keltsen
  olyan benyomást, mintha pontos, változó hajómodell lenne. A meglévő
  hajóelőnézethez kapcsolódó festés- és felszerelésválasztás maradjon
  használható.
- **Upgrades & Modules:** a referencia kompakt, ikonos, szegmentált sorai jó
  minták. A meglévő fegyverek, fejlesztési szintek, árak, feloldások és
  letiltott állapotok jelenjenek meg; a képen szereplő új modulok nem
  automatikusan megvalósítandók.
- **Audio & Controls:** a kép kompakt panelje mintaként szolgál. A meglévő
  hangerő-, némítási és irányítási információk, valamint a szabályok és
  források továbbra is legyenek elérhetők.

## Középső konzol és HUD

- A fényes technikai keret, valamint a felső és alsó HUD a referencia
  kiemelten követendő eleme. A keret ne takarja a játékteret vagy az
  érintővezérlőket.
- A játék maradjon 720×1280-as virtuális játéktér, arányosan skálázva. A
  játékbeli HUD továbbra is a canvasszal együtt skálázott imperatív HTML/SVG;
  képkockánkénti állapot ne kerüljön React state-be.
- Maradjon látható a pontszám, pálya, fegyver és tűzerő, a bossig hátralévő
  idő, a legyőzési arány, valamint a releváns fegyver- és töltési állapot.
- A játékos és a boss külön, szegmentált pajzs- és páncélsávot kap. A
  játékospáncél a festés színét, a bosspáncél a vöröset, a pajzs a ciánt
  követi. A boss kijelzése csak a boss-találkozás alatt jelenjen meg; értékei
  a tényleges állapotot tükrözzék.
- A szünet/folytatás ikon, a bomba, valamint az energiahullám ikonja és
  irányjelző nyilai maradjanak használhatók. Egyszerre egy opcionális
  másodlagos fegyver van felszerelve: az annak megfelelő vezérlő és cooldown
  jelenjen meg.
- A HUD fényhatásai ne rontsák a lövedékek, a hajók vagy a feliratok
  olvashatóságát, és ne változtassák meg a játék mozgási vagy ütközési terét.

## Mobil és hozzáférhetőség

- A három asztali oszlop helyett adaptív mobilnézet szükséges, a második
  tervhez hasonló, könnyen elérhető navigációval. A pályanézet maradjon
  arányos; a böngésző kezelősávjait és a készülék biztonságos széleit is
  figyelembe kell venni.
- Mobilon a hangárban is látható a kredit és XP, a nyelvválasztó a
  Beállításokban található. Az alsó navigáció teljes képernyős kapcsolója
  csak támogató böngészőben működik; elutasításakor vagy támogatás hiányában
  hibaüzenet jelenik meg. A 9:16-os képarány miatt maradhat oldalsó üres tér.
- A meglévő, reprodukált mobilos indítási hibát kezelni kell: a hangár
  indítógombja után a futó játék ne kerüljön a látható képernyőn kívülre.
- Az esetleges alsó navigáció ne takarja a játékot, és ne akadályozza a hajó
  húzással történő mozgatását vagy tüzelését. A menü megnyitása
  szünetelteti a futamot; bezárás után a játékos külön folytatja.
  Vásárlás és felszereléscsere aktív futamban nem lehetséges.
- A kezelők maradjanak billentyűzettel és érintéssel használhatók; az ikonok
  kapjanak lokalizált akadálymentes neveket. A három nyelv és a hosszabb
  feliratok se törjenek le vagy fedjenek fontos információt.

## Megvalósítás és ellenőrzés

1. Rögzítsük a meglévő indítási, szüneteltetési, megszakítási, mentési és
   hangárfolyamatok viselkedését, és tisztázzuk a fenti nyitott kezelési
   döntéseket.
2. Készüljenek el az asztali keretek, blokkok és fülek a jelenlegi adatokkal,
   majd a reszponzív mobilnézet és az indítási hiba javítása.
3. Ezt kövesse a középső konzol és HUD, majd a hajóábra kivágásának vizsgálata
   és a tényleges felszereléshez kötött jelölések kialakítása.
4. Ellenőrizzük a hangárt, pályaindítást, vezérlést, szünetet és megszakítást,
   a győzelem/vereség mentését, a fejlesztéseket, az előzményt és a
   nyelvváltást. Legyen célzott regressziós teszt a változtatott működésre.
5. Böngészőben ellenőrizzük az asztali és mobilméreteket, az eltérő
   képarányokat, az érintést, a biztonságos széleket és a HUD
   olvashatóságát; lehetőség szerint valódi eszközön is. Teljes
   megvalósításnál a `pnpm verify` a kiadási minőségi kapu.

A redesign önmagában nem követel fiókkezelést, ranglistát vagy szerveres
eredménytárolást. Ezek jelenlegi állapotát és további tervét a
[futameredmények dokumentuma](./run-results-plan.hu.md) tartalmazza.

## TODO — követhető megvalósítás

A lista a folytatás kiindulópontja. Egy
feladatot csak a hozzá tartozó ellenőrzéssel együtt jelölj késznek. A
magyar és angol lista állapotát tartsd szinkronban; megszakításkor az érintett
pontnál rögzítsd röviden, mi készült el, mi maradt és mely ellenőrzések futottak.

- [x] Ellenőrizd a kiinduló kódot, a kampányt és a meglévő indítási,
  mentési, szüneteltetési, megszakítási és hangárfolyamatokat.
  Kiindulás: `pnpm test` 136/136; az indítás és megszakítás böngészőben is ellenőrizve.
- [ ] Tisztázd a szükséges döntéseket, ha a pályakiválasztás módja változna.
  A közvetlen pályaindítás változatlan; kétlépcsős választásról nincs döntés.
  A mobilmenü megnyitása szüneteltet, bezárása nem folytatja a futamot.
- [x] Készítsd el az asztali háromrészes elrendezést és a referencia szerinti
  panelkereteket, különös tekintettel a Player Status dobozra.
  A panelek felső jobb sarkában csíkozott, a másik három sarokban szögletes
  díszítés látható; futam közben a fényes oldalsó keret a canvashoz igazodik,
  a viewportot nem veszi körül külön keret. A díszek nem fogják el a kezelést.
- [x] Rendezd át a Player Status, Mission Selection és Quick Stats blokkokat
  valós adatokkal, pipa-/lakatjelöléssel és görgethető futamelőzménnyel.
  A statisztika kizárólag az elérhető helyi előzményekből számol; a korábbi
  eredmények hiányára és a sikertelen mentésre külön figyelmeztet.
- [x] Készítsd el a Hangár / Beállítások füleket és a meglévő
  fejlesztési, hang-, vezérlési és információs funkciók új elrendezését.
  A felszerelés és az ikonos, szegmentált fejlesztési sorok
  közös Hangárba kerültek. A beállítások hangerőcsúszkái százalékos értéket
  mutatnak, az irányítás külön sorokat kapott, az asztali fülek szögletes
  jelölést; az összecsukás és a meglévő
  kezelők megmaradtak. A hangerő billentyűs állítása és az összecsukás mindhárom
  nyelven, a mobil elrendezés 320×568 és 390×844 méreten böngészőben ellenőrizve.
  A fülek billentyűs váltását és az információs ablakokat automatizált teszt
  ellenőrzi; a valódi mobileszközös ellenőrzést a mobilfeladat követi.
- [ ] Alakítsd ki a mobilnézetet és navigációt; javítsd a reprodukált
  indítási/görgetési hibát, és ellenőrizd a biztonságos széleket.
  Részben kész: a három menüpont ikont és feliratot kapott, a gombok legalább
  44×44 pixelesek. 320×568 és 390×844 böngészőméreten mindhárom nyelv
  feliratai elférnek. 320×568-on futam közben mindhárom menü megnyitása
  szüneteltet, bezárása után szünetben marad, a fókusz visszatér a gombra,
  és a navigáció nem takarja a vásznat. Valódi eszköz és biztonságos szélek
  ellenőrzése még hátravan.
  Rövid, de 700 képpontnál szélesebb ablakban megszűnt a futó vászon
  480 pixeles minimummagassága, és indításkor a nézet visszagördül a tetejére.
  Az arányos vászon 844×390 és 1024×600 méreten is a képernyőn belül marad.
  Fekvő tájolásban a nagyon keskenyre skálázott HUD továbbra is átfedhet vagy
  kilóghat; a fekvő elrendezés továbbfejlesztése egyelőre elhalasztva.
- [ ] Alakítsd át a középső konzolt és a felső/alsó HUD-ot a meglévő
  kijelzések, színek, méretezés és kezelők megőrzésével.
  Részben kész: technikai panelek, védelmi sávok és kezelők új stílusa,
  kisebb nézetben nagyobb feliratok; a játékpróba sávjainak méretezése
  javítva. Hullám- és bombavezérlés böngészőben, boss-sávok elkülönített
  HUD-állapottal ellenőrizve. Az íves alsó panel helyett a korábbi egyenes
  HUD tért vissza; további vizuális és valódi eszközös ellenőrzés szükséges.
- [x] Vizsgáld meg a dekoratív hajóábra kinyerhetőségét; megfelelő
  eredménynél kösd a jelöléseket a tényleges felszereléshez, egyébként
  egyeztesd az alternatívát.
  A referenciából kivágott, 205×154 pixeles illusztráció nem a valódi hajó;
  az elsődleges és másodlagos fegyver neve és MK-szintje az aktuális
  felszerelésből jelenik meg. A meglévő Pixi-hajóelőnézet változatlan.
  A feliratok vonalas jelöléssel kapcsolódnak az ábra megfelelő részeihez.
  Üres másodlagos hely esetén annak felirata és jelölése nem látható.
  Három nyelv, üres és felszerelt másodlagos fegyver, fejlesztés, futam közbeni
  tiltás, valamint 320×568 és 390×844 böngészőméret ellenőrizve; valódi
  mobileszközön még nem.
- [ ] Adj célzott regressziós teszteket a megváltozott viselkedéshez, és
  ellenőrizd a játékmenet, a mentés, a fejlesztések és a nyelvváltás
  megőrzését.
  A hangár, a beállítások, a mobilmenü és a hajóábra szerveroldali
  megjelenítésére van célzott teszt. A `pnpm run test:ui` Chromiumban ellenőrzi
  a rövid ablakos indítást, a vászon méretezését, az egérhúzást, a szünetet,
  az érintéses mobilmenüt, a fókuszt, a háromnyelvű beállításokat és az
  elkülönített HUD-állapotokat. A hangárban a vásárlást, a független
  fegyverfejlesztést, az újratöltés utáni mentést, a nyelvváltást és a
  futam közbeni zárolást is ellenőrzi izolált mentéssel. A `pnpm verify`
  része; első futtatás előtt `pnpm exec playwright install --only-shell chromium`.
- [ ] Ellenőrizd böngészőben az asztali és mobilméreteket, az érintést,
  billentyűzetet, HUD-ot és hozzáférhetőséget; lehetőség szerint valódi
  mobileszközön is.
- [ ] Frissítsd az érintett HU/EN dokumentációt, futtasd a `pnpm verify`
  kaput, és rögzítsd a kihagyott ellenőrzéseket és ismert korlátokat.
