# Pálya- és nehézségi szorzók felmérése

**Állapot:** 2026-12-15-i kiinduló felmérés, a kampányértékek 2026-12-17-én frissítve; nem új játékszabály vagy
megvalósítási döntés. A számok elméleti példák, nem játékpróbák. A cél egy
később könnyen paraméterezhető kulcstábla előkészítése úgy, hogy a megszerzett
fejlesztések előnye is megmaradjon.

Források: [harci konfiguráció](../src/game/config/config.ts),
[skálázási szabályok](../src/game/rules.ts),
[ellenfél létrehozása](../src/game/enemies/EnemySpawner.ts),
[aktuális kampány](../public/levels.json).

## 1. Jelenlegi nehézségi kulcsok

Ezek a kulcsok **már működnek**, és a pálya alapértékein, valamint a meglévő
felszerelés- és pályán belüli szorzókon felül érvényesülnek.

| Nehézség | Ellenfél és boss páncélja | Ellenfélsebzés | Kredit és XP |
|---|---:|---:|---:|
| Easy | 1,00× | 1,00× | 1,00× |
| Normal | 2,00× | 1,85× | 1,15× |
| Hard | 3,20× | 3,00× | 1,30× |
| Nightmare | 4,40× | 4,10× | 1,50× |

A boss pajzsa a felfelé kerekített páncél 25%-a, szintén felfelé kerekítve.
A kapuoszlopok páncéljára és a kapusugár sebzésére **nem** kerülnek rá a
nehézségi harci szorzók. A lövegek viszont megkapják őket. A jutalom, a
kitérés és a kivédés külön szabály.

## 2. Pályánkénti kiinduló értékek

Az alábbi páncélértékek még **nem** tartalmaznak felszerelés-, nehézségi vagy
pályán belüli szorzót. A bossértékek a jelenlegi kampányból származnak.

| Pálya | Scout | Fighter | Heavy | Bomber | Löveg | Boss páncél | Boss pajzs |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | 12 | 24 | 48 | 36 | 180 | 2200 | 550 |
| 2 | 18 | 30 | 54 | 42 | 210 | 3600 | 900 |
| 3 | 24 | 36 | 60 | 48 | 240 | 4700 | 1175 |
| 4 | 30 | 42 | 66 | 54 | 270 | 6000 | 1500 |

Az airborne egységek alap páncélja pályánként 6-tal, a lövegé 30-cal nő.
Emellett a scout és fighter alapsebzése pályánként 15 százalékponttal nő:
1,00× / 1,15× / 1,30× / 1,45×. Ez a külön bónusz nem vonatkozik a heavy,
bomber, löveg vagy boss egységre.

## 3. További jelenlegi tényezők

| Kulcs | Páncél | Sebzés | Megjegyzés |
|---|---|---|---|
| Felszerelés | A fő- és másodlagos fegyver elméleti össztűzerejéből számolt négyzetgyök, legfeljebb 2,25× | A maximális játékospáncél és pajzs összegéből számolt négyzetgyök, legfeljebb 1,50× | A felszerelést a futam elején rögzíti a játék. |
| Pályán belüli előrehaladás | Airborne egységnél 1,00× → 2,20× | Airborne egységnél 1,00× → 1,40× | Az érték a megjelenés időpontjától függ; a löveg és a boss kimarad. |
| Airborne támadási időköz | – | – | A pálya végére az időköz 0,80×; ez 25%-kal gyakoribb tüzelést jelent. |
| Főfegyver-ellenállás | – | A játékos plazmájára: 2. pálya 30%, 3–4. pálya 15%; lövedékes fegyverre: 3–4. pálya 30% | A lézer és a másodlagos fegyverek nem kapnak ilyen csökkentést. |

A páncél például: `alappáncél × felszerelés × előrehaladás × nehézség`,
majd felfelé kerekítés. A sebzésnél az adott fegyver alapsebzésére külön
alkalmazódik a védelem-, előrehaladás-, scout/fighter pálya- és nehézségi
szorzó; a lövedék sebzése végül egészre kerekül. A tényleges sebzést a
találatok, a kivédés és más harci szabályok is befolyásolják.

## 4. Összehasonlító mintatáblák

