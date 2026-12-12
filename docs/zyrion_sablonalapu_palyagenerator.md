# Sablonalapú és költségvetés-vezérelt pályagenerátor a Zyrion pályaeditorhoz

> **Állapot: nem megvalósított tervezési ötlet.** Az alábbi értékek és
> algoritmusok nincsenek jóváhagyva. A TypeScript-példa szemléltető vázlat,
> nem futtatható vagy valid kampányt garantáló megoldás: például nem használ
> seedet, és nem valósítja meg a leírt összes költségvetési és fairness-ellenőrzést.
> A jelenlegi sémát, a frontend és PHP validátorát, valamint a szerkesztő
> működését megvalósítás előtt újra ellenőrizni kell.
> [Dokumentáció áttekintése](./README.hu.md)

A tisztán véletlenszerű elhelyezés helyett **súlyozott sablonalapú (Template-Based)** és **költségvetés-vezérelt (Budget-Driven)** generátor javasolt. A csoportosított sablonok segíthetnek a pályák ritmusának kialakításában, de önmagukban nem garantálják a kiegyensúlyozott vagy játszható eredményt.

Így érdemes felépíteni a generátort a **Zyrion** meglévő `levels.json` struktúrájához és szabályaihoz (`fleet`, `waves`, `gates`, `duration`).

**Aktuális korlát:** a `variant` mező validálódik, de a runtime nem használja
artwork-választásra; az editor sem kínálja fel. A lentebbi sablonok ezért ne
generáljanak `variant` értékeket, amíg a szerepkör-artwork és a runtime-támogatás
el nem készül.

---

## 1. A generátor 4 rétegű működési logikája

| Réteg | Feladat a generálásban | Miért szükséges a Zyrionban? |
| :--- | :--- | :--- |
| **1. Ütemező (`Pacing / Beats`)** | A pálya hosszát (`duration`, pl. `120 mp`) `8–12` másodperces blokkokra osztja, és váltogatja a *Nyugodt* (építkező), *Intenzív* (csúcs) és *Lélegzetvétel* (szünet) fázisokat. | Megakadályozza, hogy a pálya eleje túl nehéz legyen, vagy egyszerre jelenjen meg minden egység. |
| **2. Nehézségi költségvetés (`Budget`)** | Minden fázis kap egy pontkeretet (pl. `10–35` pont), amely az idő előrehaladtával nő (`progress = at / duration`). | Egy `scout` `2`, egy `fighter` `4`, egy `heavy` `8`, egy `turret` `6`, egy `gate` pedig `10` pontba kerül – a generátor ebből „vásárol”. |
| **3. Csoport-sablonok (`Encounter Templates`)** | Egyedi hajók helyett előre definiált taktikai csoportokat választ a készletből (pl. *Kísért bombázó*, *Kereszttűz üteg*). | Biztosítja az egységek közötti szinergiát és az átlátható formációkat. |
| **4. Térbeli ütközésvédelem (`Fairness Guard`)** | Ellenőrzi, hogy két akadály ne fedje egymást, és egy `constant` energiakapu aktív szakaszában ne generálódjon kikerülhetetlen támadás. | Betartja a Zyrion `32–688 px` virtuális határait és a kapuk `right - left + 68 <= 432` szabályát. |

---

## 2. Csoportosított sablonok (Encounter Archetypes)

Ahelyett, hogy egyenként sorsolnád ki az ellenségeket, definiálj 4–5 alapvető csoporttípust, amelyek a Zyrion meglévő `kind` készletéből építkeznek:

* **Előőrs raj (`Swarm`):** `6–12` darab `scout`, gyors egymásutánban. Célja a játékos bemelegítése és a kreditgyűjtés.
* **Taktikai kíséret (`Escort Group`):** `1` darab `heavy` középen, és vele egy időben (vagy `+0.8 mp` eltolással) `2–4` darab `fighter` a két szélén. A `heavy` leköti a tüzet, a `fighter`-ek oldalról szorítják a játékost.
* **Földi kereszttűz (`Ground Chokepoint`):** `1` darab `turret` + `1` darab `gate` (`periodic` vagy `constant` módban) `2–3` másodperces eltolással. A kapu korlátozza a mozgásteret, miközben az ágyú célzott lövéseket ad le.
* **Zónázó csapás (`Area Denial`):** `2` darab `bomber` + `3–4` `scout`. A bombázók célkeresztje mozgásra kényszeríti a hajót, miközben a felderítők elzárják a menekülőutakat.
* **Nehéz ostrom (`Siege Wave` – csak a pálya `60%`-a után):** `2` `heavy` + `1` `turret` + `2` `fighter`. Csúcspont a boss érkezése előtt.

