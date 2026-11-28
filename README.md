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

## FTP-telepítés

A [deploy-ftp.mjs](./scripts/deploy-ftp.mjs) a `dist` tartalmát tölti fel.
A [példakonfiguráció](./.env.deploy.example) alapján készített `.env.deploy.local`
gitignore-olt; a belépési adatokat ne tedd verziókezelésbe. Környezeti változókkal
felülírhatók a helyi beállítások. A cél `/public_html/zyrion`, az ellenőrzött URL
`https://delawer.hu/zyrion/`. FTPS-nél a tanúsítványhoz illő szervernevet használd.

```sh
npm run deploy:ftp
npm run deploy:ftp:only
npm run deploy:ftp:only -- --dry-run
npm run deploy:ftp -- --prune-assets
```

Az első parancs buildel is, a második a meglévő buildet tölti fel.
A `--dry-run` kapcsolódik és listázza a szervert, de nem módosítja.
Alapértelmezésben nincs törlés; a `--prune-assets` csak a cél `assets` mappájának
elavult fájljait törli. Az `api`, `lib`, `config.php` és `.htaccess` nem írható felül.
Az assetek a HTML előtt töltődnek fel, a változatlan hash-elt fájlokat kihagyja.
A célmappa utolsó eleme kizárólag `zyrion` lehet. A sikeres feltöltés után
a script ellenőrzi az élő `index.html` tartalmát. A Vite relatív asset-URL-jei
miatt a build alkönyvtárban is működik.

A deploy-tesztek mockolt FTP-klienssel futnak, nem kapcsolódnak az éles szerverhez:

```sh
npm run build
node --test scripts/deploy-ftp.test.mjs
```

## Játékmenet

- WASD / nyilak: mozgás. Szóköz: lövés. P / Esc: szünet. M: némítás / feloldás.
- Érintés vagy egérgomb lenyomása és húzás: mozgás és lövés.
- Két pálya, ellenséghullámok és kötelező pályavégi Sentinel főellenfél.
- A boss előtti szakasz 90 / 120 másodperc; a boss-harc ezen felül értendő.
- Pályánként két légvédelmi üteg érkezik, ütegenként két megsemmisíthető ágyúval.
  Az egyszerű ágyúk a tereppel görögnek, és élve is elhagyhatják a képet.
  Megsemmisítésük 35 CR-t ad; kikerülésük nem ad jutalmat, de nem gátolja a továbbjutást.
- A következő pálya a főellenfél legyőzését követő, három másodperces robbanásos
  levezetés végén nyílik meg. A levezetés alatt nincs további harc vagy sérülés.
- A saját hajó megsemmisülésekor ugyanilyen, három másodperces robbanásos
  levezetés előzi meg a vereségképernyőt; ez nem oldja fel a következő pályát.
- A teljesített pályák újrajátszhatók; a kreditek és hajófejlesztések megmaradnak.
- A hangárban fegyver, páncél, pajzsgenerátor és festések vásárolhatók.
- A hangár előnézete a tényleges hajómodellt mutatja; a festésváltás azonnal
  frissíti a színmaszkot, az előnézet újraindítása nélkül.
  A hajtómű finoman pulzál, a hajó enyhén előre-hátra és oldalirányban lebeg;
  az animációt a Pixi delta idő alapú ciklusa kezeli.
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

A [plan](./plan) gameplay-képei vizuális referenciák; a hajó- és tereptárgyképekből
előkészített PNG-atlaszok adják a hajók, ágyúk, terepdekorációk és pajzs grafikáját.
Az alapréteg, a lövedékek és a robbanások továbbra is procedurálisak, újrahasznosított
háttérszakaszokkal és lövedék-/robbanáskészletekkel. A skinek egyelőre
neonszín-változatok; cserélhető skintextúrák és pályán belüli biómátmenetek még nincsenek.
A terep neonfényei külön, additív fényrétegen jelennek meg, finom, delta idő alapú,
eltolt fázisú `alpha`-pulzálással. A fényréteg együtt mozog az újrahasznosított
háttérszakaszokkal, és a hajók, illetve lövedékek mögött marad.
A játéktér fix 720 × 1280 felbontású, képaránytartó méretezéssel.
A tereptárgyak a teljes szélességben, véletlen típusokkal, méretekkel és
cellán belüli pozíciókkal jelennek meg. A chunk újrahasznosításakor új elrendezést
kapnak, ugyanazon sprite-ok és fény-/árnyékrétegek megtartásával.

## Sprite-atlaszok

A [src/assets/sprites](./src/assets/sprites) három átlátszó PNG-atlaszt és hozzájuk
PixiJS v8 `Spritesheet` JSON-leírókat tartalmaz. Az eredeti
[ship_02.jpg](./plan/ship_02.jpg), [ships_sprite_01.jpg](./plan/ships_sprite_01.jpg)
és [tereptargyak_effektek.jpg](./plan/tereptargyak_effektek.jpg) a `plan`-ben marad.

