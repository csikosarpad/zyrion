# Sprite-atlasz optimalizálási terv

Angol változat: [Sprite atlas optimization plan](./sprite-atlas-optimization-plan.en.md)

**Típus:** megvalósítási státusz, dátumozott mérések és nyitott javaslatok.
[Dokumentáció áttekintése](./README.hu.md)

## Cél

Csökkenteni a PixiJS sprite-ok futásidejű memória- és letöltési igényét úgy, hogy:

- a hangar ne töltse be a gameplayhez szükséges teljes spritekészletet,
- egy játékmenet csak az aktuális pálya, flotta, terep és effektusok atlaszait kérje be; a megosztott Assets-cache korábbi forrásokat is megtarthat,
- az atlaszforrások betöltési hibája továbbra is látható legyen,
- a forrásművek, a poolozás és a sprite-generálási folyamat determinisztikusan megmaradjon.

## Történeti kiinduló mérés — 2026-11-30

Ez a kampánybővítés előtti pillanatfelvétel, nem a jelenlegi állapot.
Az atlaszpár- és fájlszámokat, valamint a tömörített PNG/JSON méreteket
közvetlenül a sprite-könyvtárból vették; a RGBA8 értékek a képméretekből
számított becslések, nem valós eszközön vagy GPU-profilerrel mért adatok.

- 21 PNG + 21 Spritesheet JSON a `src/assets/sprites/` könyvtárban,
- 14,56 MiB tömörített PNG,
- 59 KB JSON,
- kb. 78,1 MiB RGBA8 textúramemória, ha minden forrás egyszerre GPU-n van,
- a hangar és a játékmenet is ugyanazt a teljes készletet töltötte be,
- az atlaszok `loadSpriteAssets()`-tól közös, egymás utáni betöltést kaptak.

A JSON-ok összevonása önmagában jelentéktelen megtakarítás. A fő költséget a PNG bitmapok, azok teljes felbontású GPU másolatai és a tévesen közös betöltési hatókör okozza.

## Végrehajtási szakaszok

### 1. Minimális hangar-készlet

A hangar csak a játékos hajóját, a festésmaszkot és a négy orr-ágyút tartalmazó `player-core` atlaszt tölti be.

Elfogadási feltételek:

- a hangarban nincs gameplay-flotta, padló, felhő, kapu vagy robbanásbetöltés,
- a festés váltása működik a meglévő pixelmaszkkal,
- a hangar bezárása felszabadítja a menet saját frame-nézeteit,
- az Assets-cache forrás-textúrája nem semmisül meg.

### 2. Pálya- és flottaspecifikus gameplay-betöltés

A gameplay loader a következőket választja ki a validált `Level` alapján:

- egyetlen floor atlasz,
- az adott flotta atlaszai,
- felhők csak `decorations: "clouds"` esetén,
- prop atlaszok csak, ha a pálya listája ténylegesen hivatkozik rájuk,
- közös gameplay-elemek: kapuk, lövegek, törmelékek, pajzs és aktív robbanások.

A jövőbeli zöldplazma robbanásatlasz előkészítve marad, de nem töltődik be, amíg nincs hozzá gameplay-hívás.

Elfogadási feltételek:

- az 1–4. pálya csak a hozzá tartozó floor- és flotta-anyagot használja,
- a 2. pálya nem tölti be a prop atlaszokat,
- hiányzó, a pályához szükséges frame explicit betöltési hibát ad,
- nincs csendes procedurális helyettesítés vagy más atlaszra való fallback.

### 3. Tisztább atlasz-életciklus

- A loader csak a végül betöltött `Spritesheet` objektumokat pusztítja.
- A hibaág megszakítja a készlet létrehozását, és nem ad részleges assetobjektumot vissza.
- A forrás-textúra marad a megosztott `Assets` cache-ben.
- A játék menetből kilépéskor és az aszinkron hangarbetöltés megszakításakor ugyanaz a disposal útvonal fut.

### 4. Célzott újracsomagolás

Az első két szakasz után mérendő, hogy indokolt-e további fizikai összevonás.

Várhatóan értelmes csoportok:

- `core`: játékos, festésmaszk, pajzs,
- közös gameplay: kapuk, lövegek, romok,
- közös kis-hajó flottaatlaszok és külön boss-atlaszok,
- biome-onként külön floor,
- aktív robbanások két csoportban.

Nem ajánlott:

- minden sprite egyetlen 2048 px feletti vagy mobil-WebGL szempontból kockázatos atlaszba,
- a hangar és a gameplay egyetlen közös atlaszba,
- mindhárom nagyméretű floor egy bemeneten.

