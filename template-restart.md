Végezz egy teljes, mélyreható auditot a Zyrion kódbázisán és dokumentációján, majd hozd létre a projekt központi `STATE.md` fájlját.

## Szigorú szabályok az audithoz:
- Tartsd be a `.github/copilot-instructions.md` kizárásait: NE olvass bele a `.venv/`, `node_modules/`, `dist/`, `docs/archive/` és `plan/` mappákba!
- Ne találgass: minden megállapítást a tényleges fájlokra alapozz.
- Ne írj felesleges szöveges körítést ("AI slop"), csak tömör, strukturált tényeket.

## Lépések:
1. **Dokumentáció- és tervleltár (`docs/`):**
   - Vizsgáld át a `docs/` alatti aktív fájlokat (különösen a `senior-readiness-roadmap.hu.md`-t és a funkcióterveket) és a `public/levels.json` állapotát.
   - Azonosítsd, melyik terv van már ténylegesen lekódolva a `src/` alatt, és mi az, ami még csak terv vagy félkész állapot.

2. **Kódbázis és teljesítmény-áttekintés (`src/`, `api/`, `scripts/`):**
   - Ellenőrizd a `src/game/`, `src/editor/`, `src/shared/` és `src/types/` struktúrát a `copilot-instructions.md` szabályai ellenében (pl. van-e hardcode-olt érték `Game.ts`-ben, megfelelő-e az object pooling, vannak-e árva/duplikált modulok, szinkronban van-e a TS és PHP validáció).
   - Jelöld ki a 3 legnagyobb teljesítmény- vagy karbantarthatósági szűk keresztmetszetet.

3. **Kimenet létrehozása (`STATE.md`):**
   - Hozd létre a gyökérkönyvtárban a `STATE.md` fájlt maximum 40 sorban, az alábbi bontással:
     - **Aktuális készültség és git branch**
     - **Kész rendszerek** (rövid felsorolás)
     - **Ellentmondások / Technikai adósság / Teljesítmény-javítási pontok** (konkrét fájlnevekkel)
     - **Következő 3 konkrét lépés a `@builder` ügynök számára** (prioritási sorrendben, egyértelmű elfogadási feltételekkel)
