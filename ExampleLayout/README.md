# Example layout

---

- [English (EN)](#english)
- [Čeština (CZ)](#čeština)
- [Slovenčina (SK)](#slovenčina)
- [Polski (PL)](#polski)
- [Deutsch (DE)](#deutsch)
- [Magyar (HU)](#magyar)

---

## English

A sample layout is included to demonstrate the application's features. It contains the basic train types. Its structure is shown below.

```mermaid
flowchart TD
    A[Beginning Technical Station] --> B[Stop]
    B --> C[First Station]
    C --> D[Split]
    D --> E[Freight Stop]
    D --> F[Freight Station]
    F --> F1[Huge Technical Station]
    E --> E1[Branch Station]
    E1 --> E2[End Station]
    E1 --> E12[Small Technical Station]
```

The sample layout includes a **[GTM file](./example_layout_en.gtm)** for Grafikon and the necessary **[exported outputs](./)** from Grafikon for DD-MB.

### Creating Grafikon Outputs for DD-MB

> [!IMPORTANT]
> As DD-MB is still in early development, we have not yet contacted the author of **[Grafikon](https://github.com/jub77/grafikon)** to request that DD-MB outputs be included in the standard version of the application.

To create DD-MB outputs, add the corresponding templates to Grafikon using the patch. The **[extras](../extras)** folder contains the necessary templates and scripts.

**Windows** – Run `apply_patch_gui.bat` and select the Grafikon installation folder.

**Linux/macOS** – Run `./apply_patch.sh "<path to Grafikon>"`, for example `./apply_patch.sh ~/Grafikon/`.

**Adding outputs:**

- Start Grafikon, load the GTM file, open **Outputs → Outputs…**, and click the green `+` button on the right.
- Select from the template list:
  - `text: DD-MB - Station timetables to CSV` – Required: exports station timetables.
  - `text: DD-MB - Station configuration to JSON` – Optional: exports the network for configuring blocks between stations.
  - `text: DD-MB - Driver circulations to JSON` – Optional: exports rosters.

After creating the outputs, follow the **[initial setup guide](../docs/INITIAL_SETUP.md)**.

---

## Čeština

Pro jednoduchou ukázku funkcí je přiloženo vzorové kolejiště, které obsahuje základní typy vlaků. Níže je znázorněno jeho schéma.

```mermaid
flowchart TD
    A[Počáteční skryťák] --> B[Zastávka]
    B --> C[První stanice]
    C --> D[Odbočka]
    D --> E[Zastávka s nákladištěm]
    D --> F[Nákladní stanice]
    F --> F1[Velký koncový skryťák]
    E --> E1[Odbočná stanice]
    E1 --> E2[Koncová stanice]
    E1 --> E12[Malý koncový skryťák]
```

Součástí vzorového kolejiště je **[soubor GTM](./example_layout_cz.gtm)** pro Grafikon a potřebné **[exportované výstupy](./)** z Grafikonu pro DD-MB.

### Vytvoření výstupů z Grafikonu pro DD-MB

> [!IMPORTANT]
> Protože je DD-MB stále v rané fázi vývoje, zatím jsme nekontaktovali autora **[Grafikonu](https://github.com/jub77/grafikon)** s žádostí o přidání výstupů pro DD-MB do základní verze programu.

Pro vytvoření výstupů pro DD-MB je potřeba do Grafikonu přidat příslušné šablony pomocí patche. Ve složce **[extras](../extras)** se nacházejí potřebné šablony a skripty.

**Windows** – Spusťte `apply_patch_gui.bat` a vyberte instalační složku Grafikonu.

**Linux/macOS** – Spusťte `./apply_patch.sh "<cesta ke Grafikonu>"`, např. `./apply_patch.sh ~/Grafikon/`.

**Přidání výstupů:**

- Po spuštění Grafikonu a načtení souboru GTM otevřete nabídku **Výstupy → Výstupy…** a klikněte na zelené tlačítko `+` na pravé straně.
- Ze seznamu šablon vyberte:
  - `text: DD-MB - Jízdní řády stanic do CSV` – Povinné: exportuje staniční listy.
  - `text: DD-MB - Nastavení stanic do JSON` – Volitelné: exportuje síť pro nastavení bloků mezi stanicemi.
  - `text: DD-MB - Oběhy strojvedoucích do JSON` – Volitelné: exportuje turnusy.

Po vytvoření výstupů pokračujte podle **[návodu k prvnímu nastavení](../docs/INITIAL_SETUP.md)**.

---

## Slovenčina

Na jednoduchú ukážku funkcií je priložené vzorové koľajisko, ktoré obsahuje základné typy vlakov. Nižšie je znázornená jeho schéma. Pre slovenčinu sa používa český súbor GTM a schéma s českými názvami.

```mermaid
flowchart TD
    A[Počáteční skryťák] --> B[Zastávka]
    B --> C[První stanice]
    C --> D[Odbočka]
    D --> E[Zastávka s nákladištěm]
    D --> F[Nákladní stanice]
    F --> F1[Velký koncový skryťák]
    E --> E1[Odbočná stanice]
    E1 --> E2[Koncová stanice]
    E1 --> E12[Malý koncový skryťák]
```

Súčasťou vzorového koľajiska je **[súbor GTM](./example_layout_cz.gtm)** pre Grafikon a potrebné **[exportované výstupy](./)** z Grafikonu pre DD-MB.

### Vytvorenie výstupov z Grafikonu pre DD-MB

> [!IMPORTANT]
> Keďže je DD-MB stále v ranej fáze vývoja, zatiaľ sme nekontaktovali autora **[Grafikonu](https://github.com/jub77/grafikon)** so žiadosťou o pridanie výstupov pre DD-MB do základnej verzie programu.

Na vytvorenie výstupov pre DD-MB je potrebné do Grafikonu pridať príslušné šablóny pomocou patchu. V priečinku **[extras](../extras)** sa nachádzajú potrebné šablóny a skripty.

**Windows** – Spustite `apply_patch_gui.bat` a vyberte inštalačný priečinok Grafikonu.

**Linux/macOS** – Spustite `./apply_patch.sh "<cesta ku Grafikonu>"`, napr. `./apply_patch.sh ~/Grafikon/`.

**Pridanie výstupov:**

- Po spustení Grafikonu a načítaní súboru GTM otvorte ponuku **Výstupy → Výstupy…** a kliknite na zelené tlačidlo `+` na pravej strane.
- Zo zoznamu šablón vyberte:
  - `text: DD-MB - Cestovné poriadky staníc do CSV` – Povinné: exportuje staničné listy.
  - `text: DD-MB - Nastavenie staníc do JSON` – Voliteľné: exportuje sieť na nastavenie blokov medzi stanicami.
  - `text: DD-MB - Obiehy rušňovodičov do JSON` – Voliteľné: exportuje turnusy.

Po vytvorení výstupov pokračujte podľa **[návodu na prvé nastavenie](../docs/INITIAL_SETUP.md)**.

---

## Polski

Dołączono przykładowy układ makiety, który prezentuje funkcje aplikacji i zawiera podstawowe typy pociągów. Poniżej przedstawiono jego schemat. W polskiej wersji dokumentacji używany jest angielski plik GTM i schemat z angielskimi nazwami.

```mermaid
flowchart TD
    A[Beginning Technical Station] --> B[Stop]
    B --> C[First Station]
    C --> D[Split]
    D --> E[Freight Stop]
    D --> F[Freight Station]
    F --> F1[Huge Technical Station]
    E --> E1[Branch Station]
    E1 --> E2[End Station]
    E1 --> E12[Small Technical Station]
```

Przykładowy układ zawiera **[plik GTM](./example_layout_en.gtm)** dla Grafikonu oraz niezbędne **[wyeksportowane pliki](./)** z Grafikonu dla DD-MB.

### Tworzenie plików wyjściowych z Grafikonu dla DD-MB

> [!IMPORTANT]
> Ponieważ DD-MB jest nadal na wczesnym etapie rozwoju, nie skontaktowaliśmy się jeszcze z autorem **[Grafikonu](https://github.com/jub77/grafikon)** z prośbą o dodanie szablonów wyjściowych dla DD-MB do standardowej wersji programu.

Aby utworzyć pliki wyjściowe dla DD-MB, należy dodać odpowiednie szablony do Grafikonu za pomocą poprawki. Folder **[extras](../extras)** zawiera potrzebne szablony i skrypty.

**Windows** – Uruchom `apply_patch_gui.bat` i wybierz folder instalacyjny Grafikonu.

**Linux/macOS** – Uruchom `./apply_patch.sh "<ścieżka do Grafikonu>"`, np. `./apply_patch.sh ~/Grafikon/`.

**Dodawanie plików wyjściowych:**

- Uruchom Grafikon, wczytaj plik GTM, otwórz menu **Wyjścia → Wyjścia…** i kliknij zielony przycisk `+` po prawej stronie.
- Z listy szablonów wybierz:
  - `text: DD-MB - Rozkłady jazdy stacji do CSV` – Wymagane: eksportuje stacyjne rozkłady jazdy.
  - `text: DD-MB - Ustawienia stacji w formacie JSON` – Opcjonalne: eksportuje sieć do konfiguracji bloków między stacjami.
  - `text: DD-MB - Obiegi maszynistów do JSON` – Opcjonalne: eksportuje obiegi.

Po utworzeniu plików wyjściowych postępuj zgodnie z **[instrukcją pierwszej konfiguracji](../docs/INITIAL_SETUP.md)**.

---

## Deutsch

Eine Beispielanlage veranschaulicht die Funktionen der Anwendung und enthält die grundlegenden Zugtypen. Ihr Aufbau ist unten dargestellt. Für die deutsche Dokumentation werden die englische GTM-Datei und das Diagramm mit englischen Namen verwendet.

```mermaid
flowchart TD
    A[Beginning Technical Station] --> B[Stop]
    B --> C[First Station]
    C --> D[Split]
    D --> E[Freight Stop]
    D --> F[Freight Station]
    F --> F1[Huge Technical Station]
    E --> E1[Branch Station]
    E1 --> E2[End Station]
    E1 --> E12[Small Technical Station]
```

Die Beispielanlage enthält eine **[GTM-Datei](./example_layout_en.gtm)** für Grafikon und die erforderlichen **[exportierten Ausgaben](./)** aus Grafikon für DD-MB.

### Grafikon-Ausgaben für DD-MB erstellen

> [!IMPORTANT]
> Da sich DD-MB noch in einer frühen Entwicklungsphase befindet, haben wir den Autor von **[Grafikon](https://github.com/jub77/grafikon)** noch nicht gebeten, die DD-MB-Ausgaben in die Standardversion des Programms aufzunehmen.

Um DD-MB-Ausgaben zu erstellen, müssen die entsprechenden Vorlagen mit dem Patch zu Grafikon hinzugefügt werden. Der Ordner **[extras](../extras)** enthält die benötigten Vorlagen und Skripte.

**Windows** – Starten Sie `apply_patch_gui.bat` und wählen Sie den Installationsordner von Grafikon aus.

**Linux/macOS** – Führen Sie `./apply_patch.sh "<Pfad zu Grafikon>"` aus, z. B. `./apply_patch.sh ~/Grafikon/`.

**Ausgaben hinzufügen:**

- Starten Sie Grafikon, laden Sie die GTM-Datei, öffnen Sie **Ausgaben → Ausgaben…** und klicken Sie rechts auf die grüne Schaltfläche `+`.
- Wählen Sie aus der Vorlagenliste:
  - `text: DD-MB - Fahrpläne der Stationen zu CSV` – Erforderlich: exportiert die Stationsfahrpläne.
  - `text: DD-MB - Stationseinstellungen in JSON` – Optional: exportiert das Netz zur Konfiguration der Blöcke zwischen den Stationen.
  - `text: DD-MB - Fahrerumlaufpläne zu JSON` – Optional: exportiert die Umlaufpläne.

Folgen Sie nach dem Erstellen der Ausgaben der **[Anleitung zur Ersteinrichtung](../docs/INITIAL_SETUP.md)**.

---

## Magyar

Az alkalmazás funkcióinak bemutatásához egy mintaterepasztalt mellékeltünk, amely az alapvető vonattípusokat tartalmazza. Felépítését az alábbi ábra mutatja. A magyar dokumentáció az angol GTM-fájlt és az angol nevű állomásokat tartalmazó ábrát használja.

```mermaid
flowchart TD
    A[Beginning Technical Station] --> B[Stop]
    B --> C[First Station]
    C --> D[Split]
    D --> E[Freight Stop]
    D --> F[Freight Station]
    F --> F1[Huge Technical Station]
    E --> E1[Branch Station]
    E1 --> E2[End Station]
    E1 --> E12[Small Technical Station]
```

A mintaterepasztal tartalmazza a Grafikonhoz szükséges **[GTM-fájlt](./example_layout_en.gtm)** és a Grafikonból a DD-MB számára **[exportált kimeneti fájlokat](./)**.

### Grafikon-kimenetek létrehozása a DD-MB számára

> [!IMPORTANT]
> Mivel a DD-MB még a fejlesztés korai szakaszában van, egyelőre nem kerestük meg a **[Grafikon](https://github.com/jub77/grafikon)** szerzőjét azzal a kéréssel, hogy a DD-MB-kimenetek bekerüljenek a program alapverziójába.

A DD-MB-kimenetek létrehozásához a javítócsomag segítségével hozzá kell adni a megfelelő sablonokat a Grafikonhoz. Az **[extras](../extras)** mappa tartalmazza a szükséges sablonokat és szkripteket.

**Windows** – Indítsa el az `apply_patch_gui.bat` fájlt, és válassza ki a Grafikon telepítési mappáját.

**Linux/macOS** – Futtassa a `./apply_patch.sh "<Grafikon elérési útja>"` parancsot, például: `./apply_patch.sh ~/Grafikon/`.

**Kimenetek hozzáadása:**

- Indítsa el a Grafikont, töltse be a GTM-fájlt, nyissa meg a **Kimenetek → Kimenetek…** menüt, majd kattintson a jobb oldali zöld `+` gombra.
- A sablonlistából válassza ki:
  - `text: DD-MB - Állomási menetrendek CSV-be` – Kötelező: exportálja az állomási menetrendeket.
  - `text: DD-MB - Állomásbeállítások JSON-ba konvertálása` – Opcionális: exportálja a hálózatot az állomások közötti blokkok beállításához.
  - `text: DD-MB - Vezények JSON-ba` – Opcionális: exportálja a vezényeket.

A kimenetek létrehozása után kövesse a **[kezdeti beállítás útmutatóját](../docs/INITIAL_SETUP.md)**.