## Korábbi előrejelzés — 2026-11-30

A 25–50 MiB/pálya megtakarítás és a hangar néhány MiB-os memóriaigénye
az atlaszok méretéből készült akkori becslés volt, nem valós eszközön végzett
mérés. Az akkori implementációs táblázatot a lenti, 2026-12-11-i atlaszleltár
váltja fel; a tényleges PixiJS/GPU-memória továbbra sincs profilozva.

## Kivitelezett célzott összevonások

Az atlasznevek és pixelméretek a 2026-11-30-i sprite-snapshotot írják le;
a méreteket a PNG IHDR- és spritesheet-metaadatokból vettük. Ezek fájladatok,
nem eszközön mért memóriaadatok.

| Új atlasz | Összevont forrásatlaszok | Méret |
| --- | --- | --- |
| `player-core` | referencia Tier 3 játékos (`plan/images/player-reference-tier3.png`), fénymaszk + négy `nose_*` cső (`plan/images/nose_*.png`) | 1024×428 |
| `terrain-combat` | `terrain-features-sprites` + `terrain-features-sprites-02` | 1024×1237 |
| `terrain-props` | `tereptargyak_effektek` + `tereptargyak_sprite_01` | 1024×1463 |
| `fortress-fleet` | `ship_04` + `ship_05` | 1024×1120 |
| `reactor-fleet` | `ship_06` + `ship_07` + `ship_08` | 1024×1770 |
| `neon-forge-fleet` | scout + fighter + heavy + bomber + boss + lövegfej | 1024×736 |
| `neon-forge-fleet-light` | hat flotttaframe fényrétege | 512×660 |
| `combat-weapon` | bomber bombaframe | 256×256 |

### Biome-atlaszok és pályanevek

| Pálya | Pályanév | Biome | Runtime atlasz |
| --- | --- | --- | --- |
| 1 | Neonkohó / Neon Forge / Neonwerk | Orbitális ipari zóna / Orbital Industrial Zone / Orbitale Industriezone | `neon-forge-floor` |
| 2 | Kristályhasadék / Crystal Rift / Kristallkluft | Kristályos hegyvilág / Crystalline Mountain World / Kristalline Gebirgswelt | `crystal-rift-floor` |
| 3 | Magmamag / Magma Core / Magmakern | Vulkanikus reaktorkomplexum / Volcanic Reactor Complex / Vulkanischer Reaktorkomplex | `magma-core-floor` |
| 4 | Sarkvidéki Front / Polar Front / Polarfront | Antarktiszi kutatóbázis / Antarctic Research Base / Antarktische Forschungsbasis | `antarctic-floor` |

Az eredeti `terrain-bg-05.jpg`, `terrain-bg-04.jpg` és `terrain-bg-03.jpg` fájlok változatlan forrásképként megmaradnak a `plan/images/` könyvtárban.

A 2026-11-30-i összevonás célja a memóriahatár megőrzése volt: a pályák
eltérő terepei és boss-flottái nem kerülnek egyetlen közös atlaszba.
A jelenlegi, négy pályához tartozó betöltési leltár alább található.
A `prepare_sprites.py` paraméter nélküli futtatása csak a runtime-atlaszokat
regenerálja; az eredeti JPG-k a `plan/` alatt forrásként maradnak.

## Történeti fejlesztési pillanatfelvétel

Állapot rögzítve: **2026-11-30**

Alapcommit: `69a841cf5dfc63052eeac81932692a4d6a33396b`

A státusz a táblázatban nem commitolt munkakönyvtár-módosításokat is tartalmaz.
Ez a hárompályás mérés történeti pillanatfelvétel, nem a jelenlegi négypályás
kampány teljes asset- vagy vizuális ellenőrzése. A negyedik pályáról később
fájlméret-leltár és RGBA8-becslés készült; a vizuális ellenőrzés és a valós
eszközös mérés továbbra is szükséges.

