# Zyrion

Tyrian ihlette, vertikális shoot 'em up prototípus. Vite, React,
TypeScript és PixiJS v8; helyben mentett előrehaladás Zustanddal.

## Indítás

Node.js 22.18+ szükséges.

```sh
npm install
npm run dev
```

A terminálban megjelenő helyi címen nyisd meg a játékot.

```sh
npm run build
npm test
```

## Játékmenet

- WASD / nyilak: mozgás. Szóköz: lövés. P / Esc: szünet. M: némítás / feloldás.
- Érintés vagy egérgomb lenyomása és húzás: mozgás és lövés.
- Két pálya, ellenséghullámok és kötelező pályavégi Sentinel főellenfél.
- A következő pálya a főellenfél legyőzését követő, három másodperces robbanásos
  levezetés végén nyílik meg. A levezetés alatt nincs további harc vagy sérülés.
- A saját hajó megsemmisülésekor ugyanilyen, három másodperces robbanásos
  levezetés előzi meg a vereségképernyőt; ez nem oldja fel a következő pályát.
- A teljesített pályák újrajátszhatók; a kreditek és hajófejlesztések megmaradnak.
- A hangárban fegyver, páncél, pajzsgenerátor és festések vásárolhatók.
- A HU / EN gombokkal a teljes felület és a játék HUD-ja nyelvet vált; a választás
  megmarad a böngészőben. Pályamenet közben a nyelvváltás nem indítja újra a játékot.
- A zene automatikusan indul, ha a böngésző engedélyezi; egyébként az első
  kattintás vagy billentyűnyomás oldja fel a hangindítást. A hangok az M
  billentyűvel vagy a hanggombbal némíthatók. A zene és az effektek hangereje külön állítható.
- Az előrehaladás a böngésző `localStorage` tárában marad, az adott originhez kötve.
  Nincs szükség PHP-ra vagy adatbázisra ehhez a prototípushoz.

## Felépítés és korlátok

A React a hangárt és a játék életciklusát kezeli. A szimuláció és
PixiJS-renderelés a [src/game](./src/game) TypeScript-osztályaiban található;
a közös típusok a [src/types](./src/types) könyvtárban.
Az ellenséghullámokat a [levels.json](./src/game/levels.json) definiálja.

A [plan](./plan) képei vizuális referenciák, nem kész sprite-ok.
A prototípus saját, procedurális hajó- és terepgrafikát használ, újrahasznosított
háttérszakaszokkal és lövedék-/robbanáskészletekkel. A skinek egyelőre
színváltozatok; textúracsere és pályán belüli biómátmenetek még nincsenek.
A terep neonfényei külön, additív fényrétegen jelennek meg, finom, delta idő alapú,
eltolt fázisú `alpha`-pulzálással. A fényréteg együtt mozog az újrahasznosított
háttérszakaszokkal, és a hajók, illetve lövedékek mögött marad.
A játéktér fix 720 × 1280 felbontású, képaránytartó méretezéssel.

## Hangok és források

A Howler.js kezeli a hangot a PixiJS-től külön. A hangár és a normál játékmenet
EnergySound zenéjét használja, a boss-harc kaazoom zenéjére vált.
A zene ismétlődik; szünetben és háttérbe helyezett böngészőlapon elhallgat.
A pályamenet végén leáll, a hangárba visszatérve a hangárzene indul.
A lövéseknél legfeljebb hat hang szól egyszerre; az új hang a legrégebbit váltja.
A kétcsövű plazmafegyver az első, a háromcsövű (MK.3+) a második lövéshangot
használja. Az ellenséges hajók a harmadik, a boss a negyedik hanggal lő.
A hang fegyverhez kötött, nem választható külön. Az ellenséges fegyverhangok
halkabbak a saját fegyvernél.
A boss és a saját hajó megsemmisítése többszörös robbanást, lökéshullámot,
enyhe képernyőrázkódást és elsötétülést indít. A levezetés alatt az aktuális
zene folytatódik. A robbanásnak egyelőre nincs külön hangja.

Az eredeti fájlok és az alkotók jegyzéke a [plan](./plan) könyvtárban maradnak.
A játék a [src/assets/audio](./src/assets/audio) 128 kb/s-os MP3-változatait tölti be:
a zenék körülbelül 50%-kal, a WAV-lövéshangok 91%-kal kisebbek.
A konvertálás FFmpeg segítségével történt; nem szükséges a játék futtatásához.
Új változat készítéséhez például:

```sh
ffmpeg -i input.wav -vn -c:a libmp3lame -b:a 128k -ar 44100 output.mp3
```

A hangár „ZENE / FORRÁSOK” gombja megnyitja az alkotók linkjeit és a
[music_licenses.txt](./plan/music_licenses.txt) teljes, eredeti tartalmát.
Ez a jegyzék bekerül a buildbe is; nem szükséges külön a `plan` mappát publikálni.
Az eredeti forrásjegyzék nem helyettesíti az adott szolgáltatók licencfeltételeit.
Poradovskyi további zenéje szerepel a jegyzékben, de jelenleg nem szól a játékban.

Projektirányelvek: [English](./.github/copilot-instructions.md) /
[Magyar](./.github/copilot-instructions.hu.md).
