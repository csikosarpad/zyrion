# Új támadóhajók

[English](./special-enemies.en.md) · [Dokumentáció áttekintése](./README.hu.md)

## Állapot

A három hajó képkockája elkészült, de **a hajók még nem szerepelnek a játékban,
a pályaszerkesztőben vagy a kampányban**. A kép nem animáció: az összeállított
hajók melletti rajzok szétszedett alkatrészek.

Az eredeti [sprite-lapon](../plan/images/raider_backstabber_hook-inspector.jpg)
balról jobbra a jóváhagyott hozzárendelés: portyázó, hátbatámadó, elfogó.
A három összeállított hajóból készült az elkülönített
[`raider-special-fleet` atlasz](../src/assets/sprites/raider-special-fleet.png)
és a hozzá tartozó [PixiJS-adat](../src/assets/sprites/raider-special-fleet.json).
Az atlaszt a játék egyelőre nem tölti be. Újragenerálás a projekt gyökeréből:

```powershell
python scripts\prepare_sprites.py raider-special-fleet
```

## Tervezett harci szerepek

- **Portyázó (`raider`):** balról vagy jobbról, vízszintesen érkezik; követi a
  játékos Y-helyzetét, gyors vízszintes lézerimpulzusokat lő, majd távozik.
- **Hátbatámadó (`backstabber`):** a játéktér alján, egy rögzített ponton
  0,8 másodpercig látható figyelmeztetés előzi meg. Alulról érkezik, felfelé
  gyorsít és rövid távú plazmaszórással támad.
- **Elfogó (`hook`):** felül, a szélen érkezik, az alsó harmadban éles
  U-kanyart vesz, majd visszafelé repülve a játékosra tüzel.

A harci értékek ideiglenesen meghatározhatók, de még nincsenek beállítva vagy
játékpróbával kiegyensúlyozva. A 2–4. pályán meglévő hullámok részleges
cseréjével kerüljenek be; az érintett hullámok és pontos időpontok még nincsenek
kiválasztva. A korábban használt hullámazonosítókat nem szabad újrahasználni:
az új hullámok új jutalomazonosítókat kapnak, a korábbi igényléseket meg kell
őrizni.

## Hátralévő megvalósítás és ellenőrzés

- Az új szerepek külön típust, profilt, poolozott mozgást, lövést és jól látható
  előjelzést kapjanak; szünetben és levezetéskor az életciklusuk illeszkedjen
  a meglévő ellenfelekéhez.
- Az atlasz csak az azt használó pályákon töltődjön be, és a sprite-nézetek
  felszabadítása ne törölje a megosztott forrást.
- A pályaszerkesztő, a TypeScript- és PHP-validáció, a harcipont- és
  poolkapacitás-számítás, valamint a jutalomszabályok együtt kövessék az új
  típusokat. Az archivált korábbi jutalomszabályokat továbbra is el kell fogadni.
- A megváltoztatott kampányt külön validálni és telepíteni kell; a szokásos
  frontend-telepítés a szerveren szerkesztett kampányt megőrzi.
- Automatizált mozgás-, figyelmeztetés-, mentés- és validációs tesztek mellett
  kézi játékpróba szükséges a támadások olvashatóságához és egyensúlyához.