---

## 3. TypeScript vázlat a pályaeditorba (`src/utils/levelGenerator.ts`)

Az alábbi történeti vázlat egy lehetséges *„Véletlen kampánypálya generálása”*
gomb ötletét mutatja be. A típusneveket, flottákat, kimenetet és validálást a
megvalósításkor a tényleges kódhoz kell igazítani; a példa nem garantál érvényes pályát:

```typescript
import type { LevelData, WaveEvent, GateEvent, FleetType } from '@/types/game-state';

interface GeneratorOptions {
  fleet: FleetType;
  duration: number;       // pl. 90, 120, 150
  intensity: number;      // 1.0 = normál, 1.3 = nehéz
  seed?: number;          // Opcionális seed az reprodukálhatósághoz
}

interface EncounterTemplate {
  id: string;
  cost: number;
  minProgress: number;    // 0.0 - 1.0 között mikortól jelenhet meg
  build: (at: number, fleet: FleetType) => {
    waves: WaveEvent[];
    gates?: GateEvent[];
  };
}

const TEMPLATES: EncounterTemplate[] = [
  {
    id: 'scout_swarm',
    cost: 4,
    minProgress: 0,
    build: (at, fleet) => ({
      waves: [{
        at,
        kind: 'scout',
        count: 8,
      }],
    }),
  },
  {
    id: 'heavy_escort',
    cost: 12,
    minProgress: 0.2,
    build: (at, fleet) => ({
      waves: [
        { at, kind: 'heavy', count: 1 },
        {
          at: Number((at + 1.0).toFixed(1)),
          kind: 'fighter',
          count: 4,
        },
      ],
    }),
  },
  {
    id: 'gate_turret_trap',
    cost: 14,
    minProgress: 0.3,
    build: (at) => {
      const isLeft = Math.random() > 0.5;
      const left = isLeft ? 48 : 300;
      const right = isLeft ? 380 : 660; // szélesség <= 360 (validátor-biztos)
      return {
        gates: [{ at, left, right, mode: 'constant' }],
        waves: [{ at: Number((at + 1.5).toFixed(1)), kind: 'turret', count: 2 }],
      };
    },
  },
  {
    id: 'bomber_strike',
    cost: 10,
    minProgress: 0.4,
    build: (at) => ({
      waves: [
        { at, kind: 'bomber', count: 2 },
        { at: Number((at + 1.2).toFixed(1)), kind: 'scout', count: 5 },
      ],
    }),
  },
];

export function generateGroupedLevel(base: LevelData, opts: GeneratorOptions): LevelData {
  const waves: WaveEvent[] = [];
  const gates: GateEvent[] = [];

  let currentTime = 3.0; // 3 mp bevezető üres tér az elején
  const endTime = opts.duration - 6.0; // 6 mp tiszta kifutás a boss előtt

  while (currentTime < endTime) {
    const progress = currentTime / opts.duration;
    // Idővel növekvő pontkeret egy-egy blokkra (6 - 22 pont)
    let budget = Math.round((6 + progress * 14) * opts.intensity);

    // Szűrünk az aktuális progress-hez illő és megfizethető sablonokra
    const candidates = TEMPLATES.filter(
      (t) => t.minProgress <= progress && t.cost <= budget
    );

    if (candidates.length > 0) {
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      const result = chosen.build(Number(currentTime.toFixed(1)), opts.fleet);

      waves.push(...result.waves);
      if (result.gates) gates.push(...result.gates);
      budget -= chosen.cost;
    }

    // Hullám-ritmus: intenzív blokk után 4.5 - 7.5 mp szünet a következő csoportig
    const pause = 4.5 + Math.random() * 3.0;
    currentTime += pause;
  }

  // Szigorú időrendbe rendezés a Zyrion validátor követelményei szerint
  waves.sort((a, b) => a.at - b.at);
  gates.sort((a, b) => a.at - b.at);

  return {
    ...base,
    fleet: opts.fleet,
    duration: opts.duration,
    waves,
    gates,
  };
}
```

---

## 4. Két hasznos kiegészítés az editorba

* **Seedelt véletlenszám-generátor (PRNG):** A `Math.random()` helyett érdemes egy egyszerű **Mulberry32** függvényt használni egy számszerű `seed` értékkel. Így ha a generátor készít egy különösen jó pályát, elég elmentened a `seed` számot (pl. `48291`), és bármikor hajszálpontosan reprodukálható.
* **Automatikus validálás:** A generált teljes kampányt az aktuális kampányvalidátorral kell ellenőrizni, mielőtt az editor elfogadja vagy menti. A validáció nem helyettesíti a játszhatóság ellenőrzését.
