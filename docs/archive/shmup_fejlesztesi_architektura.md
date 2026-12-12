# Professzionális Shoot 'em Up (Shmup) Fejlesztési Architektúra

> **Archív ötletanyag:** általános shmup-javaslatok, nem a Zyrion aktuális
> architektúrája vagy jóváhagyott követelményei. Egyes javaslatok eltérnek a
> jelenlegi játékszabályoktól. Lásd a [dokumentáció áttekintését](../README.hu.md).

A professzionális shoot 'em up (shmup) fejlesztéshez a **determinisztikus fizika**, az **Object Pooling** (objektum-újrahasznosítás) és az **idővonal-alapú pályatervezés** (Timeline Scripting) alkotja a legstabilabb technikai gerincet.

Az alábbi architektúra és tervezési logika iparági sztenderd (pl. CAVE, Treasure stílusú játékok) az átláthatóság és a stabil képkockasebesség érdekében.

---

## 1. A játékmotor magja (Core Engine Logic)

* **Fix időlépés (Fixed Timestep):** A játéklogikát mindig fix időközönként (általában 60 Hz-en, azaz `0.0166` másodpercenként) futtasd a rendereléstől függetlenül, hogy a lövedékminták minden gépen hajszálpontosan ugyanúgy viselkedjenek.
* **Object Pooling (Memóriakezelés):** Soha ne hozz létre és ne törölj lövedékeket futás közben (`Instantiate` / `Destroy`), mert a szemétgyűjtő (Garbage Collector) mikrolaggokat okoz; ehelyett indításkor tölts be egy több ezres inaktív tömböt, és csak kapcsold ki-be az elemeket.
* **Hitbox-hierarchia (Fairness):** A játékos találati felülete (hitbox) mindig legyen sokkal kisebb, mint a grafikai modell (gyakran csak egy 2–4 pixeles mag a hajó közepén), míg az ellenségeké legyen valamivel nagyobb a vizuális megjelenésüknél.
* **Adatvezérelt lövedékrendszer (BulletML / Paraméteres minta):** A lövedékek mozgását ne egyedi szkriptekkel, hanem matematikai görbékkel és állapotgépekkel (sebesség, gyorsulás, szögsebesség, ív) írd le külső fájlokban (`JSON`, `XML`).

---

## 2. Fejlődési irány és játékmechanikai rendszerek (Progression & Mechanics)

| Rendszer | Professzionális megvalósítás | Játékélménybeli hatás |
| :--- | :--- | :--- |
| **Fegyverfejlődés** | Fokozatos szintlépés helyett válassz kontextusfüggő váltást (pl. széles szórás a kis ellenfeleknek, fókuszált lézer a főellenségeknek és a lassabb mozgáshoz). | Taktikai mélységet ad a puszta tűzerő-növelés helyett. |
| **Risk-Reward (Kockázat-jutalom)** | Vezess be *Grazing* (lövedék súrolása) vagy közeli megsemmisítés (*Point-blank*) mechanikát, ami extra pontot vagy energiát ad. | Arra ösztönzi a játékost, hogy a képernyő aljáról merészen előre mozogjon. |
| **Dinamikus nehézség (Rank System)** | A játék háttérben figyeli a játékos teljesítményét (életek száma, pontszám, fegyverszint), és észrevétlenül gyorsítja a lövedékeket vagy növeli az ellenfelek életerejét. | A profiknak kihívást nyújt, a kezdőknek pedig megbocsátóbbá teszi a játékot. |
| **Pánikgomb (Bomba / Shield)** | Korlátozott számú, teljes sebezhetetlenséget adó képesség, amely törli a képernyőről a lövedékeket, de lenullázza a pontszorzót. | Megmenti a játékost a biztos haláltól, de ára van a ranglistán. |

---

## 3. Pályatervezési logika (Level Design & Pacing)

* **Idővonal-alapú vezérlés (Timeline / Sequencer):** A pályát ne térbeli koordinátákhoz, hanem egy központi órához kösd, ahol másodpercre pontosan definiálod a hullámok (*waves*) belépését.
* **Hullám-ritmus (Pacing Curve):** Váltogasd az intenzív, képernyőt betöltő támadásokat 2–3 másodperces „lélegzetvételnyi” szünetekkel, hogy a játékos felvehesse a bónuszokat és pihentesse a figyelmét.
* **Vizuális hierarchia (Readability):** A háttér mindig legyen alacsony kontrasztú és sötétebb tónusú, míg az ellenséges lövedékek élénk, világító színeket (pl. neon rózsaszín, cián) kapjanak a tökéletes láthatóságért.
* **Ellenség-archetipusok kombinálása:** Egy hullámon belül keverd a célkövető (*aimed*) és a fix mintát (*static pattern*) lövő ellenfeleket, hogy a játékost egyszerre kényszerítsd mozgásra és precíz helyezkedésre.
* **Főellenség-fázisok (Boss Phases):** A boss-harcokat oszd fel elkülönülő életerő-sávokra, ahol minden fázis egy új, vizuálisan is jól elkülönülő támadási mintát tanít meg a játékosnak.
