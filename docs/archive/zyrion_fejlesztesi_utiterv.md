# Zyrion – Fejlődési és Pályatervezési Útiterv

> **Archív ötletanyag:** korábbi, vegyes gameplay- és editorjavaslatok, nem
> jóváhagyott ütemterv. A nehézütegek, generátorok és radarok szabályai
> tisztázásra várnak. Az aktuális terveket lásd a
> [dokumentáció áttekintésében](../README.hu.md).

A **Zyrion** repó jelenlegi alapjai már messze túlmutatnak a kezdeti fázison: ez egy kifejezetten érett, adatvezérelt és teljesítményorientált **PixiJS v8 + React + TypeScript** architektúra, amely szinte minden iparági *best practice*-t (poolozott effektek, Spritesheet atlaszok, `localStorage` + `Zustand` mentés, imperatív HUD, JSON-vezérelt `levels.json`) már eleve alkalmaz.

A dokumentáció és a meglévő rendszerek alapján az alábbi professzionális fejlődési és pályatervezési irányokat érdemes megcélozni a következő mérföldkövekhez.

---

## 1. Fejlődési irány és gazdasági mélység (Tyrian-örökség bővítése)

Jelenleg egy lineáris (`MK.1`–`MK.6`) fegyver- és pajzs/páncél fejlesztési rendszer működik, amelyet a játék dinamikus ellenfélskálázással (négyzetgyökös szorzóval) ellensúlyoz. Ezt három fő irányba érdemes mélyíteni:

* **Generátor / Energiamenedzsment bevezetése:** A valódi *Tyrian* egyik legfontosabb mechanikája a reaktor teljesítménye. Ha a főfegyver folyamatos tüzelése és a pajzs regenerációja közös energiakészletből (*Energy Bar*) fogyaszt, a játékosnak taktikáznia kell a tüzelési szünetekkel.
* **Elágazó fegyverevolúció (`MK.3`-tól):** Az `MK.3`-as mérföldkőnél (ahol most a két cső háromra vált) érdemes két specializációt felkínálni (pl. *Plazma* → *Széles ívű plazmaszóró* vagy *Nagy sebességű páncéltörő nyaláb*), így a kreditek elköltése valódi játékstílus-választássá válik.
* **Kockázat-jutalom (Risk-Reward) kreditrendszer:** Jelenleg fix CR jár az ellenfelekért (pl. `35 CR` a lövegekért). Érdemes bevezetni egy *Combo / Lánc-szorzót* vagy *Közeli megsemmisítési bónuszt (Point-Blank)*: ha a játékos a pálya felső harmadában semmisít meg egy hullámot, `1.5×` kreditet kap.

---

## 2. Pályatervezési evolúció (`levels.json` és interaktív terep)

A `levels.json` struktúra (`waves`, `gates`, `terrain.floor`, `fleet`) rendkívül tiszta, és remekül skálázható. A dokumentációban már szereplő későbbi terveket (láncreakciós hordók, radartornyok, nagy ütegek) az alábbi rendszerbe érdemes szervezni:

| Tervezett elem | Javasolt játékmotor-logika (`rules.ts` / `levels.json`) | Pályatervezési funkció |
| :--- | :--- | :--- |
| **Hordók / Generátorok** | Alacsony HP-jú földi objektum (`kind: "barrel"`), pusztuláskor `120 px` sugarú AoE sebzést ad a közeli földi lövegeknek és kapuoszlopoknak. | Taktikai célpont: egy jól időzített lövéssel egész ütegek iktathatók ki. |
| **Radartornyok** | Amíg aktív a képernyőn, az ellenséges hajók célzási pontossága és tüzelési gyakorisága `+25%`-kal nő (vizuális összekötő vonallal vagy pulzussal). | Prioritási célpont: a játékosnak először a radart kell kiiktatnia a túléléshez. |
| **Nehéz ütegek (Miniboss)** | Megjelenéskor a `scrollSpeed` `1.3`-ról `0.2`-re lassul (vagy megáll), amíg az üteg összes ágyúja meg nem semmisül. | Megtöri a monoton görgetést, és mini-aréna élményt ad a pálya közepén. |
| **Formációk (`formation`)** | A `WaveEvent` bővítése `line`, `v-shape` vagy `pincer` (két oldalról harapófogó) paraméterrel az egyedi koordináták helyett. | Sokkal változatosabb hullámok írhatók ugyanazzal az ellenségkészlettel. |

---

## 3. Technikai finomhangolás a meglévő kódbázishoz

A `README`-ben leírt architektúra már nagyon erős, de két területen nyerhető még jelentős előny a további fejlesztés során:

* **Vizuális pályaszerkesztő (Dev-only React Overlay):** Mivel a `levels.json` egy tiszta idővonalat ír le (`at`, `count`, `kind`, `gates`), érdemes egy csak fejlesztői módban (`import.meta.env.DEV`) elérhető *Timeline Scrubbert* építeni Reactban. Ezzel egy csúszkával bárhova bele lehet tekerni a 150 másodperces pályába, és élőben látható a hullámok átfedése újraindítás nélkül.
* **Biómátmenetek a pályán belül:** Jelenleg egy pálya egy `TilingSprite` textúrát használ (`neon-forge-floor`, stb.). Egy 150 másodperces pálya dramaturgiáját hatalmasat emeli, ha a 75. másodpercnél (a félidőben) egy átmeneti zónán (pl. egy hatalmas hídon vagy dokkkapun) áthaladva a háttér textúra és az `accent` fényréteg színe finoman átvált (pl. külső orbitális zónából a belső reaktormagba).
