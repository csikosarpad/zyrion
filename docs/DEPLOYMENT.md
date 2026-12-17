# Automatikus frontendtelepítés GitHub Actions segítségével

Ez az útmutató a **játék frontendjének** meglévő szerverre történő automatikus
frissítését írja le. Az útmutató nem állítja be a fiókos backendet, és nem
telepít PHP-t, adatbázist, Composer-csomagokat vagy pályaszerkesztő-API-t.
Ezek külön kezelendők; a fiókos élesítés jelenleg még nem kész.

## Mi történik?

1. A változtatás a GitHubon a `main` ágra kerül, például egy pull request
   összevonásával. A PR ellenőrzése önmagában még nem telepít.
2. A GitHub saját gépén lefut a teljes `pnpm verify`: build, kampány- és
   jutalomszabály-validálás, játékteszt, telepítési és felületi teszt, valamint
   sprite-teszt. Hiba esetén nincs feltöltés.
3. A sikeresen ellenőrzött build ideiglenes GitHub-artifactként tárolódik.
   A telepítés ezt a buildet használja, nem épít egy újabb változatot.
4. A telepítő ellenőrzi, hogy még mindig ez-e a `main` legfrissebb commitja.
   Ha már újabb commit van, a régebbi feltöltést kihagyja. Az éles feltöltések
   nem futhatnak egymással párhuzamosan; a már elindult feltöltés nem szakad
   meg egy újabb commit miatt.
5. A meglévő projekttelepítő titkosított FTPS-kapcsolaton feltölti a frontendet.
   A meglévő szerveres `levels.json`, az API, a privát konfiguráció és a
   `vendor` érintetlen marad. A régi asseteket sem törli.
6. A feltöltés után a telepítő ellenőrzi, hogy az élő webcím az új
   `index.html` tartalmát adja-e vissza.

Az ellenőrzés és a feltöltés a
[Quality gates workflow](../.github/workflows/quality-gates.yml) része.
A kézzel indított `workflow_dispatch` csak ellenőriz, nem telepít.
A GitHub legfeljebb egy várakozó futást tart meg egy concurrency-csoportban;
ezért gyors egymásutánban érkező commitok közül nem feltétlenül mind kerül
élesítésre. A legutolsó sikeres futásnak kell telepítenie a legfrissebb verziót.

## 1. Szerver előkészítése

1. **A saját gépeden:** készíts biztonsági mentést a jelenlegi webhelyről és a
   szerveren szerkesztett kampányról. Az automatikus telepítő nem készít
   teljes mentést, és nem állít vissza automatikusan sikertelen feltöltés után.
2. **A tárhelyen:** a cél `zyrion` mappa és a meglévő `levels.json` már
   létezzen. Az automatizmus nem használja a `--create-target` kapcsolót.
3. **Az FTPS-fiókban:** ellenőrizd a jogosultságokat és a pontos célútvonalat.
   A fájlkezelőben látható `0:` előtag nem feltétlenül része az FTPS útvonalnak;
   a szolgáltató vagy az FTPS-kliens alapján ellenőrizd. Az útvonal utolsó
   eleme `zyrion` legyen.
4. A szolgáltatótól tudakold meg a tanúsítványhoz tartozó FTPS-kiszolgálónevet,
   az FTPS módját és szükség esetén a portot. A munkafolyamat nem enged
   titkosítatlan FTP-t. Tanúsítványhiba esetén ne kapcsold ki az ellenőrzést.
5. Ha lehet, használj külön, csak a szükséges könyvtárakhoz hozzáférő
   FTPS-felhasználót.

A normál telepítő a fájlokat sorban írja felül: nem atomikus. Megszakításkor
vagy az élő oldal utólagos ellenőrzésének hibájakor a szerver már részben vagy
egészben módosulhatott. Az asseteket a HTML előtt tölti fel, a meglévő asseteket
megtartja; visszaállításhoz szükség van a korábbi frontend biztonsági mentésére.

## 2. Titkok megadása a GitHubon

**A GitHub weboldalán**, a `csikosarpad/zyrion` repositoryban:

1. Nyisd meg: **Settings → Secrets and variables → Actions → Secrets**.
2. A **New repository secret** gombbal külön-külön hozd létre:

| Secret neve | Mit tartalmaz? |
| --- | --- |
| `FTP_HOST` | Az FTPS-kiszolgáló tanúsítványának megfelelő gazdanév. |
| `FTP_USER` | Az FTPS-felhasználónév. |
| `FTP_PASSWORD` | Az FTPS-fiók jelszava. |

A secret titkosan tárolt beállítás, nem a projektbe mentett fájl. Az értékeket
ne írd be forráskódba, Gitbe, dokumentumba vagy beszélgetésbe. A GitHub
beállításaiban a secret értéke később nem olvasható vissza; szükség esetén
újra megadható.

