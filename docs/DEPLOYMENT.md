# Automatikus élesítés (CI/CD) GitHub Actions és Composer használatával

Ez a dokumentum leírja, hogyan automatizálható a PHP projekt élesítése osztott tárhelyre (pl. Netmask) úgy, hogy a `vendor` mappát nem tároljuk a GitHub repóban, hanem a GitHub szervere építi fel és tölti fel FTP-n keresztül.

---

## 1. Hogyan működik a folyamat?

1. **Kód feltöltése:** A fejlesztő feltölti a saját kódját, valamint a `composer.json` és `composer.lock` fájlokat a GitHubra (`git push`).
2. **GitHub Actions indítása:** A GitHub észleli a változást a `main` ágon, és elindít egy ideiglenes virtuális gépet.
3. **Build (Építés):** A virtuális gépen lefut a `composer install`, amely legenerálja a friss `vendor` mappát.
4. **Deploy (Feltöltés):** A rendszer FTP-n keresztül automatikusan átmásolja a kész fájlokat és a `vendor` mappát a tárhelyre.

---

## 2. Előkészületek a projektben

### A `.gitignore` fájl beállítása
A `vendor` mappát és a helyi konfigurációs fájlokat nem szabad feltölteni a GitHubra. A projekt gyökerében lévő `.gitignore` fájlnak tartalmaznia kell ezeket:

```gitignore
/vendor/
.env
```

> **Fontos:** A `composer.json` és a `composer.lock` fájlokat **FEL KELL TÖLTENI** a GitHubra, mert ezek alapján épül fel a `vendor` mappa!

### PHP verzió rögzítése a `composer.json`-ban
Annak érdekében, hogy a GitHub a tárhelyen futó PHP verzióval kompatibilis csomagokat telepítsen, érdemes rögzíteni a verziót a `composer.json` fájlban:

```json
{
    "config": {
        "platform": {
            "php": "8.2.0"
        }
    }
}
```

---

## 3. GitHub Secrets beállítása (Jelszavak védelme)

Az FTP jelszavakat soha nem írjuk bele közvetlenül a kódba. A GitHubon a következő helyen kell felvenni őket:

1. Nyisd meg a GitHub repódat.
2. Menj a **Settings** -> **Secrets and variables** -> **Actions** menüpontba.
3. Kattints a **New repository secret** gombra, és hozd létre az alábbi változókat:
   * `FTP_SERVER`: Az FTP szerver címe (pl. `ftp.sajatdomain.hu`)
   * `FTP_USERNAME`: Az FTP felhasználónév
   * `FTP_PASSWORD`: Az FTP jelszó

---

## 4. A GitHub Actions munkafolyamat létrehozása

Hozd létre a projektedben a `.github/workflows/deploy.yml` fájlt az alábbi tartalommal:

```yaml
name: Élesítés tárhelyre (Build & Deploy)

on:
  push:
    branches:
      - main # Akkor fut le, ha a main ágra push-olsz

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest

    steps:
      - name: 1. Kód letöltése a repóból
        uses: actions/checkout@v4

      - name: 2. PHP és Composer környezet beállítása
        uses: shivammathur/setup-php@v2
        with:
          php-version: '8.2' # Egyezzen meg a tárhely PHP verziójával!

      - name: 3. Függőségek telepítése (vendor építése)
        run: composer install --no-dev --optimize-autoloader

      - name: 4. Fájlok feltöltése FTP-n a szerverre
        uses: SamKirkland/FTP-Deploy-Action@v4.3.5
        with:
          server: \${{ secrets.FTP_SERVER }}
          username: \${{ secrets.FTP_USERNAME }}
          password: \${{ secrets.FTP_PASSWORD }}
          server-dir: /public_html/ # A tárhely webes gyökérkönyvtára
          exclude: |
            **/.git*
            **/.github/**
            **/README.md
```

---

## 5. Hasznos parancsok a mindennapi munkához

* **Új csomag telepítése helyileg:**
  ```bash
  composer require csomag/neve
  ```
* **Saját osztályok (PSR-4) autoload frissítése:**
  ```bash
  composer dump-autoload
  ```
* **Változások élesítése (feltöltés GitHubra, ami elindítja a szerverre töltést):**
  ```bash
  git add .
  git commit -m "Új funkció hozzáadva"
  git push origin main
  ```