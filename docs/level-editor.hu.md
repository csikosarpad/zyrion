# Pályaszerkesztő – állapot és folytatási terv

2026-12-08

[English](./level-editor.en.md)

## Jelenlegi állapot

Az első, fejlesztői módban elérhető JSON-pályaszerkesztő elkészült. Nem része
a játékosoknak szánt éles felületnek, a játék indulási és mentésfolyamatát nem
módosítja.

## Indítás és használat

1. Indítsd el a fejlesztői szervert: `pnpm dev`.
2. Nyisd meg: `http://127.0.0.1:5173/?editor=levels`.
3. Válassz pályát, szerkeszd a mezőket, hullámokat és kapukat.
4. A kampány érvényessége minden módosítás után frissül. Hibás kampánynál a
   mentés le van tiltva.
5. A **JSON betöltése** egy másik, már érvényes kampányfájlt importál.
6. A **Érvényes JSON mentése** fájlmentési párbeszédablakot nyit, ha a böngésző
   támogatja a File System Access API-t; egyébként letölti a `levels.json` fájlt.
   Letöltés esetén másold vissza a projekt `public/levels.json` fájljára.

A pályaazonosító csak olvasható. Új pálya a kiválasztott másolatából, a lista
végén jön létre; törölni csak az utolsó pályát lehet. Így a meglévő azonosítók
nem számozódnak át. A pályalistát továbbra is a játékban használt
[validátor](../src/game/levels.ts) ellenőrzi.

## Mit tud most?

- Szerkeszthető a három nyelvű pályanév és bióma, az időtartam, a boss alap-páncélja,
  a flotta, a padló, a díszítési mód és a két szín.
- A tereptárgyak jelölőnégyzetekkel, a hat struktúra külön legördülő listával
  választható ki.
- Az ellenséghullámok ideje, darabszáma, szerepe és változata, valamint a kapuk
  ideje, szélei és működési módja szerkeszthető.
- A jobb oldali sematikus 720×1280 előnézet a hullámok és kapuk időbeli /
  képernyőbeli helyét mutatja. Ez még nem sprite-alapú játékmenet-előnézet.
- A felület magyar, angol és német nyelvre váltható.

## Jelenlegi korlátok

- Csak a már regisztrált flotta-, padló-, tereptárgy- és struktúratípusok
  választhatók. Új grafika vagy típus hozzáadásához a
  [SpriteAssets betöltőjét](../src/game/SpriteAssets.ts), a típusokat és az
  atlaszokat is regisztrálni kell.
- Importálás csak JSON-szintaktikailag és kampánysémában érvényes fájlt fogad el.
- A validáció a meglévő kampányszabályokat használja; a hibaüzenet jelenleg
  elsősorban a hibás pálya indexét jelöli, nem minden esetben a pontos mezőt.
- Nincs sprite-csere, atlasz-ellenőrzés, automatikus hullámrendezés vagy a játék
  teljes futtatását utánzó előnézet.

## Folytatási terv

1. **Részletes validáció:** mezőútvonalat és javítási javaslatot adó hibák;
   külön ellenőrzés a sprite- és atlaszregiszterekre.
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

## Fontos szabályok

- A kampány gyökérfájlja továbbra is a `public/levels.json`; a játék betöltéskor
  ezt szerverről olvassa és validálja.
- A meglévő pályaazonosítókat nem szabad átszámozni. Új ID csak a kampány végére
  fűzhető, folytonos sorszámmal.
- A hullám- és kapuesemények időpontja másodpercben értendő, és növekvő sorrendben
  kell állnia.
- Éles kampányt csak a teljes lista validálása után szabad lecserélni; FTP-s
  telepítéskor a szerveren szerkesztett kampányt meg kell őrizni, hacsak a
  `levels.json` frissítése nem kifejezett cél.