## 3. Nem titkos változók megadása a GitHubon

Ugyanott válts a **Variables** fülre, és a **New repository variable** gombbal
hozd létre a következőket:

| Változó | Érték |
| --- | --- |
| `FTP_REMOTE_DIR` | Az FTPS-kiszolgálón látható teljes célútvonal, például `/domains/delawer.hu/public_html/zyrion`, **ha a te FTPS-fiókodban ez a helyes útvonal**. |
| `DEPLOY_PUBLIC_URL` | `https://delawer.hu/zyrion/` — a tényleges éles URL, a végén `/` jellel. |
| `FTP_SECURE` | Opcionális. `true` az explicit FTPS-hez, `implicit` az implicit FTPS-hez. Hiányában `true`. |
| `FTP_PORT` | Opcionális. Csak akkor add meg, ha a szolgáltató külön portot ír elő. |

A munkafolyamat hiányzó kötelező beállítás vagy nem biztonságos FTPS-mód
esetén **feltöltés előtt hibával leáll**. A GitHub Secrets és Variables
módosítása önmagában nem indít új futást.

## 4. Első ellenőrzés és bekapcsolás

1. **Helyben:** a meglévő `.env.deploy.local` fájlban ellenőrizd ugyanazt a
   kiszolgálót, felhasználót, FTPS-módot, célútvonalat és nyilvános URL-t.
   A jelszót ne oszd meg; helyi futtatáskor a parancs szükség esetén rejtetten
   bekéri.
2. A projekt gyökeréből futtasd:

   ```powershell
   pnpm verify
   pnpm run deploy:ftp:only --dry-run
   ```

   Mindkét parancsnak sikerülnie kell. A `--dry-run` csatlakozik és listáz,
   de nem módosít szerverfájlt. Ellenőrizd a célkönyvtárat, és hogy a meglévő
   `levels.json` megtartását jelzi. Ez nem igazolja az írási jogosultságot.
3. Add meg a fenti GitHub Secrets és Variables értékeket. Győződj meg róla,
   hogy nem maradtak ki vagy elgépelve.
4. Amikor ez a workflow már a `main` ágra kerül, a `main` frissítése elindítja
   az ellenőrzést és annak sikere után az éles feltöltést. Ha a beállítások
   hiánya miatt a feltöltés meghiúsult, a javításuk után a GitHub Actions
   felületén az adott futás **Re-run failed jobs** lehetősége használható,
   amíg az ellenőrzött build artifactja rendelkezésre áll. Az artifact
   megőrzési ideje 7 nap; később az egész futást újra kell indítani.
5. A GitHubon nyisd meg az **Actions → Quality gates** futást. A `verify` után
   a **Deploy frontend** feladatnak is sikeresnek kell lennie. A régebbi
   commit kihagyása nem jelent feltöltést; ilyenkor a legfrissebb `main`
   futását ellenőrizd.
6. Böngészőben ellenőrizd az éles oldalt, a pályalistát, a nyelvváltást és
   egy rövid játékot. A böngésző tárhelyét ne töröld, mert a vendégmentés ott
   található.

## Biztonság és hibaelhárítás

- Csak megbízható kód kerülhessen a `main` ágra: a `main` módosítói a
  munkafolyamatot és a telepítési kódot is módosíthatják. Használj
  branch protectiont vagy rulesetet és ellenőrzött PR-összevonást.
- A GitHub-hosted runner címéről is elérhetőnek kell lennie a tárhelynek.
  IP-korlátozás, tűzfal vagy passzív FTPS-portok miatt a helyben sikeres
  kapcsolat GitHubról még sikertelen lehet; ezt a szolgáltatóval kell tisztázni.
- Hiányzó secret, hibás útvonal, tanúsítvány vagy jogosultság esetén nézd meg
  az Actions futás hibás lépését. Ne küldd el a napló olyan részét, amely
  titkot tartalmazhat.
- A sikeres GitHub-feltöltés nem helyettesíti a böngészős próbát. A rendszer
  nem ellenőrzi automatikusan a játék minden funkcióját az éles webhelyen.
- Ha a feltöltés részben megtörtént, előbb vizsgáld meg a szerver állapotát;
  szükség esetén a [visszaállítási útmutató](../api/SETUP.hu.md) alapján a
  mentett frontendfájlokat állítsd vissza. A kampányt és privát fájlokat ne
  írd felül.
- A PHP API, a `zyrion-private/vendor`, a Composer és a MySQL külön frissítendő
  a [pályaszerkesztő](./level-editor.hu.md) és az
  [API-útmutató](../api/SETUP.hu.md) szerint. A korábbi általános FTP-példát,
  amely a teljes projektet vagy a `vendor` könyvtárat a webgyökérbe tölti,
  ehhez a projekthez ne használd.
