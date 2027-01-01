# Projektszabályok — Zyrion

[English version](./copilot-instructions.md)

## Munkafolyamat és kontextusfegyelem
- **Egyetlen igazságforrás:** Munka megkezdése előtt mindig ellenőrizd a `STATE.md` fájlt az aktuális feladat kontextusához.
- **Szerepkörök szétválasztása:** Normál kódolási munkamenet során NE frissítsd a `docs/*.md`, `README.md` vagy `docs/senior-readiness-roadmap.hu.md` fájlokat, kivéve, ha kifejezetten erre kérnek vagy a `/close` parancs fut.
- **Zaj kizárása:** Soha ne keress, olvass vagy indexelj a `.venv/`, `node_modules/`, `dist/`, `docs/archive/` vagy `plan/` mappákban (kivéve a `plan/images/gameplay_02.jpg` fájlt a boss HUD referenciájához).
- **Minimális kimenet:** Írj tiszta kódot placeholder kommentek, felesleges szöveges sallangok és külön kérés nélküli új `.md` fájlok nélkül.
- **Ellenőrzés:** A módosított fájlokhoz futtass célzott teszteket (`npx tsc --noEmit` vagy a releváns Vitest/Python teszteket). A teljes `pnpm verify` futtatását tartsd fenn a `/close` lezáráshoz vagy a kiadás előtti ellenőrzéshez.

## Technológiai stack és architektúra
- **Stack:** Vite, React 19, TypeScript (szigorú típusellenőrzés + nem használt változók/paraméterek tiltása), PixiJS v8 (kizárólag imperatív API, NE használd a `@pixi/react` csomagot), Zustand, Howler.js.
- **Szétválasztás:** A játékciklust (game loop) és a PixiJS logikát tartsd szigorúan a `src/game/` mappán belül, tiszta TypeScript osztályokban. Soha ne használj React state-et képkockánkénti (frame-by-frame) frissítésekhez.
- **Időzítés és memória:** Minden mozgáshoz és újratöltési időhöz (cooldown) használj delta időt (`ticker.deltaTime`). Alkalmazz Object Pooling mintát a lövedékekhez, robbanásokhoz, roncsokhoz és részecskékhez a garbage collection akadozások elkerülésére.
- **Típusok:** Definiálj szigorú TypeScript interfészeket a `src/types/` mappában minden fegyverhez, ellenséghez és játékállapothoz.
- **Jelenetrétegek (Scene Layers):** Különítsd el külön PixiJS konténerekbe a parallax háttérrétegeket, talajobjektumokat, árnyékokat, hajókat, lövedékeket, fénymaszkokat (`blendMode = 'add'`) és a UI-t.
- **Ütközésvizsgálat:** Használj egyszerű köröket vagy tengelyhez igazított befoglaló téglalapokat (AABB); quadtree-t csak akkor vezess be, ha a profilozás indokolja.
- **Nézőtér (Viewport):** Fix `720x1280`-as álló virtuális felbontás, középre igazítva és képarány-tartóan skálázva (letterboxing).
- **HUD:** A játékbeli HUD-ot imperatív HTML/SVG megoldással rendereld a `src/game/GameHud.ts` és `src/game/hud.css` fájlokban, a Pixi vászonnal együtt skálázva.
- **Nyelvi támogatás (Lokalizáció):** Támogasd a magyar (HU), angol (EN) és német (DE) nyelvet a teljes UI-ban, HUD-ban és a hibaüzenetekben, típusos szótárakon keresztül (`src/locales/hu.ts`, `en.ts`, `de.ts`). Mentsd el a nyelvválasztást, és tedd lehetővé az élő nyelvváltást a futam újraindítása nélkül.
- **Licencek:** Futásidőben tömörített hangfájlokat használj, az eredetieket tartsd meg a `plan/music/` mappában. Csomagold be a `src/assets/licenses.{hu,en,de}.txt` fájlokat a buildbe, és élőben jelenítsd meg az aktív nyelvhez tartozó teljes készítői/forrás listát.

