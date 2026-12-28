# Új támadóhajók

[English](./special-enemies.en.md) · [Dokumentáció áttekintése](./README.hu.md)

## Állapot

A három hajó szerepel a játékban, a pályaszerkesztőben és a 2–4. pálya
kampányhullámaiban. Az értékek ideiglenesek, kézi játékpróbával még nem
kiegyensúlyozottak. A kép nem animáció: az összeállított hajók melletti rajzok
szétszedett alkatrészek.

Az eredeti [sprite-lapon](../plan/images/raider_backstabber_hook-inspector.jpg)
balról jobbra a jóváhagyott hozzárendelés: portyázó, hátbatámadó, elfogó.
A három összeállított hajóból készült az elkülönített
[`raider-special-fleet` atlasz](../src/assets/sprites/raider-special-fleet.png)
és a hozzá tartozó [PixiJS-adat](../src/assets/sprites/raider-special-fleet.json).
Az atlasz csak az azt használó pályákon töltődik be. Újragenerálás:

```powershell
python scripts\prepare_sprites.py raider-special-fleet
```

## Harci szerepek

- **Portyázó (`raider`):** balról vagy jobbról, vízszintesen, 4 px/delta
  sebességgel érkezik; legfeljebb 2 px/delta sebességgel követi a játékos
  Y-helyzetét, 7 px/delta sebességű vízszintes lézerrel lő, majd távozik.
- **Hátbatámadó (`backstabber`):** a játéktér alján, egy rögzített ponton
  0,8 másodpercig látható figyelmeztetés előzi meg. Alulról érkezik, felfelé
  gyorsít, és 250 px-en belül háromágú plazmaszórással támad. A lövedékek
  hatótávja is legfeljebb 250 px.
- **Elfogó (`hook`):** felül, a szélen érkezik, az alsó harmadban éles
  U-kanyart vesz, majd visszafelé repülve a játékosra tüzel. Felül ismét
  megfordul és újra támad, a boss mellett is, amíg meg nem semmisül vagy a
  futam véget nem ér. Ütközéskor sebzi a játékost, de nem tűnik el. A teljes
  útvonalon 9 px/delta sebességgel halad. Az előre jelzett elsődleges
  lövedékek elől 60% eséllyel 9 px/delta sebességű kitérést kezd,
  legfeljebb 12 deltáig, két kísérlet között 120 delta várakozással.

A portyázó és a hátbatámadó alapértéke 24 páncél, az elfogóé 48; mindhárom
15 CR alapjutalmat ad. A szokásos pálya-, felszerelés- és nehézségskálázás
érvényes. A portyázó alapsebzése 12, 45 delta
újratöltéssel; a hátbatámadóé lövedékenként 12, 100 delta újratöltéssel;
az elfogó a meglévő lézert használja.

Az új hajók fokozatosan, több önálló hullámban jelennek meg:
egy hullámban két portyázó vagy elfogó, illetve három hátbatámadó érkezik.
A hátbatámadó csoportok a teljes szélességben kapnak véletlenszerű,
egymástól elkülönített kezdőhelyet.

- 2. pálya: portyázó a 24., 51. és 71. másodpercben.
- 3. pálya: portyázó a 21. és 64., hátbatámadó a 46., 78. és 94. másodpercben.
- 4. pálya: portyázó a 34. és 107., hátbatámadó a 70. és 124., elfogó az
  55., 112. és 132. másodpercben.

Az újabb hullámok meglévő vadászokat váltanak ki, így a harcipontszám nem
változott. A régi hullámok azonosítói megmaradtak, de a létszám csökkenésével
az alakzatuk megváltozhat. A kivett utolsó tagok korábbi jutalomigénylései
megmaradnak a mentésben; az új azonosítójú hajók külön igénylések, ezért még
nem teljesített pályán külön jutalmazhatók.

## Jutalmak szerveres előkészítése

A PHP-validátor már elfogadja a három új típust is tartalmazó 2-es verziójú
jutalomszabályt, miközben az archivált 1-es verzió változatlanul érvényes.
Ha egy kampányban szereplő típushoz az adott szabályzat nem tartalmaz jutalmat,
a szerver elutasítja az össze nem illő párosítást; nem számol hiányzó értékkel. A kliens az új alapértékekkel 2-es
verziójú pillanatképet állít elő. Az új PHP-kódot és jutalomszabályt későbbi
használat előtt külön telepíteni és archiválni kell; telepítés most nem történt.

## Hátralévő megvalósítás és ellenőrzés

- A megváltoztatott kampányt külön validálni és telepíteni kell; a szokásos
  frontend-telepítés a szerveren szerkesztett kampányt megőrzi.
- Az automatizált tesztek és böngészős indítás mellett kézi játékpróba szükséges
  a figyelmeztetés olvashatóságához, a támadásokhoz és az egyensúlyhoz.
  A szerveres adatbázisos integráció külön ellenőrzendő.
