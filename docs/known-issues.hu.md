# Ismert hibák

[English](./known-issues.en.md) · [Dokumentáció áttekintése](./README.hu.md)

Nyitott, megerősített hibák és külön jelölt, még ellenőrizendő problémák.
Az új bejegyzésekhez lehetőség szerint tünetet, környezetet, reprodukciót és
ellenőrzési állapotot is rögzítsünk. Ez a lista nem teljes körű audit; a
tervezett funkciók és az elfogadott korlátok nem automatikusan hibák.

## Mobilon torzulhat a boss energiagyűrűje

- **Állapot:** nyitott; az ok és a javítás nem ismert. Bejelentve: 2026-12-15.
- **Környezet:** Samsung Galaxy A54, Android 16; Chrome 159.0.8154 és Edge
  159.0.4402.56. Teljes képernyőn és azon kívül is látható.
- **Reprodukció:** az első pálya bossának harcában, 30% alatti páncélnál
  figyeld az energiagyűrű előjelzését és robbanását. A bejelentett készüléken
  a kör helyett kúpszerű, torz forma látható.
- **Várt eredmény:** a középpontból táguló, menekülőrésekkel megszakított
  energiagyűrű megfelelően jelenjen meg.
- **Vizsgálat:** helyi Chromiumon elkülönített próbajelenetben a gyűrű
  szabályos volt. A telefonon Firefoxszal még nem történt összehasonlítás;
  az eszköz- vagy böngészőfüggő megjelenítési ok egyelőre csak lehetőség.
  Sebzésbeli eltérés nem igazolt.
- **Következő lépés:** reprodukció és ellenőrzés az érintett készüléken,
  lehetőség szerint Firefoxszal is, majd az ok javítása és regressziós teszt.

## A kampányfüggő tesztek érvényes módosításra is elbukhatnak

- **Állapot:** nyitott, dokumentált megbízhatósági probléma.
- **Reprodukció:** a szerkeszthető kampány érvényes módosítása után a
  [szabálytesztek](../src/game/rules.test.ts) egy része a kampány konkrét
  hullám- és kapuadatait is ellenőrzi, ezért a `pnpm verify` elbukhat akkor is,
  ha a kampány érvényes.
- **Várt eredmény:** a konkrét viselkedést stabil tesztadatok ellenőrizzék,
  az aktuális kampány pedig az általános validációján menjen át.
- **Részletek és elfogadási feltételek:** [minőségi ütemterv](./senior-readiness-roadmap.hu.md).

## Ellenőrizendő: HUD nagyon alacsony, fekvő nézetben

- **Állapot:** lehetséges, még célzottan igazolandó megjelenítési probléma.
- A [redesignterv](./redesign-plan.hu.md) szerint fekvő tájolásban a nagyon
  keskenyre skálázott HUD átfedhet vagy kilóghat. A vászon láthatóságát rövid
  ablakokon ellenőrizték, de ez önmagában nem igazolja minden HUD-elem helyét.
- **Következő lépés:** reprodukálható méret, nyelv és érintett elemek rögzítése,
  majd szükség esetén javítás és célzott teszt.