**Rögzített példa:** Easy után megtartott, kalibrált MK.6 lézer és MK.4
energiahullám, MK.5 páncél és generátor. Elméleti tűzerő: 642,9 + 21,9
sebzés/mp; védelem: 264 páncél + 192 pajzs. Az ellenfelek felszereléses
páncélszorzója eléri a 2,25×, sebzésszorzója az 1,50× korlátot.
Ugyanez a felszerelés szerepel **minden** oszlopban: nem feltételezünk új
fejlesztést a nehézségváltáskor.

### Scout páncélja: pálya eleje → elméleti vége

A végérték a boss előtti szakasz végén megjelenő scout példája; a tényleges
hullámok nem feltétlenül ott jelennek meg.

| Pálya | Easy | Normal | Hard | Nightmare |
|---|---:|---:|---:|---:|
| 1 | 27 → 60 | 54 → 119 | 87 → 191 | 119 → 262 |
| 2 | 41 → 90 | 81 → 179 | 130 → 286 | 179 → 393 |
| 3 | 54 → 119 | 108 → 238 | 173 → 381 | 238 → 523 |
| 4 | 68 → 149 | 135 → 297 | 216 → 476 | 297 → 654 |

### Scout egy lövedékének sebzése a pálya elején

A 3. pálya scoutja zöld lézert használ, ezért az alapsebzése 14; a többi
itt szereplő scoutlézeré 12. A tényleges megjelenéskori érték a pályán
belüli erősödés miatt nagyobb lehet.

| Pálya | Easy | Normal | Hard | Nightmare |
|---|---:|---:|---:|---:|
| 1 | 18 | 33 | 54 | 74 |
| 2 | 21 | 38 | 62 | 85 |
| 3 | 27 | 51 | 82 | 112 |
| 4 | 26 | 48 | 78 | 107 |

### Boss összes védelme: páncél + pajzs

| Pálya | Easy | Normal | Hard | Nightmare |
|---|---:|---:|---:|---:|
| 1 | 6188 | 12375 | 19800 | 27225 |
| 2 | 10125 | 20250 | 32400 | 44550 |
| 3 | 13219 | 26438 | 42300 | 58163 |
| 4 | 16875 | 33750 | 54000 | 74250 |

A példában a Normal 1. boss 12375 védelme csak a lézerrel,
mindhárom cső folyamatos találatát feltételezve kb. **19,3 mp**;
a Normal 2. bossé kb. **31,5 mp**. Ez nem tényleges harcidő: a másodlagos
sebzést, mozgást, találati arányt, támadásmintákat és bossbelépést nem modellezi.

## 5. Mit érdemes felmérni a kulcstábla tervezése előtt?

| Kérdés | Összehasonlítandó mérőszám | Nyitott döntés |
|---|---|---|
| Pályaszint vagy nehézség domináljon? | Azonos felszereléssel a scout, fighter, heavy és bomber találatszáma pályánként és nehézségenként. | Egyetlen globális kulcs vagy szerepenként külön kulcsok? |
| A fejlesztés érezhető marad-e? | Ugyanazon pálya és nehézség legyőzési ideje fejlesztés előtt és után; korábbi pálya újrajátszása. | Mekkora előnyt tartunk kívánatosnak? |
| Elég ideig tart-e a boss? | Tényleges harcidő, pajzs és páncél, találati arány, másodlagos használata. | Azonos vagy külön bosskulcs kell? |
| Túlélhető-e a sebzés? | Védelmi szint, találatok száma, érintkezés időtartama, elhalálozás oka. | Lövedék-, bombázó-, bossérintés- és hullámsebzés külön hangolható legyen-e? |
| Megfizethető-e a továbblépés? | Megszerzett és elköltött kredit, ténylegesen feloldott fegyverszint, ismétlések száma. | Milyen felszerelést várunk el az egyes nehézségek elején? |

**Javasolt mérési sor:** azonos pálya, először Easy végi felszereléssel
Easy és Normal nehézségen; utána azonos Normal pályán a következő elérhető
fegyverfejlesztés előtt és után. Ismételjük meg a 2. pályán, majd külön a
Hard és Nightmare átmeneténél. Rögzítendő: pálya, nehézség, teljes felszerelés,
próbák száma, elért szakasz, boss-harc ideje, vereség oka és jutalom.
Az automatizált, elméleti számításokat és a kézi játékpróbákat külön kell
jelölni; egyetlen futam nem bizonyít megfelelő egyensúlyt.

A következő lépés a mérések és a fenti döntések alapján egy jóváhagyandó
paraméterezési javaslat. A jelen dokumentum nem ír át kampányadatot,
szorzót, mentést vagy játékmechanikát.
