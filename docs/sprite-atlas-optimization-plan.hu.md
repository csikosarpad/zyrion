# Sprite-atlasz optimalizálási terv

## Cél

Csökkenteni a PixiJS sprite-ok futásidejű memória- és letöltési igényét úgy, hogy:

- a hangar ne töltse be a gameplayhez szükséges teljes spritekészletet,
- egy játékmenet csak az aktuális pálya, flotta, terep és effektusok atlaszait tartsa memóriában,
- az atlaszforrások betöltési hibája továbbra is látható legyen,
- a forrásművek, a poolozás és a sprite-generálási folyamat determinisztikusan megmaradjon.

## Kiinduló mérés

- 21 PNG + 21 Spritesheet JSON a `src/assets/sprites/` könyvtárban,
- 14,56 MiB tömörített PNG,
- 59 KB JSON,
- kb. 78,1 MiB RGBA8 textúramemória, ha minden forrás egyszerre GPU-n van,
- a hangar és a játékmenet is ugyanazt a teljes készletet töltötte be,
- az atlaszok `loadSpriteAssets()`-tól közös, egymás utáni betöltést kaptak.

A JSON-ok összevonása önmagában jelentéktelen megtakarítás. A fő költséget a PNG bitmapok, azok teljes felbontású GPU másolatai és a tévesen közös betöltési hatókör okozza.

## Végrehajtási szakaszok

### 1. Minimális hangar-készlet

A hangar csak a játékos hajóját, a festésmaszkot és a pajzsot tartalmazó `player-core` atlaszt tölti be.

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

- a 1/2/3. pálya csak a hozzá tartozó floor- és flotta-anyagot használja,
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
- három külön flottaatlasz,
- biome-onként külön floor,
- aktív robbanások két csoportban.

Nem ajánlott:

- minden sprite egyetlen 2048 px feletti vagy mobil-WebGL szempontból kockázatos atlaszba,
- a hangar és a gameplay egyetlen közös atlaszba,
- mindhárom nagyméretű floor egy bemeneten.

## Várható eredmény

A hangar GPU-igénye a teljes kb. 78 MiB-ról néhány MiB környékére csökken. A gameplaynél elmaradnak a más flottákhoz és biome-okhoz tartozó atlaszok, ezért a megtakarítás pályánként nagyjából 25-50 MiB RGBA8 memória lehet. A pontos érték egy eszközön végzett PixiJS/profilozási méréssel igazolandó.

Az első implementáció utáni, az atlaszméretekből számított elméleti RGBA8 igény:

| Hatókör | PNG-k száma | PNG | RGBA8 |
| --- | ---: | ---: | ---: |
| Hangar | 1 | 0,24 MiB | 1,22 MiB |
| 1. pálya | 11 | 8,09 MiB | 39,97 MiB |
| 2. pálya | 11 | 7,68 MiB | 38,43 MiB |
| 3. pálya | 13 | 8,78 MiB | 45,54 MiB |

Az értékek a forrásbitmapok pixelszámán alapulnak, nem tartalmazzák a PixiJS belső objektumait vagy a böngésző átkódolási felárát.

## Kivitelezett célzott összevonások

| Új atlasz | Összevont forrásatlaszok | Méret |
| --- | --- | --- |
| `player-core` | `ship_02` játékos + `tereptargyak_effektek` pajzs | 1024×313 |
| `terrain-combat` | `terrain-features-sprites` + `terrain-features-sprites-02` | 1024×1237 |
| `terrain-props` | `tereptargyak_effektek` + `tereptargyak_sprite_01` | 1024×1463 |
| `fortress-fleet` | `ship_04` + `ship_05` | 1024×1120 |
| `reactor-fleet` | `ship_06` + `ship_07` + `ship_08` | 1024×1770 |

A komplett összevonás így is megőrzi az előző memóriahatárt: a jégtér, a felhők vagy a másik két flotta nem kerül egy közös atlaszba. A `prepare_sprites.py` paraméter nélküli futtatása csak a runtime-atlaszokat regenerálja; az eredeti JPG-k a `plan/` alatt továbbra is forrásnak maradnak, a régi komponensatlaszok külön paranccsal tovább generálhatók diagnosztikához.

## Megerősítés

Minden szakasz után:

1. `pnpm run build`
2. `pnpm test`
3. `python -m unittest scripts/test_prepare_sprites.py`
4. vizuális ellenőrzés a hangarban és mindhárom pályán,
5. build-output és becsült RGBA8 memória újramérése.