A [SpriteAssets](./src/game/SpriteAssets.ts) `Assets.load` után `Spritesheet.parse()`
segítségével tölti be a frame-eket. A PNG-k Vite által hash-elt URL-jeit használja;
a JSON bekerül a bundle-be, ezért az éles környezetben nincs szükség a `plan` mappára.
A PNG-források megosztott cache-ben maradnak, a pályamenet saját frame-textúrái
a menet felszabadításakor megszűnnek.

A kivágás és fehérháttér-eltávolítás a [prepare_sprites.py](./scripts/prepare_sprites.py)
szkripttel reprodukálható. A fehér hátterű JPG-ből visszanyert áttetsző glow közelítés;
az átfedő effektcsoportok nem szerepelnek önálló animációs képkockákként.
A hajók kivágásából a szomszédos elemeket leválasztjuk. A külön szín-/fénymaszkok
megőrzik a hajó neonszínezését és a terepfények eltolt fázisú pulzálását.

Python és Pillow csak az atlaszok újragenerálásához kell, a játék futtatásához nem:

```sh
python -m pip install -r scripts\requirements.txt
python scripts\prepare_sprites.py
python -m unittest discover -s scripts -p test_prepare_sprites.py
```

## Harci látvány és fegyverek

A [gameplay_02.jpg](./plan/gameplay_02.jpg) alapján a boss keskeny, szegmentált,
vörös életerősávot kapott cián műszaki kerettel és százalékos kijelzéssel.
A boss alap-életereje változatlanul 2200 / 3600; a hajófüggő skálázás erre kerül rá.
A saját hajó páncéléletereje az alsó, festésszínű szegmentált sávon is látható.
A hajó mozgása a HUD fölötti területre korlátozódik; a pajzs külön adat marad a felső HUD-on.
Elfogadott találatkor rövid, additív izzó burok jelenik meg: a saját hajón a festés
színével, az ellenfeleken meleg narancsszínnel. A burok delta idővel halványul;
szünetben megáll, újrahasznosításkor és pusztuláskor eltűnik.

Minden lövedék világos magból és külön, additív glow-sprite-ból áll.
Mindkettő közös objektumkészletből és megosztott textúrákkal működik; a glow
nem igényel képkockánként létrehozott filtert.

- Saját hajó: cián plazma.
- Felderítő: célzott, vékony vörös lézer.
- Vadász: lassabb, nagyobb, lila plazmalövedék.
- Légvédelmi ágyú: célzott, sárga, kerek légvédelmi lövedék.
- Boss: öt lövedékes lézerlegyező és két nehéz, narancsszínű plazmalövedék,
  egymástól független újratöltéssel.

Egy kis ellenség fegyvere az élettartama alatt nem változik; csak a boss
használ két típust. A pályaórát és a görgetést az egyszerű ágyúk nem lassítják.
Későbbi terv: nagyobb, nehezebben legyőzhető ütegek harc közbeni pályalassítással;
ennek mértéke és aktiválási feltétele még egyeztetendő.

## Nehézség és fejlesztések

A mentett fejlesztéseket, fegyverértékeket és vásárlási árakat nem csökkentjük.
A menet elején rögzített hajókonfiguráció mérsékelt ellenfélskálázást ad:

- Életerő: a fegyver relatív tűzerejének négyzetgyöke, legfeljebb 2,25-szörös szorzóval.
- Sebzés: a páncél és pajzs együttes kapacitásának relatív négyzetgyöke,
  legfeljebb 1,5-szörös szorzóval.
- A kis ellenfelek megjelenésükkor további pályaelőrehaladási szorzót kapnak:
  a bossig fokozatosan legfeljebb 2,2-szeres életerő, 1,4-szeres sebzés
  és 20%-kal rövidebb újratöltés. A már megjelent ellenfelek nem gyógyulnak vagy
  váltanak fegyvert utólag.
- A boss csak a hajófüggő szorzót kapja, a kis ellenfelek pályán belüli erősödését nem.

A fejlesztések előnye megmarad. Az első boss ideális, folyamatos találatokkal
számolt harcideje alapfegyverrel kb. 37 másodperc, maximális fegyverrel kb. 16
másodperc (a korábbi kb. 7 helyett); a tényleges harcidő a manőverezéstől is függ.

## Hangok és források

A Howler.js kezeli a hangot a PixiJS-től külön. A hangár és a normál játékmenet
EnergySound zenéjét használja, a boss-harc kaazoom zenéjére vált.
A zene ismétlődik; szünetben és háttérbe helyezett böngészőlapon elhallgat.
A pályamenet végén leáll, a hangárba visszatérve a hangárzene indul.
A lövéseknél legfeljebb hat hang szól egyszerre; az új hang a legrégebbit váltja.
A kétcsövű plazmafegyver az első, a háromcsövű (MK.3+) a második lövéshangot
használja. A vadászok a második, az ellenséges és boss-lézerek a harmadik,
a boss nehéz plazmája és a légvédelmi ágyúk a negyedik hanggal lőnek.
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