## Kampány, előrehaladás és gazdaság
- **Pályák és kampány:** A pályákat és hullámokat JSON-ban (`public/levels.json`) definiáld, amelyet validálva kell betölteni a mentés (progress store) importálása előtt. Soha ne számozd át a meglévő pálya ID-kat; FTP telepítéskor őrizd meg a szerveren szerkesztett kampányt, hacsak nem kifejezetten annak frissítése a cél.
- **ID-k és jutalomigénylések:** Tárolj pályánként és típusonként egyedi hullám (wave) és kapu (gate) ID-kat; törölt ID-kat soha ne használj fel újra. A régi (legacy) kampányokhoz játék előtt kötelező egy explicit szerkesztői mentés. Tartsd szinkronban a TypeScript és a PHP validációt.
- **Előrehaladás:** Négy validált pálya, sorrendben 60/90/120/150 másodperces boss-megközelítési szakasszal + boss harccal + outro animációval. A boss legyőzése nyitja meg a következő pályát. Az újrajátszáshoz (replay) a teljes pályát és a bosst is újra le kell győzni. A hajófejlesztések megmaradnak a pályák és újrajátszások között.
- **Jutalmak:** Az első győzelem előtt minden betervezett ellenség vagy kapu egyszer teljes kreditet (100% CR) ad, minden további próbálkozáskor pedig 50%-ot (lefelé kerekítve); a már teljesített pályák újrajátszása 0 CR-t ad. A megsemmisítés mindig az eredeti CR értéknek megfelelő XP-t ad (újrajátszáskor is), az XP nem költhető el. Győzelemkor vagy vereségkor mentsd a jutalmakat, megszakításkor (abort) dobd el őket (előzetes figyelmeztetéssel).
- **Hangár és fegyverek:** Imperatív Pixi hajó-előnézet a React hangárban (színváltáskor helyben frissítsd a festési maszkot; az előnézettel együtt szabadítsd fel a tickert is). Tárolj 1 elsődleges (primary) és 1 opcionális másodlagos (secondary) helyet, a megvásárolt készletet és a független `weaponTiers` szinteket (MK.1–MK.6; fejlesztési költségek: 150/300/450/600/750 CR; mindig csak a kiválasztott slot fegyvere fejlődik).
  - *Árak:* Plazma (alapból megvan/ingyenes), Kinetikus (300 CR), Impulzuslézer (450 CR), Energiahullám (500 CR), Bomba (750 CR).
  - *Statisztikák:* Elsődleges alapsebzés `6/8/10 + 2/szint`, sebességek `17/20/24 px/delta`. A másodlagos fejlesztések szintenként `+25%` alapsebzést adnak (a hatótáv és a cooldown változatlan).
  - *Irányítás és speciális fegyverek:* CTRL / egér- vagy érintéses húzás tüzel az elsődleges fegyverrel és az energiahullámmal (oldalanként `320px` hatótáv, ellenségenként egyszer `30` alapsebzés, `3s` cooldown). SPACE / érintőgomb lenyomásonként egyszer indít bombát (`180px`-szel előre dobja, a talajjal együtt görög, `0.6s` késleltetés, `80` alapsebzés, `220px` sugár, `8s` cooldown).

## Harc és ellenségekre vonatkozó szabályok
- **Skálázás:** A futam indításakor készíts pillanatfelvételt (snapshot) a felszerelésről. Az ellenségek HP-ja `min(2.25, sqrt(relatív_tűzerő))`, sebzésük `min(1.5, sqrt(relatív_burkolat_plusz_pajzs))` arányban skálázódik. A repülő kis ellenségek (`scout`, `fighter`, `heavy`, `bomber`) a boss felé haladva spawn-időben skálázódnak akár `2.2x` HP-ig, `1.4x` sebzésig és `-20%` cooldownig (visszamenőleges gyógyítás nélkül). A `scout` és `fighter` hajók az 1. pálya felett pályánként `+6` alappáncélt és `+15%` alapsebzést kapnak.
- **Repülő profilok (1. pálya alapértékek, közös táblázatból, soha ne égesd be a `Game.ts`-be):**
  - `scout`: 56×62px, 12 páncél, 3.5px/delta, 10 CR
  - `fighter`: 72×78px, 24 páncél, 2.5px/delta, 15 CR
  - `heavy`: 92×98px, 48 páncél, 1.9px/delta, 25 CR
  - `bomber`: 96×78px, 36 páncél, 1.8px/delta, 30 CR (poolozott, célkövető bombát dob: `0.8s` figyelmeztetés 55px-es jelölővel, `2.5–3s` cooldown, 54px-es mozgás előtti kioldás, `30` egyszeri sebzés `75px`-en belül, a talajrobbanás atlaszt használja újra).
  - A `variant` mező jelenleg csak validált legacy metaadat; soha ne módosítsa a harci értékeket és ne jelenjen meg a szerkesztőben, amíg nincs hozzá grafikai és futásidejű támogatás.
