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
- A teljes felület, a játék HUD-ja és a hibaüzenetek támogassák a magyar, angol és német nyelvet. A szótárak külön `src/locales/hu.ts`, `en.ts` és `de.ts` fájlokban legyenek, azonos típusbiztos kulcsokkal és helyőrzőkkel. A nyelvválasztás maradjon meg, és pályamenet közben is váltható legyen újraindítás nélkül.
- A játék tömörített hangfájlokat használjon, az eredetik megőrzésével. A `src/assets/licenses.hu.txt`, `src/assets/licenses.en.txt` és `src/assets/licenses.de.txt` kerüljön az éles buildbe; a stáblista az aktuális nyelv teljes alkotói és forrásjegyzékét mutassa, nyelvváltáskor azonnal frissítve.
- A megtervezett pályákat és ellenséghullámokat JSON-ban definiáld; a szerkesztéshez használható a Tiled.

## Pályák és előrehaladás
- A játék több pályából áll. Minden pálya végén egy főellenfél vár, akit le kell győzni a pálya teljesítéséhez és a következő pálya feloldásához.
- A teljesített pályák újrajátszhatók, de minden újrajátszáskor ismét végig kell küzdeni a pályát és le kell győzni a főellenfelet.
- A hajó fejlesztései maradjanak meg a pályák és újrajátszások között, hogy a korábbi pályák a hajó fejlődésével könnyebbé váljanak.
- A boss előtti szakasz jelenleg az első/második/harmadik pályán 90/120/150 másodperc, végig változatos JSON-hullámokkal; a boss-harc és a robbanásos levezetés ezen felül értendő. A menü és a mentés/továbbjutás korlátai a közösen ellenőrzött pályalistát használják, nem beégetett pályaszámot.

