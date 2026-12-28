# Zyrion – Fegyverrendszer Átdolgozási Terv (Taktikai Egyéniség)

Ez a dokumentum a főfegyverek sorrendjének megfordítását (Lövedék → Plazma → Impulzuslézer) és egyedi harci mechanikákkal való felruházását rögzíti, a jelenlegi `MK.1–MK.9` skálázási és pályaspecifikus ellenállási rendszerhez igazítva.

---

## 1. Fegyverek áttekintése és taktikai szerepe

### 1.1. Kinetikus Gépágyú (Lövedék) – *1. pálya: Neonkohó*
* **Feloldás:** Alapértelmezett indulófegyver (0 CR).
* **Taktikai szerep:** Tömegoszlatás és széles lefedettség (*Spread / Suppression*).
* **Lövésminta:** Széttartó legyező. `MK.3`-tól a szélső csövek enyhe szögben kifelé lőnek, nagy területet fedve le.
* **Egyedi mechanika – Túlpörgetés (*Overdrive*):**
  * Folyamatos tűz esetén 1,5 másodperc alatt az újratöltési idő fokozatosan csökken (pl. `12` → `6` deltaegység).
  * A tűzgyorsaság növekedésével a lövedékek szórása enyhén nő.
* **Ideális célpont:** Gyorsan mozgó, kitérő *Scout* és *Fighter* rajok.
* **Ellenállás:** 1. pályán `100%`, a 2. pályán `30%`, a 3. pályától `15%` hatékonyság.

### 1.2. Plazmaágyú – *2. pálya: Kristályhasadék*
* **Feloldás:** A 2. pálya feloldásakor ingyenesen megnyílik.
* **Taktikai szerep:** Pajzstörés és területi robbanás (*Heavy Impact & Splash*).
* **Lövésminta:** Egyenes, fókuszált, párhuzamos csövek.
* **Egyedi mechanika – Területi robbanás és Pajzstörés:**
  * Lassabb lövedéksebesség (`16 px/delta`), de nagyobb találati felület.
  * Becsapódáskor `45–60 px` sugarú területi sebzést (*splash damage*) okoz a közeli egységeknek.
  * **+25% bónusz sebzés** az ellenséges pajzsokra (különösen hatékony a 2. pálya bossa, a körgyűrűs *Sentinel* ellen).
* **Ideális célpont:** Szoros alakzatban repülő egységek, pajzsos ellenfelek és földi *Turret* csoportok.
* **Ellenállás:** 1–2. pályán `100%`, a 3. pályától `20%` hatékonyság.

### 1.3. Impulzuslézer – *3–4. pálya: Magmamag & Sarkvidéki Front*
* **Feloldás:** A 3. pálya feloldásakor ingyenesen megnyílik.
* **Taktikai szerep:** Sebészi pontosság és áthatolás (*Precision & Piercing*).
* **Lövésminta:** Hajszálpontos, nagy sebességű (`26 px/delta`), párhuzamos energianyalábok.
* **Egyedi mechanika – Áthatolás (*Piercing*) és Hőfókusz:**
  * **Áthatolás:** Ha a lövedék sebzése meghaladja a célpont maradék páncélját, a fennmaradó sebzéssel továbbhalad az oszlopban mögötte lévő ellenfél felé.
  * **Hőfókusz:** Ha ugyanazt a célpontot egymás után 5 találat éri mellélövés nélkül, minden további találat `+15%` bónusz sebzést okoz.
* **Ideális célpont:** Oszlopban érkező hullámok, nagy páncélzatú *Heavy* hajók és *Bossok*.
* **Ellenállás:** Minden pályán `100%` hatékonyság.

---

## 2. Összehasonlító paraméter-mátrix

| Paraméter | Kinetikus Lövedék (1. pálya) | Plazmaágyú (2. pálya) | Impulzuslézer (3–4. pálya) |
| :--- | :--- | :--- | :--- |
| **Alapsebzés (`MK.1`)** | `6` (+2 / szint) | `8` (+2 / szint) | `10` (+2 / szint) |
| **Lövedéksebesség** | `20 px/delta` | `16 px/delta` | `26 px/delta` |
| **Lövésminta** | Széttartó legyező | Párhuzamos csövek | Hajszálpontos egyenes |
| **Egyedi hatás** | Gyorsuló tűzütem | Splash (50 px) +25% pajzsra | Túlüti a célpontot + Hőfókusz |
| **1. pálya hatékonyság** | `100%` | `100%` | `100%` |
| **2. pálya hatékonyság** | `30%` | `100%` | `100%` |
| **3–4. pálya hatékonyság** | `15%` | `20%` | `100%` |

---

## 3. Implementációs jegyzetek a Zyrion kódbázishoz

* **`rules.ts` módosítása:**
  * A `bullet` és `plasma` alapkonfigurációjának felcserélése a feloldási sorrendben és az ellenállási táblázatban.
  * Új opcionális mezők a fegyverdefinícióban: `splashRadius?: number`, `shieldMultiplier?: number`, `piercing?: boolean`.
* **Lövedék-pool és Ütközéskezelés (`Game.ts`):**
  * **Plazma splash:** Találatkor a közös ellenség-poolon végigiterálva távolság-ellenőrzés (`distSq <= splashRadius * splashRadius`), a fő célponton kívüli egységek a sebzés `50%`-át kapják.
  * **Lézer piercing:** A lövedék nem kerül azonnal vissza a poolba, ha `damage > target.hp`; a `projectile.damage` csökken a felhasznált sebzéssel, és a lövedék halad tovább.
  * **Vizuális effektek:** A plazma becsapódásához a már meglévő, de még nem használt `ship_explosion_sprite_03` (zöld/cián plazmarobbanás) atlasz újrahasznosítható kicsinyített skálával.
* **Mentéskompatibilitás:**
  * A régi mentések migrálásakor az alapértelmezett kezdőfegyver a `bullet` legyen, a 2. pálya feloldásához pedig a `plasma` kerüljön hozzárendelésre.
