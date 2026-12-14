# Fegyverfejlesztés és kampányskálázás

2026-12-11

[English](./weapon-progression.en.md)

**Típus:** megvalósított működés és jóváhagyásra váró tervezési javaslat.
[Dokumentáció áttekintése](./README.hu.md)

Az implementált értékeket 2026-12-11-én ellenőriztem a
`src/game/config/config.ts` és `src/game/rules.ts` alapján. A tűzerő-,
boss-idő- és gazdasági táblázatok forrásadatokból számolt elméleti becslések;
nem játékpróbák vagy valós eszközön végzett mérések.

## Új egyensúlyi visszajelzés — 2026-12-14

- A felhasználó Normal nehézségen a Neonkohót próbálta MK.6 lézerrel,
  MK.4 energiahullámmal és maximális páncél-/generátorfejlesztéssel. A
  fejlett felszerelést a pálya ellenfeleihez képest aránytalanul erősnek
  találta. Ez egy konkrét játékpróba, nem a többi pálya vagy nehézség
  jóváhagyása.
- Az elkülönített tesztindítóban aktív a frontkalibráció. Ennél a
  felszerelésnél a lézer 25 sebzést ad lövedékenként, három csővel és
  7 deltaegységes időközzel: kb. 643 elméleti sebzés/mp. Az energiahullám
  65,625 sebzésű és három másodpercenként használható; egyszerűen összeadva
  a kijelzett elméleti össztűzerő kb. 665 sebzés/mp. A hullám több célpontot
  is érinthet, a csövek találata viszont nem garantált.
- A felszereléses ellenfél-életerő már eléri a 2,25× korlátot; a Normal
  további 1,25×. Az első scout-hullám ütemezett idején, egy másodpercnél
  a pályán belüli növekedéssel kb. 35 páncél adódik: két lézertalálat
  vagy egy energiahullám elegendő. Az első fighter-hullám ütemezett
  idején, 10 másodpercnél 81 páncél adódik, ami négy lézertalálatnak
  felel meg. A pontos spawnidő és találati helyzet eltérhet. A maximális
  tesztvédelem kalibrációval 264 páncél és 192 pajzs.
- Összehasonlításként az ugyanebben a tesztindítóban választott kalibrált
  MK.1 plazma másodlagos fegyver nélkül 75 elméleti sebzés/mp és 1,118×
  felszereléses életerőszorzó. A két összeállítás különböző fegyvert és
  felszerelést használ; ez nem kontrollált játékpróba. A kb. 8,9× tűzerővel
  szemben a felszereléses életerőszorzó csak kb. 2,0×-esére nő.
- **Elfogadott tervezési irány:** a nehézségi ciklus váltásakor a teljes,
  megszerzett felszerelés és az összes fejlesztési szint használható marad;
  a kihívást az ellenfelek oldalán kell hangolni. Nincs újrakezdett
  fegyverprofil vagy ideiglenes fegyverkorlát. A pályaváltás nem nullázza
  a fejlesztéseket. A megszerzett előnynek és az adott nehézségen a korábbi
  pályák könnyebb újrajátszásának továbbra is érvényesülnie kell.
- **Következő tervezési lépés:** először a Normalt vizsgáljuk különböző,
  Easy után reálisan megmaradó és a tesztben szabadon összeállítható
  felszerelésekkel; a Hard és Nightmare kalibrálása ezt követi. A célzott
  ellenfél-skálázásnál külön értékelendők a scout/fighter találatszámok,
  heavy/bomber szerepek, tornyok és kapuk, valamint a boss páncélja,
  pajzsa és tényleges harcideje. Mérni kell a túlélést és az elérhető
  krediteket is, figyelembe véve a kalibrációt és a hullám területi hatását.
  Egy globális életerőplafon-emelés önmagában nem tekinthető megoldásnak.
- Az elméleti számításokat játékpróbával kell kiegészíteni. Az elfogadott
  Easy-egyensúly megőrzendő; a magasabb nehézségek maradnak zárolva.
  Új szorzók, célértékek vagy konkrét mechanika még nincsenek jóváhagyva.

## Állapot és cél

Az MK.6 maximum és a főfegyverek pályák szerinti ingyenes feloldása megvalósult.
Az MK.10, a magasabb MK-szintek fokozatos feloldása és a tüzelési időköz
korlátozása továbbra is tervezési javaslat, nem implementáció.

A tervezett hosszabb kampány egyre nehezebb ellenfeleihez több fejlesztési
lehetőség szükséges. A cél, hogy a fejlesztések érezhető előnyt adjanak, a korábbi
pályák újrajátszása könnyebb legyen, de a későbbi boss-harcok ne váljanak túl röviddé.

## Jelenlegi működés

- Mind az öt fegyver saját MK.1–MK.6 szintet tárol a `weaponTiers` mezőben.
- A plazma alapból megvan; a lövedékes fegyver a 2., a lézer a 3. pálya
  feloldásakor ingyen jár, régi mentésekben is. Korábbi vásárlásért nem jár
  visszatérítés. Az energia-hullám és a bomba változatlanul az
  1. pályától elérhető, elegendő kreditért. A régi mentésekben már birtokolt
  fegyverek korlátozás nélkül felszerelhetők és fejleszthetők; a korábbi pályák
  újrajátszása sem korlátozza a felszerelést. A még fel nem oldott, nem birtokolt
  fegyverek nem láthatók a hangárban.