## Harc és olvashatóság
- A `plan/gameplay_02.jpg` legyen a keskeny, szegmentált vörös boss-életerősáv referenciája, visszafogott cián műszaki kerettel és százalékos felirattal. A kijelzés a tényleges maradék életerőt kövesse, érvényes tartományra korlátozva; boss-harcon kívül legyen rejtett.
- A lövedékeknek legyen világos magjuk és külön additív glow-rétegük. A két sprite együtt kerüljön az objektumkészletbe, megosztott generált textúrákkal; mozgás, ütközés, újrahasznosítás, szünet és felszabadítás során maradjanak szinkronban. Ne hozz létre filtereket vagy grafikákat minden képkockában.
- Egy kis ellenség egyetlen, rögzített fegyvertípust használjon, a pálya validált készletéből. A kikötő célzott lézert/plazmát/flakot használ; az erőd cikcakkos plazmalegyezős vadászt és kétcsövű flakot is; a reaktor hajói gyors zöld lézert, lövegei lassú hármas plazmát. A lövedékeket alak/szín és sebesség/sebzés különböztesse meg.
- Minden boss két alapfegyvert használjon, külön delta-idős újratöltéssel. Kikötő: 5 lézeres legyező és 2 nehéz plazma; erőd: forgó 8 sugaras lézerkör és 3 célzott nehéz plazma; reaktor: 3 célzott zöld lézer és széles, 5 nehéz plazmás legyező, beérkezés utáni finom függőleges lebegéssel. A hang a fegyverhez tartozzon, ne külön választható legyen.
- <=50% megmaradt páncélnál minden boss tartsa meg alapfegyvereit, külön időzített hármas flakkal és 4,5 pixel/delta sebességű üldözéssel, a játékos 7 pixel/delta billentyűzetes és 8 pixel/delta mutatós mozgásánál lassabban. A swept körütközés skálázott 90 sebzés/mp, pajzsra először, a lövedék-sérthetetlenségtől függetlenül. Szünetben álljon meg, levezetéskor szűnjön meg, a mozgás a HUD-tól védett határokon belül maradjon.
- <=30% megmaradt páncélnál legyen további, poolozott, teljes energiagyűrű menekülőrés nélkül, 3 másodpercenként, 0,8 másodperces előjelzéssel. A középpont rögzüljön induláskor. Fényes fehér maggal és cián additív fénnyel induljon, majd kifelé poolozott részecskékké porlasztódjon; a porlasztódás csak vizuális. A swept gyűrűtalálat skálázott 35 sebzés hullámonként egyszer, pajzsra először, lövedék-sérthetetlenségtől függetlenül. Közös generált gyűrűtextúrát és a meglévő fehér részecsketextúrát használja; szünetben álljon meg, levezetéskor/kilépéskor törlődjön, a futam saját textúrája szabaduljon fel.
- A JSON-hullámokban legyenek megsemmisíthető légvédelmi ütegek. Az egyszerű ágyúk a tereppel görögnek és élve is kiléphetnek a képből; csak megsemmisítésük ad kreditet, az elhagyott ágyúk nem blokkolják a boss elérését.
- A földi ágyú külön, újrahasznosított platform-, fej-, árnyék-, fénymaszk- és találatiburok-sprite-okból álljon. Csak a középre igazított fej forduljon delta idővel; a készlethez illő csővégektől, a csövek irányában lőjön. A 37 pixeles ütközési sugár és a 35 CR jutalom maradjon meg.
- Később a nagyobb, erősebb ütegek lassíthatják a pályát, modellezve a harc miatti lassítást. Az egyszerű ütegek jelenleg nem lassítják vagy állítják meg a görgetést és a pályaórát; a nehéz ütegek lassítási szabályait megvalósítás előtt egyeztetni kell.
- A menet elején rögzített hajókonfigurációból skálázz, a mentett fejlesztések és fegyverértékek csökkentése nélkül: az ellenfél életereje a relatív tűzerő négyzetgyökével, legfeljebb 2,25-szörösen, sebzése a relatív páncél- és pajzskapacitás négyzetgyökével, legfeljebb 1,5-szörösen nő.
- A kis ellenfelek megjelenéskor további, a boss felé fokozatosan növekvő pályaszorzót kapnak: legfeljebb 2,2-szeres életerőt, 1,4-szeres sebzést és 20%-kal rövidebb újratöltést. A boss csak hajófüggő skálázást kapjon. A fejlesztés és újrajátszás maradjon előnyös; a már aktív ellenfelek ne gyógyuljanak utólag.
- A kis scout/fighter hajók alappáncélja pályánként 6-tal, alapsebzése az első pályához képest pályánként 15 százalékponttal nőjön. A jutalmak maradjanak meg; a lövegek és bossok ne kapják meg ezt az extra pályaszintű sebzésszorzót.
- A földi dekorációk, lövegek és energiakapuk a talajjal közös 1,3 pixel/delta sebességgel görögjenek. A földi objektumok külön levegőréteg alatt legyenek; a köd, felhők és szálló dekorációk parallaxis-sebessége maradjon független.
- A játék HUD-ja imperatív HTML/SVG-réteg legyen a `src/game/GameHud.ts` osztályban, külön `src/game/hud.css` stílussal, a Pixi vászonnal együtt skálázva. A kockánkénti hajókövetéshez ne használj React-állapotot.
- A saját hajó alsó és a boss felső HUD-ja külön szegmentált pajzs- és páncélsávot mutasson. Mindkét hajó körül belső páncél- és külső cián pajzsív legyen, a maradék százalékkal arányos szögterjedelemmel és fényerővel; az üres ív tűnjön el. A saját páncél a festésszínt kövesse, a bossé vörös legyen. A saját hajó körcikkei maradjanak a 90 pixeles alsó HUD fölött.
- A Sentinel páncélja hajófüggő skálázás előtt 2200/3600/5000; ezen felül 25% pajzsot kapjon ugyanazzal a skálázással, regeneráció nélkül. A sebzés először a pajzsot, majd a páncélt fogyassza.
- Az energiakapuk újrahasznosított, JSON-ban időzített, nem elpusztítható, tereppel görgetett elemek legyenek. Az állandó kapu legfeljebb 60% széles, biztos oldalirányú kitérővel. Az időszakos lehet teljes szélességű: 3 mp kikapcsolva, 1 mp halvány előjelzés, 2 mp aktív. Az aktív sugár 90 sebzés/mp, először pajzsra, a lövedéktalálat utáni sérthetetlenséget figyelmen kívül hagyva, a mozgás akadályozása nélkül. Swept ütközéssel mért érintkezési időt és delta időt használj; szünetben álljon meg, levezetéskor tűnjön el.
- Mindkét kaputípus egy közös Howler-hurkot használjon, amíg legalább egy aktív sugár látható, az effekthangerő 55%-án. Az előjelzés, kikapcsolt és képernyőn kívüli kapu néma; szünet/némítás/háttérlap esetén szüneteljen, kikapcsolás/levezetés/megszakítás esetén álljon le, felszabadításkor töltődjön ki. A hat lövéshanghelytől külön működjön.
- 30% alatti páncéléleterőnél finom vörös háttérréteg pulzáljon simán, 0,35 Hz-cel; 10% alatt 0,9 Hz-cel. Az alpha legfeljebb 0,12 legyen; a hajók, lövedékek és HUD mögött maradjon, delta idővel animálódjon, szünetben álljon meg, a robbanásos levezetéskor tűnjön el.
- Elfogadott találatkor rövid, halványuló additív burok jelenjen meg: a saját hajón a festés színében, az ellenségeken meleg narancsszínnel. A textúra legyen közös, az ellenfél burka az ellenséggel együtt kerüljön az objektumkészletbe; szünetben álljon meg, újrahasznosításkor és pusztuláskor álljon alaphelyzetbe.

