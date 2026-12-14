# Futameredmények és játékosfiókok terve

[English](./run-results-plan.en.md) · [Kampányterv](./scalable-replay-plan.hu.md)

**Állapot:** a haladás és a lezárt vendégfutamok előzménye a böngésző
`localStorage` tárába mentődik. Pályánként és nehézségenként az első győzelem
helyben hivatalos. Nincs játékosfiók vagy szerveres eredménytár; a meglévő
PHP-végpont a pályaszerkesztőé, nem játékosazonosító szolgáltatás.

## Jóváhagyott irány — 2026-12-14

- A fiók opcionális; vendégként is lehet játszani. A kezdeti fiókos
  bejelentkezés felhasználónévvel és jelszóval történik; jelszó-visszaállítás
  e-maillel szükséges.
- A lezárt éles futamok mentése automatikus, hálózati hiba esetén újraküldéssel.
  Az előzmény győzelmet és vereséget tartalmaz, megszakítást és demót nem.
- Fiókos offline futam engedélyezett. Ütközéskor a szerver által először
  elfogadott győzelem hivatalos; ez nem bizonyítja az offline futamok
  tényleges időrendjét. Az offline jutalom függő, fiókos vásárlás csak
  szinkronizálás után lehetséges.
- A szerver a beérkezési sorrendben, saját jutalomigényei és pályateljesítése
  alapján számolja újra az offline futam jutalmát; a becsült és jóváírt
  összegek eltérését meg kell mutatni. A jelenlegi szabály marad: korábban
  igényelt célpontra 35% kredit és XP jár lefelé kerekítve, teljesített
  pályán pedig egyik sem.
- A kampány- és jutalomszabály-verziókat megőrizzük; ismeretlen verziójú
  offline futam függőben marad, amíg biztonságosan nem számolható el.
- A meglévő helyi haladás első fiókhoz kapcsolását előnézet és jóváhagyás
  előzi meg; meglévő fiók haladásával nincs automatikus összevonás.
  A konfliktusok pontos feloldása még döntésre vár.
- A vendég lezárt futamai automatikusan, csak helyben maradnak meg a
  böngésző adatainak törléséig. A korábban már teljesített pálya ismeretlen
  eredménye ismeretlen marad; későbbi ismétlése nem lesz hivatalos eredmény.
- Egy e-mail-cím egy fiókhoz tartozhat. A fiók a cím megerősítése előtt is
  használható; az e-mail megerősítésének és helyreállításának részletei még nyitottak.
- A felhasználónév 3–32 angol betűből, számból, `_` vagy `-` karakterből állhat;
  az e-mail és a felhasználónév egyedisége kis- és nagybetűtől független. A
  jelszó legalább 12 karakter és legfeljebb 72 UTF-8 bájt.
- Öt sikertelen belépés után a fióknév, 30 után az IP-cím 15 percre korlátozott.
- A munkamenet legfeljebb 30 napig, azon belül 7 napos tétlenségig érvényes.

E döntések nem írják elő a vendég- és fiókadatok automatikus összevonását,
és nem hagynak jóvá bónuszt vagy ranglistát. Az e-mailes helyreállítás
technikai és adatkezelési részleteit még meg kell tervezni.

**Helyi alap:** a kampányhash, az eredmény és a jutalmak a haladással együtt,
egy írásban mentődnek. Az előzmény a hangárban lapozható. A tárolást a böngésző
kvótája korlátozza; írási hiba esetén figyelmeztetés és újrapróbálás jelenik meg,
a még nem mentett adatok csak a fül memóriájában élnek. Sérült előzmény blokkolja
az írást. Az éles játék egyszerre egy fülön futhat; Web Locks és biztonságos
kontextus szükséges. A fiókos szinkronizálás még nincs kész.

## Kért szabály: egy hivatalos teljesítés

- Egy játékos **adott nehézségű, adott pályán elért első győzelme** adja a
  hivatalos eredményt: `játékos + nehézség + pálya`. Vereség nem teljesítés.
- A győzelmi futam legyőzött és összes célpontjának száma, százaléka és
  pontszáma ehhez az első eredményhez tartozik. A későbbi ismétlések nem
  módosíthatják vagy helyettesíthetik, akkor sem, ha 100%-osak vagy több
  pontot érnek el. Másik nehézségen külön hivatalos eredmény szerezhető.
- Példa: az első Normal/1 győzelem 78%, az ismétlés 100%. A hivatalos
  Normal/1 eredmény továbbra is 78%; a Hard/1 ettől független.
- Egy eredmény dátumának és időpontjának, illetve a futam időtartamának
  tárolása is felmerült; ezek végleges köre jóváhagyandó. A 100%-os
  pluszjutalom továbbra sincs meghatározva.

## Futamelőzmény és hivatalos eredmény

A minden menet eredményére vonatkozó igényt és az egyszeri teljesítést két
külön fogalommal lehet összeegyeztetni:

