# DD-MB – Clock View

---

- [English (EN)](#english)
- [Čeština (CZ)](#čeština)
- [Slovenčina (SK)](#slovenčina)
- [Polski (PL)](#polski)
- [Deutsch (DE)](#deutsch)
- [Magyar (HU)](#magyar)

---

## English

### Overview

The Clock View is a standalone, unauthenticated public page at `/clock`, intended for a dedicated screen. It is linked from the login screen as a fourth tab, next to **Dispatcher**, **Rosters**, and **Admin**.

The page shows one large model-time clock centred on the page, together with the current time speed (accelerator) and running/paused status, in the same style as the dispatcher header clock. While the model clock isn't running, it alternates every ~3 seconds between the actual time and a "PAUSED" label, just like the dispatcher header. The clock display turns green while the model clock is running.

A small icon in the top-left corner indicates the server connection state: green Wi-Fi icon when connected, red (pulsing) Wi-Fi-off icon when disconnected — the same signal as the dispatcher header's connection dot.

### Language and Theme

The page supports Dark/Light theme, toggled the same way as on the login screen. A language selector (CZ/SK/PL/DE/HU/EN) is available in the top-right corner, also matching the login screen, so the display language can be switched directly without a `?lang=` query parameter.

### Clock Admin Login

Next to the theme toggle buttons there is a delegated **Clock admin** login — a password-only login, separate from the main admin password. It grants access to:

- The model-clock controls (initial time, accelerator, start/pause).
- The TimeKeeper time-synchronisation controls (mode off/client/server, protocol MRclock/Cafebahn, multicast address/port, broadcast interval).

This allows granting clock control without sharing the full admin password. The clock-admin password is configurable in the Admin portal's password-settings section (see **ADMIN.md**).

> Unlike the regular admin session's short idle timeout, the clock-admin session never idle-times-out — it stays logged in indefinitely, persisted in the browser.

---

---

## Čeština

### Přehled

Zobrazení hodin je samostatná, neautentizovaná veřejná stránka na adrese `/clock`, určená pro vyhrazenou obrazovku. Je dostupná z přihlašovací obrazovky jako čtvrtá záložka, vedle **Dispatcher**, **Rosters** a **Admin**.

Stránka zobrazuje jedny velké modelové hodiny vystředěné na stránce, spolu s aktuální rychlostí modelového času (akcelerátor) a stavem běhu/pauzy, ve stejném stylu jako hodiny v záhlaví výpravčího. Dokud modelové hodiny neběží, střídá se zobrazení přibližně každé 3 sekundy mezi skutečným časem a štítkem „PAUSED", stejně jako v záhlaví výpravčího. Zobrazení hodin zezelená, pokud modelové hodiny běží.

Malá ikona v levém horním rohu ukazuje stav připojení k serveru: zelená ikona Wi-Fi při připojení, červená (pulzující) ikona odpojeného Wi-Fi při odpojení — stejný signál jako tečka stavu připojení v záhlaví výpravčího.

### Jazyk a motiv

Stránka podporuje tmavý/světlý motiv, přepínaný stejným způsobem jako na přihlašovací obrazovce. V pravém horním rohu stránky je k dispozici výběr jazyka (CZ/SK/PL/DE/HU/EN), rovněž shodný s přihlašovací obrazovkou, takže zobrazovací jazyk stránky lze přepnout přímo bez parametru `?lang=` v adrese.

### Přihlášení správce hodin

Vedle tlačítek pro přepínání motivu je k dispozici delegované přihlášení **Clock admin** – přihlášení pouze heslem, oddělené od hlavního hesla admina. Umožňuje přístup k:

- Ovládání modelových hodin (počáteční čas, akcelerátor, start/pauza).
- Ovládání synchronizace času TimeKeeper (režim vypnuto/client/server, protokol MRclock/Cafebahn, multicast adresa/port, interval vysílání).

Díky tomu lze udělit ovládání hodin bez sdílení celého hesla admina. Heslo správce hodin se nastavuje v sekci hesel administrátorského portálu (viz **ADMIN.md**).

> Na rozdíl od krátkého časového limitu nečinnosti běžné relace admina relace správce hodin nikdy nevyprší nečinností – zůstává trvale přihlášena, uložena v prohlížeči.

---

---

## Slovenčina

### Prehľad

Zobrazenie hodín je samostatná, neautentizovaná verejná stránka na adrese `/clock`, určená pre vyhradenú obrazovku. Je dostupná z prihlasovacej obrazovky ako štvrtá záložka, vedľa **Dispatcher**, **Rosters** a **Admin**.

Stránka zobrazuje jedny veľké modelové hodiny vycentrované na stránke, spolu s aktuálnou rýchlosťou modelového času (akcelerátor) a stavom behu/pauzy, v rovnakom štýle ako hodiny v záhlaví výpravcu. Kým modelové hodiny nebežia, zobrazenie sa strieda každé približne 3 sekundy medzi skutočným časom a štítkom „PAUSED", rovnako ako v záhlaví výpravcu. Zobrazenie hodín zozelenie, keď modelové hodiny bežia.

Malá ikona v ľavom hornom rohu ukazuje stav pripojenia k serveru: zelená ikona Wi-Fi pri pripojení, červená (pulzujúca) ikona odpojeného Wi-Fi pri odpojení — rovnaký signál ako bodka stavu pripojenia v záhlaví výpravcu.

### Jazyk a motív

Stránka podporuje tmavý/svetlý motív, prepínaný rovnako ako na prihlasovacej obrazovke. V pravom hornom rohu stránky je k dispozícii výber jazyka (CZ/SK/PL/DE/HU/EN), rovnako zhodný s prihlasovacou obrazovkou, takže zobrazovací jazyk stránky možno prepnúť priamo bez parametra `?lang=` v adrese.

### Prihlásenie správcu hodín

Vedľa tlačidiel na prepínanie motívu je k dispozícii delegované prihlásenie **Clock admin** – prihlásenie iba heslom, oddelené od hlavného hesla admina. Umožňuje prístup k:

- Ovládaniu modelových hodín (počiatočný čas, akcelerátor, štart/pauza).
- Ovládaniu synchronizácie času TimeKeeper (režim vypnuté/client/server, protokol MRclock/Cafebahn, multicast adresa/port, interval vysielania).

Vďaka tomu možno udeliť ovládanie hodín bez zdieľania celého hesla admina. Heslo správcu hodín sa nastavuje v sekcii hesiel administrátorského portálu (pozri **ADMIN.md**).

> Na rozdiel od krátkeho časového limitu nečinnosti bežnej relácie admina relácia správcu hodín nikdy nevyprší nečinnosťou – zostáva trvalo prihlásená, uložená v prehliadači.

---

---

## Polski

### Przegląd

Widok zegara to samodzielna, nieuwierzytelniona publiczna strona pod adresem `/clock`, przeznaczona na dedykowany ekran. Jest dostępny z ekranu logowania jako czwarta zakładka, obok **Dispatcher**, **Rosters** i **Admin**.

Strona pokazuje jeden duży zegar czasu modelowego wyśrodkowany na stronie, wraz z aktualną prędkością czasu modelowego (akcelerator) oraz stanem pracy/pauzy, w tym samym stylu co zegar w nagłówku dyżurnego. Dopóki zegar modelowy nie działa, wyświetlanie przełącza się co około 3 sekundy między rzeczywistym czasem a etykietą „PAUSED", podobnie jak w nagłówku dyżurnego. Wyświetlacz zegara zmienia kolor na zielony, gdy zegar modelowy działa.

Mała ikona w lewym górnym rogu pokazuje stan połączenia z serwerem: zielona ikona Wi-Fi przy połączeniu, czerwona (pulsująca) ikona braku Wi-Fi przy braku połączenia — ten sam sygnał co kropka stanu połączenia w nagłówku dyżurnego.

### Język i motyw

Strona obsługuje motyw ciemny/jasny, przełączany tak samo jak na ekranie logowania. W prawym górnym rogu strony dostępny jest wybór języka (CZ/SK/PL/DE/HU/EN), również zgodny z ekranem logowania, dzięki czemu język wyświetlania strony można zmienić bezpośrednio, bez parametru `?lang=` w adresie.

### Logowanie administratora zegara

Obok przycisków przełączania motywu dostępne jest delegowane logowanie **Clock admin** – logowanie wyłącznie hasłem, oddzielone od głównego hasła administratora. Daje ono dostęp do:

- Sterowania zegarem modelowym (czas startowy, akcelerator, start/pauza).
- Sterowania synchronizacją czasu TimeKeeper (tryb wyłączone/client/server, protokół MRclock/Cafebahn, adres/port multicast, interwał rozgłaszania).

Dzięki temu można przyznać sterowanie zegarem bez udostępniania pełnego hasła administratora. Hasło administratora zegara konfiguruje się w sekcji ustawień haseł portalu administratora (patrz **ADMIN.md**).

> W przeciwieństwie do krótkiego limitu bezczynności zwykłej sesji administratora, sesja administratora zegara nigdy nie wygasa z powodu bezczynności – pozostaje zalogowana bezterminowo, zapisana w przeglądarce.

---

---

## Deutsch

### Übersicht

Die Uhrenansicht ist eine eigenständige, nicht authentifizierte öffentliche Seite unter `/clock`, gedacht für einen dedizierten Bildschirm. Sie ist über den Login-Bildschirm als vierte Registerkarte neben **Dispatcher**, **Rosters** und **Admin** erreichbar.

Die Seite zeigt eine große, zentrierte Modellzeit-Uhr zusammen mit der aktuellen Zeitgeschwindigkeit (Beschleuniger) und dem Status (läuft/pausiert), im gleichen Stil wie die Uhr in der Kopfzeile des Fahrdienstleiters. Solange die Modelluhr nicht läuft, wechselt die Anzeige alle ~3 Sekunden zwischen der tatsächlichen Zeit und der Beschriftung „PAUSED", genau wie in der Kopfzeile des Fahrdienstleiters. Die Uhrenanzeige wird grün, während die Modelluhr läuft.

Ein kleines Symbol oben links zeigt den Serververbindungsstatus an: grünes Wi-Fi-Symbol bei bestehender Verbindung, rotes (pulsierendes) Wi-Fi-Aus-Symbol bei getrennter Verbindung — dasselbe Signal wie der Verbindungspunkt in der Kopfzeile des Fahrdienstleiters.

### Sprache und Design

Die Seite unterstützt das dunkle/helle Design, umschaltbar auf dieselbe Weise wie auf dem Login-Bildschirm. Oben rechts auf der Seite steht eine Sprachauswahl (CZ/SK/PL/DE/HU/EN) zur Verfügung, ebenfalls wie auf dem Login-Bildschirm, sodass die Anzeigesprache der Seite direkt umgeschaltet werden kann, ohne den Parameter `?lang=` zu verwenden.

### Uhren-Admin-Login

Neben den Design-Umschaltflächen gibt es ein delegiertes **Clock admin**-Login – ein reines Passwort-Login, getrennt vom Haupt-Admin-Passwort. Es gewährt Zugriff auf:

- Die Modelluhr-Steuerung (Startzeit, Beschleuniger, Start/Pause).
- Die TimeKeeper-Zeitsynchronisations-Steuerung (Modus Aus/Client/Server, Protokoll MRclock/Cafebahn, Multicast-Adresse/-Port, Broadcast-Intervall).

Dadurch kann die Uhrensteuerung freigegeben werden, ohne das vollständige Admin-Passwort zu teilen. Das Uhren-Admin-Passwort wird im Abschnitt Passwörter des Admin-Portals konfiguriert (siehe **ADMIN.md**).

> Anders als bei der kurzen Inaktivitäts-Zeitüberschreitung der normalen Admin-Sitzung läuft die Uhren-Admin-Sitzung nie durch Inaktivität ab – sie bleibt dauerhaft angemeldet und wird im Browser gespeichert.

---

---

## Magyar

### Áttekintés

Az Óranézet egy önálló, hitelesítés nélküli nyilvános oldal a `/clock` címen, dedikált kijelzőhöz szánva. A bejelentkezési képernyőről negyedik fülként érhető el, a **Dispatcher**, **Rosters** és **Admin** mellett.

Az oldal egy nagy, az oldalon középre igazított modellidő-órát mutat, az aktuális időgyorsítással (akcelerátor) és a futó/szüneteltetett állapottal együtt, ugyanabban a stílusban, mint a forgalomirányító fejléc órája. Amíg a modellóra nem fut, a kijelző kb. 3 másodpercenként váltakozik a tényleges idő és egy „PAUSED" felirat között, ugyanúgy, mint a forgalomirányító fejlécben. Az óra kijelzése zöldre vált, amíg a modellóra fut.

A bal felső sarokban egy kis ikon mutatja a szerverkapcsolat állapotát: zöld Wi-Fi ikon csatlakozva, piros (villogó) kikapcsolt Wi-Fi ikon megszakadt kapcsolat esetén — ugyanaz a jelzés, mint a forgalomirányító fejlécének kapcsolat-pontja.

### Nyelv és téma

Az oldal támogatja a sötét/világos témát, amely ugyanúgy kapcsolható, mint a bejelentkezési képernyőn. Az oldal jobb felső sarkában nyelvválasztó (CZ/SK/PL/DE/HU/EN) érhető el, szintén megegyezően a bejelentkezési képernyővel, így az oldal megjelenítési nyelve közvetlenül, `?lang=` paraméter nélkül is átváltható.

### Óra-adminisztrátori bejelentkezés

A téma váltógombok mellett elérhető egy delegált **Clock admin** bejelentkezés – egy csak jelszavas bejelentkezés, amely elkülönül a fő admin jelszótól. Hozzáférést biztosít:

- A modellóra vezérléséhez (kezdési idő, akcelerátor, start/szünet).
- A TimeKeeper időszinkronizálási vezérléséhez (mód ki/client/server, protokoll MRclock/Cafebahn, multicast cím/port, sugárzási intervallum).

Ez lehetővé teszi az óra vezérlésének átengedését anélkül, hogy a teljes admin jelszót meg kellene osztani. Az óra-adminisztrátori jelszó az admin portál jelszóbeállítási szakaszában konfigurálható (lásd **ADMIN.md**).

> A szokásos admin munkamenet rövid tétlenségi időkorlátjával ellentétben az óra-adminisztrátori munkamenet soha nem jár le tétlenség miatt – korlátlan ideig bejelentkezve marad, a böngészőben tárolva.
