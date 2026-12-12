# Fejlesztői pályaszerkesztő / Timeline előnézet a `levels.json` gyorsabb építéséhez

> **Archív, részben meghaladott terv:** a pályaszerkesztő már fejlesztői és
> éles buildben is elérhető, de nem az itt javasolt játékmeneti időugrással.
> A kód és a 2 másodperces előszimuláció csak ötlet, nem bizonyítottan pontos
> előnézet vagy megvalósítási specifikáció. Az aktuális állapot és folytatás:
> [pályaszerkesztő](../level-editor.hu.md).

A **Zyrion** meglévő architektúrájához egy külön `import.meta.env.DEV` alatt betöltődő React Timeline-sávot és egy `Game` osztályba épített `seekToTime(targetSeconds)` metódust ajánlok, mert ez nulla hatással van az éles build méretére, mégis azonnal vizuálissá teszi a 90–150 másodperces pályákat.

Mivel a Zyrionban a pályaóra vezérli a hullámokat (`waves`), a kapukat (`gates`) és a talajgörgetést is, egy tiszta „időutazó” előnézet felépítése nagyon kézenfekvő.

---

## 1. A játékmotor felkészítése (`src/game/Game.ts`)

Ahhoz, hogy a React csúszkával bárhova beletekerhess a pályába, a `Game` osztálynak tudnia kell tisztán ugrani az idővonalon anélkül, hogy az előző időpontból ott maradt lövedékek vagy hullámok zavarnák a képet.

* **Állapot-alaphelyzetbe állítás (`clearActiveEntities`):** Az ugrás előtt minden poolozott lövedéket, ellenséget, robbanást és aktív kapusugarat vissza kell helyezni az inaktív poolba.
* **Időugrás és „előszimuláció” (`seekToTime`):**
  1. Állítsd a pályaórát (`levelTime`) a kívánt `targetTime` értékre.
  2. A talaj (`TilingSprite`) és a dekorációk pozícióját számold ki determinisztikusan: `scrollOffset = targetTime * 60 * 1.3` (mivel a Zyrion `1.3 px/delta` sebességgel görget).
  3. Jelöld meg az összes `at < targetTime - 2` időpontú hullámot „már lejátszottként”, a `targetTime - 2` és `targetTime` közötti eseményeket pedig spawold le azonnal (és léptesd őket előre a fennmaradó delta idővel), így pontosan azt látod a képernyőn, ami éles játékban is ott lenne abban a másodpercben.
* **God Mode (Sérthetetlenség) kapcsoló:** Pályateszteléskor a játékos hajója ne tudjon megsemmisülni (vagy automatikusan kapcsoljon be az automata demo-vezérlés, amit már megírtál a hangárhoz).

---

## 2. A React Dev-Overlay felépítése (`src/components/dev/LevelTimelineEditor.tsx`)

Mivel a React nálad eleve a játéktér fölött ül, egy keskeny, összecsukható alsó vagy oldalsó fejlesztői sávot építhetsz, amelyet a Vite az `if (import.meta.env.DEV)` feltétel miatt az éles (`pnpm run build`) csomagból teljesen kihagy.

| Komponens / Funkció | Megvalósítási logika | Miért gyorsítja a pályatervezést? |
| :--- | :--- | :--- |
| **Idővonal sáv (Scrubber)** | Egy `<input type="range" min={0} max={level.duration} step={0.1} />` csúszka, amely `onChange`-re meghívja a `game.seekToTime(val)` metódust és szünetelteti a játékot. | Másodpercek alatt ellenőrizheted a boss előtti utolsó 15 másodperc nehézségét végigjátszás nélkül. |
| **Vizuális esemény-jelölők** | A csúszka fölötti sávon kis színes pöttyök mutatják az `at` időpontokat (pl. kék: `scout`/`fighter`, piros: `heavy`/`turret`, cián: `gate`, sárga: `bomber`). | Egy pillantással látod a holtidőket (üres szakaszokat) és a túlzsúfolt hullám-torlódásokat. |
| **Élő hullám-szerkesztő** | Ha rákattintasz egy jelölőre a sávon, megnyílik a hullám űrlapja (`at`, `kind`, `count`), és módosításkor a memóriában lévő `LevelData` azonnal frissül. A `variant` mező csak a runtime- és artwork-támogatás elkészülte után kerülhet be. | Finomhangolhatod az ellenfelek számát és időzítését újratöltés nélkül. |
| **Kapu-koordináta segédvonalak** | Egy toggle gomb a Pixi vásznon halvány függőleges vonalakkal kirajzolja a `32` és `688` virtuális határokat, valamint a kiválasztott gate `left` és `right` széleit. | Nem kell fejben számolnod a `right - left + 68 <= 432` szabályt. |
| **JSON Export gomb** | Egyetlen kattintással vágólapra másolja (`navigator.clipboard.writeText`) a módosított `levels.json` tömböt formázva. | A böngészőben összerakott pályát azonnal beillesztheted a VSC-be, majd futtathatod a `pnpm run validate:levels` parancsot. |

