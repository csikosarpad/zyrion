# ZYRION – UI Design System Dokumentáció (`design.md`)

Ez a dokumentum a **ZYRION** sci-fi űrhajós játék felhasználói felületének (Hangár, Küldetések és Rendszerbeállítások nézetek) vizuális, tipográfiai és interakciós szabványait rögzíti. A rendszer célja a sötét, atmoszférikus környezetben történő gyors átláthatóság, a magas kontrasztú vizuális hierarchia és a fejlesztők számára közvetlenül felhasználható token-struktúra biztosítása.

---

## 1. Színpaletta (Color Tokens)

A felület alapját mély, sötétkék űrbéli tónusok alkotják, amelyeken a nagy kontrasztú türkiz (`#3CE8F5`) jelöli a fókuszt, az aktív állapotokat és a fő műveleteket.

### 1.1 Színkódok és szerepkörök

| Szerepkör | CSS Token | HEX / RGBA érték | Felhasználási terület |
| :--- | :--- | :--- | :--- |
| **Elsődleges háttér** | `--bg-deep-space` | `#080D14` | Fő képernyő alapja, mély árnyékzónák |
| **Másodlagos felület** | `--bg-panel` | `#0F1824` | Bal oldali navigációs sáv, kártyák és panelek alapja |
| **Modális felület** | `--bg-modal` | `rgba(15, 24, 36, 0.90)` | Felugró ablakok (`backdrop-filter: blur(12px)` mellett) |
| **Kiemelt akcentus** | `--accent-cyan` | `#3CE8F5` | Aktív fülek, kijelölt kártyák kerete, csúszkák, fő gombok |
| **Akcentus hover** | `--accent-cyan-hover` | `#70F2FC` | Gombok és interaktív elemek egér fölé húzáskori állapota |
| **Akcentus aktív** | `--accent-cyan-active` | `#28B8C4` | Gombok lenyomott (pressed) állapota |
| **Akcentus fényhatás** | `--glow-cyan` | `rgba(60, 232, 245, 0.25)` | Aktív elemek és modális ablakok külső/belső ragyogása |
| **Elsődleges szöveg** | `--text-primary` | `#F0F6FC` | Főcímek, gombok feliratai, fontos értékek (pl. kreditek) |
| **Másodlagos szöveg** | `--text-secondary` | `#8B9EB7` | Leírások, címkék, inaktív menüpontok |
| **Keret (Alap)** | `--border-subtle` | `#1E2D40` | Alapállapotú kártyák és elválasztó vonalak kerete |
| **Inaktív / Zárolt** | `--state-locked` | `#243244` | Zárolt küldetések, letiltott vagy elérhetetlen elemek |
| **Figyelemfelhívó / Ár** | `--accent-amber` | `#F5A623` | Kreditek, jutalmak vagy magas nehézségi szint kiemelése |

### 1.2 CSS Változók (Root Tokens)

```css
:root {
  /* Háttérszínek */
  --bg-deep-space: #080D14;
  --bg-panel: #0F1824;
  --bg-panel-hover: #142131;
  --bg-modal: rgba(15, 24, 36, 0.90);

  /* Akcentusok és fényhatások */
  --accent-cyan: #3CE8F5;
  --accent-cyan-hover: #70F2FC;
  --accent-cyan-active: #28B8C4;
  --glow-cyan: rgba(60, 232, 245, 0.25);
  --glow-cyan-strong: rgba(60, 232, 245, 0.50);
  --accent-amber: #F5A623;

  /* Szövegszínek */
  --text-primary: #F0F6FC;
  --text-secondary: #8B9EB7;
  --text-disabled: #56687E;

  /* Keretek és állapotok */
  --border-subtle: #1E2D40;
  --state-locked: #243244;
  --bg-disabled: #1C2736;
}
```

---

## 2. Tipográfia és Betűméretek (Typography)

A felület két jól elkülönülő betűtípus-karakterre épít:
* **Címsorok és számértékek (`--font-display`):** Geometrikus, technikai jellegű sci-fi betűtípus (ajánlott: *Rajdhani*, *Chakra Petch* vagy *Orbitron*).
* **Törzsszöveg és UI címkék (`--font-body`):** Tiszta, nagy olvashatóságú sans-serif betűtípus (ajánlott: *Inter* vagy *Barlow*).

| Szint | CSS Token | Méret (`px` / `rem`) | Súly (Weight) | Betűköz (Tracking) | Sormagasság | Felhasználás |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **H1 (Főcím)** | `--text-h1` | `28px` / `1.75rem` | `700` (Bold) | `+0.08em` | `1.2` | Játéklogó, modális ablak címe (*SYSTEM SETTINGS*) |
| **H2 (Szekció cím)** | `--text-h2` | `18px` / `1.125rem` | `600` (SemiBold) | `+0.06em` | `1.3` | Küldetésnevek (*01 NEON GATE*), kredit összeg (`5,800`) |
| **H3 (Kategória)** | `--text-h3` | `13px` / `0.8125rem` | `700` (Bold) | `+0.10em` | `1.4` | Szekciófejlécek (*PRIMARY WEAPONS*, *1. AUDIO*), nagybetűs |
| **Body (Alapszöveg)** | `--text-body` | `14px` / `0.875rem` | `400` (Regular) | `+0.01em` | `1.5` | Küldetésleírások, beállítási opciók nevei |
| **Caption / Badge** | `--text-caption` | `11px` / `0.6875rem` | `500` (Medium) | `+0.05em` | `1.2` | Statisztika címkék (`+15% DMG`), gyorsbillentyűk (`[SHIFT]`) |

