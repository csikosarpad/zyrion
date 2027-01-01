---
agent: 'agent'
model: 'MAI Code 2 Flash'
description: 'Lefuttatja a pnpm verify-t, frissíti a STATE.md-t és szinkronizálja a HU/EN doksikat.'
---

# Munkamenet lezárása és szinkronizálása
1. Futtasd le a `pnpm verify` parancsot. Ha hibát jelez, listázd röviden.
2. Nézd meg a módosított fájlokat (`git status` / `git diff --stat`), és frissítsd a `STATE.md` fájlt (mi készült el, mi a következő teendő).
3. Ha változott a játékmenet vagy a készültségi szint, frissítsd tömören a `docs/senior-readiness-roadmap.hu.md` fájlt és a közvetlenül érintett HU/EN dokumentációt.