## Sprite-assetek
- Az eredeti grafikák a `plan/` könyvtárban maradjanak; a játék átlátszó PNG-atlaszokat és PixiJS v8 `Spritesheet` JSON-leírókat használjon a `src/assets/sprites/` könyvtárból.
- A `scripts/prepare_sprites.py` generálja újra a kiválasztott frame-eket a `ship_02.jpg`, a `ship_03.jpg`–`ship_08.jpg`, `ships_sprite_01.jpg`, `tereptargyak_effektek.jpg`, mindkét `terrain-features-sprites` és a `tereptargyak_sprite_01.jpg` képből. Őrizd meg az átlátszatlan fényes részeket, távolítsd el a fehér hátteret és szomszédos töredékeket, a pajzs/gyűrű lyukait explicit kezeld. A fej külön kivágása és a csöveket megőrző középre igazítás után normalizáld az irányt; az átfedő vagy hibásan feliratozott ábrák nem animációs frame-ek.
- A reaktorpálya hullámai validált opcionális `variant` mezővel `dart` felderítőt vagy `winged`/`gunship` vadászt választhatnak. Ez csak az újrahasznosított atlaszgrafikát módosítsa, ne a harci értékeket, méreteket, mozgást vagy jutalmakat.
- A meglévő sprite-script készítse a három padlóatlaszt a `terrain-bg-05.jpg` (ipari), `terrain-bg-04.jpg` (jeges) és `terrain-bg-03.jpg` (lávás) képből. Őrizze meg az arányokat és az átlátszatlan terepet, lágyítsa/sötétítse/deszaturálja, a függőleges illesztést keverje azonos peremsorokra. Ezekből a teljes hátterekből ne távolítson el fehér hátteret.
- A `terrain-clouds-sprites-01.jpg` négy feliratmentes felhőframe-jéből távolítsd el a fehér hátteret, explicit nyisd meg a szálak közötti réseket, lágyítsd/deszaturáld a grafikát. A 2. pálya `terrain.decorations: "clouds"` módot és üres dekorációlistákat használjon: öt széles alsó köd 0,9 pixel/delta és 0,10 alpha a folyónál, hat felső felhő 4,6 pixel/delta és 0,18 alpha. A sprite-ok újrahasznosuljanak, szünetben álljanak meg, a hajók/lövedékek alatt maradjanak. A harci lövegek/kapuk és más pályák dekorációi maradjanak meg.
- A PNG-k Vite URL-importtal és `Assets.load` segítségével töltődjenek be, majd a JSON-t `Spritesheet.parse()` dolgozza fel a játékelemek létrehozása előtt. Az assetbetöltési hibák jelenjenek meg; ne helyettesítsd őket csendben procedurális grafikával.
- Az atlaszforrások maradjanak a megosztott Assets-cache-ben, a menet saját frame-textúráit viszont szabadítsd fel, más menet által használt források megsemmisítése nélkül. Kezeld az aszinkron betöltés közbeni megszakítást is.
- Az objektumkészletek atlaszframe-eket használjanak újra. Az új grafikát a meglévő virtuális méretekhez igazítsd, az életerők, jutalmak, skálázás és ütközési sugarak megtartásával; mozgás/fegyver csak kifejezetten jóváhagyott készletprofilban változzon. A festéshez és a terep neonjához illeszkedő szín-/fénymaszk tartozzon.

