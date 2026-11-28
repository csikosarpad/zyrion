# Projektszabályok

[English version](./copilot-instructions.md)

- Technológiai stack: Vite, React, TypeScript, PixiJS v8 (imperatív API; NE használj @pixi/reactet).
- A játékciklus és a PixiJS logikája kizárólag a `src/game/` könyvtárban, tiszta TypeScript-osztályokban legyen. Kockánkénti frissítéshez soha ne használj React-állapotot.
- Minden mozgáshoz és újratöltési idő számításához használj delta időt (`ticker.deltaTime`).
- A lövedékekhez és robbanásokhoz használj objektumkészletet (object pooling), hogy elkerüld a szemétgyűjtés okozta teljesítménycsúcsokat.
- Minden fegyverhez, ellenséghez és játékállapothoz használj a `src/types/` könyvtárban definiált, szigorú TypeScript-interfészeket.
- A játék legyen Tyrian által ihletett, függőlegesen görgetett shoot 'em up.
- PixiJS-konténerekkel különítsd el a parallaxis háttérrétegeket, az árnyékokat, a hajókat, a lövedékeket és a felhasználói felületet.
- Használj részecskeeffekteket, valamint PixiJS-filtereket vagy shadereket például füst, szikrák, pajzsok és lézerek megjelenítéséhez.
- Az ütközésvizsgálatot egyszerű körökkel vagy tengelyekkel párhuzamos határoló téglalapokkal valósítsd meg; ha a profilozás indokolja, fontold meg quadtree használatát.
- A hangot a PixiJS-től külön kezeld, például a Howler.js vagy az @pixi/sound segítségével.
- A teljes felület, a játék HUD-ja és a hibaüzenetek támogassák a magyar és angol nyelvet. A nyelvválasztás maradjon meg, és pályamenet közben is váltható legyen újraindítás nélkül.
- A játék tömörített hangfájlokat használjon, az eredetik megőrzésével. A `plan/music_licenses.txt` alkotói és forrásadatai jelenjenek meg a játék stáblistáján és az éles buildben is.
- A megtervezett pályákat és ellenséghullámokat JSON-ban definiáld; a szerkesztéshez használható a Tiled.

## Pályák és előrehaladás
- A játék több pályából áll. Minden pálya végén egy főellenfél vár, akit le kell győzni a pálya teljesítéséhez és a következő pálya feloldásához.
- A teljesített pályák újrajátszhatók, de minden újrajátszáskor ismét végig kell küzdeni a pályát és le kell győzni a főellenfelet.
- A hajó fejlesztései maradjanak meg a pályák és újrajátszások között, hogy a korábbi pályák a hajó fejlődésével könnyebbé váljanak.

## Hajó és gazdaság
- A hajó egy fő `Container` legyen, külön hajótesttel, hajtóműlángokkal, pajzseffekttel és rögzítési pontokkal az orrfegyver, a szárnyfegyverek és az oldalsó segédmodulok számára.
- A hajótest támogassa a dinamikus átszínezést, például külön színmaszk-rétegen alkalmazott `tint` vagy shader segítségével, valamint a cserélhető skintextúrákat.
- A megsemmisített ellenségek krediteket vagy fejlesztési pontokat adjanak. Ezeket a játékos a pályák között egy React-alapú hangárban vagy boltban fegyverekre, páncélra, generátorokra és skinekre költheti.

## Nézet és állapotkezelés
- Használj rögzített, álló virtuális felbontást (például `720x1280`). A játékteret képarányának megőrzésével igazítsd középre és méretezd a böngészőablakhoz, szükség esetén keretekkel, hogy a játéktér és az ellenségek mozgástere egységes maradjon.
- A React és a PixiJS között használj állapothidat, például Zustand store-t a tartós adatokhoz: kreditekhez, feloldott pályákhoz, megvásárolt fegyverekhez és kiválasztott skinhez. Az előrehaladást mentsd `localStorage`-ba.
- A kockánkénti szimuláció a TypeScript-játékosztályokban maradjon, ne a React-állapotban vagy a tartós store-ban; a fontos előrehaladási változásokat az állapothídon keresztül szinkronizáld.

## Végtelen görgetés és látványtervezés
- A végtelen görgetés a hátteret jelenti, nem egy végtelen pályamenetet: minden pályamenetben van főellenfél és teljesítési feltétel.
- A változatosság és a mélységérzet érdekében moduláris chunkokból és biómokból építs végtelenül, függőlegesen görgetett környezetet.
- Az egymástól független parallaxis rétegeket különböző sebességgel görgesd lefelé: a talaj, az óceán vagy az űr alaprétege a leglassabb; az épületek, platformok és sziklák gyorsabbak; a felhők, köd, törmelék és fénycsóvák a leggyorsabbak.
- A felső réteg félig átlátszó elemei (`alpha` 0.3-0.6) a hajó alatt vagy alkalmanként felette jelenjenek meg. A 2.5D-s hatás érdekében használj sötét, eltolt sprite-okat a tereptárgyak árnyékaihoz.
- Az ismétlődő alaprétegekhez használj függőlegesen varratmentes textúrákat és `TilingSprite`-ot, amelynek `tilePosition.y` értékét görgeted. Az ismétlődés csökkentéséhez helyezz el különálló tereptárgyakat véletlenszerűen vagy előre meghatározott minták szerint.
- Használj képernyőméretű, megtervezett vagy generált chunkokat. Az alul kilépő chunkokat objektumkészlettel hasznosítsd újra a képernyő teteje felett, és frissítsd a tereptárgyaikat.
- Haladj át különböző biómokon, és az eltérő alaptextúrák találkozását átmeneti elemekkel, például falakkal, felhőkkel vagy energiapajzsokkal takard el.
- Használj felülnézetet enyhe perspektívával, amely láthatóvá teszi az épületek és sziklák oldalát.
- A hátterek legyenek sötétebbek, kevésbé telítettek és lágyabbak a hajóknál és lövedékeknél, hogy az ellenségek és lövedékek jól láthatók maradjanak.
- A háttér neon elemeit külön fény-maszk rétegen jelenítsd meg, `blendMode = 'add'` használatával.
- Az egyes fények `alpha` értékét finoman, delta idő alapján, eltolt fázisokkal pulzáltasd. Kerüld a gyors vagy erős villogást; az ellenséges lövedékek maradjanak feltűnőbbek a háttérfényeknél.