- Az MK.5 → MK.6 fejlesztés ára fegyverenként 750 CR; a páncél és a generátor
  maximuma továbbra is MK.5. A meglévő mentések fejlesztései megmaradnak.
- Főfegyverek alapsebzése: plazma 6, lövedék 8, lézer 10.
- Szintenként +2 sebzés; két cső helyett MK.3-tól három cső.
- Tüzelési időköz: `12 - tier` deltaegység, ahol `tier = MK - 1`.
- A plazma szélső csövei 0,06 radiánnal széttartanak, a lövedék és a lézer
  egyenes. A lézerimpulzus látható szélessége szintenként 12%-kal nő; az
  ütközésvizsgálat továbbra is a lövedék középvonalát használja.
- A 2. pályán a plazma 30%, a 3. pályától a plazma 15%, a lövedék 30%
  sebzést okoz minden ellenségnek és kapuoszlopnak. A lézer és a másodlagos
  fegyverek nem kapnak ilyen csökkentést. Ez ösztönzés, nem tiltás.
- A heavy és bomber alappáncélja pályánként 6-tal nő, a scout és fighter
  meglévő növekedéséhez hasonlóan; a boss alapértékei változatlanok.
- A másodlagos fegyverek szintenként az alapsebzés további 25%-át kapják.
  Az energiahullám alapsebzése 30, újratöltése 3 mp; a bombáé 80 és 8 mp.
  A T oldalirányt választ, a V a négy átlós és két egyenes irány között léptet;
  az érintőgomb mind a hét módot váltja, a HUD nyilakkal jelzi a választást.
  Egyenes irányban egy középső hullámfront halad, változatlan sebzéssel.
  Az energiahullám a bomber célkövető bombáját az előjelzés alatt és repülés
  közben is semlegesíti, ha magát a bombát találja el; a célkeresztet nem.
- A felszerelésfüggő ellenfél-életerőszorzó a felszerelt fő- és másodlagos
  fegyver elméleti sebzés/mp értékéből számol, legfeljebb 2,25×. Ez nem a későbbi
  pályák alapéleterejének korlátja, hanem az arra alkalmazott felszerelésskálázásé.
- A hangár és a HUD elméleti, egy célpontra számolt sebzés/mp értéket jelez.
  A főfegyver összes csövének tűzerejét és a másodlagos sebzés/újratöltés értékét
  adjuk össze; az újratöltés pillanatnyi állapota nem csökkenti ezt a kijelzést.
  A hangár a pályaellenállás előtti, a HUD az aktuális pályára korrigált értéket
  mutatja; a széttartó csövek tényleges találatait egyik sem garantálja.

Források: [fegyver- és skálázási szabályok](../src/game/rules.ts),
[pályák](../public/levels.json), [előrehaladás típusa](../src/types/game-state.ts).

## Miért nem elég a maximumot átírni?

A jelenlegi képlet egyszerre növeli a sebzést és gyorsítja a tüzelést.
Változatlan képlettel a lézer a következőképpen erősödne:

Számítási állapot: **2026-12-11**. A sebzés/mp érték a sebzés × csövek ×
60 Hz / delta-idős újratöltés képlettel készült; a boss-idő folyamatos találatot,
5000 alappáncélt, 25% pajzsot és 2,25× skálázást feltételez. Az eredmény
elméleti modell, nem játékmeneti vagy hardvermérés. A fejlesztési költségek a
`rules.ts` `upgradePrice` képletéből és a `config.ts` alapárából összegezhetők.

| Maximum | Lézer sebzés/mp | A Magmamag bossának elméleti leküzdése | Fejlesztési költség egy fegyvernél |
|---|---:|---:|---:|
| MK.5 | 405 | 34,7 mp | 1500 CR |
| MK.6 | 514,3 | 27,3 mp | 2250 CR |
| MK.8 | 864 | 16,3 mp | 4200 CR |
| MK.10 | 1680 | 8,4 mp | 6750 CR |

A harcidő folyamatos találatokat feltételez minden csővel, másodlagos fegyver
nélkül, a jelenlegi 5000 alappáncéllal, 25% pajzzsal és 2,25× felszerelésskálázással.
Nem tartalmazza a boss beérkezését, a kitérő manővereket és a megsemmisítési levezetést.

Az MK.10 több mint háromszoros tűzerőt adna a jelenlegi MK.6-hoz képest, miközben
a felszerelésfüggő életerőszorzó már eléri a korlátját.

## Ajánlott irány