1. **Futamelőzmény:** minden lezárt éles futam külön bejegyzése,
   beleértve a vereséget és a teljesített pálya ismétlését. Az ismétlés
   gyakorló eredményként látszhat itt, de nem a hivatalos pályateljesítésként.
2. **Hivatalos teljesítés:** pálya–nehézség páronként legfeljebb egy, az első
   győztes futamra mutató, későbbi futammal nem felülírható bejegyzés.

Megszakított és összeomlás miatt befejezetlen futam, illetve demó nem kerül
az előzménybe. A megszakítás továbbra sem ír jóvá jutalmat.

A helyi előzmény legújabb futama látszik elöl, egyszerre 20-as lépésekben;
szűrés nincs. A fiókos adatok megőrzési idejét és törlését el kell dönteni.
Az előzmény nem ranglista és nem jogosít felülírásra. Ha a későbbi
100%-os bónusz a hivatalos eredményhez kötődik, az ismétlés 100%-a önmagában
nem adhat ilyen bónuszt; a bónusz tényleges szabályához külön döntés kell.

## Mentési stratégia

| Lehetőség | Előny | Következmény |
| --- | --- | --- |
| **Automatikus mentés** — ajánlás | Minden lezárt, azonosított futamról kezdeményezhető mentés; kisebb az elfelejtés kockázata. | Az eredményképernyő mutassa a `függőben / mentve / sikertelen` állapotot és a hiba okát; hálózati hiba esetén újraküldés kell. |
| **Játékos által indított mentés** | A játékos dönt a szerverre küldésről. | A kihagyott futamok nem lesznek teljes szerveres előzmény részei. A mentés halasztása nem jogosíthat arra, hogy egy későbbi, jobb ismétlést első győzelemként válasszon. |

Az automatikus mentés és a vendégjáték jóváhagyott. A helyi eredmények fiókhoz
kapcsolása előnézettel és jóváhagyással történhet; az adatkezelés részletei még nyitottak.

## Javasolt PHP/MySQL felépítés

A tárhely PHP-t támogat; a MySQL elérhetőségét, verzióját, tranzakció- és PHP
adatbázis-driver-támogatását, valamint a futtatási és mentési jogosultságokat
implementálás előtt ellenőrizni kell. Az alábbi fogalmi modell nem kész
adatbázisséma:

A tárhelyen a felhasználó jelzése szerint PHP 8.5, MariaDB 10.6.17 és InnoDB
érhető el; az éles `pdo_mysql` és a szükséges jogosultságok még ellenőrizendők.
A fejlesztői gépen elkülönített PHP 8.5 és MariaDB 10.6.17 tesztkörnyezet készült;
a PDO-kapcsolat és InnoDB-tranzakció visszagörgetése sikeres.
Az adatbázis-kapcsolat alapja és lépései az [API útmutatóban](../api/SETUP.hu.md)
szerepelnek. A fiók létrehozása, hitelesítése és a munkamenet alapja helyben
adatbázissal tesztelhető;
nyilvános fiókvégpont, éles telepítés és eredmény-API még nincs.

| Adat | Feladat és lényeges mezők |
| --- | --- |
| Játékosfiók | Belső azonosító és a választott biztonságos belépési módhoz szükséges minimális adatok. |
| Futam | Egyedi futam-ID, játékos, nehézség, pálya-ID, állapot, pontszám, legyőzött és összes célpont, tényleges jutalmak; jóváhagyás után időadatok. |
| Hivatalos teljesítés | Játékos–nehézség–pálya szerinti egyedi rekord, hivatkozással az első elfogadott győztes futamra. |

- A százalékot a mentett egész `legyőzött / összes` értékből számoljuk,
  lefelé kerekítve; 100% csak az összes célpont legyőzésekor jelenjen meg.
  A hitelesített kampány futam eleji `contentHash` értéke azonosítsa az
  alkalmazott tartalmat. Ez nem igazolja a játékos eredményét, és önmagában
  nem őrzi meg a korábbi kampányt. A szerkesztő és a kampánytelepítő
  konfigurálható archiválása helyben tesztelhető; az első verzió rögzítése és
  a jutalomszabályok verziózása még hiányzik.
- A `contentHash` **ne** legyen a hivatalos eredmény egyediségének része:
  szerveres kampányszerkesztés vagy FTP-deploy nem teremthet új hivatalos
  teljesítést ugyanarra a játékos–nehézség–pálya hármasra. A szerkeszthető
  `public/levels.json` továbbra is a kampány forrása; az eredménymentés nem
  írhatja át.
- A szerver azonosított játékosból állapítsa meg a tulajdonost, ne a kérés
  játékos-ID-jét fogadja el jogosultságként. Az új futamot, az első győzelem
  egyedi bejegyzését és az érintett szerveres előrehaladás/jutalom módosítását
  közös tranzakcióban kezelje. Adatbázis-unikalitás védjen két párhuzamos
  első győzelem ellen; az ütköző futam nem írja felül a meglévő hivatalos
  eredményt.