---

## 3. Gyors integrációs példa (TypeScript / React)

Így kötheted be tisztán a meglévő `App.tsx` vagy játék-konténer komponensedbe anélkül, hogy szennyeznéd a produkciós kódot:

```typescript
// src/components/dev/LevelTimelineEditor.tsx
import React, { useState } from 'react';
import type { LevelData } from '@/types/game-state';

interface Props {
  level: LevelData;
  currentTime: number;
  onSeek: (seconds: number) => void;
  onUpdateLevel: (updated: LevelData) => void;
}

export const LevelTimelineEditor: React.FC<Props> = ({
  level,
  currentTime,
  onSeek,
  onUpdateLevel,
}) => {
  const [selectedWaveIdx, setSelectedWaveIdx] = useState<number | null>(null);

  const exportJson = () => {
    navigator.clipboard.writeText(JSON.stringify(level, null, 2));
    alert('Pálya JSON vágólapra másolva!');
  };

  return (
    <div style={{
      position: 'fixed', bottom: 0, left: 0, right: 0,
      background: 'rgba(9, 20, 34, 0.92)', color: '#e0f2fe',
      padding: '10px 16px', borderTop: '1px solid #0284c7', zIndex: 9999,
      fontFamily: 'monospace', fontSize: '12px'
    }}>
      {/* Esemény-térkép a csúszka fölött */}
      <div style={{ position: 'relative', height: '16px', marginBottom: '4px' }}>
        {level.waves.map((w, idx) => (
          <button
            key={`w-${idx}`}
            onClick={() => { setSelectedWaveIdx(idx); onSeek(w.at); }}
            title={`${w.at}s: ${w.count}x ${w.kind}`}
            style={{
              position: 'absolute',
              left: `${(w.at / level.duration) * 100}%`,
              width: '8px', height: '14px', padding: 0, border: 'none',
              background: w.kind === 'turret' ? '#f97316' : '#38bdf8',
              cursor: 'pointer'
            }}
          />
        ))}
        {level.gates.map((g, idx) => (
          <div
            key={`g-${idx}`}
            title={`Kapu @ ${g.at}s (${g.mode})`}
            style={{
              position: 'absolute',
              left: `${(g.at / level.duration) * 100}%`,
              top: '2px', width: '6px', height: '10px',
              background: '#22d3ee', borderRadius: '50%'
            }}
          />
        ))}
      </div>

      {/* Fő idővonal csúszka */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <span>{currentTime.toFixed(1)}s / {level.duration}s</span>
        <input
          type="range"
          min={0}
          max={level.duration}
          step={0.1}
          value={currentTime}
          onChange={(e) => onSeek(parseFloat(e.target.value))}
          style={{ flex: 1 }}
        />
        <button onClick={exportJson}>JSON másolása</button>
      </div>
    </div>
  );
};
```

Az `App.tsx`-ben pedig dinamikus importtal töltsd be, hogy a Vite *tree-shakingje* garantáltan kihagyja a végleges buildből:

```typescript
const DevEditor = import.meta.env.DEV
  ? React.lazy(() => import('./components/dev/LevelTimelineEditor').then(m => ({ default: m.LevelTimelineEditor })))
  : null;
```

---

## Ajánlott munkafolyamat új pálya építéséhez

1. **Váz felrakása:** Először csak a `gates` (energiakapuk) és a `turret` (földi ágyúk) időpontjait helyezd el 15–20 másodpercenként, mert ezek adják a pálya térbeli akadályait.
2. **Léghullámok rétegzése:** Tekerd az idővonalat a kapuk közé, és töltsd ki a réseket `scout` és `fighter` hullámokkal, figyelve arra, hogy egy kapu aktív fázisa alatt ne érkezzen kikerülhetetlen `bomber` vagy `heavy` sorozat.
3. **Validálás és mentés:** Exportáld a JSON-t, mentsd a `public/levels.json`-be, majd futtasd a már meglévő `pnpm run validate:levels` parancsodat a szabályok ellenőrzésére.