| Mérés | Kiindulás | 2026-11-30-i állapot | Eredmény |
| --- | ---: | ---: | --- |
| Atlaszpárok | 21 | 14 | **−7 pár** |
| Összes PNG méret | 14,56 MiB | 12,70 MiB | **−1,86 MiB (−12,8%)** |
| Összes JSON méret | 59,00 KiB | 47,05 KiB | **−11,95 KiB (−20,3%)** |
| Teljes RGBA8 atlaszmemória | 78,07 MiB | 62,74 MiB | **−15,33 MiB (−19,6%)** |
| Hangar betöltése | 21 atlasz / 78,07 MiB | 1 atlasz / 1,22 MiB | **−76,85 MiB (−98,4%)** |
| 1. pálya futásidejű RGBA8 | 78,07 MiB | 38,97 MiB | **−39,10 MiB (−50,1%)** |
| 2. pálya futásidejű RGBA8 | 78,07 MiB | 37,74 MiB | **−40,33 MiB (−51,7%)** |
| 3. pálya futásidejű RGBA8 | 78,07 MiB | 42,57 MiB | **−35,50 MiB (−45,5%)** |
| Runtime importok a loaderben | 21 PNG + 21 JSON | 14 PNG + 14 JSON | **−33,3%** |

### Aktuális atlaszleltár — 2026-12-11

A kampány- és atlaszlistát a `public/levels.json` és a
`src/game/assets/SpriteAssets.ts` alapján határoztam meg. A pályánkénti sorok a loader
által kért atlaszokat összegzik; a PNG- és JSON-méretek a fájlok bájtméreteiből
vannak mérve. Az RGBA8 érték becslése a PNG IHDR-szélesség × magasság × 4
képlettel készült, MiB-ra váltva. Ez nem valós eszköz- vagy GPU-mérés, nem
tartalmazza a PixiJS/böngésző többletét, és a globális Assets-cache-ben maradó
forrás-textúrák miatt az átmenetek utáni memóriahasználatot sem reprezentálja.

| Hatókör | PNG+JSON párok | Tömörített PNG | JSON | Becsült RGBA8 |
| --- | ---: | ---: | ---: | ---: |
| Teljes aktuális sprite-készlet | 18 | 16,25 MiB | 70,78 KiB | 65,77 MiB |
| Hangar | 1 | 0,26 MiB | 4,47 KiB | 2,13 MiB |
| 1. Neonkohó | 12 | 9,36 MiB | 44,53 KiB | 44,20 MiB |
| 2. Kristályhasadék | 12 | 9,75 MiB | 44,53 KiB | 44,20 MiB |
| 3. Magmamag | 11 | 10,90 MiB | 52,47 KiB | 46,18 MiB |
| 4. Sarkvidéki Front | 12 | 9,92 MiB | 55,26 KiB | 43,32 MiB |

### Elkészült

- Külön, minimális hangar-atlasz.
- Pálya-, flotta- és biome-specifikus sprite-betöltés.
- Terep-, harci és flottaatlaszok célzott összevonása.
- Nem használt legacy és jövőbeli runtime-atlaszok eltávolítása.
- Runtime-generálási lista és atlaszkompozíciós tesztek.
- A harmadik pálya `ventRound` → `vent_round` névfeloldási regressziójának javítása.
- A 2026-11-30-i állapotban elérhető három pálya indítása vizuálisan
  ellenőrizve; a később felvett Sarkvidéki Front nem része ennek a mérésnek.
- A Neon Forge flotta az első pályán leváltotta a korábbi `ship_03` atlaszt.
- A `neon-forge-floor` közvetlenül 720×1152-es textúra, felesleges 1024×1160-as atlaszvászon nélkül.
- A nem használt `ship_03`, `fortress-fleet`, `reactor-fleet` atlaszpárok, a három padló-fénykép és a Crystal Rift `_old` másolatai kikerültek a runtime sprite-mappából. A generátor alapértelmezésben nem állítja elő újra ezeket.
- A bomber bombája csak bomber hullám esetén töltődik be.
- A neon fényatlasz mind a hat flottaframe-et megtartja 512×660-as kompakt csomagolással, és 4 GB alatti jelentett eszközmemórián nem töltődik be.
- A találati effekt saját hajótextúrájú additív glow, ezért nincs külön teljes kör textúrája.
- A játékos és boss állapota kizárólag a szegmentált HUD-csíkokon jelenik meg.

### Következő javasolt lépések

- A három aktív robbanásatlasz további, mérésalapú összevonásának vizsgálata.
- A runtime betöltési sorrend párhuzamosítása, ha a mérésekben csökkenti az indulási időt.
- A tényleges PixiJS GPU-textúrahasználat ellenőrzése valós célhardvereken.

## Megerősítés

Minden szakasz után:

1. `pnpm verify`
2. A hangár és mind a négy pálya vizuális ellenőrzése. A történeti ellenőrzés
   csak a 2026-11-30-án elérhető három pályára terjedt ki.
3. Build-output és becsült RGBA8 memória újramérése; a valós eszközös mérés
   ettől külön feladat.