## Hajó és gazdaság
- A hajó egy fő `Container` legyen, külön hajótesttel, hajtóműlángokkal, pajzseffekttel és rögzítési pontokkal az orrfegyver, a szárnyfegyverek és az oldalsó segédmodulok számára.
- A hangárban ugyanaz a Ship-modell jelenjen meg imperatív Pixi-előnézetben. Színváltáskor a színmaszk helyben frissüljön, az előnézet újralétrehozása nélkül; a React az életciklust, ne a renderelést kezelje.
- A hangár hajtóművét és finom függőleges/oldalirányú lebegését Pixi ticker delta idővel animáld. A hajó és lángjai maradjanak az előnézeten belül, a ticker az előnézettel együtt szabaduljon fel.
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
- A tereptárgyak a teljes játéktérben jelenjenek meg véletlen típusokkal, méretekkel és cellán belüli, korlátozott eltolással, ne két szélső oszlopban. Újrahasznosításkor új elrendezést kapjanak új sprite-ok létrehozása nélkül; az illeszkedő fény- és eltolt árnyékrétegek maradjanak szinkronban és visszafogottak.
- Chunkonként hat véletlen dekoráció és hat strukturált padlóelem váltakozzon. Legyenek visszafogott dokksávok, figyelmeztető csíkok, aknák/hidak, szellőzők és iránymutató nyilak; a tárgyakat 15/18 pixeles eltolású, 0,5 alpha értékű fekete árnyék és halvány neon padlókeret horgonyozza le. A gyorsabb ködfoszlányok 0,25 alpha értékkel, újrahasznosítva, a hajók alatt maradjanak.
- A JSON pályánként adja meg a renderelő hex `backgroundColor` alapszínét, a validált `terrain.floor` hátteret és `terrain.decorations` módot. A `props` nem üres dekorációlistát és hat elemű padlómintát, a `clouds` két üres listát igényel. Az 1/2/3. pálya ipari/jeges/lávás atlaszt használjon; 1,3 pixel/delta sebességgel, a frame magasságánál forduljon körbe. Maradjanak a külön parallaxisrétegek; a festett terep ne legyen interaktív. Elhelyezéskor/újrahasznosításkor is csak az adott pálya elemeiből válassz, ne a globális készletből.
- A láncreakciós generátorok, radarhatások, ütköző épületek és lassító mezők egyelőre tervek; játékszabályaikat megvalósítás előtt egyeztetni kell.
- Haladj át különböző biómokon, és az eltérő alaptextúrák találkozását átmeneti elemekkel, például falakkal, felhőkkel vagy energiapajzsokkal takard el.
- Használj felülnézetet enyhe perspektívával, amely láthatóvá teszi az épületek és sziklák oldalát.
- A hátterek legyenek sötétebbek, kevésbé telítettek és lágyabbak a hajóknál és lövedékeknél, hogy az ellenségek és lövedékek jól láthatók maradjanak.
- A háttér neon elemeit külön fény-maszk rétegen jelenítsd meg, `blendMode = 'add'` használatával.
- Az egyes fények `alpha` értékét finoman, delta idő alapján, eltolt fázisokkal pulzáltasd. Kerüld a gyors vagy erős villogást; az ellenséges lövedékek maradjanak feltűnőbbek a háttérfényeknél.