- Az ismételt hálózati kérés ugyanazzal a futam-ID-val legyen idempotens:
  ugyanaz a futam és jutalom ne kerüljön kétszer mentésre. Azonos ID-hoz
  eltérő tartalmat a szerver utasítson el. A kliens megőrizheti az elküldésre
  váró adatot, de a függő státuszt ne jelenítse meg sikeres szerveres mentésként.
- PHP-oldali, verziózott API és adatbázis-migráció szükséges. A fejlesztői
  gépen ellenőrző tesztadatbázis, a tárhelyen külön konfiguráció, minimális
  jogosultság, biztonsági mentés és helyreállítási próba szükséges. Titkok
  nem kerülhetnek a kliensbe, a verziókezelésbe vagy nyilvános webkönyvtárba.

### Fiókok és bizalom

Használjunk HTTPS-t, biztonságos munkamenet-kezelést, szerveroldali
jogosultság-ellenőrzést és bemenetvalidálást. Ha jelszavas belépés mellett
döntünk, korszerű, egyedileg sózott jelszóhash, belépési korlátozás és
biztonságos fiók-helyreállítás szükséges; sütis munkamenetnél CSRF-védelem és
megfelelő `Secure`, `HttpOnly`, `SameSite` beállítások is. A játékosadatok
hozzáférését, exportját/törlését és megőrzési szabályait indulás előtt
tisztázni kell.

A játék továbbra is kliensoldalon fut: a kliens által beküldött pontszám,
találatok vagy futamidő nem bizonyítják önmagukban a játék tisztaságát. Az
adatbázis-tranzakció és az egyediség az ismételt jóváírást és felülírást
kezeli, **nem teljes csalásvédelem**. Nyilvános, megbízható ranglistához
külön hitelesítési/ellenőrzési megoldás szükséges.

## Offline és több eszköz: lényeges korlát

- Az eredeti kliensoldali előrehaladás, felszerelés és futamjutalom megőrzése
  kötelező migrációs szempont, de a helyi és szerveres egyenleg egyszerű
  összeadása dupla jutalmat okozhat. Az igazságforrást, szinkronizálást,
  fiókhoz kapcsolást és konfliktuskezelést implementálás előtt kell eldönteni.
- Egy offline eszköz nem tudhatja, hogy egy másik eszköz már győzött-e. A
  kliens órájával több eszközön nem bizonyítható az abszolút első győzelem.
  A helyi eredmény a szerver elfogadásáig függő; ütközésnél a szerver által
  először elfogadott győzelem hivatalos. Az elfogadás UTC időpontjának
  tárolása javaslat, nem jóváhagyott időadat.
- Az automatikus újraküldés csak a megőrzött futam-ID-val biztonságos.
  Elutasításkor vagy   ütközéskor a játékos lássa, melyik eredmény hivatalos,
  mi történt a függővel, és mi az esetleges jutalom-/haladási konfliktus.
  Megerősítés nélkül ne vesszen el helyi mentés vagy feloldás. A fiókos
  offline jutalom függő, vásárolni csak szinkronizálás után lehet; a jutalom-
  és haladási ütközések pontos kezelése még nyitott.

## Bevezetési sorrend és ellenőrzés

1. A fennmaradó döntések: e-mailes fiók-helyreállítás részletei, helyi és
   szerveres haladás ütközése, időadatok és fiókos adatmegőrzés.
   A régi mentések Easy besorolása megvalósult a helyi nehézségi mentésmodellben.
2. A nehézségi és eredménymodell közös megtervezése a
   [kampányterv 3–4. lépésével](./scalable-replay-plan.hu.md), a régi
   kreditek, XP, felszerelés, feloldások és igények megőrzésével. Régi mentés
   ismeretlen korábbi százalékát/pontszámát nem szabad kitalálni.
3. PHP/MySQL rendelkezésre állás ellenőrzése, migrációk, fiókok és biztonságos
   munkamenetek; majd tranzakciós futam- és hivatalos eredmény-API.
4. Kliensoldali mentési állapotok, az elfogadott szinkronizálási szabályok és
   HU/EN/DE eredmény-/előzménynézet. A kampányfájl és editor külön marad.
5. Automatizált integrációs és kézi tesztek, migrációs és visszaállítási próba;
   kiadás előtt `pnpm verify` és a majdani külön PHP/MySQL tesztek.

**Minimum tesztmátrix:** első 78%-os győzelem után 100%-os ismétlés; külön
nehézség; vereség és megszakítás; két párhuzamos győzelem; azonos/eltérő
payloadú ismételt futam-ID; hálózati hiba és újraküldés; két eszköz és
offline ütközés; régi mentés és sérült adat; módosított kampány azonos
pálya-ID-val; más játékos adatainak hozzáférési tilalma; biztonsági mentés
helyreállítása. Ellenőrizni kell, hogy a jutalom nem duplikálódik, és az
eredmény/nyelvváltás nem módosítja a hivatalos rekordot.