- **Lövedékek és találati visszajelzés:** Fényes mag + szinkronizált, poolozott additív ragyogás (nincs képkockánkénti filter- vagy graphics-allokáció). Hajó alakú additív találati villanás az ellenség saját textúrájával (cián = pajzs, meleg sárga/narancsvörös = páncél). Alacsony burkolatnál képernyő-pulzálás 30% alatt (`0.35 Hz`) és 10% alatt (`0.9 Hz`), maximum `0.12` átlátszósággal.
- **Földi lövegtornyok (Turrets):** `1.3px/delta` sebességgel görögnek (ha kimennek a képernyőről, nem blokkolják a bosst). Külön poolozott talapzat, forgó fej, árnyék, fénymaszk és találati glória; `37px` ütközési sugár, `35 CR`. A `turretBolt` lövedéket lövik `7.6px/delta` sebességgel (fehér mag + piros burok + poolozott piros ragyogás).
- **Energiakapuk (Energy Gates):** `1.3px/delta` sebességgel görögnek. Az állandó kapuk max. `60%` szélességűek; az időszakos kapuk teljes szélességűek lehetnek (`3s` kikapcsolva, `1s` halvány figyelmeztetés, `2s` aktív). Az aktív sugarak `90 sebzés/mp`-et okoznak (először a pajzsot sebzik, figyelmen kívül hagyják a lövedék-találat utáni sebezhetetlenséget), közös Howler loop hanggal 55%-os effekt hangerőn. Csak az oszlopok (poles) pusztíthatók el (`150` páncél, csak loadout HP-skálázással); bármelyik oszlop megsemmisítése végleg kikapcsolja a sugarat és a hangot, és egyszer `35 CR`-t ad. A roncsok a talajrétegben maradnak (`destroyed_gate_01.jpg`, `destroyed_cannon_01.jpg`).
- **Bossok:** A páncél értéke a kampány JSON-ból jön; a pajzs = `ceil(a skálázott páncél 25%-a)` (nincs regeneráció). Szegmentált piros életerő-csík + cián pajzscsík (`plan/images/gameplay_02.jpg`).
  - *Alapfegyverek:* Harbor (5 lézerből álló legyező + 2 nehéz plazma), Fortress (forgó 8 sugaras lézergyűrű + 3 célzott nehéz plazma), Reactor (3 célzott zöld lézer + széles, 5 lövéses nehéz plazmalegyező + lebegés).
  - *<=50% páncél:* Megtartja az alapfegyvereket + hármas sárga flak (`3.8px/delta`) + üldözi a játékost `3px/delta` sebességgel (érintkezéskor `90 sebzés/mp`, először a pajzsot sebzi).
  - *<=30% páncél:* Poolozott, küllős energiarobbanások `3s`-enként, `0.8s` figyelmeztetés után (`35` sebzés/hullám, először a pajzsot sebzi). Harbor: 6 fix 20°-os rés; Fortress: 6 db 20°-os rés `30°/mp` forgással; Reactor: két robbanás `0.6s` eltéréssel (először 4×30°-os rés, majd 8×15°-os rés, forgás nélkül).

## Sprite assetek és környezet
- **Memória és atlaszok:** Csak az aktív pálya talaját, flottáját, dekorációit és a közös harci asseteket töltsd be. A maximális atlaszméret `2048px` (célméret `1024px` vagy `1536px`). `meta.scale = "1"`. Forrás befoglaló méretek: bomber `216×176`, lövegtorony fej `192×192`, boss `512×512`.
- **Szkript:** A sprite-okat a `scripts/prepare_sprites.py` segítségével generáld újra (`python -m pip install -r scripts/requirements.txt`). Az eredeti képeket tartsd a `plan/images/` mappában, a futásidejű PNG-ket és Pixi v8 JSON-okat a `src/assets/sprites/` alatt.