---

## 3. Komponensek és Gombállapotok (Component States)

Minden interaktív elemnek azonnali, egyértelmű vizuális visszajelzést kell adnia egér fölé húzásakor (`:hover`), kattintáskor (`:active`) és letiltott állapotban (`:disabled`).

### 3.1 Elsődleges Akciógomb (Primary CTA)
*Használat: `START MISSION`, `APPLY & CLOSE`, fejlesztési árak (`800 CR`).*

* **Default:**
  * Háttér: `--accent-cyan` (`#3CE8F5`)
  * Szöveg: `--bg-deep-space` (`#080D14`), félkövér (`700`), nagybetűs
  * Árnyék: `0 0 10px var(--glow-cyan)`
* **Hover:**
  * Háttér: `--accent-cyan-hover` (`#70F2FC`)
  * Árnyék: `0 0 16px var(--glow-cyan-strong)`
  * Transzformáció: `scale(1.02)` (`transition: all 150ms ease-out`)
* **Active / Pressed:**
  * Háttér: `--accent-cyan-active` (`#28B8C4`)
  * Transzformáció: `scale(0.98)`
* **Disabled (nincs elég kredit / nem elérhető):**
  * Háttér: `--bg-disabled` (`#1C2736`)
  * Szöveg: `--text-disabled` (`#56687E`)
  * Árnyék: `none`, kurzor: `not-allowed`

### 3.2 Másodlagos Gomb (Secondary Action)
*Használat: `RESET TO DEFAULT`, bezárás (`X`) gomb.*

* **Default:** Háttér `transparent`, keret `1px solid var(--border-subtle)`, szöveg `--text-primary`
* **Hover:** Háttér `rgba(60, 232, 245, 0.10)`, keret `1px solid var(--accent-cyan)`, szöveg `--accent-cyan`
* **Active:** Háttér `rgba(60, 232, 245, 0.20)`

### 3.3 Választókártyák (Fegyverek és Küldetések)

* **Default:**
  * Háttér: `--bg-panel` (`#0F1824`)
  * Keret: `1px solid var(--border-subtle)` (`#1E2D40`)
* **Hover:**
  * Háttér: `--bg-panel-hover` (`#142131`)
  * Keret: `1px solid var(--accent-cyan)`
* **Selected (Aktív / Kiválasztott):**
  * Háttér: `--bg-panel-hover` (`#142131`)
  * Keret: `2px solid var(--accent-cyan)`
  * Árnyék: `inset 0 0 12px var(--glow-cyan), 0 0 8px var(--glow-cyan)`
* **Locked (Zárolt küldetés / fegyver):**
  * Átlátszóság: `opacity: 0.5`
  * Keret: `1px solid var(--state-locked)`
  * Kiegészítő elem: Lakat ikon a jobb felső sarokban (`--text-secondary`)

### 3.4 Navigációs Fülek (Tabs: `MISSIONS` / `HANGAR`)

* **Inaktív fül:** Szöveg `--text-secondary`, alsó keret `2px solid transparent`.
* **Hover:** Szöveg `--text-primary`.
* **Aktív fül:** Szöveg `--accent-cyan`, alsó keret `2px solid var(--accent-cyan)`, szöveg-árnyék `0 0 8px var(--glow-cyan)`.

---

## 4. Térközök és Rácsrendszer (Spacing & Layout)

A felület **8px-es alaprácsra (8pt Grid)** épül, amely minden képernyőméret és nézet esetén biztosítja az egységes ritmust és arányokat.

### 4.1 Térköz Tokenek (Spacing Scale)

| Token | Érték | Felhasználás |
| :--- | :--- | :--- |
| `--space-xs` | `4px` | Ikon és szöveg közötti kis távolság, szegmentált csíkok köze |
| `--space-sm` | `8px` | Címkék és értékek közötti függőleges távolság |
| `--space-md` | `12px` | Kártyák közötti rés (`gap`) a fegyverrácsban és listákban; kompakt kártyák belső margója |
| `--space-lg` | `16px` | Küldetéskártyák belső margója (`padding`), űrlapsorok közötti távolság |
| `--space-xl` | `24px` | Képernyő külső margója (`screen padding`), fő szekciók közötti elválasztás |
| `--space-2xl` | `32px` | Modális ablak belső margója (`padding`) |

### 4.2 Elrendezési Szabályok (Layout Rules)

* **Fő elrendezés (Split View):**
  * **Bal oldali vezérlőpanel:** Fix `380px – 420px` szélesség (`1920x1080` felbontáson), rögzített (`sticky`) fejléccel a kredit-egyenleg és a fülváltó számára.
  * **Jobb oldali hangár-nézet:** A fennmaradó képernyőterületet tölti ki, valós idejű 3D/2D hajó-előnézettel és callout-vonalakkal.
* **Modális ablak (`SYSTEM SETTINGS`):**
  * Középre igazított elhelyezés, maximális szélesség: `640px`.
  * Háttér elsötétítése (`rgba(8, 13, 20, 0.75)`) és elmosása (`backdrop-filter: blur(12px)`).
* **Sarokkerekítés (Border Radius):**
  * Kártyák, gombok, panelek: `4px` (szögletes, technikai sci-fi karakter).
  * Szegmentált csúszkák és kapcsolók: `2px` (belső szegmensek) vagy `9999px` (toggle kapcsoló).