1. **MK.6 megvalósítva:** a jelenlegi négypályás kampányhoz mérsékelt emelés.
2. **Hosszabb kampányhoz MK.10:** minden fegyvernél továbbra is önálló szintekkel.
3. **A tüzelési gyorsulás korlátozása:** a későbbi bővítésnél javasolt minimum
   6 deltaegység két lövés között, azaz 0,1 mp a játék 60 Hz-es deltaidő-egységében.
   A javasolt képlet `max(6, 12 - tier)`; a sebzésnövekedés és a csőszám megmarad.
   Ezzel az MK.10 lézer 840 sebzés/mp lenne, nem 1680: körülbelül kétszeres
   tűzerő a korábbi MK.5-höz képest, a jelenlegi MK.6-nak körülbelül 1,6-szerese.
4. **Fokozatos feloldás:** a korai kampányrészben MK.5–6, később MK.7–8,
   a kampány későbbi részében MK.9–10. A konkrét pályahatárok még nincsenek eldöntve.
   A feloldott és megvásárolt szintek a korábbi pályák újrajátszásakor is megmaradnak.
5. **Másodlagos fegyverek:** a jelenlegi, szintenként +25% alapsebzés megtartható.
   MK.10-nél az energiahullám 97,5, a bomba 260 sebzést okozna aktiválásonként,
   változatlan hatótávval és újratöltéssel.

## Ellenfelek és gazdaság

- A későbbi pályák saját alapstatisztikái növekedjenek; ne kizárólag a játékos
  fejlesztéseit követő skálázás nehezítse őket. A jelenlegi 2,25× korlát eltörlése
  nem része ennek a javaslatnak.
- Az új pályák alapéleterejét, pajzsát, sebzését és támadási mintáit együtt kell
  hangolni az adott kampányrészben elérhető fegyverszintekkel.
- A jelenlegi árképlettel MK.10-ig 6750 CR kell fegyverenként.
  A 2026-12-13-i, négypályás kampány minden hullámában szereplő ellenség és boss
  megsemmisítésével, valamint minden kapu egyszeri letiltásával elméletileg
  Easy nehézségen 1455 / 1925 / 2455 / 2675 CR szerezhető, összesen 8510 CR. Ez a jelenlegi
  négy pályára vonatkozó, teljes kreditjutalmú első teljesítés; a kampány bővíthető, ezért nem végleges
  kampányszintű maximum. A számítás a `public/levels.json` hullámszámait és a
  `src/game/config/config.ts` jutalmait összegzi; feltételezi, hogy minden
  jutalmazó célpont megsemmisül. Elméleti adatösszegzés, nem játékteszt;
  egy kapuért egyszer 35 CR jár.
- A későbbi pályák jutalmait és a fejlesztési árakat együtt kell tervezni,
  figyelembe véve a fegyvervásárlást, páncélt és pajzsgenerátort is.
  Ne váljon kötelezővé ugyanazon korai pálya túlzott ismétlése.
- Az első győzelem előtt minden ellenség és kapu egyszer teljes, utána mindig 35%-os,
  lefelé kerekített kreditet és XP-t ad, a korábbi szabállyal kimerített jutalmaknál is.
  A győzelem előtt így jutalom farmolható. Teljesített pálya
  ismétlése nem ad kreditet vagy XP-t. A pontszám változatlan, az XP nem költhető el. Győzelem
  és vereség menti a futam kreditjét és XP-jét, megszakításkor mindkettő elvész.
  A hangár a mentett egyenleg mellett élőben mutatja a még nem mentett
  futamjutalmat; kis képernyőn ez a játéktér felett is látszik.
  A HUD és az eredmény a pálya összes ütemezett ellenfele, boss és kapu közül
  legyőzöttek arányát is mutatja; a 100% jelenleg nem jár pluszjutalommal.
  Régi mentésnél az XP nulláról indul, a korábbi egyedi jutalmak nem állapíthatók
  meg; az utolsó feloldott pálya a következő győzelemig nem teljesített.
  A nyilvántartás tartós hullám-ID-t és azon belüli pozíciót, illetve kapu-ID-t
  használ. Régi kampányt játék előtt egyszer menteni kell a szerkesztőben;
  az automatikus FTP deploy megőrzi a szerveres kampányt és nem frissíti a PHP API-t.
  A helyi mentés módosítható, ezért önmagában nem alapoz hiteles ranglistát.

## Nyitott döntések és ellenőrzés

- Az MK.6 megvalósult; az MK.10 hosszú távú maximum még jóváhagyásra vár.
- A bomba későbbi erősítése és új effektje külön tervezendő; a sebzés és a
  grafika még nincs jóváhagyva, a jelenlegi működés változatlan.
- El kell dönteni a magasabb szintek feloldásának pályahatárait és feltételeit.
- A 6 deltaegységes minimumot és a későbbi ellenfél-/jutalomértékeket
  játékpróbával kell ellenőrizni; a fenti harcidők nem helyettesítik ezt.
- A megvalósítás őrizze meg a mentéseket és az önálló fegyverszinteket.
  A szegmensek, gombok, vásárlási korlátok és validálás kövessék a közös
  fegyvermaximumot, a páncél/generátor határától függetlenül.
- Az ellenőrzés terjedjen ki a fejlesztési költségekre, tüzelési időközre,
  sebzés/mp értékekre, mentés-visszatöltésre és a korábbi pályák újrajátszására.

