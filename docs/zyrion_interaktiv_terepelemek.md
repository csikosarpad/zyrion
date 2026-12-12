# Interaktív terepelemek: Láncreakciós generátorok és pályalassító nehéz ütegek

> **Állapot: kidolgozatlan javaslat, nem megvalósított funkció.** A számok,
> sebzés, jutalom, lassítás, pályaóra és kompatibilitás nincs jóváhagyva vagy
> igazolva; implementálás előtt ezeket külön egyeztetni kell. Az alábbi séma és
> kód szemléltető vázlat, nem a jelenlegi kampányformátum.
> [Dokumentáció áttekintése](./README.hu.md)

A **Zyrion** jelenlegi architektúrájához determinisztikus, a `rules.ts`-ben centralizált paraméterekkel vezérelt földi entitásokat érdemes bevezetni, amelyek ugyanazt a `1.3 px/delta` talajgörgetést és roncs-rendszert használják, mint a meglévő lövegek és energiakapuk.

A **láncreakciós generátorok** és a **pályalassító nehéz ütegek** bevezetésénél
a régi `levels.json` fájlok kompatibilitását külön tervezni és tesztelni kell.

---

## 1. Típusok és JSON-séma bővítése (`src/types/game-state.ts` & `levels.ts`)

A visszafelé kompatibilitás miatt érdemes a meglévő `waves` vagy egy új, opcionális `terrainEvents` tömbben tárolni őket (alapértelmezett `[]` értékkel a validátorban).

```typescript
export type TerrainHazardKind = 'generator' | 'heavy_battery';

export interface TerrainHazardEvent {
  at: number;               // Megjelenés másodpercben (< level.duration)
  kind: TerrainHazardKind;
  x: number;                // Virtuális X koordináta (64–656 között)
  chainGroup?: string;      // Azonosítójú elemek láncreakcióba lépnek
}
```

---

## 2. Játéklogika a `src/game/rules.ts` fájlban

A Zyrion elveihez hűen minden sebzés, sugár, lassítási szorzó és jutalom a `rules.ts` konstansaiból érkezik, nem pedig szétszórt számokból.

```typescript
export const TERRAIN_HAZARD_RULES = {
  generator: {
    baseArmor: 90,            // Könnyebben pusztítható, mint a 150 HP-s kapuoszlop
    hitRadius: 34,
    blastRadius: 150,         // Láncreakció és AoE sebzés hatótávja
    blastDamage: 140,         // Elég ahhoz, hogy egy szomszédos generátort azonnal robbantson
    chainDelaySec: 0.14,      // Látványos, lépcsőzetes robbanási hullám
    rewardCr: 25,             // Alap jutalom; láncban +10 CR/lépés bónusz adható
  },
  heavy_battery: {
    baseArmor: 420,           // Skálázódik a hajó tűzerejével (max 2.25x, mint a kapuk)
    hitRadius: 52,
    scrollMultiplier: 0.25,   // A normál 1.3 px/delta görgetés 25%-ára lassít
    triggerY: 160,            // Amikor az üteg beér a felső 160 px alá, aktiválódik a lassítás
    releaseY: 980,            // Ha a játékos mégsem lövi ki, itt visszaáll a normál sebesség
    fireIntervalDelta: 55,    // Ritkábban lő, mint a sima turret, de 5-ös flak/plazma legyezőt
    rewardCr: 120,
  },
} as const;
```

---

## 3. Láncreakciós generátorok működése (Chain Reaction)

A generátorok célja, hogy egy jól elhelyezett lövéssel a játékos egész védelmi vonalakat iktasson ki a talajon.

* **Ütközés és célpontok:** A generátor robbanása (a meglévő `terrain_explosion_sprite_01` vagy `ship_explosion_sprite_02` atlaszt használva) csak ellenséges földi objektumokat (más generátorokat, közeli `turret` ágyúkat, kapuoszlopokat és a `heavy_battery`-t) sebez, a játékost nem.
* **Láncreakció-sor (`Queue`):** Ha egy generátor megsemmisül, ne ugyanabban a képkockában sebezze meg a szomszédait, hanem tegyél be egy `0.14` másodperces időzítőt (`chainDelaySec`). Ez a késleltetés adja a klasszikus, képernyőn végigfutó robbanássorozat-érzetet, és elkerüli a végtelen rekurziót.
* **Pályatervezési minta:** Tegyél 3–4 generátort egy energiakapu oszlopa vagy két `turret` közé `110–130` pixeles távolságra egymástól — így ha a játékos eltalálja a szélsőt, a lánc végigfut és kiüti az ágyúkat is.

---

## 4. Pályalassító nehéz üteg (`heavy_battery`) logikája

A dokumentáció kiemeli, hogy az egyszerű ágyúk nem állítják meg a pályaórát. A `heavy_battery` viszont egy mini-boss jellegű terep-akadály, amely dinamikusan belenyúl a görgetésbe:

1. **Belépés és lassítás:** Amikor az üteg `Y` koordinátája eléri a `160` virtuális pixelt, a `Game.ts` frissítési ciklusában a `currentScrollSpeed` sima interpolációval (*lerp*) lecsökken `1.3 * 0.25 = 0.325 px/delta` értékre.
2. **Mi lassul és mi nem?**
   * **Lassul:** A talaj (`TilingSprite`), a dekorációk, az energiakapuk és a többi földi objektum görgetése.
   * **Nem lassul:** A játékos hajója, a lövedékek sebessége és a légi hullámok (`waves`) saját mozgása.
   * **Pályaóra (`levelTime`):** Érdemes a `levelTime` léptetését is arányosan lassítani (vagy megállítani az üteg pusztulásáig), különben a boss úgy érkezne meg a képernyőre, hogy a nehéz üteg még az út közepén van.
3. **Feloldás és roncs:** Amint az üteg életereje eléri a `0`-t, a görgetési sebesség és a pályaóra `0.5` másodperc alatt visszaáll `1.0×` értékre, a helyén pedig egy nagyobb, nem sebezhető rom marad, amely együtt görög ki a képpel.

---

## Ajánlott implementációs sorrend

1. **Adatstruktúra:** Add hozzá a `TERRAIN_HAZARD_RULES` objektumot a `rules.ts`-hez, és bővítsd a `levels.ts` validátorát az opcionális `hazards` / `terrainEvents` tömb ellenőrzésével.
2. **Pool és Render:** Használd újra a meglévő `main-ground` platform-sprite-ot a generátorok alapjaként, külön neonfény-maszkkal (pl. narancs/sárga pulzálással, ami vizuálisan jelzi a robbanásveszélyt).
3. **Késleltetett AoE:** Írd meg a `Game.ts`-ben a `pendingBlasts` tömböt, amely delta-idővel számolja vissza a `0.14s` lánc-késleltetéseket.
