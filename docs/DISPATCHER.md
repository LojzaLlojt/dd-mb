# DD-MB - Dispatcher

---

- [English (EN)](#english)
- [Čeština (CZ)](#čeština)
- [Slovenčina (SK)](#slovenčina)
- [Polski (PL)](#polski)
- [Deutsch (DE)](#deutsch)
- [Magyar (HU)](#magyar)

---

## English

### Table of Contents

- [Basic View](#basic-view)
- [Blocks](#blocks)
- [Adding Train to Layout](#adding-train-to-layout)
- [Incoming Trains](#incoming-trains)
- [Operating Trains in Station](#operating-trains-in-station)
- [Removing Trains](#removing-trains)
- [Pass-Through Trains](#pass-through-trains)
- [Rejected Train Offers](#rejected-train-offers)
- [Train Notes](#train-notes)
- [Automatic Train Assignment](#automatic-train-assignment)
- [Extra Train](#extra-train)
- [Display Train Drivers](#display-train-drivers)
- [Graphical Timetables](#graphical-timetables)
- [Departure Board](#departure-board)
- [Active on Top](#active-on-top)
- [Station Log](#station-log)
- [Messaging](#messaging)

---

### Basic View

The screenshot below shows the default dispatcher view in DD-MB.

**Main screen:**

![image](./images/dispatcher/dispatcher_init_view.png "Default view")

Highlighted areas:

- **Graphical timetables** — Opens a graphical timetable (SVG) if one has been imported by the admin.
- **Messaging centre** — Instant messaging between stations or broadcast message to all stations.
- **Model time** — Current model time, shown larger and centred in the header. Displays `00:00` when no time source is active. While paused, it alternates every ~3 seconds between the actual time and a "PAUSED" label so the header still looks "live".
- **Burger menu** — Additional options and settings for the dispatcher view.
- **Blocks** — Route blocks to adjacent stations on the left and right side of the dispatcher's station.
- **Add train** — Adds a train to the layout. Used primarily at hidden stations or at stations adjacent to an automatic hidden station.
- **Action banner** — Appears when a train or train unit requires dispatcher attention (e.g. incoming offer, departure pending).
- **Connection status** — A small dot next to the model time indicates the server connection state: green when connected, red (blinking) when disconnected.

**Burger menu:**

![image](./images/dispatcher/dispatcher_burger_menu.png "Burger Menu")

Burger menu options:

| Option | Description |
|---|---|
| **Add extra train** | Adds a train to the layout without restrictions. For special or emergency situations. |
| **Departure board** | Opens a live departure board for this station in a new window — shows upcoming/active trains with destination, direction, departure time and track. |
| **Speed** | Shows the model clock's current time speed (accelerator) and running/paused status. |
| **Language** | Switches the dispatcher view language. |
| **Text size** | Adjusts font size for readability. |
| **Row colors** | Customises background highlight colours for incoming and stationed trains. |
| **Notification sound** | Selects the alert sound played when an incoming train offer arrives. |
| **Theme** | Switches between Dark (default) and Light theme. |
| **Show Assignments** | Toggles display of assigned driver names per train (requires the Turnusy/Rosters feature). |
| **Active on top** | Toggles sorting "active on top". |
| **Reset sort order** | Shown only when "Active on top" is enabled. Restores the manual ordering of active trains to the default departure-time order. |
| **Departed trains delimiter** | Only usable when "Active on top" is enabled. Draws a thick bottom border under the last train that has already departed its originating station and had its arrival confirmed at the next station, making it easy to see at a glance where completed trains end and still-active ones begin. Enabled by default. |
| **Hide completed trains** | Only usable when "Active on top" is enabled. When enabled, the table header's **↕** (collapse) button hides completed trains (removed from layout or confirmed arrived at the next station) entirely instead of just collapsing their rows. |
| **Automatic train assignment** | When a train's circulation is permanently ended at its own terminus and its notes reference a follow-on train using the same locomotive/consist (e.g. "HV: HV_PN6 na Pn 42001 (0:41)"), that follow-on train is automatically added to the layout at the same station, inheriting the ended train's actual track — no manual "Add" needed. Detection works regardless of the notes' language. Enabled by default. |
| **About** | Shows app version and information. |
| **Log off** | Returns to the station selection screen. |

**Dispatcher table:**

![image](./images/dispatcher/dispatcher_train_table.png "Train table")

Columns from left to right:

| Column | Description |
|---|---|
| **+** | Add train to layout. Essential for hidden stations and stations adjacent to automatic hidden stations. |
| **From** | Previous station the train comes from. |
| **Train** | Train name. If Turnusy/Rosters are enabled, the assigned driver name is shown in brackets. |
| **Track** | Platform/track number from Grafikon. Editable while the train is active — select from the station's configured track list, or type a custom value if none is configured. For reference only — does not affect train movement logic. |
| **Arrival** | Scheduled arrival time. Click to confirm train arrival at this station. |
| **Departure** | Scheduled departure time. Click to confirm train departure from this station. |
| **Currently at** | Last station where the train's arrival was confirmed. |
| **To** | Next station the train is heading to. |
| **Offer** | Offer or retract button. Appears once the train is stationed or an offer has been sent. |
| **↕** | Collapse/expand button. In the table header it collapses all processed trains (or hides them entirely if "Hide completed trains" is enabled under "Active on top"); on a train row it collapses that individual row. |

---

### Blocks

Route blocks represent the physical track sections between adjacent stations. They are displayed below the header on the left and right side.

![image](./images/dispatcher/dispatcher_block_overview.png "Block overview")

The left/right positioning reflects the physical layout of the line and is configured per station in the Admin portal. Each block shows:

- Adjacent station name.
- Train name and directional arrow (when a train is offered or occupying the block).
- Block state (colour).
- Direct message input to send a message to the adjacent station.
- Bell icon — rings an alert at the adjacent station (available when the block is occupied).

**Block colours:**

| Colour | Meaning |
| --- | --- |
| 🟢 Green | Block is free. |
| 🟡 Yellow | A train offer is pending (waiting for acceptance). |
| 🔴 Red | Offer was accepted — block is occupied by a train. |

**Directional arrows** on a train entry indicate the train's direction of travel relative to this station:

- Arrow pointing **into** the station = incoming train.
- Arrow pointing **away** from the station = outgoing train.

**Multi-track blocks** display a track number for each slot when a section has more than one track:

![image](./images/dispatcher/dispatcher_multitrack_blocks.png "Multi-track block")

**Reordering blocks:**

Blocks can be rearranged by drag and drop. A blue border highlights the drop target position. Blocks can be reordered both horizontally (side by side) and vertically (stacked rows).

![image](./images/dispatcher/dispatcher_blocks_order.gif "Block reorder")

**Offered state** — block turns yellow, train name and directional arrow appear, and a bell icon is shown so the dispatcher can alert the adjacent station if needed:

![image](./images/dispatcher/dispatcher_block_offered.png "Offered train in block")

**Accepted state** — block turns red, train keeps yellow as it's still stationed. All other information remains the same as offered state:

![image](./images/dispatcher/dispatcher_block_accepted.png "Accepted train in block")

**Dispatched state** — block is red, train name turns red once departure is confirmed:

![image](./images/dispatcher/dispatcher_block_departed.png "Departed train in block")

---

### Adding Train to Layout

Click the **+** button in the train table to add a train to the layout.

![image](./images/dispatcher/dispatcher_add_train.png "Adding train to layout")

Once added, the train appears in the station view with appropriate highlighting. The **+** button disappears for that train at all other stations — a train can only be added once.

![image](./images/dispatcher/dispatcher_added_train.png "Added train to layout")

> [!IMPORTANT]
> If you add a train at a station other than its scheduled origin, a confirmation prompt will appear. Adding a train away from its origin may break its circulation. Use this only when necessary.

![image](./images/dispatcher/dispatcher_added_train_warning.png "Confirmation when adding outside origin")

---

### Incoming Trains

When an adjacent station offers a train, an audio alert plays, the train row is highlighted, and the adjacent route block turns yellow. The dispatcher must either accept or decline the offer.

![image](./images/dispatcher/dispatcher_incomming_train.png "Incoming train offer")

If declining, the dispatcher must provide a reason.

![image](./images/dispatcher/dispatcher_rejecting_offered_train.png "Rejecting an offer")

When the offer is accepted:

- The adjacent route block turns red.
- If the train has already departed the adjacent station (or is en route), the **arrival time** turns green and becomes clickable. Clicking it confirms the train's arrival at this station.
- If the train has not yet departed, the offer can still be retracted using the minus (−) button.
- The track the train will arrive on can be pre-selected before it physically arrives; the pre-selected track is applied automatically the moment arrival is confirmed.

![image](./images/dispatcher/dispatcher_accepted_train.png "Accepted offer")

Once accepted, if the train is still at the adjacent station, it is also possible to immediately forward the offer to the next station — see [Pass-Through Trains](#pass-through-trains).

> [!NOTE]
> DD-MB is not an interlocking system. The software does not prevent a second train from being offered into an occupied block. Dispatchers are responsible for safe operation.

**Incoming offer out of view:**

If the offered train is not visible in the current scroll position, a yellow alert banner appears with the train details and a scroll direction arrow. Clicking the banner centres the view on that train.

![image](./images/dispatcher/dispatcher_incomming_train_alert.png "Incoming train alert banner")

Alternatively, clicking the train name directly in the yellow route block scrolls to the train row.

![image](./images/dispatcher/dispatcher_incomming_train_block_scroll.png "Clickable train name in block")

---

### Operating Trains in Station

When a train's arrival is confirmed, its row background changes to the stationed colour. Two actions are available:

- **>** — Offer the train to the next station.
- **✕** — Remove the train from the layout.

![image](./images/dispatcher/dispatcher_train_in_station.png "Train in station")

Clicking **>** offers the train to the adjacent station. The route block turns yellow while waiting for the adjacent dispatcher to respond.

> [!TIP]
> If the adjacent dispatcher does not respond, click the bell icon in the route block to trigger a sound alert at their station. The dispatcher will also be notified by a banner.
> ![image](./images/dispatcher/dispatcher_incomming_alert.png "Incoming alert")

The offer can be retracted at any time before the train departs by clicking the minus (−) button in the Offer column. To confirm departure, click the highlighted departure time.

![image](./images/dispatcher/dispatcher_offered_train.png "Offered train awaiting acceptance")

If the train has already been dispatched and is occupying the block, it may still be retracted until the adjacent station confirms arrival. The retract button appears as a back-arrow (↩) in the Offer column.

![image](./images/dispatcher/dispatcher_retract_train.png "Retracting a dispatched train")

---

### Removing Trains

Trains can be removed from the layout by clicking the **✕** button.

- **At a terminus station** — the train is permanently removed; its circulation is considered complete. The train cannot be re-added until a layout reset is performed in the Admin portal.
- **At any other station** — a dialog asks whether the removal should be permanent. Permanent removal is unchecked by default. Use permanent removal only in exceptional circumstances (e.g. locomotive failure). To remove a train mid-route, you must provide the *removal* password configurable in the Admin portal. By default it matches the admin password.

If **Automatic train assignment** is enabled in the burger menu and the ended train's notes reference a follow-on train using the same locomotive/consist (see [Train Notes](#train-notes)), that follow-on train is automatically added to the layout at this same station the moment circulation ends, inheriting the actual track just vacated.

---

### Pass-Through Trains

A pass-through occurs when a train is forwarded to the next station before it physically arrives. This is useful for express or non-stopping trains.

When the offer from an adjacent station is accepted and the train has not yet arrived, clicking the offer (**>**) button immediately forwards the offer to the next station. The departure time is highlighted in a distinct colour to distinguish pass-through from standard departures. Clicking that departure time simultaneously confirms arrival and departure.

![image](./images/dispatcher/dispatcher_pass_through_train.png "Pass-through train")

---

### Rejected Train Offers

If an adjacent station rejects a train offer, a small **ℹ** button appears next to the offer button on the train row. Clicking it shows the reason provided by the rejecting dispatcher.

![image](./images/dispatcher/dispatcher_rejected_train.png "Rejected train")

![image](./images/dispatcher/dispatcher_retract_details_train.png "Rejection reason details")

---

### Train Notes

Some stations require special operations for certain trains — freight preparation, locomotive changes, uncoupling, etc. When such a note exists (imported from Grafikon), an info (**ℹ**) icon appears on the train row. Clicking it shows the full note. The popup can also be closed with the **Esc** key, in addition to the close button.

![image](./images/dispatcher/dispatcher_train_info.png "Train note indicator")

![image](./images/dispatcher/dispatcher_train_info_details.png "Train note details")

---

### Automatic Train Assignment

![image](./images/dispatcher/dispatcher_automatic_train_assignment.png "Automatic train assignment")

Available in the burger menu as **Automatic train assignment** (enabled by default). When a train's circulation is permanently ended at its own terminus — by removing it (**✕**) or confirming its final departure — and its notes (see [Train Notes](#train-notes)) reference a follow-on train using the same locomotive/consist (e.g. "HV: HV_PN6 na Pn 42001 (0:41)"), that follow-on train is automatically added to the layout at the same station, inheriting the ended train's actual track. No manual "Add" or track re-entry is needed.

Detection is language-independent: it recognizes the train ID + departure time pattern itself rather than a specific connector word, so it works regardless of which language the notes are written in.

If the follow-on train isn't yet available at that exact moment (e.g. not yet present in the imported layout), its track is still queued so a subsequent manual or automatic add picks it up; if it is already active elsewhere, it is left untouched.

This is a dispatcher-only setting, toggled per-browser from the burger menu. The Simplified (driver) view has no toggle for it and treats it as **disabled** by default there, even though the same underlying feature is available when triggered from that view.

---

### Extra Train

An extra train is a train added to the layout outside the normal schedule — with no restrictions on timing or origin. Use this for special or emergency situations.

Open the burger menu and select **Add extra train**. Enter the train number and click **Add**.

![image](./images/dispatcher/dispatcher_add_extra_train.png "Add extra train")

The extra train appears at the top of the train list at the current model time.

![image](./images/dispatcher/dispatcher_extra_train.png "Extra train in the list")

It can be offered to any adjacent station like any other train.

![image](./images/dispatcher/dispatcher_extra_train_offer.png "Offering an extra train")

---

### Display Train Drivers

If the Turnusy/Rosters feature is configured, each train can have an assigned driver. To show driver names in the dispatcher view, open the burger menu and enable **Show assignments**.

![image](./images/dispatcher/dispatcher_show_assignments.png "Show assignments toggle")

When enabled, the assigned driver's name appears next to the train name in the train list.

![image](./images/dispatcher/dispatcher_train_driver.png "Assigned driver shown next to train name")

The toggle is off by default.

---

### Graphical Timetables

If SVG timetables have been imported by the admin, they can be opened from the dispatcher view by clicking the **Open timetable** button in the header.

![image](./images/dispatcher/dispatcher_graphical_timetables.png "Opening the timetable list")

A list of available timetables appears. Select one to open it in a new window.

![image](./images/dispatcher/dispatcher_graphical_timetable_overview.png "Graphical timetable view")

If the timetable contains the current station, it is highlighted automatically. Use the zoom bar to enlarge the image. If model time is active, a current-time marker can be toggled for easier orientation.

You can always click on train name in dispatcher view. This action will highlight selected train in graphical timetable view.

---

### Departure Board

Every station has a live **departure board**, opened from the burger menu's **Departure board** option. It opens in a new browser window/tab and shows the station's upcoming trains: Train ID, End station, Direction (next station), Actually in (the station the train is currently physically at, same value as the dispatcher view's "Last" column — blank if not yet in the layout), Departure time and Track (shown only once the train is actually in the station).

Trains currently in the station are always listed first, followed by the remaining trains sorted by scheduled departure time — a train keeps its top position while it is offered or accepted to the next station, and only drops off the board once it has actually departed. Trains terminating at the displayed station are never listed, since they never depart from there. The board updates live as trains arrive, depart or are reassigned — no manual refresh is needed. It does not require a login, so it is suitable for a dedicated screen or a second monitor at the station.

---

### Active on Top

By default, trains are sorted by departure time as exported from Grafikon. In larger stations it can be useful to keep active trains at the top of the list. Enable **Active on top** from the burger menu to sort the train list into three groups, top to bottom: **completed**, **active**, **upcoming** — each group still sorted internally by departure time.

![image](./images/dispatcher/dispatcher_active_on_top_menu.png "Active on top")

When enabled, small up/down arrows appear on each active train row, letting the dispatcher manually reorder active trains within their group (e.g. to match track assignment order). Once an active train is completed for the dispatcher (e.g. its arrival is confirmed at the next station), it automatically moves up into the completed group.

![image](./images/dispatcher/dispatcher_train_reorder.png "Train reorder")

Use **Reset sort order** in the burger menu to discard manual ordering and return to the default departure-time sort.

---

### Station Log

At the very bottom of screen there is Station Log. It can be expanded via small row arrow, and its height can be adjusted by dragging the handle above it. The log contains what is happening in station and globally, split into two tabs: **Local** (events at this station) and **Global** (events across all stations). Use the filter box to search log entries by train ID.

![image](./images/dispatcher/dispatcher_station_log.png "Station Log")

![image](./images/dispatcher/dispatcher_station_log_overview.png "Station Log Overview")

---

### Messaging

There is built-in feature for instant messaging. There are two ways how to access is. Generally via messaging tab or directly to adjacent station via messaging icon on block.

![image](./images/dispatcher/dispatcher_messaging.png "Messaging")

When accessing via messaging block you can choose recipient or broadcast message to all stations.

![image](./images/dispatcher/dispatcher_messaging_recipients.png "Messaging recipients")

Clicking on message icon on block will directly pre-select recipient.

![image](./images/dispatcher/dispatcher_messaging_recipients_pre-select.png "Messaging recipients pre-select")

When there are unread incoming messages the button turns blue. If it comes from adjacent block even the block message icon is turned blue.

![image](./images/dispatcher/dispatcher_messaging_incoming.png "Incoming message")

---

---

## Čeština

### Obsah

- [Základní zobrazení](#základní-zobrazení)
- [Bloky](#bloky)
- [Přidání vlaku do rozložení](#přidání-vlaku-do-rozložení)
- [Přijíždějící vlaky](#přijíždějící-vlaky)
- [Ovládání vlaků ve stanici](#ovládání-vlaků-ve-stanici)
- [Odebrání vlaků](#odebrání-vlaků)
- [Průjezdné vlaky](#průjezdné-vlaky)
- [Odmítnuté nabídky vlaků](#odmítnuté-nabídky-vlaků)
- [Poznámky k vlaku](#poznámky-k-vlaku)
- [Automatické přiřazení vlaku](#automatické-přiřazení-vlaku)
- [Mimořádný vlak](#mimořádný-vlak)
- [Zobrazení strojvedoucích](#zobrazení-strojvedoucích)
- [Grafické jízdní řády](#grafické-jízdní-řády)
- [Odjezdová tabule](#odjezdová-tabule)
- [Aktivní nahoře](#aktivní-nahoře)
- [Deník stanice](#deník-stanice)
- [Zprávy](#zprávy)

---

### Základní zobrazení

Snímek obrazovky níže zobrazuje výchozí zobrazení výpravčího v DD-MB.

**Hlavní obrazovka:**

![image](./images/dispatcher/dispatcher_init_view.png "Výchozí zobrazení")

Zvýrazněné oblasti:

- **Grafické jízdní řády** — Otevře grafický jízdní řád (SVG), pokud jej administrátor naimportoval.
- **Centrum zpráv** — Okamžité zasílání zpráv mezi stanicemi nebo hromadná zpráva všem stanicím.
- **Modelový čas** — Aktuální modelový čas, zobrazený větším písmem a vystředěný v záhlaví. Zobrazuje `00:00`, pokud není aktivní žádný zdroj času. Během pauzy se každé přibližně 3 sekundy střídá se zobrazením štítku „PAUSED", aby záhlaví stále působilo „živě".
- **Burger menu** — Další možnosti a nastavení pro zobrazení výpravčího.
- **Bloky** — Traťové úseky k sousedním stanicím na levé a pravé straně stanice výpravčího.
- **Přidat vlak** — Přidá vlak do rozložení. Používá se především ve skrytých stanicích nebo ve stanicích sousedících s automatickou skrytou stanicí.
- **Panel akcí** — Objeví se, pokud vlak nebo vlaková jednotka vyžaduje pozornost výpravčího (např. příchozí nabídka, čekající odjezd).
- **Stav připojení** — Malá tečka vedle modelového času ukazuje stav připojení k serveru: zelená znamená připojeno, červená (blikající) znamená odpojeno.

**Burger menu:**

![image](./images/dispatcher/dispatcher_burger_menu.png "Burger menu")

Možnosti burger menu:

| Možnost | Popis |
|---|---|
| **Přidat mimořádný vlak** | Přidá vlak do rozložení bez omezení. Pro mimořádné nebo nouzové situace. |
| **Odjezdová tabule** | Otevře v novém okně živou odjezdovou tabuli pro tuto stanici — zobrazuje nadcházející/aktivní vlaky s cílovou stanicí, směrem, časem odjezdu a kolejí. |
| **Rychlost** | Zobrazuje aktuální rychlost modelového času (akcelerátor) a stav běhu/pauzy. |
| **Jazyk** | Přepíná jazyk zobrazení výpravčího. |
| **Velikost textu** | Upravuje velikost písma pro lepší čitelnost. |
| **Barvy řádků** | Přizpůsobuje barvy zvýraznění pozadí pro přijíždějící a stojící vlaky. |
| **Zvuk upozornění** | Vybírá zvuk upozornění přehrávaný při příchozí nabídce vlaku. |
| **Motiv** | Přepíná mezi tmavým (výchozí) a světlým motivem. |
| **Zobrazit přiřazení** | Přepíná zobrazení jména přiřazeného strojvedoucího u vlaku (vyžaduje funkci Turnusy). |
| **Aktivní nahoře** | Přepíná řazení „aktivní nahoře". |
| **Resetovat řazení** | Zobrazí se pouze, když je zapnuto „Aktivní nahoře". Obnoví ruční řazení aktivních vlaků na výchozí řazení podle odjezdu. |
| **Oddělovač odjetých vlaků** | Použitelné pouze při zapnutém „Aktivní nahoře". Vykreslí tlusté spodní ohraničení pod posledním vlakem, který již odjel ze své výchozí stanice a jehož příjezd byl potvrzen v další stanici, takže je na první pohled vidět, kde končí dokončené vlaky a začínají ještě aktivní. Ve výchozím stavu zapnuto. |
| **Skrýt dokončené vlaky** | Použitelné pouze při zapnutém „Aktivní nahoře". Když je zapnuto, tlačítko „↕" v záhlaví tabulky dokončené vlaky (odebrané z rozložení nebo s potvrzeným příjezdem do další stanice) úplně skryje, místo aby je jen sbalilo. |
| **Automatické přiřazení vlaku** | Pokud je oběh vlaku trvale ukončen v jeho koncové stanici a jeho poznámky odkazují na navazující vlak se stejnou lokomotivou/soupravou (např. „HV: HV_PN6 na Pn 42001 (0:41)"), tento navazující vlak se automaticky přidá do rozložení ve stejné stanici, přičemž přebírá skutečnou kolej ukončeného vlaku — není nutné ruční „Přidání". Rozpoznání funguje bez ohledu na jazyk poznámek. Ve výchozím stavu zapnuto. |
| **O aplikaci** | Zobrazuje verzi a informace o aplikaci. |
| **Odhlásit se** | Vrátí se na obrazovku výběru stanice. |

**Tabulka výpravčího:**

![image](./images/dispatcher/dispatcher_train_table.png "Tabulka vlaků")

Sloupce zleva doprava:

| Sloupec | Popis |
|---|---|
| **+** | Přidá vlak do rozložení. Nezbytné pro skryté stanice a stanice sousedící s automatickou skrytou stanicí. |
| **Odkud** | Předchozí stanice, ze které vlak přijíždí. |
| **Vlak** | Název vlaku. Pokud jsou zapnuty Turnusy, jméno přiřazeného strojvedoucího se zobrazuje v závorce. |
| **Kolej** | Číslo koleje/nástupiště z Grafikonu. Upravitelné, dokud je vlak aktivní — vyberte z nastaveného seznamu kolejí stanice, nebo zadejte vlastní hodnotu, pokud žádný není nastaven. Pouze pro informaci — neovlivňuje logiku pohybu vlaku. |
| **Příjezd** | Plánovaný čas příjezdu. Klikněte pro potvrzení příjezdu vlaku do této stanice. |
| **Odjezd** | Plánovaný čas odjezdu. Klikněte pro potvrzení odjezdu vlaku z této stanice. |
| **Aktuálně v** | Poslední stanice, kde byl potvrzen příjezd vlaku. |
| **Kam** | Další stanice, kam vlak směřuje. |
| **Nabídka** | Tlačítko nabídky nebo stažení nabídky. Objeví se, jakmile vlak stojí ve stanici nebo byla nabídka odeslána. |
| **↕** | Tlačítko sbalit/rozbalit. V záhlaví tabulky sbalí všechny odbavené vlaky (nebo je úplně skryje, pokud je zapnuto „Skrýt dokončené vlaky" v rámci „Aktivní nahoře"); na řádku vlaku sbalí jen daný řádek. |

---

### Bloky

Traťové bloky představují fyzické úseky trati mezi sousedními stanicemi. Zobrazují se pod záhlavím na levé a pravé straně.

![image](./images/dispatcher/dispatcher_block_overview.png "Přehled bloků")

Umístění vlevo/vpravo odpovídá fyzickému uspořádání tratě a je nastaveno pro každou stanici v administrátorském portálu. Každý blok zobrazuje:

- Název sousední stanice.
- Název vlaku a směrovou šipku (pokud je vlak nabízen nebo obsazuje blok).
- Stav bloku (barva).
- Pole pro přímou zprávu sousední stanici.
- Ikonu zvonku — vyzvání upozornění u sousední stanice (dostupné, pokud je blok obsazen).

**Barvy bloku:**

| Barva | Význam |
| --- | --- |
| 🟢 Zelená | Blok je volný. |
| 🟡 Žlutá | Nabídka vlaku čeká na přijetí. |
| 🔴 Červená | Nabídka byla přijata — blok je obsazen vlakem. |

**Směrové šipky** u položky vlaku ukazují směr jízdy vlaku vzhledem k této stanici:

- Šipka směřující **do** stanice = přijíždějící vlak.
- Šipka směřující **od** stanice = odjíždějící vlak.

**Vícekolejné bloky** zobrazují číslo koleje pro každou pozici, pokud má úsek více kolejí:

![image](./images/dispatcher/dispatcher_multitrack_blocks.png "Vícekolejný blok")

**Přeuspořádání bloků:**

Bloky lze přeuspořádat přetažením (drag and drop). Modrý rámeček zvýrazňuje cílovou pozici pro upuštění. Bloky lze přeuspořádat jak vodorovně (vedle sebe), tak svisle (v řadách nad sebou).

![image](./images/dispatcher/dispatcher_blocks_order.gif "Přeuspořádání bloků")

**Stav nabídnuto** — blok zežloutne, objeví se název vlaku a směrová šipka a zobrazí se ikona zvonku, kterou může výpravčí upozornit sousední stanici:

![image](./images/dispatcher/dispatcher_block_offered.png "Nabídnutý vlak v bloku")

**Stav přijato** — blok zčervená, jméno vlaku zůstává žluté, protože stále stojí ve stanici. Ostatní informace zůstávají stejné jako u stavu nabídnuto:

![image](./images/dispatcher/dispatcher_block_accepted.png "Přijatý vlak v bloku")

**Stav odjeto** — blok je červený, jméno vlaku zčervená, jakmile je potvrzen odjezd:

![image](./images/dispatcher/dispatcher_block_departed.png "Odjetý vlak v bloku")

---

### Přidání vlaku do rozložení

Klikněte na tlačítko **+** v tabulce vlaků pro přidání vlaku do rozložení.

![image](./images/dispatcher/dispatcher_add_train.png "Přidání vlaku do rozložení")

Po přidání se vlak zobrazí ve zobrazení stanice s příslušným zvýrazněním. Tlačítko **+** pro tento vlak zmizí ve všech ostatních stanicích — vlak lze přidat pouze jednou.

![image](./images/dispatcher/dispatcher_added_train.png "Přidaný vlak do rozložení")

> [!IMPORTANT]
> Pokud přidáte vlak v jiné stanici, než je jeho plánovaná výchozí stanice, zobrazí se potvrzovací dotaz. Přidání vlaku mimo jeho výchozí stanici může narušit jeho oběh. Používejte pouze v nezbytných případech.

![image](./images/dispatcher/dispatcher_added_train_warning.png "Potvrzení při přidání mimo výchozí stanici")

---

### Přijíždějící vlaky

Když sousední stanice nabídne vlak, zazní zvukové upozornění, řádek vlaku se zvýrazní a sousední traťový blok zežloutne. Výpravčí musí nabídku buď přijmout, nebo odmítnout.

![image](./images/dispatcher/dispatcher_incomming_train.png "Příchozí nabídka vlaku")

Při odmítnutí musí výpravčí uvést důvod.

![image](./images/dispatcher/dispatcher_rejecting_offered_train.png "Odmítnutí nabídky")

Po přijetí nabídky:

- Sousední traťový blok zčervená.
- Pokud vlak již odjel ze sousední stanice (nebo je na cestě), **čas příjezdu** zezelená a stane se klikatelným. Kliknutím se potvrdí příjezd vlaku do této stanice.
- Pokud vlak ještě neodjel, lze nabídku stále stáhnout tlačítkem mínus (−).
- Kolej, na kterou vlak přijede, lze předvolit ještě předtím, než fyzicky dorazí; předvolená kolej se automaticky použije ve chvíli potvrzení příjezdu.

![image](./images/dispatcher/dispatcher_accepted_train.png "Přijatá nabídka")

Po přijetí, pokud vlak stále stojí v sousední stanici, je také možné nabídku okamžitě předat další stanici — viz [Průjezdné vlaky](#průjezdné-vlaky).

> [!NOTE]
> DD-MB není zabezpečovací systém. Software nezabraňuje nabídnutí druhého vlaku do obsazeného bloku. Za bezpečný provoz odpovídají výpravčí.

**Příchozí nabídka mimo zobrazení:**

Pokud nabídnutý vlak není viditelný v aktuální pozici posunutí, objeví se žlutý banner s upozorněním, obsahující údaje o vlaku a šipku směru posunutí. Kliknutím na banner se zobrazení vycentruje na daný vlak.

![image](./images/dispatcher/dispatcher_incomming_train_alert.png "Banner upozornění na příchozí vlak")

Alternativně kliknutím na jméno vlaku přímo ve žlutém traťovém bloku se zobrazení přesune na řádek vlaku.

![image](./images/dispatcher/dispatcher_incomming_train_block_scroll.png "Klikatelné jméno vlaku v bloku")

---

### Ovládání vlaků ve stanici

Jakmile je potvrzen příjezd vlaku, pozadí jeho řádku se změní na barvu stojícího vlaku. K dispozici jsou dvě akce:

- **>** — Nabídnout vlak další stanici.
- **✕** — Odebrat vlak z rozložení.

![image](./images/dispatcher/dispatcher_train_in_station.png "Vlak ve stanici")

Kliknutím na **>** se vlak nabídne sousední stanici. Traťový blok zežloutne, dokud sousední výpravčí neodpoví.

> [!TIP]
> Pokud sousední výpravčí neodpovídá, klikněte na ikonu zvonku v traťovém bloku a vyvolejte zvukové upozornění v jeho stanici. Výpravčí bude také upozorněn bannerem.
> ![image](./images/dispatcher/dispatcher_incomming_alert.png "Upozornění na příchozí vlak")

Nabídku lze stáhnout kdykoliv před odjezdem vlaku kliknutím na tlačítko mínus (−) ve sloupci Nabídka. Pro potvrzení odjezdu klikněte na zvýrazněný čas odjezdu.

![image](./images/dispatcher/dispatcher_offered_train.png "Nabídnutý vlak čekající na přijetí")

Pokud byl vlak již odbaven a obsazuje blok, lze jej stále stáhnout, dokud sousední stanice nepotvrdí příjezd. Tlačítko stažení se zobrazuje jako zpětná šipka (↩) ve sloupci Nabídka.

![image](./images/dispatcher/dispatcher_retract_train.png "Stažení odbaveného vlaku")

---

### Odebrání vlaků

Vlaky lze odebrat z rozložení kliknutím na tlačítko **✕**.

- **V koncové stanici** — vlak je trvale odebrán; jeho oběh je považován za dokončený. Vlak nelze znovu přidat, dokud není v administrátorském portálu proveden reset rozložení.
- **V jakékoliv jiné stanici** — objeví se dialog s dotazem, zda má být odebrání trvalé. Trvalé odebrání je ve výchozím stavu nezaškrtnuté. Trvalé odebrání používejte pouze ve výjimečných případech (např. porucha lokomotivy). Pro odebrání vlaku uprostřed trasy musíte zadat heslo pro *odebrání*, nastavitelné v administrátorském portálu. Ve výchozím stavu odpovídá heslu administrátora.

Pokud je v burger menu zapnuto **Automatické přiřazení vlaku** a poznámky ukončeného vlaku odkazují na navazující vlak se stejnou lokomotivou/soupravou (viz [Poznámky k vlaku](#poznámky-k-vlaku)), tento navazující vlak se automaticky přidá do rozložení ve stejné stanici ve chvíli ukončení oběhu, přičemž přebírá právě uvolněnou skutečnou kolej.

---

### Průjezdné vlaky

Průjezd nastává, když je vlak předán další stanici dříve, než fyzicky dorazí. To je užitečné pro expresní nebo nezastavující vlaky.

Když je nabídka ze sousední stanice přijata a vlak ještě nedorazil, kliknutím na tlačítko nabídky (**>**) se nabídka okamžitě předá další stanici. Čas odjezdu je zvýrazněn odlišnou barvou, aby se průjezd odlišil od standardního odjezdu. Kliknutím na tento čas odjezdu se současně potvrdí příjezd i odjezd.

![image](./images/dispatcher/dispatcher_pass_through_train.png "Průjezdný vlak")

---

### Odmítnuté nabídky vlaků

Pokud sousední stanice odmítne nabídku vlaku, objeví se u řádku vlaku vedle tlačítka nabídky malé tlačítko **ℹ**. Kliknutím na něj se zobrazí důvod uvedený odmítajícím výpravčím.

![image](./images/dispatcher/dispatcher_rejected_train.png "Odmítnutý vlak")

![image](./images/dispatcher/dispatcher_retract_details_train.png "Podrobnosti důvodu odmítnutí")

---

### Poznámky k vlaku

Některé stanice vyžadují u určitých vlaků zvláštní úkony — přípravu nákladu, výměnu lokomotivy, odpojování vozů apod. Pokud taková poznámka existuje (importovaná z Grafikonu), objeví se na řádku vlaku ikona informace (**ℹ**). Kliknutím na ni se zobrazí celá poznámka. Vyskakovací okno lze zavřít také klávesou **Esc**, kromě tlačítka pro zavření.

![image](./images/dispatcher/dispatcher_train_info.png "Indikátor poznámky k vlaku")

![image](./images/dispatcher/dispatcher_train_info_details.png "Podrobnosti poznámky k vlaku")

---

### Automatické přiřazení vlaku

![image](./images/dispatcher/dispatcher_automatic_train_assignment.png "Automatické přiřazení vlaku")

Dostupné v burger menu jako **Automatické přiřazení vlaku** (ve výchozím stavu zapnuto). Pokud je oběh vlaku trvale ukončen v jeho koncové stanici — odebráním (**✕**) nebo potvrzením jeho posledního odjezdu — a jeho poznámky (viz [Poznámky k vlaku](#poznámky-k-vlaku)) odkazují na navazující vlak se stejnou lokomotivou/soupravou (např. „HV: HV_PN6 na Pn 42001 (0:41)"), tento navazující vlak se automaticky přidá do rozložení ve stejné stanici, přičemž přebírá skutečnou kolej ukončeného vlaku. Není nutné ruční „Přidání" ani opětovné zadání koleje.

Rozpoznání je nezávislé na jazyce: systém rozpoznává samotný vzor čísla vlaku a času odjezdu, nikoli konkrétní spojovací slovo, takže funguje bez ohledu na to, v jakém jazyce jsou poznámky napsány.

Pokud navazující vlak není v daný okamžik ještě k dispozici (např. ještě není přítomen v naimportovaném rozložení), jeho kolej zůstává zařazena do fronty, takže ji následné ruční nebo automatické přidání převezme; pokud je již aktivní jinde, zůstává nedotčen.

Toto je nastavení pouze pro výpravčího, přepínané pro každý prohlížeč zvlášť z burger menu. Zjednodušené (strojvedoucí) zobrazení nemá pro něj přepínač a je v něm ve výchozím stavu **vypnuté**, i když stejná funkce je k dispozici, pokud je spuštěna z tohoto zobrazení.

---

### Mimořádný vlak

Mimořádný vlak je vlak přidaný do rozložení mimo běžný jízdní řád — bez omezení ohledně času nebo výchozí stanice. Používejte pro mimořádné nebo nouzové situace.

Otevřete burger menu a vyberte **Přidat mimořádný vlak**. Zadejte číslo vlaku a klikněte na **Přidat**.

![image](./images/dispatcher/dispatcher_add_extra_train.png "Přidání mimořádného vlaku")

Mimořádný vlak se objeví na začátku seznamu vlaků v aktuálním modelovém čase.

![image](./images/dispatcher/dispatcher_extra_train.png "Mimořádný vlak v seznamu")

Lze jej nabídnout jakékoliv sousední stanici jako kterýkoliv jiný vlak.

![image](./images/dispatcher/dispatcher_extra_train_offer.png "Nabízení mimořádného vlaku")

---

### Zobrazení strojvedoucích

Pokud je nakonfigurována funkce Turnusy, každý vlak může mít přiřazeného strojvedoucího. Pro zobrazení jmen strojvedoucích v zobrazení výpravčího otevřete burger menu a zapněte **Zobrazit přiřazení**.

![image](./images/dispatcher/dispatcher_show_assignments.png "Přepínač zobrazení přiřazení")

Po zapnutí se jméno přiřazeného strojvedoucího zobrazí vedle jména vlaku v seznamu vlaků.

![image](./images/dispatcher/dispatcher_train_driver.png "Přiřazený strojvedoucí zobrazený vedle jména vlaku")

Přepínač je ve výchozím stavu vypnutý.

---

### Grafické jízdní řády

Pokud administrátor naimportoval SVG jízdní řády, lze je otevřít ze zobrazení výpravčího kliknutím na tlačítko **Otevřít jízdní řád** v záhlaví.

![image](./images/dispatcher/dispatcher_graphical_timetables.png "Otevření seznamu jízdních řádů")

Objeví se seznam dostupných jízdních řádů. Vyberte jeden pro otevření v novém okně.

![image](./images/dispatcher/dispatcher_graphical_timetable_overview.png "Zobrazení grafického jízdního řádu")

Pokud jízdní řád obsahuje aktuální stanici, je automaticky zvýrazněna. Pro zvětšení obrázku použijte lištu přiblížení. Pokud je aktivní modelový čas, lze zapnout značku aktuálního času pro snazší orientaci.

Kdykoliv můžete kliknout na název vlaku v zobrazení výpravčího. Tato akce zvýrazní vybraný vlak v grafickém jízdním řádu.

---

### Odjezdová tabule

Každá stanice má živou **odjezdovou tabuli**, kterou lze otevřít z burger menu volbou **Odjezdová tabule**. Otevře se v novém okně/panelu prohlížeče a zobrazuje nadcházející vlaky stanice: číslo vlaku, cílovou stanici, směr (další stanici), Aktuálně v (stanice, ve které se vlak právě fyzicky nachází, stejná hodnota jako ve sloupci "Naposledy" v pohledu výpravčího — prázdné, pokud vlak ještě není v rozložení), čas odjezdu a kolej (zobrazenou až ve chvíli, kdy je vlak skutečně ve stanici).

Vlaky aktuálně ve stanici jsou vždy uvedeny jako první, následované ostatními vlaky seřazenými podle plánovaného času odjezdu — vlak si udržuje první pozici i po dobu, kdy je nabídnut nebo přijat do další stanice, a z tabule zmizí až po skutečném odjezdu. Vlaky končící v zobrazené stanici nejsou nikdy uvedeny, protože z ní nikdy neodjíždí. Tabule se aktualizuje živě při příjezdu, odjezdu nebo změně koleje vlaku — není třeba ruční obnovení. Nevyžaduje přihlášení, takže je vhodná pro samostatnou obrazovku nebo druhý monitor ve stanici.

---

### Aktivní nahoře

Ve výchozím stavu je řazení prováděno podle času odjezdu, jak byl exportován z Grafikonu. Ve větších stanicích může být užitečné držet aktivní vlaky nahoře v seznamu. Zapněte **Aktivní nahoře** v burger menu, aby se seznam vlaků seřadil do tří skupin, shora dolů: **dokončené**, **aktivní**, **nadcházející** — každá skupina je uvnitř dále seřazena podle času odjezdu.

![image](./images/dispatcher/dispatcher_active_on_top_menu.png "Aktivní nahoře")

Po zapnutí se u každého aktivního vlaku objeví malé šipky nahoru/dolů, které umožňují výpravčímu ručně přeuspořádat aktivní vlaky v rámci jejich skupiny (např. podle přiřazení kolejí). Jakmile je aktivní vlak pro výpravčího dokončen (např. je potvrzen jeho příjezd do další stanice), automaticky se přesune nahoru do skupiny dokončených.

![image](./images/dispatcher/dispatcher_train_reorder.png "Přeuspořádání vlaků")

Pomocí **Resetovat řazení** v burger menu zrušíte ruční řazení a vrátíte se k výchozímu řazení podle času odjezdu.

---

### Deník stanice

V úplně dolní části obrazovky se nachází Deník stanice. Lze jej rozbalit pomocí malé šipky u řádku a jeho výšku lze upravit tažením úchytu nad ním. Deník obsahuje záznamy o dění ve stanici a globálně, rozdělené do dvou záložek: **Místní** (události v této stanici) a **Globální** (události napříč všemi stanicemi). Pomocí filtru vyhledejte záznamy podle čísla vlaku.

![image](./images/dispatcher/dispatcher_station_log.png "Deník stanice")

![image](./images/dispatcher/dispatcher_station_log_overview.png "Přehled deníku stanice")

---

### Zprávy

Aplikace obsahuje vestavěnou funkci pro okamžité zasílání zpráv. Existují dva způsoby přístupu k ní — obecně přes záložku zpráv, nebo přímo sousední stanici přes ikonu zpráv na bloku.

![image](./images/dispatcher/dispatcher_messaging.png "Zprávy")

Při přístupu přes blok zpráv můžete vybrat příjemce nebo odeslat hromadnou zprávu všem stanicím.

![image](./images/dispatcher/dispatcher_messaging_recipients.png "Příjemci zpráv")

Kliknutím na ikonu zprávy na bloku se příjemce přímo přednastaví.

![image](./images/dispatcher/dispatcher_messaging_recipients_pre-select.png "Přednastavení příjemce zprávy")

Pokud existují nepřečtené příchozí zprávy, tlačítko zmodrá. Pokud zpráva přichází ze sousedního bloku, zmodrá i ikona zprávy na bloku.

![image](./images/dispatcher/dispatcher_messaging_incoming.png "Příchozí zpráva")

---

---

## Slovenčina

### Obsah

- [Základné zobrazenie](#základné-zobrazenie)
- [Bloky](#bloky)
- [Pridanie vlaku do rozloženia](#pridanie-vlaku-do-rozloženia)
- [Prichádzajúce vlaky](#prichádzajúce-vlaky)
- [Ovládanie vlakov v stanici](#ovládanie-vlakov-v-stanici)
- [Odobratie vlakov](#odobratie-vlakov)
- [Prejazdné vlaky](#prejazdné-vlaky)
- [Odmietnuté ponuky vlakov](#odmietnuté-ponuky-vlakov)
- [Poznámky k vlaku](#poznámky-k-vlaku)
- [Automatické priradenie vlaku](#automatické-priradenie-vlaku)
- [Mimoriadny vlak](#mimoriadny-vlak)
- [Zobrazenie rušňovodičov](#zobrazenie-rušňovodičov)
- [Grafické cestovné poriadky](#grafické-cestovné-poriadky)
- [Odchodová tabuľa](#odchodová-tabuľa)
- [Aktívne navrchu](#aktívne-navrchu)
- [Denník stanice](#denník-stanice)
- [Správy](#správy)

---

### Základné zobrazenie

Snímka obrazovky nižšie zobrazuje predvolené zobrazenie výpravcu v DD-MB.

**Hlavná obrazovka:**

![image](./images/dispatcher/dispatcher_init_view.png "Predvolené zobrazenie")

Zvýraznené oblasti:

- **Grafické cestovné poriadky** — Otvorí grafický cestovný poriadok (SVG), ak ho administrátor naimportoval.
- **Centrum správ** — Okamžité odosielanie správ medzi stanicami alebo hromadná správa všetkým staniciam.
- **Modelový čas** — Aktuálny modelový čas, zobrazený väčším písmom a vycentrovaný v záhlaví. Zobrazuje `00:00`, ak nie je aktívny žiadny zdroj času. Počas pauzy sa každé približne 3 sekundy strieda so zobrazením štítku „PAUSED", aby záhlavie stále pôsobilo „živo".
- **Burger menu** — Ďalšie možnosti a nastavenia pre zobrazenie výpravcu.
- **Bloky** — Traťové úseky k susedným staniciam na ľavej a pravej strane stanice výpravcu.
- **Pridať vlak** — Pridá vlak do rozloženia. Používa sa najmä v skrytých staniciach alebo v staniciach susediacich s automatickou skrytou stanicou.
- **Panel akcií** — Zobrazí sa, keď vlak alebo vlaková jednotka vyžaduje pozornosť výpravcu (napr. prichádzajúca ponuka, čakajúci odchod).
- **Stav pripojenia** — Malá bodka vedľa modelového času ukazuje stav pripojenia k serveru: zelená znamená pripojené, červená (blikajúca) znamená odpojené.

**Burger menu:**

![image](./images/dispatcher/dispatcher_burger_menu.png "Burger menu")

Možnosti burger menu:

| Možnosť | Popis |
|---|---|
| **Pridať mimoriadny vlak** | Pridá vlak do rozloženia bez obmedzení. Pre mimoriadne alebo núdzové situácie. |
| **Odchodová tabuľa** | Otvorí v novom okne živú odchodovú tabuľu pre túto stanicu — zobrazuje nadchádzajúce/aktívne vlaky s cieľovou stanicou, smerom, časom odchodu a koľajou. |
| **Rýchlosť** | Zobrazuje aktuálnu rýchlosť modelového času (akcelerátor) a stav behu/pauzy. |
| **Jazyk** | Prepína jazyk zobrazenia výpravcu. |
| **Veľkosť textu** | Upravuje veľkosť písma pre lepšiu čitateľnosť. |
| **Farby riadkov** | Prispôsobuje farby zvýraznenia pozadia pre prichádzajúce a stojace vlaky. |
| **Zvuk upozornenia** | Vyberá zvuk upozornenia prehrávaný pri prichádzajúcej ponuke vlaku. |
| **Motív** | Prepína medzi tmavým (predvolené) a svetlým motívom. |
| **Zobraziť priradenia** | Prepína zobrazenie mena priradeného rušňovodiča pri vlaku (vyžaduje funkciu Turnusy). |
| **Aktívne navrchu** | Prepína zoradenie „aktívne navrchu". |
| **Resetovať zoradenie** | Zobrazí sa iba vtedy, keď je zapnuté „Aktívne navrchu". Obnoví ručné zoradenie aktívnych vlakov na predvolené zoradenie podľa odchodu. |
| **Oddeľovač odídených vlakov** | Použiteľné iba pri zapnutom „Aktívne navrchu". Vykreslí hrubé spodné orámovanie pod posledným vlakom, ktorý už odišiel zo svojej východiskovej stanice a ktorého príchod bol potvrdený v ďalšej stanici, takže je na prvý pohľad vidieť, kde končia dokončené vlaky a začínajú ešte aktívne. V predvolenom stave zapnuté. |
| **Skryť dokončené vlaky** | Použiteľné iba pri zapnutom „Aktívne navrchu". Keď je zapnuté, tlačidlo „↕" v záhlaví tabuľky dokončené vlaky (odobraté z rozloženia alebo s potvrdeným príchodom do ďalšej stanice) úplne skryje, namiesto toho, aby ich len zbalilo. |
| **Automatické priradenie vlaku** | Ak je obeh vlaku trvalo ukončený v jeho koncovej stanici a jeho poznámky odkazujú na nadväzujúci vlak s rovnakou lokomotívou/súpravou (napr. „HV: HV_PN6 na Pn 42001 (0:41)"), tento nadväzujúci vlak sa automaticky pridá do rozloženia v tej istej stanici, pričom preberá skutočnú koľaj ukončeného vlaku — nie je potrebné ručné „Pridanie". Rozpoznanie funguje bez ohľadu na jazyk poznámok. V predvolenom stave zapnuté. |
| **O aplikácii** | Zobrazuje verziu a informácie o aplikácii. |
| **Odhlásiť sa** | Vráti sa na obrazovku výberu stanice. |

**Tabuľka výpravcu:**

![image](./images/dispatcher/dispatcher_train_table.png "Tabuľka vlakov")

Stĺpce zľava doprava:

| Stĺpec | Popis |
|---|---|
| **+** | Pridá vlak do rozloženia. Nevyhnutné pre skryté stanice a stanice susediace s automatickou skrytou stanicou. |
| **Odkiaľ** | Predchádzajúca stanica, z ktorej vlak prichádza. |
| **Vlak** | Názov vlaku. Ak sú zapnuté Turnusy, meno priradeného rušňovodiča sa zobrazuje v zátvorke. |
| **Koľaj** | Číslo koľaje/nástupišťa z Grafikonu. Upraviteľné, kým je vlak aktívny — vyberte zo zoznamu koľají nastaveného pre stanicu, alebo zadajte vlastnú hodnotu, ak žiadny nie je nastavený. Iba na informáciu — neovplyvňuje logiku pohybu vlaku. |
| **Príchod** | Plánovaný čas príchodu. Kliknutím potvrdíte príchod vlaku do tejto stanice. |
| **Odchod** | Plánovaný čas odchodu. Kliknutím potvrdíte odchod vlaku z tejto stanice. |
| **Aktuálne v** | Posledná stanica, kde bol potvrdený príchod vlaku. |
| **Kam** | Ďalšia stanica, kam vlak smeruje. |
| **Ponuka** | Tlačidlo ponuky alebo stiahnutia ponuky. Zobrazí sa, keď vlak stojí v stanici alebo bola ponuka odoslaná. |
| **↕** | Tlačidlo zbaliť/rozbaliť. V záhlaví tabuľky zbalí všetky odbavené vlaky (alebo ich úplne skryje, ak je zapnuté „Skryť dokončené vlaky" v rámci „Aktívne navrchu"); na riadku vlaku zbalí iba daný riadok. |

---

### Bloky

Traťové bloky predstavujú fyzické úseky trate medzi susednými stanicami. Zobrazujú sa pod záhlavím na ľavej a pravej strane.

![image](./images/dispatcher/dispatcher_block_overview.png "Prehľad blokov")

Umiestnenie vľavo/vpravo zodpovedá fyzickému usporiadaniu trate a je nastavené pre každú stanicu v administrátorskom portáli. Každý blok zobrazuje:

- Názov susednej stanice.
- Názov vlaku a smerovú šípku (ak je vlak ponúkaný alebo obsadzuje blok).
- Stav bloku (farba).
- Pole na priamu správu susednej stanici.
- Ikonu zvončeka — vyzvoní upozornenie u susednej stanice (dostupné, ak je blok obsadený).

**Farby bloku:**

| Farba | Význam |
| --- | --- |
| 🟢 Zelená | Blok je voľný. |
| 🟡 Žltá | Ponuka vlaku čaká na prijatie. |
| 🔴 Červená | Ponuka bola prijatá — blok je obsadený vlakom. |

**Smerové šípky** pri položke vlaku ukazujú smer jazdy vlaku vzhľadom na túto stanicu:

- Šípka smerujúca **do** stanice = prichádzajúci vlak.
- Šípka smerujúca **od** stanice = odchádzajúci vlak.

**Viackoľajové bloky** zobrazujú číslo koľaje pre každú pozíciu, ak má úsek viac koľají:

![image](./images/dispatcher/dispatcher_multitrack_blocks.png "Viackoľajový blok")

**Preusporiadanie blokov:**

Bloky možno preusporiadať presunutím (drag and drop). Modrý rámček zvýrazňuje cieľovú pozíciu na pustenie. Bloky možno preusporiadať vodorovne (vedľa seba) aj zvisle (v radoch nad sebou).

![image](./images/dispatcher/dispatcher_blocks_order.gif "Preusporiadanie blokov")

**Stav ponúknuté** — blok zožltne, objaví sa názov vlaku a smerová šípka a zobrazí sa ikona zvončeka, ktorou môže výpravca upozorniť susednú stanicu:

![image](./images/dispatcher/dispatcher_block_offered.png "Ponúknutý vlak v bloku")

**Stav prijaté** — blok scervení, meno vlaku zostáva žlté, pretože stále stojí v stanici. Ostatné informácie zostávajú rovnaké ako pri stave ponúknuté:

![image](./images/dispatcher/dispatcher_block_accepted.png "Prijatý vlak v bloku")

**Stav odchod** — blok je červený, meno vlaku scervenie, hneď ako je potvrdený odchod:

![image](./images/dispatcher/dispatcher_block_departed.png "Odídený vlak v bloku")

---

### Pridanie vlaku do rozloženia

Kliknite na tlačidlo **+** v tabuľke vlakov na pridanie vlaku do rozloženia.

![image](./images/dispatcher/dispatcher_add_train.png "Pridanie vlaku do rozloženia")

Po pridaní sa vlak zobrazí v zobrazení stanice s príslušným zvýraznením. Tlačidlo **+** pre tento vlak zmizne vo všetkých ostatných staniciach — vlak možno pridať iba raz.

![image](./images/dispatcher/dispatcher_added_train.png "Pridaný vlak do rozloženia")

> [!IMPORTANT]
> Ak pridáte vlak v inej stanici, než je jeho plánovaná východisková stanica, zobrazí sa potvrdzovacia výzva. Pridanie vlaku mimo jeho východiskovej stanice môže narušiť jeho obeh. Používajte iba v nevyhnutných prípadoch.

![image](./images/dispatcher/dispatcher_added_train_warning.png "Potvrdenie pri pridaní mimo východiskovej stanice")

---

### Prichádzajúce vlaky

Keď susedná stanica ponúkne vlak, zaznie zvukové upozornenie, riadok vlaku sa zvýrazní a susedný traťový blok zožltne. Výpravca musí ponuku buď prijať, alebo odmietnuť.

![image](./images/dispatcher/dispatcher_incomming_train.png "Prichádzajúca ponuka vlaku")

Pri odmietnutí musí výpravca uviesť dôvod.

![image](./images/dispatcher/dispatcher_rejecting_offered_train.png "Odmietnutie ponuky")

Po prijatí ponuky:

- Susedný traťový blok scervení.
- Ak vlak už odišiel zo susednej stanice (alebo je na ceste), **čas príchodu** zozelenie a stane sa klikateľným. Kliknutím sa potvrdí príchod vlaku do tejto stanice.
- Ak vlak ešte neodišiel, ponuku možno stále stiahnuť tlačidlom mínus (−).
- Koľaj, na ktorú vlak príde, možno predvoliť ešte predtým, než fyzicky príde; predvolená koľaj sa automaticky použije vo chvíli potvrdenia príchodu.

![image](./images/dispatcher/dispatcher_accepted_train.png "Prijatá ponuka")

Po prijatí, ak vlak stále stojí v susednej stanici, je tiež možné ponuku okamžite odovzdať ďalšej stanici — pozri [Prejazdné vlaky](#prejazdné-vlaky).

> [!NOTE]
> DD-MB nie je zabezpečovací systém. Softvér nezabraňuje ponúknutiu druhého vlaku do obsadeného bloku. Za bezpečnú prevádzku zodpovedajú výpravcovia.

**Prichádzajúca ponuka mimo zobrazenia:**

Ak ponúknutý vlak nie je viditeľný v aktuálnej pozícii posunu, objaví sa žltý banner s upozornením obsahujúci údaje o vlaku a šípku smeru posunu. Kliknutím na banner sa zobrazenie vycentruje na daný vlak.

![image](./images/dispatcher/dispatcher_incomming_train_alert.png "Banner upozornenia na prichádzajúci vlak")

Alternatívne kliknutím na meno vlaku priamo v žltom traťovom bloku sa zobrazenie presunie na riadok vlaku.

![image](./images/dispatcher/dispatcher_incomming_train_block_scroll.png "Klikateľné meno vlaku v bloku")

---

### Ovládanie vlakov v stanici

Hneď ako je potvrdený príchod vlaku, pozadie jeho riadku sa zmení na farbu stojaceho vlaku. K dispozícii sú dve akcie:

- **>** — Ponúknuť vlak ďalšej stanici.
- **✕** — Odobrať vlak z rozloženia.

![image](./images/dispatcher/dispatcher_train_in_station.png "Vlak v stanici")

Kliknutím na **>** sa vlak ponúkne susednej stanici. Traťový blok zožltne, kým susedný výpravca neodpovie.

> [!TIP]
> Ak susedný výpravca neodpovedá, kliknite na ikonu zvončeka v traťovom bloku a vyvolajte zvukové upozornenie v jeho stanici. Výpravca bude tiež upozornený bannerom.
> ![image](./images/dispatcher/dispatcher_incomming_alert.png "Upozornenie na prichádzajúci vlak")

Ponuku možno stiahnuť kedykoľvek pred odchodom vlaku kliknutím na tlačidlo mínus (−) v stĺpci Ponuka. Na potvrdenie odchodu kliknite na zvýraznený čas odchodu.

![image](./images/dispatcher/dispatcher_offered_train.png "Ponúknutý vlak čakajúci na prijatie")

Ak bol vlak už odbavený a obsadzuje blok, možno ho stále stiahnuť, kým susedná stanica nepotvrdí príchod. Tlačidlo stiahnutia sa zobrazuje ako spätná šípka (↩) v stĺpci Ponuka.

![image](./images/dispatcher/dispatcher_retract_train.png "Stiahnutie odbaveného vlaku")

---

### Odobratie vlakov

Vlaky možno odobrať z rozloženia kliknutím na tlačidlo **✕**.

- **V koncovej stanici** — vlak je trvalo odobratý; jeho obeh sa považuje za dokončený. Vlak nemožno znova pridať, kým sa v administrátorskom portáli nevykoná reset rozloženia.
- **V akejkoľvek inej stanici** — objaví sa dialóg s otázkou, či má byť odobratie trvalé. Trvalé odobratie je v predvolenom stave nezaškrtnuté. Trvalé odobratie používajte iba vo výnimočných prípadoch (napr. porucha lokomotívy). Na odobratie vlaku uprostred trasy musíte zadať heslo na *odobratie*, nastaviteľné v administrátorskom portáli. V predvolenom stave zodpovedá heslu administrátora.

Ak je v burger menu zapnuté **Automatické priradenie vlaku** a poznámky ukončeného vlaku odkazujú na nadväzujúci vlak s rovnakou lokomotívou/súpravou (pozri [Poznámky k vlaku](#poznámky-k-vlaku)), tento nadväzujúci vlak sa automaticky pridá do rozloženia v tej istej stanici vo chvíli ukončenia obehu, pričom preberá práve uvoľnenú skutočnú koľaj.

---

### Prejazdné vlaky

Prejazd nastáva, keď je vlak odovzdaný ďalšej stanici skôr, než fyzicky príde. To je užitočné pre expresné alebo nezastavujúce vlaky.

Keď je ponuka zo susednej stanice prijatá a vlak ešte neprišiel, kliknutím na tlačidlo ponuky (**>**) sa ponuka okamžite odovzdá ďalšej stanici. Čas odchodu je zvýraznený odlišnou farbou, aby sa prejazd odlíšil od štandardného odchodu. Kliknutím na tento čas odchodu sa súčasne potvrdí príchod aj odchod.

![image](./images/dispatcher/dispatcher_pass_through_train.png "Prejazdný vlak")

---

### Odmietnuté ponuky vlakov

Ak susedná stanica odmietne ponuku vlaku, objaví sa pri riadku vlaku vedľa tlačidla ponuky malé tlačidlo **ℹ**. Kliknutím naň sa zobrazí dôvod uvedený odmietajúcim výpravcom.

![image](./images/dispatcher/dispatcher_rejected_train.png "Odmietnutý vlak")

![image](./images/dispatcher/dispatcher_retract_details_train.png "Podrobnosti dôvodu odmietnutia")

---

### Poznámky k vlaku

Niektoré stanice vyžadujú pri určitých vlakoch osobitné úkony — prípravu nákladu, výmenu rušňa, odpájanie vozňov a pod. Ak taká poznámka existuje (importovaná z Grafikonu), objaví sa na riadku vlaku ikona informácie (**ℹ**). Kliknutím naň sa zobrazí celá poznámka. Vyskakovacie okno možno zavrieť aj klávesom **Esc**, okrem tlačidla na zatvorenie.

![image](./images/dispatcher/dispatcher_train_info.png "Indikátor poznámky k vlaku")

![image](./images/dispatcher/dispatcher_train_info_details.png "Podrobnosti poznámky k vlaku")

---

### Automatické priradenie vlaku

![image](./images/dispatcher/dispatcher_automatic_train_assignment.png "Automatické priradenie vlaku")

Dostupné v burger menu ako **Automatické priradenie vlaku** (v predvolenom stave zapnuté). Ak je obeh vlaku trvalo ukončený v jeho koncovej stanici — odobratím (**✕**) alebo potvrdením jeho posledného odchodu — a jeho poznámky (pozri [Poznámky k vlaku](#poznámky-k-vlaku)) odkazujú na nadväzujúci vlak s rovnakou lokomotívou/súpravou (napr. „HV: HV_PN6 na Pn 42001 (0:41)"), tento nadväzujúci vlak sa automaticky pridá do rozloženia v tej istej stanici, pričom preberá skutočnú koľaj ukončeného vlaku. Nie je potrebné ručné „Pridanie" ani opätovné zadanie koľaje.

Rozpoznanie je nezávislé od jazyka: systém rozpoznáva samotný vzor čísla vlaku a času odchodu, nie konkrétne spojovacie slovo, takže funguje bez ohľadu na to, v akom jazyku sú poznámky napísané.

Ak nadväzujúci vlak nie je v danom okamihu ešte k dispozícii (napr. ešte nie je prítomný v naimportovanom rozložení), jeho koľaj zostáva zaradená do fronty, takže ju následné ručné alebo automatické pridanie prevezme; ak je už aktívny inde, zostáva nedotknutý.

Toto je nastavenie iba pre výpravcu, prepínané pre každý prehliadač samostatne z burger menu. Zjednodušené (rušňovodičské) zobrazenie preň nemá prepínač a je v ňom v predvolenom stave **vypnuté**, aj keď rovnaká funkcia je k dispozícii, ak je spustená z tohto zobrazenia.

---

### Mimoriadny vlak

Mimoriadny vlak je vlak pridaný do rozloženia mimo bežného cestovného poriadku — bez obmedzení ohľadom času alebo východiskovej stanice. Používajte pre mimoriadne alebo núdzové situácie.

Otvorte burger menu a vyberte **Pridať mimoriadny vlak**. Zadajte číslo vlaku a kliknite na **Pridať**.

![image](./images/dispatcher/dispatcher_add_extra_train.png "Pridanie mimoriadneho vlaku")

Mimoriadny vlak sa objaví na začiatku zoznamu vlakov v aktuálnom modelovom čase.

![image](./images/dispatcher/dispatcher_extra_train.png "Mimoriadny vlak v zozname")

Možno ho ponúknuť ktorejkoľvek susednej stanici ako ktorýkoľvek iný vlak.

![image](./images/dispatcher/dispatcher_extra_train_offer.png "Ponúkanie mimoriadneho vlaku")

---

### Zobrazenie rušňovodičov

Ak je nakonfigurovaná funkcia Turnusy, každý vlak môže mať priradeného rušňovodiča. Na zobrazenie mien rušňovodičov v zobrazení výpravcu otvorte burger menu a zapnite **Zobraziť priradenia**.

![image](./images/dispatcher/dispatcher_show_assignments.png "Prepínač zobrazenia priradení")

Po zapnutí sa meno priradeného rušňovodiča zobrazí vedľa mena vlaku v zozname vlakov.

![image](./images/dispatcher/dispatcher_train_driver.png "Priradený rušňovodič zobrazený vedľa mena vlaku")

Prepínač je v predvolenom stave vypnutý.

---

### Grafické cestovné poriadky

Ak administrátor naimportoval SVG cestovné poriadky, možno ich otvoriť zo zobrazenia výpravcu kliknutím na tlačidlo **Otvoriť cestovný poriadok** v záhlaví.

![image](./images/dispatcher/dispatcher_graphical_timetables.png "Otvorenie zoznamu cestovných poriadkov")

Objaví sa zoznam dostupných cestovných poriadkov. Vyberte jeden na otvorenie v novom okne.

![image](./images/dispatcher/dispatcher_graphical_timetable_overview.png "Zobrazenie grafického cestovného poriadku")

Ak cestovný poriadok obsahuje aktuálnu stanicu, je automaticky zvýraznená. Na zväčšenie obrázka použite lištu priblíženia. Ak je aktívny modelový čas, možno zapnúť značku aktuálneho času pre jednoduchšiu orientáciu.

Kedykoľvek môžete kliknúť na názov vlaku v zobrazení výpravcu. Táto akcia zvýrazní vybraný vlak v grafickom cestovnom poriadku.

---

### Odchodová tabuľa

Každá stanica má živú **odchodovú tabuľu**, ktorú možno otvoriť z burger menu voľbou **Odchodová tabuľa**. Otvorí sa v novom okne/paneli prehliadača a zobrazuje nadchádzajúce vlaky stanice: číslo vlaku, cieľovú stanicu, smer (ďalšiu stanicu), Aktuálne v (stanica, v ktorej sa vlak práve fyzicky nachádza, rovnaká hodnota ako v stĺpci "Naposledy" v pohľade výpravcu — prázdne, ak vlak ešte nie je v rozložení), čas odchodu a koľaj (zobrazenú až vo chvíli, keď je vlak skutočne v stanici).

Vlaky aktuálne v stanici sú vždy uvedené ako prvé, nasledované ostatnými vlakmi zoradenými podľa plánovaného času odchodu — vlak si udržiava prvú pozíciu aj počas doby, keď je ponúknutý alebo prijatý do ďalšej stanice, a z tabule zmizne až po skutočnom odchode. Vlaky končiace v zobrazenej stanici nie sú nikdy uvedené, pretože z nej nikdy neodchádzajú. Tabuľa sa aktualizuje živo pri príchode, odchode alebo zmene koľaje vlaku — nie je potrebné ručné obnovenie. Nevyžaduje prihlásenie, takže je vhodná pre samostatnú obrazovku alebo druhý monitor v stanici.

---

### Aktívne navrchu

V predvolenom stave sa zoradenie vykonáva podľa času odchodu, ako bol exportovaný z Grafikonu. Vo väčších staniciach môže byť užitočné držať aktívne vlaky navrchu zoznamu. Zapnite **Aktívne navrchu** v burger menu, aby sa zoznam vlakov zoradil do troch skupín, zhora nadol: **dokončené**, **aktívne**, **nadchádzajúce** — každá skupina je vnútri ďalej zoradená podľa času odchodu.

![image](./images/dispatcher/dispatcher_active_on_top_menu.png "Aktívne navrchu")

Po zapnutí sa pri každom aktívnom vlaku objavia malé šípky hore/dole, ktoré umožňujú výpravcovi ručne preusporiadať aktívne vlaky v rámci ich skupiny (napr. podľa priradenia koľají). Hneď ako je aktívny vlak pre výpravcu dokončený (napr. je potvrdený jeho príchod do ďalšej stanice), automaticky sa presunie navrch skupiny dokončených.

![image](./images/dispatcher/dispatcher_train_reorder.png "Preusporiadanie vlakov")

Pomocou **Resetovať zoradenie** v burger menu zrušíte ručné zoradenie a vrátite sa k predvolenému zoradeniu podľa času odchodu.

---

### Denník stanice

Celkom dole na obrazovke sa nachádza Denník stanice. Dá sa rozbaliť pomocou malej šípky pri riadku a jeho výšku možno upraviť ťahaním úchytky nad ním. Denník obsahuje záznamy o dianí v stanici a globálne, rozdelené do dvoch záložiek: **Miestne** (udalosti v tejto stanici) a **Globálne** (udalosti naprieč všetkými stanicami). Pomocou filtra vyhľadajte záznamy podľa čísla vlaku.

![image](./images/dispatcher/dispatcher_station_log.png "Denník stanice")

![image](./images/dispatcher/dispatcher_station_log_overview.png "Prehľad denníka stanice")

---

### Správy

Aplikácia obsahuje vstavanú funkciu na okamžité odosielanie správ. Existujú dva spôsoby prístupu k nej — všeobecne cez záložku správ, alebo priamo susednej stanici cez ikonu správ na bloku.

![image](./images/dispatcher/dispatcher_messaging.png "Správy")

Pri prístupe cez blok správ môžete vybrať príjemcu alebo odoslať hromadnú správu všetkým staniciam.

![image](./images/dispatcher/dispatcher_messaging_recipients.png "Príjemcovia správ")

Kliknutím na ikonu správy na bloku sa príjemca priamo prednastaví.

![image](./images/dispatcher/dispatcher_messaging_recipients_pre-select.png "Prednastavenie príjemcu správy")

Ak existujú neprečítané prichádzajúce správy, tlačidlo zmodrie. Ak správa prichádza zo susedného bloku, zmodrie aj ikona správy na bloku.

![image](./images/dispatcher/dispatcher_messaging_incoming.png "Prichádzajúca správa")

---

---

## Polski

### Spis treści

- [Widok podstawowy](#widok-podstawowy)
- [Bloki](#bloki)
- [Dodawanie pociągu do układu](#dodawanie-pociągu-do-układu)
- [Pociągi przyjeżdżające](#pociągi-przyjeżdżające)
- [Obsługa pociągów w stacji](#obsługa-pociągów-w-stacji)
- [Usuwanie pociągów](#usuwanie-pociągów)
- [Pociągi przejazdowe](#pociągi-przejazdowe)
- [Odrzucone oferty pociągów](#odrzucone-oferty-pociągów)
- [Uwagi do pociągu](#uwagi-do-pociągu)
- [Automatyczne przypisywanie pociągu](#automatyczne-przypisywanie-pociągu)
- [Pociąg dodatkowy](#pociąg-dodatkowy)
- [Wyświetlanie maszynistów](#wyświetlanie-maszynistów)
- [Graficzne rozkłady jazdy](#graficzne-rozkłady-jazdy)
- [Tablica odjazdów](#tablica-odjazdów)
- [Aktywne na górze](#aktywne-na-górze)
- [Dziennik stacji](#dziennik-stacji)
- [Wiadomości](#wiadomości)

---

### Widok podstawowy

Poniższy zrzut ekranu pokazuje domyślny widok dyżurnego w DD-MB.

**Ekran główny:**

![image](./images/dispatcher/dispatcher_init_view.png "Widok domyślny")

Wyróżnione obszary:

- **Graficzne rozkłady jazdy** — Otwiera graficzny rozkład jazdy (SVG), jeśli został zaimportowany przez administratora.
- **Centrum wiadomości** — Wiadomości błyskawiczne między stacjami lub wiadomość rozgłoszeniowa do wszystkich stacji.
- **Czas modelowy** — Aktualny czas modelowy, wyświetlany większą czcionką i wyśrodkowany w nagłówku. Wyświetla `00:00`, gdy nie jest aktywne żadne źródło czasu. Podczas pauzy przełącza się co około 3 sekundy między rzeczywistym czasem a etykietą „PAUSED", dzięki czemu nagłówek nadal wygląda na „żywy".
- **Menu hamburger** — Dodatkowe opcje i ustawienia widoku dyżurnego.
- **Bloki** — Odcinki torowe do sąsiednich stacji po lewej i prawej stronie stacji dyżurnego.
- **Dodaj pociąg** — Dodaje pociąg do układu. Używane głównie w stacjach ukrytych lub w stacjach sąsiadujących z automatyczną stacją ukrytą.
- **Baner akcji** — Pojawia się, gdy pociąg lub jednostka pociągu wymaga uwagi dyżurnego (np. przychodząca oferta, oczekujący odjazd).
- **Stan połączenia** — Mała kropka obok czasu modelowego pokazuje stan połączenia z serwerem: zielona oznacza połączenie, czerwona (migająca) oznacza brak połączenia.

**Menu hamburger:**

![image](./images/dispatcher/dispatcher_burger_menu.png "Menu hamburger")

Opcje menu hamburger:

| Opcja | Opis |
|---|---|
| **Dodaj pociąg dodatkowy** | Dodaje pociąg do układu bez ograniczeń. Do sytuacji specjalnych lub awaryjnych. |
| **Tablica odjazdów** | Otwiera w nowym oknie na żywo tablicę odjazdów dla tej stacji — pokazuje nadchodzące/aktywne pociągi ze stacją docelową, kierunkiem, czasem odjazdu i torem. |
| **Prędkość** | Pokazuje aktualną prędkość czasu modelowego (akcelerator) oraz stan pracy/pauzy. |
| **Język** | Przełącza język widoku dyżurnego. |
| **Rozmiar tekstu** | Dostosowuje rozmiar czcionki dla lepszej czytelności. |
| **Kolory wierszy** | Dostosowuje kolory podświetlenia tła dla pociągów przyjeżdżających i stojących. |
| **Dźwięk powiadomienia** | Wybiera dźwięk alarmu odtwarzany przy przychodzącej ofercie pociągu. |
| **Motyw** | Przełącza między motywem ciemnym (domyślny) a jasnym. |
| **Pokaż przypisania** | Przełącza wyświetlanie imienia przypisanego maszynisty przy pociągu (wymaga funkcji Turnusy). |
| **Aktywne na górze** | Przełącza sortowanie „aktywne na górze". |
| **Resetuj kolejność** | Widoczne tylko, gdy włączone jest „Aktywne na górze". Przywraca ręczne sortowanie aktywnych pociągów do domyślnego sortowania według odjazdu. |
| **Separator pociągów, które odjechały** | Przydatne tylko przy włączonym „Aktywne na górze". Rysuje grube obramowanie dolne pod ostatnim pociągiem, który już odjechał ze swojej stacji początkowej i którego przyjazd został potwierdzony na następnej stacji, dzięki czemu od razu widać, gdzie kończą się zakończone pociągi, a zaczynają jeszcze aktywne. Domyślnie włączone. |
| **Ukryj zakończone pociągi** | Przydatne tylko przy włączonym „Aktywne na górze". Gdy włączone, przycisk „↕" w nagłówku tabeli całkowicie ukrywa zakończone pociągi (usunięte z rozkładu lub z potwierdzonym przyjazdem na następną stację) zamiast tylko je zwijać. |
| **Automatyczne przypisywanie pociągu** | Gdy obieg pociągu zostaje trwale zakończony na jego własnej stacji końcowej, a jego uwagi odwołują się do kolejnego pociągu korzystającego z tej samej lokomotywy/składu (np. „HV: HV_PN6 na Pn 42001 (0:41)"), ten kolejny pociąg jest automatycznie dodawany do układu na tej samej stacji, przejmując faktyczny tor zakończonego pociągu — bez potrzeby ręcznego „Dodawania". Wykrywanie działa niezależnie od języka uwag. Domyślnie włączone. |
| **O aplikacji** | Pokazuje wersję i informacje o aplikacji. |
| **Wyloguj** | Powraca do ekranu wyboru stacji. |

**Tabela dyżurnego:**

![image](./images/dispatcher/dispatcher_train_table.png "Tabela pociągów")

Kolumny od lewej do prawej:

| Kolumna | Opis |
|---|---|
| **+** | Dodaje pociąg do układu. Niezbędne dla stacji ukrytych i stacji sąsiadujących z automatyczną stacją ukrytą. |
| **Skąd** | Poprzednia stacja, z której przyjeżdża pociąg. |
| **Pociąg** | Nazwa pociągu. Jeśli włączone są Turnusy, imię przypisanego maszynisty jest wyświetlane w nawiasie. |
| **Tor** | Numer toru/peronu z Grafikonu. Edytowalne, gdy pociąg jest aktywny — wybierz z listy torów skonfigurowanej dla stacji lub wpisz własną wartość, jeśli żadna nie jest skonfigurowana. Tylko informacyjnie — nie wpływa na logikę ruchu pociągu. |
| **Przyjazd** | Planowany czas przyjazdu. Kliknij, aby potwierdzić przyjazd pociągu do tej stacji. |
| **Odjazd** | Planowany czas odjazdu. Kliknij, aby potwierdzić odjazd pociągu z tej stacji. |
| **Aktualnie w** | Ostatnia stacja, w której potwierdzono przyjazd pociągu. |
| **Do** | Następna stacja, do której zmierza pociąg. |
| **Oferta** | Przycisk oferty lub wycofania oferty. Pojawia się, gdy pociąg stoi w stacji lub oferta została wysłana. |
| **↕** | Przycisk zwiń/rozwiń. W nagłówku tabeli zwija wszystkie obsłużone pociągi (lub całkowicie je ukrywa, jeśli włączone jest „Ukryj zakończone pociągi" w ramach „Aktywne na górze"); w wierszu pociągu zwija tylko dany wiersz. |

---

### Bloki

Bloki torowe reprezentują fizyczne odcinki toru między sąsiednimi stacjami. Są wyświetlane pod nagłówkiem po lewej i prawej stronie.

![image](./images/dispatcher/dispatcher_block_overview.png "Przegląd bloków")

Pozycjonowanie lewo/prawo odzwierciedla fizyczny układ linii i jest konfigurowane dla każdej stacji w portalu administratora. Każdy blok pokazuje:

- Nazwę sąsiedniej stacji.
- Nazwę pociągu i strzałkę kierunkową (gdy pociąg jest oferowany lub zajmuje blok).
- Stan bloku (kolor).
- Pole wiadomości bezpośredniej do sąsiedniej stacji.
- Ikonę dzwonka — dzwoni alarmem w sąsiedniej stacji (dostępne, gdy blok jest zajęty).

**Kolory bloku:**

| Kolor | Znaczenie |
| --- | --- |
| 🟢 Zielony | Blok jest wolny. |
| 🟡 Żółty | Oferta pociągu oczekuje na przyjęcie. |
| 🔴 Czerwony | Oferta została przyjęta — blok jest zajęty przez pociąg. |

**Strzałki kierunkowe** przy pozycji pociągu wskazują kierunek jazdy pociągu względem tej stacji:

- Strzałka skierowana **do** stacji = pociąg przyjeżdżający.
- Strzałka skierowana **od** stacji = pociąg odjeżdżający.

**Bloki wielotorowe** pokazują numer toru dla każdej pozycji, gdy odcinek ma więcej niż jeden tor:

![image](./images/dispatcher/dispatcher_multitrack_blocks.png "Blok wielotorowy")

**Zmiana kolejności bloków:**

Bloki można przestawiać metodą przeciągnij i upuść. Niebieska ramka wyróżnia docelową pozycję upuszczenia. Bloki można przestawiać zarówno poziomo (obok siebie), jak i pionowo (w ułożonych rzędach).

![image](./images/dispatcher/dispatcher_blocks_order.gif "Zmiana kolejności bloków")

**Stan zaoferowany** — blok żółknie, pojawia się nazwa pociągu i strzałka kierunkowa oraz wyświetlana jest ikona dzwonka, którą dyżurny może użyć do zaalarmowania sąsiedniej stacji:

![image](./images/dispatcher/dispatcher_block_offered.png "Zaoferowany pociąg w bloku")

**Stan przyjęty** — blok czerwienieje, nazwa pociągu pozostaje żółta, ponieważ nadal stoi w stacji. Pozostałe informacje pozostają takie same jak w stanie zaoferowanym:

![image](./images/dispatcher/dispatcher_block_accepted.png "Przyjęty pociąg w bloku")

**Stan odjazdu** — blok jest czerwony, nazwa pociągu czerwienieje po potwierdzeniu odjazdu:

![image](./images/dispatcher/dispatcher_block_departed.png "Odjechany pociąg w bloku")

---

### Dodawanie pociągu do układu

Kliknij przycisk **+** w tabeli pociągów, aby dodać pociąg do układu.

![image](./images/dispatcher/dispatcher_add_train.png "Dodawanie pociągu do układu")

Po dodaniu pociąg pojawia się w widoku stacji z odpowiednim wyróżnieniem. Przycisk **+** znika dla tego pociągu we wszystkich innych stacjach — pociąg można dodać tylko raz.

![image](./images/dispatcher/dispatcher_added_train.png "Dodany pociąg do układu")

> [!IMPORTANT]
> Jeśli dodasz pociąg w stacji innej niż jego zaplanowana stacja początkowa, pojawi się monit potwierdzający. Dodanie pociągu poza jego stacją początkową może zakłócić jego obieg. Używaj tego tylko w razie konieczności.

![image](./images/dispatcher/dispatcher_added_train_warning.png "Potwierdzenie przy dodawaniu poza stacją początkową")

---

### Pociągi przyjeżdżające

Gdy sąsiednia stacja oferuje pociąg, odtwarzany jest alarm dźwiękowy, wiersz pociągu jest wyróżniony, a sąsiedni blok torowy żółknie. Dyżurny musi przyjąć lub odrzucić ofertę.

![image](./images/dispatcher/dispatcher_incomming_train.png "Przychodząca oferta pociągu")

W przypadku odrzucenia dyżurny musi podać powód.

![image](./images/dispatcher/dispatcher_rejecting_offered_train.png "Odrzucanie oferty")

Po przyjęciu oferty:

- Sąsiedni blok torowy czerwienieje.
- Jeśli pociąg już odjechał z sąsiedniej stacji (lub jest w drodze), **czas przyjazdu** zieleni się i staje się klikalny. Kliknięcie potwierdza przyjazd pociągu do tej stacji.
- Jeśli pociąg jeszcze nie odjechał, ofertę można nadal wycofać przyciskiem minus (−).
- Tor, na który pociąg przyjedzie, można wstępnie wybrać jeszcze zanim fizycznie dotrze; wstępnie wybrany tor zostaje zastosowany automatycznie w momencie potwierdzenia przyjazdu.

![image](./images/dispatcher/dispatcher_accepted_train.png "Przyjęta oferta")

Po przyjęciu, jeśli pociąg nadal stoi w sąsiedniej stacji, można również natychmiast przekazać ofertę do następnej stacji — patrz [Pociągi przejazdowe](#pociągi-przejazdowe).

> [!NOTE]
> DD-MB nie jest systemem sterowania ruchem kolejowym. Oprogramowanie nie zapobiega zaoferowaniu drugiego pociągu do zajętego bloku. Za bezpieczną eksploatację odpowiadają dyżurni.

**Przychodząca oferta poza widokiem:**

Jeśli oferowany pociąg nie jest widoczny w bieżącej pozycji przewijania, pojawia się żółty baner z danymi pociągu i strzałką kierunku przewijania. Kliknięcie banera wyśrodkowuje widok na tym pociągu.

![image](./images/dispatcher/dispatcher_incomming_train_alert.png "Baner powiadomienia o przychodzącym pociągu")

Alternatywnie kliknięcie nazwy pociągu bezpośrednio w żółtym bloku torowym przewija widok do wiersza pociągu.

![image](./images/dispatcher/dispatcher_incomming_train_block_scroll.png "Klikalna nazwa pociągu w bloku")

---

### Obsługa pociągów w stacji

Gdy przyjazd pociągu zostanie potwierdzony, tło jego wiersza zmienia się na kolor pociągu stojącego. Dostępne są dwie akcje:

- **>** — Zaoferuj pociąg następnej stacji.
- **✕** — Usuń pociąg z układu.

![image](./images/dispatcher/dispatcher_train_in_station.png "Pociąg w stacji")

Kliknięcie **>** oferuje pociąg sąsiedniej stacji. Blok torowy żółknie, oczekując na odpowiedź sąsiedniego dyżurnego.

> [!TIP]
> Jeśli sąsiedni dyżurny nie odpowiada, kliknij ikonę dzwonka w bloku torowym, aby wywołać alarm dźwiękowy w jego stacji. Dyżurny zostanie również powiadomiony banerem.
> ![image](./images/dispatcher/dispatcher_incomming_alert.png "Powiadomienie o przyjeżdżającym pociągu")

Ofertę można wycofać w dowolnym momencie przed odjazdem pociągu, klikając przycisk minus (−) w kolumnie Oferta. Aby potwierdzić odjazd, kliknij wyróżniony czas odjazdu.

![image](./images/dispatcher/dispatcher_offered_train.png "Zaoferowany pociąg oczekujący na przyjęcie")

Jeśli pociąg został już wyprawiony i zajmuje blok, można go nadal wycofać, dopóki sąsiednia stacja nie potwierdzi przyjazdu. Przycisk wycofania wyświetla się jako strzałka powrotu (↩) w kolumnie Oferta.

![image](./images/dispatcher/dispatcher_retract_train.png "Wycofywanie wyprawionego pociągu")

---

### Usuwanie pociągów

Pociągi można usunąć z układu, klikając przycisk **✕**.

- **W stacji końcowej** — pociąg zostaje trwale usunięty; jego obieg jest uznawany za zakończony. Pociągu nie można ponownie dodać, dopóki nie zostanie wykonany reset układu w portalu administratora.
- **W dowolnej innej stacji** — pojawia się okno dialogowe z pytaniem, czy usunięcie ma być trwałe. Trwałe usunięcie jest domyślnie odznaczone. Trwałego usunięcia używaj tylko w wyjątkowych okolicznościach (np. awaria lokomotywy). Aby usunąć pociąg w środku trasy, musisz podać hasło do *usuwania*, konfigurowalne w portalu administratora. Domyślnie odpowiada ono hasłu administratora.

Jeśli w menu hamburger włączone jest **Automatyczne przypisywanie pociągu**, a uwagi zakończonego pociągu odwołują się do kolejnego pociągu korzystającego z tej samej lokomotywy/składu (zobacz [Uwagi do pociągu](#uwagi-do-pociągu)), ten kolejny pociąg jest automatycznie dodawany do układu na tej samej stacji w chwili zakończenia obiegu, przejmując właśnie zwolniony faktyczny tor.

---

### Pociągi przejazdowe

Przejazd występuje, gdy pociąg jest przekazywany do następnej stacji, zanim fizycznie do niej dotrze. Jest to przydatne dla pociągów ekspresowych lub niezatrzymujących się.

Gdy oferta z sąsiedniej stacji zostaje przyjęta, a pociąg jeszcze nie dotarł, kliknięcie przycisku oferty (**>**) natychmiast przekazuje ofertę do następnej stacji. Czas odjazdu jest wyróżniony odmiennym kolorem, aby odróżnić przejazd od standardowego odjazdu. Kliknięcie tego czasu odjazdu jednocześnie potwierdza przyjazd i odjazd.

![image](./images/dispatcher/dispatcher_pass_through_train.png "Pociąg przejazdowy")

---

### Odrzucone oferty pociągów

Jeśli sąsiednia stacja odrzuci ofertę pociągu, przy wierszu pociągu obok przycisku oferty pojawia się mały przycisk **ℹ**. Kliknięcie go pokazuje powód podany przez odrzucającego dyżurnego.

![image](./images/dispatcher/dispatcher_rejected_train.png "Odrzucony pociąg")

![image](./images/dispatcher/dispatcher_retract_details_train.png "Szczegóły powodu odrzucenia")

---

### Uwagi do pociągu

Niektóre stacje wymagają specjalnych czynności dla określonych pociągów — przygotowania towaru, zmiany lokomotywy, odczepiania wagonów itp. Gdy taka uwaga istnieje (zaimportowana z Grafikonu), przy wierszu pociągu pojawia się ikona informacji (**ℹ**). Kliknięcie jej pokazuje pełną uwagę. Okienko to można również zamknąć klawiszem **Esc**, oprócz przycisku zamknięcia.

![image](./images/dispatcher/dispatcher_train_info.png "Wskaźnik uwagi do pociągu")

![image](./images/dispatcher/dispatcher_train_info_details.png "Szczegóły uwagi do pociągu")

---

### Automatyczne przypisywanie pociągu

![image](./images/dispatcher/dispatcher_automatic_train_assignment.png "Automatyczne przypisywanie pociągu")

Dostępne w menu hamburger jako **Automatyczne przypisywanie pociągu** (domyślnie włączone). Gdy obieg pociągu zostaje trwale zakończony na jego własnej stacji końcowej — przez usunięcie (**✕**) lub potwierdzenie jego ostatniego odjazdu — a jego uwagi (zobacz [Uwagi do pociągu](#uwagi-do-pociągu)) odwołują się do kolejnego pociągu korzystającego z tej samej lokomotywy/składu (np. „HV: HV_PN6 na Pn 42001 (0:41)"), ten kolejny pociąg jest automatycznie dodawany do układu na tej samej stacji, przejmując faktyczny tor zakończonego pociągu. Nie jest potrzebne ręczne „Dodawanie" ani ponowne wprowadzanie toru.

Wykrywanie jest niezależne od języka: system rozpoznaje sam wzorzec numeru pociągu i czasu odjazdu, a nie konkretne słowo łączące, więc działa niezależnie od tego, w jakim języku napisane są uwagi.

Jeśli kolejny pociąg nie jest jeszcze dostępny w danym momencie (np. nie jest jeszcze obecny w zaimportowanym układzie), jego tor pozostaje w kolejce, dzięki czemu zostanie przejęty przy kolejnym ręcznym lub automatycznym dodaniu; jeśli jest już aktywny gdzie indziej, pozostaje nienaruszony.

Jest to ustawienie wyłącznie dla dyżurnego ruchu, przełączane osobno dla każdej przeglądarki z menu hamburger. Widok uproszczony (maszynisty) nie ma do niego przełącznika i domyślnie ma je **wyłączone**, mimo że ta sama funkcja jest dostępna, jeśli zostanie uruchomiona z tego widoku.

---

### Pociąg dodatkowy

Pociąg dodatkowy to pociąg dodany do układu poza normalnym rozkładem jazdy — bez ograniczeń co do czasu lub stacji początkowej. Używaj go w sytuacjach specjalnych lub awaryjnych.

Otwórz menu hamburger i wybierz **Dodaj pociąg dodatkowy**. Wprowadź numer pociągu i kliknij **Dodaj**.

![image](./images/dispatcher/dispatcher_add_extra_train.png "Dodawanie pociągu dodatkowego")

Pociąg dodatkowy pojawia się na górze listy pociągów w bieżącym czasie modelowym.

![image](./images/dispatcher/dispatcher_extra_train.png "Pociąg dodatkowy na liście")

Można go zaoferować dowolnej sąsiedniej stacji tak samo jak każdy inny pociąg.

![image](./images/dispatcher/dispatcher_extra_train_offer.png "Oferowanie pociągu dodatkowego")

---

### Wyświetlanie maszynistów

Jeśli funkcja Turnusy jest skonfigurowana, każdy pociąg może mieć przypisanego maszynistę. Aby pokazać imiona maszynistów w widoku dyżurnego, otwórz menu hamburger i włącz **Pokaż przypisania**.

![image](./images/dispatcher/dispatcher_show_assignments.png "Przełącznik pokazywania przypisań")

Po włączeniu imię przypisanego maszynisty pojawia się obok nazwy pociągu na liście pociągów.

![image](./images/dispatcher/dispatcher_train_driver.png "Przypisany maszynista pokazany obok nazwy pociągu")

Przełącznik jest domyślnie wyłączony.

---

### Graficzne rozkłady jazdy

Jeśli administrator zaimportował rozkłady jazdy SVG, można je otworzyć z widoku dyżurnego, klikając przycisk **Otwórz rozkład jazdy** w nagłówku.

![image](./images/dispatcher/dispatcher_graphical_timetables.png "Otwieranie listy rozkładów jazdy")

Pojawia się lista dostępnych rozkładów jazdy. Wybierz jeden, aby otworzyć go w nowym oknie.

![image](./images/dispatcher/dispatcher_graphical_timetable_overview.png "Widok graficznego rozkładu jazdy")

Jeśli rozkład jazdy zawiera bieżącą stację, jest ona automatycznie wyróżniona. Użyj paska powiększenia, aby powiększyć obraz. Jeśli czas modelowy jest aktywny, można włączyć znacznik bieżącego czasu dla łatwiejszej orientacji.

Zawsze możesz kliknąć nazwę pociągu w widoku dyżurnego. Ta czynność wyróżni wybrany pociąg w graficznym rozkładzie jazdy.

---

### Tablica odjazdów

Każda stacja ma żywą **tablicę odjazdów**, otwieraną z menu hamburger opcją **Tablica odjazdów**. Otwiera się w nowym oknie/karcie przeglądarki i pokazuje nadchodzące pociągi stacji: numer pociągu, stację docelową, kierunek (następną stację), Aktualnie w (stacja, w której pociąg obecnie fizycznie się znajduje, ta sama wartość co w kolumnie "Ostatnio" w widoku dyżurnego ruchu — puste, jeśli pociąg nie jest jeszcze w układzie), czas odjazdu i tor (widoczny dopiero, gdy pociąg faktycznie znajduje się na stacji).

Pociągi aktualnie na stacji są zawsze wymienione jako pierwsze, a pozostałe pociągi są posortowane według planowanego czasu odjazdu — pociąg zachowuje pierwszą pozycję również podczas gdy jest oferowany lub przyjęty do następnej stacji, a z tablicy znika dopiero po faktycznym odjeździe. Pociągi kończące bieg na wyświetlanej stacji nigdy nie są wymienione, ponieważ nigdy z niej nie odjeżdżają. Tablica aktualizuje się na żywo wraz z przyjazdem, odjazdem lub zmianą toru pociągu — ręczne odświeżanie nie jest potrzebne. Nie wymaga logowania, więc nadaje się na osobny ekran lub drugi monitor na stacji.

---

### Aktywne na górze

Domyślnie sortowanie odbywa się według czasu odjazdu wyeksportowanego z Grafikonu. W większych stacjach przydatne może być utrzymywanie aktywnych pociągów na górze listy. Włącz **Aktywne na górze** w menu hamburger, aby posortować listę pociągów na trzy grupy, od góry do dołu: **zakończone**, **aktywne**, **nadchodzące** — każda grupa jest dodatkowo sortowana wewnętrznie według czasu odjazdu.

![image](./images/dispatcher/dispatcher_active_on_top_menu.png "Aktywne na górze")

Po włączeniu przy każdym aktywnym pociągu pojawiają się małe strzałki góra/dół, umożliwiające dyżurnemu ręczne przestawianie aktywnych pociągów w ramach ich grupy (np. zgodnie z przypisaniem torów). Gdy aktywny pociąg zostanie zakończony dla dyżurnego (np. potwierdzono jego przyjazd do następnej stacji), automatycznie przenosi się na górę grupy zakończonych.

![image](./images/dispatcher/dispatcher_train_reorder.png "Zmiana kolejności pociągów")

Użyj **Resetuj kolejność** w menu hamburger, aby odrzucić ręczne sortowanie i wrócić do domyślnego sortowania według czasu odjazdu.

---

### Dziennik stacji

Na samym dole ekranu znajduje się Dziennik stacji. Można go rozwinąć za pomocą małej strzałki przy wierszu, a jego wysokość można dostosować, przeciągając uchwyt nad nim. Dziennik zawiera zapisy tego, co dzieje się w stacji i globalnie, podzielone na dwie zakładki: **Lokalne** (zdarzenia w tej stacji) i **Globalne** (zdarzenia we wszystkich stacjach). Użyj pola filtra, aby wyszukać wpisy według numeru pociągu.

![image](./images/dispatcher/dispatcher_station_log.png "Dziennik stacji")

![image](./images/dispatcher/dispatcher_station_log_overview.png "Przegląd dziennika stacji")

---

### Wiadomości

Aplikacja zawiera wbudowaną funkcję wiadomości błyskawicznych. Istnieją dwa sposoby dostępu do niej — ogólnie przez zakładkę wiadomości lub bezpośrednio do sąsiedniej stacji przez ikonę wiadomości na bloku.

![image](./images/dispatcher/dispatcher_messaging.png "Wiadomości")

Podczas dostępu przez blok wiadomości możesz wybrać odbiorcę lub wysłać wiadomość rozgłoszeniową do wszystkich stacji.

![image](./images/dispatcher/dispatcher_messaging_recipients.png "Odbiorcy wiadomości")

Kliknięcie ikony wiadomości na bloku bezpośrednio wstępnie wybiera odbiorcę.

![image](./images/dispatcher/dispatcher_messaging_recipients_pre-select.png "Wstępny wybór odbiorcy wiadomości")

Gdy są nieprzeczytane wiadomości przychodzące, przycisk zmienia kolor na niebieski. Jeśli wiadomość pochodzi z sąsiedniego bloku, ikona wiadomości na bloku również zmienia kolor na niebieski.

![image](./images/dispatcher/dispatcher_messaging_incoming.png "Wiadomość przychodząca")

---

---

## Deutsch

### Inhaltsverzeichnis

- [Grundansicht](#grundansicht)
- [Blöcke](#blöcke)
- [Zug zur Anlage hinzufügen](#zug-zur-anlage-hinzufügen)
- [Ankommende Züge](#ankommende-züge)
- [Züge in der Station bedienen](#züge-in-der-station-bedienen)
- [Züge entfernen](#züge-entfernen)
- [Durchfahrende Züge](#durchfahrende-züge)
- [Abgelehnte Zugangebote](#abgelehnte-zugangebote)
- [Zughinweise](#zughinweise)
- [Automatische Zugzuweisung](#automatische-zugzuweisung)
- [Sonderzug](#sonderzug)
- [Triebfahrzeugführer anzeigen](#triebfahrzeugführer-anzeigen)
- [Grafische Fahrpläne](#grafische-fahrpläne)
- [Abfahrtstafel](#abfahrtstafel)
- [Aktive oben](#aktive-oben)
- [Stationsprotokoll](#stationsprotokoll)
- [Nachrichten](#nachrichten)

---

### Grundansicht

Der folgende Screenshot zeigt die Standardansicht des Fahrdienstleiters in DD-MB.

**Hauptbildschirm:**

![image](./images/dispatcher/dispatcher_init_view.png "Standardansicht")

Hervorgehobene Bereiche:

- **Grafische Fahrpläne** — Öffnet einen grafischen Fahrplan (SVG), falls einer vom Administrator importiert wurde.
- **Nachrichtenzentrale** — Sofortnachrichten zwischen Stationen oder Rundnachricht an alle Stationen.
- **Modellzeit** — Aktuelle Modellzeit, größer dargestellt und in der Kopfzeile zentriert. Zeigt `00:00`, wenn keine Zeitquelle aktiv ist. Im pausierten Zustand wechselt sie alle ~3 Sekunden zwischen der tatsächlichen Zeit und der Beschriftung „PAUSED", damit die Kopfzeile weiterhin „lebendig" wirkt.
- **Burger-Menü** — Weitere Optionen und Einstellungen für die Fahrdienstleiter-Ansicht.
- **Blöcke** — Streckenblöcke zu Nachbarstationen auf der linken und rechten Seite der Station des Fahrdienstleiters.
- **Zug hinzufügen** — Fügt einen Zug zur Anlage hinzu. Hauptsächlich verwendet bei verdeckten Stationen oder Stationen neben einer automatischen verdeckten Station.
- **Aktionsbanner** — Erscheint, wenn ein Zug oder eine Zugeinheit die Aufmerksamkeit des Fahrdienstleiters erfordert (z. B. eingehendes Angebot, ausstehende Abfahrt).
- **Verbindungsstatus** — Ein kleiner Punkt neben der Modellzeit zeigt den Serververbindungsstatus an: grün bei verbundener, rot (blinkend) bei getrennter Verbindung.

**Burger-Menü:**

![image](./images/dispatcher/dispatcher_burger_menu.png "Burger-Menü")

Optionen des Burger-Menüs:

| Option | Beschreibung |
|---|---|
| **Sonderzug hinzufügen** | Fügt einen Zug ohne Einschränkungen zur Anlage hinzu. Für besondere oder Notfallsituationen. |
| **Abfahrtstafel** | Öffnet in einem neuen Fenster eine Live-Abfahrtstafel für diese Station — zeigt anstehende/aktive Züge mit Zielbahnhof, Richtung, Abfahrtszeit und Gleis. |
| **Geschwindigkeit** | Zeigt die aktuelle Zeitgeschwindigkeit (Beschleuniger) der Modelluhr sowie den Status (läuft/pausiert) an. |
| **Sprache** | Wechselt die Sprache der Fahrdienstleiter-Ansicht. |
| **Textgröße** | Passt die Schriftgröße für bessere Lesbarkeit an. |
| **Zeilenfarben** | Passt die Hintergrundfarben für ankommende und stehende Züge an. |
| **Benachrichtigungston** | Wählt den Alarmton, der bei einem eingehenden Zugangebot abgespielt wird. |
| **Design** | Wechselt zwischen Dunkel (Standard) und Hell. |
| **Zuweisungen anzeigen** | Schaltet die Anzeige des zugewiesenen Triebfahrzeugführernamens je Zug um (erfordert die Turnusse-Funktion). |
| **Aktive oben** | Schaltet die Sortierung „Aktive oben" um. |
| **Sortierung zurücksetzen** | Wird nur angezeigt, wenn „Aktive oben" aktiviert ist. Setzt die manuelle Reihenfolge der aktiven Züge auf die Standard-Abfahrtszeit-Sortierung zurück. |
| **Trennlinie für abgefahrene Züge** | Nur nutzbar, wenn „Aktive oben" aktiviert ist. Zeichnet eine dicke untere Umrandung unter dem letzten Zug, der seine Ausgangsstation bereits verlassen hat und dessen Ankunft an der nächsten Station bestätigt wurde, sodass auf einen Blick erkennbar ist, wo abgeschlossene Züge enden und noch aktive beginnen. Standardmäßig aktiviert. |
| **Abgeschlossene Züge ausblenden** | Nur nutzbar, wenn „Aktive oben" aktiviert ist. Wenn aktiviert, blendet die „↕"-Schaltfläche in der Tabellenüberschrift abgeschlossene Züge (aus dem Gleisplan entfernt oder mit bestätigter Ankunft an der nächsten Station) vollständig aus, statt sie nur einzuklappen. |
| **Automatische Zugzuweisung** | Wenn der Umlauf eines Zuges an seiner eigenen Endstation endgültig beendet wird und seine Hinweise auf einen Anschlusszug mit derselben Lokomotive/demselben Wagenzug verweisen (z. B. „HV: HV_PN6 na Pn 42001 (0:41)"), wird dieser Anschlusszug automatisch an derselben Station zur Anlage hinzugefügt und übernimmt das tatsächliche Gleis des beendeten Zuges — kein manuelles „Hinzufügen" nötig. Die Erkennung funktioniert unabhängig von der Sprache der Hinweise. Standardmäßig aktiviert. |
| **Über** | Zeigt Version und Informationen zur App. |
| **Abmelden** | Kehrt zur Stationsauswahl zurück. |

**Fahrdienstleiter-Tabelle:**

![image](./images/dispatcher/dispatcher_train_table.png "Zugtabelle")

Spalten von links nach rechts:

| Spalte | Beschreibung |
|---|---|
| **+** | Fügt einen Zug zur Anlage hinzu. Wesentlich für verdeckte Stationen und Stationen neben einer automatischen verdeckten Station. |
| **Von** | Vorherige Station, von der der Zug kommt. |
| **Zug** | Zugname. Wenn Turnusse aktiviert sind, wird der Name des zugewiesenen Triebfahrzeugführers in Klammern angezeigt. |
| **Gleis** | Bahnsteig-/Gleisnummer aus Grafikon. Bearbeitbar, solange der Zug aktiv ist — Auswahl aus der für die Station konfigurierten Gleisliste, oder Eingabe eines eigenen Werts, falls keine konfiguriert ist. Nur zur Information — hat keinen Einfluss auf die Zugbewegungslogik. |
| **Ankunft** | Geplante Ankunftszeit. Klicken, um die Ankunft des Zuges in dieser Station zu bestätigen. |
| **Abfahrt** | Geplante Abfahrtszeit. Klicken, um die Abfahrt des Zuges aus dieser Station zu bestätigen. |
| **Aktuell in** | Letzte Station, in der die Ankunft des Zuges bestätigt wurde. |
| **Nach** | Nächste Station, zu der der Zug unterwegs ist. |
| **Angebot** | Angebots- oder Rückzugsschaltfläche. Erscheint, sobald der Zug in der Station steht oder ein Angebot gesendet wurde. |
| **↕** | Ein-/Ausklapp-Schaltfläche. In der Tabellenüberschrift klappt sie alle abgefertigten Züge ein (oder blendet sie vollständig aus, wenn „Abgeschlossene Züge ausblenden" unter „Aktive oben" aktiviert ist); in einer Zugzeile klappt sie nur diese Zeile ein. |

---

### Blöcke

Streckenblöcke repräsentieren die physischen Gleisabschnitte zwischen Nachbarstationen. Sie werden unterhalb der Kopfzeile auf der linken und rechten Seite angezeigt.

![image](./images/dispatcher/dispatcher_block_overview.png "Blocküberblick")

Die Links-/Rechts-Positionierung spiegelt die physische Streckenanordnung wider und wird pro Station im Admin-Portal konfiguriert. Jeder Block zeigt:

- Name der Nachbarstation.
- Zugname und Richtungspfeil (wenn ein Zug angeboten wird oder den Block belegt).
- Blockstatus (Farbe).
- Direktnachrichtenfeld zur Nachbarstation.
- Glockensymbol — löst einen Alarm bei der Nachbarstation aus (verfügbar, wenn der Block belegt ist).

**Blockfarben:**

| Farbe | Bedeutung |
| --- | --- |
| 🟢 Grün | Block ist frei. |
| 🟡 Gelb | Ein Zugangebot steht aus (wartet auf Annahme). |
| 🔴 Rot | Angebot wurde angenommen — Block ist von einem Zug belegt. |

**Richtungspfeile** an einem Zugeintrag zeigen die Fahrtrichtung des Zuges relativ zu dieser Station an:

- Pfeil zeigt **in** die Station = ankommender Zug.
- Pfeil zeigt **von** der Station weg = abfahrender Zug.

**Mehrgleisige Blöcke** zeigen eine Gleisnummer für jeden Platz, wenn ein Abschnitt mehr als ein Gleis hat:

![image](./images/dispatcher/dispatcher_multitrack_blocks.png "Mehrgleisiger Block")

**Blöcke neu anordnen:**

Blöcke können per Drag-and-Drop neu angeordnet werden. Ein blauer Rahmen hebt die Ablageposition hervor. Blöcke können sowohl horizontal (nebeneinander) als auch vertikal (in gestapelten Reihen) neu angeordnet werden.

![image](./images/dispatcher/dispatcher_blocks_order.gif "Block neu anordnen")

**Angebotener Zustand** — Block wird gelb, Zugname und Richtungspfeil erscheinen, und ein Glockensymbol wird angezeigt, damit der Fahrdienstleiter die Nachbarstation bei Bedarf alarmieren kann:

![image](./images/dispatcher/dispatcher_block_offered.png "Angebotener Zug im Block")

**Angenommener Zustand** — Block wird rot, Zugname bleibt gelb, da der Zug noch in der Station steht. Alle weiteren Informationen bleiben wie im angebotenen Zustand:

![image](./images/dispatcher/dispatcher_block_accepted.png "Angenommener Zug im Block")

**Abgefertigter Zustand** — Block ist rot, Zugname wird rot, sobald die Abfahrt bestätigt ist:

![image](./images/dispatcher/dispatcher_block_departed.png "Abgefahrener Zug im Block")

---

### Zug zur Anlage hinzufügen

Klicken Sie auf die Schaltfläche **+** in der Zugtabelle, um einen Zug zur Anlage hinzuzufügen.

![image](./images/dispatcher/dispatcher_add_train.png "Zug zur Anlage hinzufügen")

Nach dem Hinzufügen erscheint der Zug in der Stationsansicht mit entsprechender Hervorhebung. Die Schaltfläche **+** verschwindet für diesen Zug an allen anderen Stationen — ein Zug kann nur einmal hinzugefügt werden.

![image](./images/dispatcher/dispatcher_added_train.png "Zug zur Anlage hinzugefügt")

> [!IMPORTANT]
> Wenn Sie einen Zug an einer anderen Station als seinem planmäßigen Ausgangspunkt hinzufügen, erscheint eine Bestätigungsaufforderung. Das Hinzufügen eines Zuges abseits seines Ausgangspunkts kann seinen Umlauf beeinträchtigen. Verwenden Sie dies nur bei Bedarf.

![image](./images/dispatcher/dispatcher_added_train_warning.png "Bestätigung beim Hinzufügen abseits des Ausgangspunkts")

---

### Ankommende Züge

Wenn eine Nachbarstation einen Zug anbietet, ertönt ein akustischer Alarm, die Zugzeile wird hervorgehoben und der benachbarte Streckenblock wird gelb. Der Fahrdienstleiter muss das Angebot entweder annehmen oder ablehnen.

![image](./images/dispatcher/dispatcher_incomming_train.png "Eingehendes Zugangebot")

Bei Ablehnung muss der Fahrdienstleiter einen Grund angeben.

![image](./images/dispatcher/dispatcher_rejecting_offered_train.png "Ablehnen eines Angebots")

Wenn das Angebot angenommen wird:

- Der benachbarte Streckenblock wird rot.
- Wenn der Zug die Nachbarstation bereits verlassen hat (oder unterwegs ist), wird die **Ankunftszeit** grün und klickbar. Ein Klick bestätigt die Ankunft des Zuges in dieser Station.
- Wenn der Zug noch nicht abgefahren ist, kann das Angebot weiterhin über die Minus-Schaltfläche (−) zurückgezogen werden.
- Das Gleis, auf dem der Zug ankommen wird, kann bereits vor der tatsächlichen Ankunft vorab ausgewählt werden; das vorab ausgewählte Gleis wird automatisch übernommen, sobald die Ankunft bestätigt wird.

![image](./images/dispatcher/dispatcher_accepted_train.png "Angenommenes Angebot")

Nach der Annahme, wenn der Zug noch in der Nachbarstation steht, ist es auch möglich, das Angebot sofort an die nächste Station weiterzuleiten — siehe [Durchfahrende Züge](#durchfahrende-züge).

> [!NOTE]
> DD-MB ist kein Stellwerkssystem. Die Software verhindert nicht, dass ein zweiter Zug in einen belegten Block angeboten wird. Die Fahrdienstleiter sind für den sicheren Betrieb verantwortlich.

**Eingehendes Angebot außerhalb der Ansicht:**

Wenn der angebotene Zug in der aktuellen Scrollposition nicht sichtbar ist, erscheint ein gelbes Hinweisbanner mit den Zugdaten und einem Scrollrichtungspfeil. Ein Klick auf das Banner zentriert die Ansicht auf diesen Zug.

![image](./images/dispatcher/dispatcher_incomming_train_alert.png "Hinweisbanner für ankommenden Zug")

Alternativ scrollt ein Klick auf den Zugnamen direkt im gelben Streckenblock zur Zugzeile.

![image](./images/dispatcher/dispatcher_incomming_train_block_scroll.png "Klickbarer Zugname im Block")

---

### Züge in der Station bedienen

Sobald die Ankunft eines Zuges bestätigt ist, ändert sich der Zeilenhintergrund in die Farbe für stehende Züge. Zwei Aktionen sind verfügbar:

- **>** — Zug an die nächste Station anbieten.
- **✕** — Zug aus der Anlage entfernen.

![image](./images/dispatcher/dispatcher_train_in_station.png "Zug in der Station")

Ein Klick auf **>** bietet den Zug der Nachbarstation an. Der Streckenblock wird gelb, während auf die Antwort des benachbarten Fahrdienstleiters gewartet wird.

> [!TIP]
> Wenn der benachbarte Fahrdienstleiter nicht reagiert, klicken Sie auf das Glockensymbol im Streckenblock, um einen akustischen Alarm in seiner Station auszulösen. Der Fahrdienstleiter wird ebenfalls durch ein Banner benachrichtigt.
> ![image](./images/dispatcher/dispatcher_incomming_alert.png "Benachrichtigung über ankommenden Zug")

Das Angebot kann jederzeit vor der Abfahrt des Zuges durch Klicken auf die Minus-Schaltfläche (−) in der Spalte Angebot zurückgezogen werden. Um die Abfahrt zu bestätigen, klicken Sie auf die hervorgehobene Abfahrtszeit.

![image](./images/dispatcher/dispatcher_offered_train.png "Angebotener Zug wartet auf Annahme")

Wenn der Zug bereits abgefertigt wurde und den Block belegt, kann er weiterhin zurückgezogen werden, bis die Nachbarstation die Ankunft bestätigt. Die Rückzugsschaltfläche erscheint als Rückpfeil (↩) in der Spalte Angebot.

![image](./images/dispatcher/dispatcher_retract_train.png "Zurückziehen eines abgefertigten Zuges")

---

### Züge entfernen

Züge können durch Klicken auf die Schaltfläche **✕** aus der Anlage entfernt werden.

- **An einer Endstation** — der Zug wird dauerhaft entfernt; sein Umlauf gilt als abgeschlossen. Der Zug kann erst wieder hinzugefügt werden, nachdem im Admin-Portal ein Anlagen-Reset durchgeführt wurde.
- **An jeder anderen Station** — ein Dialog fragt, ob die Entfernung dauerhaft sein soll. Dauerhafte Entfernung ist standardmäßig deaktiviert. Verwenden Sie die dauerhafte Entfernung nur in Ausnahmefällen (z. B. Lokschaden). Um einen Zug unterwegs zu entfernen, müssen Sie das im Admin-Portal konfigurierbare *Entfernungs*-Passwort angeben. Standardmäßig entspricht es dem Admin-Passwort.

Wenn im Burger-Menü **Automatische Zugzuweisung** aktiviert ist und die Hinweise des beendeten Zuges auf einen Anschlusszug mit derselben Lokomotive/demselben Wagenzug verweisen (siehe [Zughinweise](#zughinweise)), wird dieser Anschlusszug in dem Moment, in dem der Umlauf endet, automatisch an derselben Station zur Anlage hinzugefügt und übernimmt das gerade freigewordene tatsächliche Gleis.

---

### Durchfahrende Züge

Eine Durchfahrt liegt vor, wenn ein Zug an die nächste Station weitergeleitet wird, bevor er physisch dort ankommt. Dies ist nützlich für Express- oder nicht haltende Züge.

Wenn das Angebot von einer Nachbarstation angenommen wurde und der Zug noch nicht angekommen ist, leitet ein Klick auf die Angebots-Schaltfläche (**>**) das Angebot sofort an die nächste Station weiter. Die Abfahrtszeit wird in einer abweichenden Farbe hervorgehoben, um die Durchfahrt von einer normalen Abfahrt zu unterscheiden. Ein Klick auf diese Abfahrtszeit bestätigt gleichzeitig Ankunft und Abfahrt.

![image](./images/dispatcher/dispatcher_pass_through_train.png "Durchfahrender Zug")

---

### Abgelehnte Zugangebote

Wenn eine Nachbarstation ein Zugangebot ablehnt, erscheint neben der Angebots-Schaltfläche in der Zugzeile eine kleine **ℹ**-Schaltfläche. Ein Klick darauf zeigt den vom ablehnenden Fahrdienstleiter angegebenen Grund.

![image](./images/dispatcher/dispatcher_rejected_train.png "Abgelehnter Zug")

![image](./images/dispatcher/dispatcher_retract_details_train.png "Details zum Ablehnungsgrund")

---

### Zughinweise

Manche Stationen erfordern besondere Vorgänge für bestimmte Züge — Frachtvorbereitung, Lokwechsel, Abkuppeln usw. Wenn ein solcher Hinweis existiert (aus Grafikon importiert), erscheint ein Info-Symbol (**ℹ**) in der Zugzeile. Ein Klick darauf zeigt den vollständigen Hinweis. Das Popup kann zusätzlich zur Schließen-Schaltfläche auch mit der **Esc**-Taste geschlossen werden.

![image](./images/dispatcher/dispatcher_train_info.png "Zughinweis-Indikator")

![image](./images/dispatcher/dispatcher_train_info_details.png "Zughinweis-Details")

---

### Automatische Zugzuweisung

![image](./images/dispatcher/dispatcher_automatic_train_assignment.png "Automatische Zugzuweisung")

Verfügbar im Burger-Menü als **Automatische Zugzuweisung** (standardmäßig aktiviert). Wenn der Umlauf eines Zuges an seiner eigenen Endstation endgültig beendet wird — durch Entfernen (**✕**) oder Bestätigen seiner letzten Abfahrt — und seine Hinweise (siehe [Zughinweise](#zughinweise)) auf einen Anschlusszug mit derselben Lokomotive/demselben Wagenzug verweisen (z. B. „HV: HV_PN6 na Pn 42001 (0:41)"), wird dieser Anschlusszug automatisch an derselben Station zur Anlage hinzugefügt und übernimmt das tatsächliche Gleis des beendeten Zuges. Kein manuelles „Hinzufügen" oder erneutes Eingeben des Gleises ist nötig.

Die Erkennung ist sprachunabhängig: Sie erkennt das Muster aus Zugnummer und Abfahrtszeit selbst statt eines bestimmten Verbindungsworts, sodass sie unabhängig davon funktioniert, in welcher Sprache die Hinweise verfasst sind.

Ist der Anschlusszug in diesem Moment noch nicht verfügbar (z. B. noch nicht in der importierten Anlage vorhanden), bleibt sein Gleis dennoch vorgemerkt, sodass ein späteres manuelles oder automatisches Hinzufügen es übernimmt; ist er bereits an anderer Stelle aktiv, bleibt er unberührt.

Dies ist eine reine Fahrdienstleiter-Einstellung, die pro Browser über das Burger-Menü umgeschaltet wird. Die vereinfachte (Triebfahrzeugführer-)Ansicht hat hierfür keinen Umschalter und behandelt sie dort standardmäßig als **deaktiviert**, auch wenn dieselbe zugrunde liegende Funktion verfügbar ist, wenn sie von dieser Ansicht aus ausgelöst wird.

---

### Sonderzug

Ein Sonderzug ist ein Zug, der außerhalb des regulären Fahrplans zur Anlage hinzugefügt wird — ohne Einschränkungen bei Zeit oder Ausgangspunkt. Verwenden Sie dies für besondere oder Notfallsituationen.

Öffnen Sie das Burger-Menü und wählen Sie **Sonderzug hinzufügen**. Geben Sie die Zugnummer ein und klicken Sie auf **Hinzufügen**.

![image](./images/dispatcher/dispatcher_add_extra_train.png "Sonderzug hinzufügen")

Der Sonderzug erscheint oben in der Zugliste zur aktuellen Modellzeit.

![image](./images/dispatcher/dispatcher_extra_train.png "Sonderzug in der Liste")

Er kann wie jeder andere Zug jeder Nachbarstation angeboten werden.

![image](./images/dispatcher/dispatcher_extra_train_offer.png "Anbieten eines Sonderzugs")

---

### Triebfahrzeugführer anzeigen

Wenn die Turnusse-Funktion konfiguriert ist, kann jedem Zug ein Triebfahrzeugführer zugewiesen werden. Um die Namen der Triebfahrzeugführer in der Fahrdienstleiter-Ansicht anzuzeigen, öffnen Sie das Burger-Menü und aktivieren Sie **Zuweisungen anzeigen**.

![image](./images/dispatcher/dispatcher_show_assignments.png "Umschalter für Zuweisungen anzeigen")

Wenn aktiviert, erscheint der Name des zugewiesenen Triebfahrzeugführers neben dem Zugnamen in der Zugliste.

![image](./images/dispatcher/dispatcher_train_driver.png "Zugewiesener Triebfahrzeugführer neben dem Zugnamen angezeigt")

Der Umschalter ist standardmäßig deaktiviert.

---

### Grafische Fahrpläne

Wenn SVG-Fahrpläne vom Administrator importiert wurden, können sie über die Schaltfläche **Fahrplan öffnen** in der Kopfzeile aus der Fahrdienstleiter-Ansicht geöffnet werden.

![image](./images/dispatcher/dispatcher_graphical_timetables.png "Öffnen der Fahrplanliste")

Eine Liste verfügbarer Fahrpläne erscheint. Wählen Sie einen aus, um ihn in einem neuen Fenster zu öffnen.

![image](./images/dispatcher/dispatcher_graphical_timetable_overview.png "Grafische Fahrplanansicht")

Wenn der Fahrplan die aktuelle Station enthält, wird sie automatisch hervorgehoben. Verwenden Sie die Zoomleiste, um das Bild zu vergrößern. Wenn die Modellzeit aktiv ist, kann eine Zeitmarkierung zur einfacheren Orientierung eingeblendet werden.

Sie können jederzeit auf den Zugnamen in der Fahrdienstleiter-Ansicht klicken. Diese Aktion hebt den ausgewählten Zug im grafischen Fahrplan hervor.

---

### Abfahrtstafel

Jede Station verfügt über eine live **Abfahrtstafel**, die über die Burger-Menü-Option **Abfahrtstafel** geöffnet wird. Sie öffnet sich in einem neuen Browserfenster/-tab und zeigt die anstehenden Züge der Station: Zugnummer, Zielbahnhof, Richtung (nächste Station), Aktuell in (die Station, an der sich der Zug derzeit physisch befindet, derselbe Wert wie in der Spalte "Zuletzt" der Fahrdienstleiter-Ansicht — leer, wenn der Zug noch nicht in der Anlage ist), Abfahrtszeit und Gleis (wird erst angezeigt, sobald sich der Zug tatsächlich in der Station befindet).

Züge, die sich aktuell in der Station befinden, werden immer zuerst aufgeführt, gefolgt von den übrigen Zügen, sortiert nach planmäßiger Abfahrtszeit — ein Zug behält seine oberste Position auch, solange er der nächsten Station angeboten oder von ihr angenommen wurde, und verschwindet erst nach der tatsächlichen Abfahrt von der Tafel. Züge, die an der angezeigten Station enden, werden nie aufgeführt, da sie von dort nie abfahren. Die Tafel aktualisiert sich live bei Ankunft, Abfahrt oder Gleisänderung eines Zuges — eine manuelle Aktualisierung ist nicht erforderlich. Sie erfordert keine Anmeldung und eignet sich daher für einen eigenen Bildschirm oder einen zweiten Monitor an der Station.

---

### Aktive oben

Standardmäßig erfolgt die Sortierung nach der aus Grafikon exportierten Abfahrtszeit. In größeren Stationen kann es nützlich sein, aktive Züge oben in der Liste zu halten. Aktivieren Sie **Aktive oben** im Burger-Menü, um die Zugliste in drei Gruppen von oben nach unten zu sortieren: **abgeschlossen**, **aktiv**, **bevorstehend** — jede Gruppe wird intern weiterhin nach Abfahrtszeit sortiert.

![image](./images/dispatcher/dispatcher_active_on_top_menu.png "Aktive oben")

Wenn aktiviert, erscheinen bei jedem aktiven Zug kleine Auf-/Ab-Pfeile, mit denen der Fahrdienstleiter aktive Züge innerhalb ihrer Gruppe manuell neu anordnen kann (z. B. entsprechend der Gleiszuordnung). Sobald ein aktiver Zug für den Fahrdienstleiter abgeschlossen ist (z. B. seine Ankunft an der nächsten Station bestätigt wurde), verschiebt er sich automatisch nach oben in die Gruppe der abgeschlossenen Züge.

![image](./images/dispatcher/dispatcher_train_reorder.png "Züge neu anordnen")

Verwenden Sie **Sortierung zurücksetzen** im Burger-Menü, um die manuelle Sortierung zu verwerfen und zur standardmäßigen Sortierung nach Abfahrtszeit zurückzukehren.

---

### Stationsprotokoll

Ganz unten am Bildschirm befindet sich das Stationsprotokoll. Es kann über einen kleinen Pfeil an der Zeile aufgeklappt werden, und seine Höhe kann durch Ziehen des Griffs darüber angepasst werden. Das Protokoll enthält, was in der Station und global geschieht, aufgeteilt in zwei Reiter: **Lokal** (Ereignisse an dieser Station) und **Global** (Ereignisse an allen Stationen). Verwenden Sie das Filterfeld, um Einträge nach Zugnummer zu durchsuchen.

![image](./images/dispatcher/dispatcher_station_log.png "Stationsprotokoll")

![image](./images/dispatcher/dispatcher_station_log_overview.png "Übersicht des Stationsprotokolls")

---

### Nachrichten

Es gibt eine integrierte Funktion für Sofortnachrichten. Es gibt zwei Möglichkeiten, darauf zuzugreifen — allgemein über den Nachrichten-Tab oder direkt zur Nachbarstation über das Nachrichtensymbol am Block.

![image](./images/dispatcher/dispatcher_messaging.png "Nachrichten")

Beim Zugriff über den Nachrichtenblock können Sie einen Empfänger auswählen oder eine Rundnachricht an alle Stationen senden.

![image](./images/dispatcher/dispatcher_messaging_recipients.png "Nachrichtenempfänger")

Ein Klick auf das Nachrichtensymbol am Block wählt den Empfänger direkt vor.

![image](./images/dispatcher/dispatcher_messaging_recipients_pre-select.png "Vorauswahl des Nachrichtenempfängers")

Wenn ungelesene eingehende Nachrichten vorhanden sind, wird die Schaltfläche blau. Kommt die Nachricht von einem Nachbarblock, wird auch das Nachrichtensymbol am Block blau.

![image](./images/dispatcher/dispatcher_messaging_incoming.png "Eingehende Nachricht")

---

---

## Magyar

### Tartalomjegyzék

- [Alapnézet](#alapnézet)
- [Blokkok](#blokkok)
- [Vonat hozzáadása az elrendezéshez](#vonat-hozzáadása-az-elrendezéshez)
- [Érkező vonatok](#érkező-vonatok)
- [Vonatok kezelése az állomáson](#vonatok-kezelése-az-állomáson)
- [Vonatok eltávolítása](#vonatok-eltávolítása)
- [Áthaladó vonatok](#áthaladó-vonatok)
- [Elutasított vonatajánlatok](#elutasított-vonatajánlatok)
- [Vonatmegjegyzések](#vonatmegjegyzések)
- [Automatikus vonathozzárendelés](#automatikus-vonathozzárendelés)
- [Rendkívüli vonat](#rendkívüli-vonat)
- [Mozdonyvezetők megjelenítése](#mozdonyvezetők-megjelenítése)
- [Grafikus menetrendek](#grafikus-menetrendek)
- [Indulási tábla](#indulási-tábla)
- [Aktívak felül](#aktívak-felül)
- [Állomási napló](#állomási-napló)
- [Üzenetküldés](#üzenetküldés)

---

### Alapnézet

Az alábbi képernyőkép a DD-MB alapértelmezett forgalomirányítói nézetét mutatja.

**Főképernyő:**

![image](./images/dispatcher/dispatcher_init_view.png "Alapértelmezett nézet")

Kiemelt területek:

- **Grafikus menetrendek** — Megnyitja a grafikus menetrendet (SVG), ha az adminisztrátor importált egyet.
- **Üzenetközpont** — Azonnali üzenetküldés az állomások között vagy körüzenet minden állomásnak.
- **Modellidő** — Az aktuális modellidő, nagyobb méretben megjelenítve és a fejlécben középre igazítva. `00:00`-t jelenít meg, ha nincs aktív időforrás. Szüneteltetés közben kb. 3 másodpercenként váltakozik a tényleges idő és egy „PAUSED" felirat között, hogy a fejléc továbbra is „élőnek" tűnjön.
- **Hamburger menü** — További beállítások és opciók a forgalomirányítói nézethez.
- **Blokkok** — A szomszédos állomásokhoz vezető pályaszakaszok a forgalomirányító állomásának bal és jobb oldalán.
- **Vonat hozzáadása** — Vonatot ad az elrendezéshez. Elsősorban rejtett állomásokon vagy automatikus rejtett állomás melletti állomásokon használatos.
- **Műveleti sáv** — Akkor jelenik meg, ha egy vonat vagy vonategység a forgalomirányító figyelmét igényli (pl. érkező ajánlat, függőben lévő indulás).
- **Kapcsolat állapota** — A modellidő melletti kis pont mutatja a szerverkapcsolat állapotát: zöld, ha csatlakozva van, piros (villogó), ha megszakadt a kapcsolat.

**Hamburger menü:**

![image](./images/dispatcher/dispatcher_burger_menu.png "Hamburger menü")

Hamburger menü opciók:

| Opció | Leírás |
|---|---|
| **Rendkívüli vonat hozzáadása** | Korlátozás nélkül ad vonatot az elrendezéshez. Különleges vagy vészhelyzeti esetekre. |
| **Indulási tábla** | Új ablakban megnyitja az állomás élő indulási tábláját — megjeleníti a közelgő/aktív vonatokat végállomással, iránnyal, indulási idővel és vágánnyal. |
| **Sebesség** | Megjeleníti a modellóra aktuális időgyorsítását (sebességét) és a futó/szüneteltetett állapotát. |
| **Nyelv** | Váltja a forgalomirányítói nézet nyelvét. |
| **Szövegméret** | Beállítja a betűméretet a jobb olvashatóság érdekében. |
| **Sorok színei** | Testre szabja az érkező és állomáson lévő vonatok háttérszíneit. |
| **Értesítési hang** | Kiválasztja az érkező vonatajánlatnál lejátszott riasztási hangot. |
| **Téma** | Vált a sötét (alapértelmezett) és a világos téma között. |
| **Hozzárendelések megjelenítése** | Kapcsolja a hozzárendelt mozdonyvezető nevének megjelenítését vonatonként (a Turnusok funkciót igényli). |
| **Aktívak felül** | Kapcsolja az „aktívak felül" rendezést. |
| **Rendezés visszaállítása** | Csak akkor jelenik meg, ha az „Aktívak felül" be van kapcsolva. Visszaállítja az aktív vonatok kézi sorrendjét az alapértelmezett indulási idő szerinti rendezésre. |
| **Elindult vonatok elválasztója** | Csak akkor hasznos, ha az „Aktívak felül" be van kapcsolva. Vastag alsó szegélyt rajzol az utolsó olyan vonat alá, amely már elindult a kiindulási állomásáról, és érkezését a következő állomáson megerősítették, így egy pillantással látható, hol végződnek a befejezett vonatok és hol kezdődnek a még aktívak. Alapértelmezetten be van kapcsolva. |
| **Befejezett vonatok elrejtése** | Csak akkor hasznos, ha az „Aktívak felül" be van kapcsolva. Ha be van kapcsolva, a táblázat fejlécének „↕" gombja a befejezett vonatokat (a layoutból eltávolítva vagy a következő állomáson megerősített érkezéssel) teljesen elrejti ahelyett, hogy csak összecsukná. |
| **Automatikus vonathozzárendelés** | Ha egy vonat körforgása véglegesen lezárul a saját végállomásán, és a megjegyzései egy ugyanazt a mozdonyt/szerelvényt használó csatlakozó vonatra utalnak (pl. „HV: HV_PN6 na Pn 42001 (0:41)"), ez a csatlakozó vonat automatikusan hozzáadódik az elrendezéshez ugyanazon az állomáson, átvéve a lezárult vonat tényleges vágányát — nincs szükség kézi „Hozzáadásra". A felismerés a megjegyzések nyelvétől függetlenül működik. Alapértelmezetten be van kapcsolva. |
| **Névjegy** | Megjeleníti az alkalmazás verzióját és információit. |
| **Kijelentkezés** | Visszatér az állomásválasztó képernyőre. |

**Forgalomirányítói táblázat:**

![image](./images/dispatcher/dispatcher_train_table.png "Vonattáblázat")

Oszlopok balról jobbra:

| Oszlop | Leírás |
|---|---|
| **+** | Vonatot ad az elrendezéshez. Elengedhetetlen a rejtett állomásokhoz és az automatikus rejtett állomás melletti állomásokhoz. |
| **Honnan** | Az előző állomás, ahonnan a vonat érkezik. |
| **Vonat** | A vonat neve. Ha a Turnusok engedélyezve vannak, a hozzárendelt mozdonyvezető neve zárójelben jelenik meg. |
| **Vágány** | A vágány-/peronszám a Grafikonból. Szerkeszthető, amíg a vonat aktív — válasszon az állomáshoz beállított vágánylistából, vagy adjon meg egyéni értéket, ha nincs beállítva. Csak tájékoztató jellegű — nem befolyásolja a vonatmozgás logikáját. |
| **Érkezés** | Tervezett érkezési idő. Kattintson a vonat ezen állomásra érkezésének megerősítéséhez. |
| **Indulás** | Tervezett indulási idő. Kattintson a vonat ezen állomásról indulásának megerősítéséhez. |
| **Jelenleg itt** | Az utolsó állomás, ahol a vonat érkezése megerősítésre került. |
| **Hová** | A következő állomás, amerre a vonat tart. |
| **Ajánlat** | Ajánlat- vagy visszavonás-gomb. Akkor jelenik meg, ha a vonat az állomáson áll, vagy egy ajánlatot elküldtek. |
| **↕** | Összecsukás/kinyitás gomb. A táblázat fejlécében az összes lezárt vonatot összecsukja (vagy teljesen elrejti, ha az „Aktívak felül" résznél a „Befejezett vonatok elrejtése" be van kapcsolva); egy vonatsoron csak azt az egy sort csukja össze. |

---

### Blokkok

A pályablokkok a szomszédos állomások közötti fizikai pályaszakaszokat jelenítik meg. A fejléc alatt, bal és jobb oldalon jelennek meg.

![image](./images/dispatcher/dispatcher_block_overview.png "Blokk áttekintés")

A bal/jobb elhelyezés a vonal fizikai elrendezését tükrözi, és állomásonként állítható be az adminisztrátori portálon. Minden blokk megjeleníti:

- A szomszédos állomás nevét.
- A vonat nevét és irányjelző nyilat (ha egy vonatot felajánlottak, vagy foglalja a blokkot).
- A blokk állapotát (szín).
- Közvetlen üzenetmezőt a szomszédos állomásnak.
- Csengő ikont — riasztást indít a szomszédos állomáson (akkor érhető el, ha a blokk foglalt).

**Blokkszínek:**

| Szín | Jelentés |
| --- | --- |
| 🟢 Zöld | A blokk szabad. |
| 🟡 Sárga | Egy vonatajánlat elfogadásra vár. |
| 🔴 Piros | Az ajánlatot elfogadták — a blokkot vonat foglalja. |

**Irányjelző nyilak** egy vonatbejegyzésnél a vonat haladási irányát mutatják ehhez az állomáshoz képest:

- Az állomás **felé** mutató nyíl = érkező vonat.
- Az állomástól **elfelé** mutató nyíl = induló vonat.

**Többvágányos blokkok** minden helyhez vágányszámot jelenítenek meg, ha egy szakasznak több vágánya van:

![image](./images/dispatcher/dispatcher_multitrack_blocks.png "Többvágányos blokk")

**Blokkok átrendezése:**

A blokkok fogd és vidd módszerrel rendezhetők át. Egy kék keret jelöli a célpozíciót. A blokkok vízszintesen (egymás mellett) és függőlegesen (egymásra rakott sorokban) is átrendezhetők.

![image](./images/dispatcher/dispatcher_blocks_order.gif "Blokk átrendezése")

**Felajánlott állapot** — a blokk sárgára vált, megjelenik a vonat neve és az irányjelző nyíl, valamint egy csengő ikon, amellyel a forgalomirányító szükség esetén riaszthatja a szomszédos állomást:

![image](./images/dispatcher/dispatcher_block_offered.png "Felajánlott vonat a blokkban")

**Elfogadott állapot** — a blokk pirosra vált, a vonat neve sárga marad, mivel még az állomáson áll. Minden más információ ugyanaz marad, mint a felajánlott állapotban:

![image](./images/dispatcher/dispatcher_block_accepted.png "Elfogadott vonat a blokkban")

**Indított állapot** — a blokk piros, a vonat neve pirosra vált, amint az indulás megerősítésre kerül:

![image](./images/dispatcher/dispatcher_block_departed.png "Elindult vonat a blokkban")

---

### Vonat hozzáadása az elrendezéshez

Kattintson a **+** gombra a vonattáblázatban egy vonat elrendezéshez adásához.

![image](./images/dispatcher/dispatcher_add_train.png "Vonat hozzáadása az elrendezéshez")

Hozzáadás után a vonat megjelenik az állomásnézetben a megfelelő kiemeléssel. A **+** gomb eltűnik ehhez a vonathoz minden más állomáson — egy vonat csak egyszer adható hozzá.

![image](./images/dispatcher/dispatcher_added_train.png "Hozzáadott vonat az elrendezéshez")

> [!IMPORTANT]
> Ha egy vonatot a tervezett kiindulási állomásától eltérő állomáson ad hozzá, egy megerősítő kérdés jelenik meg. A vonat kiindulási állomásától eltérő helyen történő hozzáadása megzavarhatja a körforgását. Csak szükség esetén használja.

![image](./images/dispatcher/dispatcher_added_train_warning.png "Megerősítés a kiindulási állomáson kívüli hozzáadáskor")

---

### Érkező vonatok

Amikor egy szomszédos állomás felajánl egy vonatot, hangriasztás szólal meg, a vonat sora kiemelésre kerül, és a szomszédos pályablokk sárgára vált. A forgalomirányítónak el kell fogadnia vagy el kell utasítania az ajánlatot.

![image](./images/dispatcher/dispatcher_incomming_train.png "Érkező vonatajánlat")

Elutasítás esetén a forgalomirányítónak indokot kell megadnia.

![image](./images/dispatcher/dispatcher_rejecting_offered_train.png "Ajánlat elutasítása")

Az ajánlat elfogadásakor:

- A szomszédos pályablokk pirosra vált.
- Ha a vonat már elindult a szomszédos állomásról (vagy úton van), az **érkezési idő** zöldre vált és kattinthatóvá válik. Kattintáskor megerősíti a vonat érkezését ehhez az állomáshoz.
- Ha a vonat még nem indult el, az ajánlat még visszavonható a mínusz (−) gombbal.
- A vágány, amelyre a vonat érkezni fog, előre kiválasztható még azelőtt, hogy ténylegesen megérkezne; az előre kiválasztott vágány automatikusan alkalmazásra kerül az érkezés megerősítésének pillanatában.

![image](./images/dispatcher/dispatcher_accepted_train.png "Elfogadott ajánlat")

Elfogadás után, ha a vonat még a szomszédos állomáson áll, lehetőség van az ajánlat azonnali továbbítására a következő állomásnak is — lásd [Áthaladó vonatok](#áthaladó-vonatok).

> [!NOTE]
> A DD-MB nem biztosítóberendezési rendszer. A szoftver nem akadályozza meg, hogy egy második vonatot felajánljanak egy foglalt blokkba. A biztonságos üzemeltetésért a forgalomirányítók felelősek.

**Érkező ajánlat a nézeten kívül:**

Ha a felajánlott vonat nem látható az aktuális görgetési pozícióban, egy sárga figyelmeztető sáv jelenik meg a vonat adataival és egy görgetési irányt jelző nyíllal. A sávra kattintva a nézet a vonatra középre igazodik.

![image](./images/dispatcher/dispatcher_incomming_train_alert.png "Érkező vonat figyelmeztető sáv")

Alternatívaként a vonat nevére kattintva közvetlenül a sárga pályablokkban a nézet a vonat sorára görget.

![image](./images/dispatcher/dispatcher_incomming_train_block_scroll.png "Kattintható vonatnév a blokkban")

---

### Vonatok kezelése az állomáson

Amikor egy vonat érkezése megerősítésre kerül, sorának háttere az állomáson lévő vonat színére változik. Két művelet érhető el:

- **>** — A vonat felajánlása a következő állomásnak.
- **✕** — A vonat eltávolítása az elrendezésből.

![image](./images/dispatcher/dispatcher_train_in_station.png "Vonat az állomáson")

A **>** gombra kattintva a vonatot felajánlja a szomszédos állomásnak. A pályablokk sárgára vált, amíg a szomszédos forgalomirányító válaszol.

> [!TIP]
> Ha a szomszédos forgalomirányító nem válaszol, kattintson a csengő ikonra a pályablokkban, hogy hangriasztást indítson az állomásán. A forgalomirányítót egy sáv is értesíti.
> ![image](./images/dispatcher/dispatcher_incomming_alert.png "Érkező vonat értesítés")

Az ajánlat bármikor visszavonható a vonat indulása előtt az Ajánlat oszlopban lévő mínusz (−) gombra kattintva. Az indulás megerősítéséhez kattintson a kiemelt indulási időre.

![image](./images/dispatcher/dispatcher_offered_train.png "Elfogadásra váró felajánlott vonat")

Ha a vonatot már elindították és foglalja a blokkot, továbbra is visszavonható, amíg a szomszédos állomás meg nem erősíti az érkezést. A visszavonás gomb visszafelé mutató nyílként (↩) jelenik meg az Ajánlat oszlopban.

![image](./images/dispatcher/dispatcher_retract_train.png "Elindított vonat visszavonása")

---

### Vonatok eltávolítása

A vonatok a **✕** gombra kattintva távolíthatók el az elrendezésből.

- **Végállomáson** — a vonat véglegesen eltávolításra kerül; körforgása befejezettnek tekintendő. A vonat nem adható hozzá újra, amíg az adminisztrátori portálon el nem végzik az elrendezés visszaállítását.
- **Bármely más állomáson** — egy párbeszédablak megkérdezi, hogy az eltávolítás végleges legyen-e. A végleges eltávolítás alapértelmezetten nincs bejelölve. A végleges eltávolítást csak kivételes körülmények között használja (pl. mozdonyhiba). Egy vonat útközbeni eltávolításához meg kell adnia az adminisztrátori portálon beállítható *eltávolítási* jelszót. Alapértelmezés szerint megegyezik az adminisztrátori jelszóval.

Ha a hamburger menüben az **Automatikus vonathozzárendelés** be van kapcsolva, és a lezárult vonat megjegyzései egy ugyanazt a mozdonyt/szerelvényt használó csatlakozó vonatra utalnak (lásd [Vonatmegjegyzések](#vonatmegjegyzések)), ez a csatlakozó vonat automatikusan hozzáadódik az elrendezéshez ugyanazon az állomáson abban a pillanatban, amikor a körforgás befejeződik, átvéve az éppen felszabadult tényleges vágányt.

---

### Áthaladó vonatok

Áthaladás akkor történik, amikor egy vonatot a következő állomásnak továbbítanak, mielőtt fizikailag megérkezne oda. Ez hasznos gyorsvonatok vagy meg nem álló vonatok esetén.

Amikor egy szomszédos állomás ajánlatát elfogadták, és a vonat még nem érkezett meg, az ajánlat (**>**) gombra kattintva azonnal továbbítja az ajánlatot a következő állomásnak. Az indulási idő eltérő színnel van kiemelve, hogy megkülönböztesse az áthaladást a szokásos indulástól. Az indulási időre kattintva egyszerre erősíti meg az érkezést és az indulást.

![image](./images/dispatcher/dispatcher_pass_through_train.png "Áthaladó vonat")

---

### Elutasított vonatajánlatok

Ha egy szomszédos állomás elutasít egy vonatajánlatot, egy kis **ℹ** gomb jelenik meg az ajánlat gomb mellett a vonat sorában. Rákattintva megjelenik az elutasító forgalomirányító által megadott indok.

![image](./images/dispatcher/dispatcher_rejected_train.png "Elutasított vonat")

![image](./images/dispatcher/dispatcher_retract_details_train.png "Elutasítási indok részletei")

---

### Vonatmegjegyzések

Egyes állomások különleges műveleteket igényelnek bizonyos vonatoknál — teherelőkészítés, mozdonycsere, lekapcsolás stb. Ha ilyen megjegyzés létezik (a Grafikonból importálva), egy információs (**ℹ**) ikon jelenik meg a vonat sorában. Rákattintva megjelenik a teljes megjegyzés. A felugró ablak a bezáró gomb mellett az **Esc** billentyűvel is bezárható.

![image](./images/dispatcher/dispatcher_train_info.png "Vonatmegjegyzés jelző")

![image](./images/dispatcher/dispatcher_train_info_details.png "Vonatmegjegyzés részletei")

---

### Automatikus vonathozzárendelés

![image](./images/dispatcher/dispatcher_automatic_train_assignment.png "Automatikus vonathozzárendelés")

A hamburger menüben **Automatikus vonathozzárendelés** néven érhető el (alapértelmezetten be van kapcsolva). Ha egy vonat körforgása véglegesen lezárul a saját végállomásán — eltávolítással (**✕**) vagy az utolsó indulásának megerősítésével —, és a megjegyzései (lásd [Vonatmegjegyzések](#vonatmegjegyzések)) egy ugyanazt a mozdonyt/szerelvényt használó csatlakozó vonatra utalnak (pl. „HV: HV_PN6 na Pn 42001 (0:41)"), ez a csatlakozó vonat automatikusan hozzáadódik az elrendezéshez ugyanazon az állomáson, átvéve a lezárult vonat tényleges vágányát. Nincs szükség kézi „Hozzáadásra" vagy a vágány újbóli megadására.

A felismerés nyelvtől független: a rendszer magát a vonatszám és indulási idő mintázatát ismeri fel, nem egy konkrét összekötő szót, így bármilyen nyelven írt megjegyzéseknél működik.

Ha a csatlakozó vonat az adott pillanatban még nem érhető el (pl. még nincs jelen az importált elrendezésben), a vágánya ekkor is sorba kerül, így egy későbbi kézi vagy automatikus hozzáadás átveszi azt; ha már aktív máshol, érintetlenül marad.

Ez egy kizárólag forgalomirányítói beállítás, amelyet böngészőnként külön lehet kapcsolni a hamburger menüből. Az egyszerűsített (mozdonyvezetői) nézetben nincs hozzá kapcsoló, és ott alapértelmezetten **ki van kapcsolva**, még akkor is, ha ugyanaz az alapul szolgáló funkció elérhető, amikor abból a nézetből váltják ki.

---

### Rendkívüli vonat

A rendkívüli vonat egy olyan vonat, amelyet a szokásos menetrenden kívül adnak hozzá az elrendezéshez — időzítésre vagy kiindulási pontra vonatkozó korlátozás nélkül. Használja különleges vagy vészhelyzeti esetekre.

Nyissa meg a hamburger menüt, és válassza a **Rendkívüli vonat hozzáadása** lehetőséget. Adja meg a vonatszámot, és kattintson a **Hozzáadás** gombra.

![image](./images/dispatcher/dispatcher_add_extra_train.png "Rendkívüli vonat hozzáadása")

A rendkívüli vonat a vonatlista tetején jelenik meg az aktuális modellidőnél.

![image](./images/dispatcher/dispatcher_extra_train.png "Rendkívüli vonat a listában")

Bármely szomszédos állomásnak felajánlható, mint bármely más vonat.

![image](./images/dispatcher/dispatcher_extra_train_offer.png "Rendkívüli vonat felajánlása")

---

### Mozdonyvezetők megjelenítése

Ha a Turnusok funkció konfigurálva van, minden vonathoz rendelhető mozdonyvezető. A mozdonyvezetők neveinek megjelenítéséhez a forgalomirányítói nézetben nyissa meg a hamburger menüt, és kapcsolja be a **Hozzárendelések megjelenítése** opciót.

![image](./images/dispatcher/dispatcher_show_assignments.png "Hozzárendelések megjelenítése kapcsoló")

Bekapcsolva a hozzárendelt mozdonyvezető neve megjelenik a vonat neve mellett a vonatlistában.

![image](./images/dispatcher/dispatcher_train_driver.png "Hozzárendelt mozdonyvezető a vonat neve mellett megjelenítve")

A kapcsoló alapértelmezetten ki van kapcsolva.

---

### Grafikus menetrendek

Ha az adminisztrátor SVG menetrendeket importált, azok megnyithatók a forgalomirányítói nézetből a fejlécben lévő **Menetrend megnyitása** gombra kattintva.

![image](./images/dispatcher/dispatcher_graphical_timetables.png "Menetrendlista megnyitása")

Megjelenik az elérhető menetrendek listája. Válasszon egyet, hogy új ablakban megnyissa.

![image](./images/dispatcher/dispatcher_graphical_timetable_overview.png "Grafikus menetrend nézet")

Ha a menetrend tartalmazza az aktuális állomást, az automatikusan kiemelésre kerül. Használja a nagyítósávot a kép nagyításához. Ha a modellidő aktív, bekapcsolható egy aktuális idő jelölő a könnyebb tájékozódás érdekében.

Bármikor rákattinthat a vonat nevére a forgalomirányítói nézetben. Ez a művelet kiemeli a kiválasztott vonatot a grafikus menetrendben.

---

### Indulási tábla

Minden állomáshoz tartozik egy élő **indulási tábla**, amely a hamburger menü **Indulási tábla** opciójával nyitható meg. Új böngészőablakban/lapon nyílik meg, és megjeleníti az állomás soron következő vonatait: vonatszám, végállomás, irány (következő állomás), Jelenleg itt (az állomás, ahol a vonat jelenleg fizikailag tartózkodik, ugyanaz az érték, mint a forgalomirányítói nézet "Utolsó" oszlopában — üres, ha a vonat még nincs hozzáadva a pályahálózathoz), indulási idő és vágány (csak akkor jelenik meg, ha a vonat ténylegesen az állomáson tartózkodik).

Az állomáson jelenleg tartózkodó vonatok mindig elöl szerepelnek, őket a menetrend szerinti indulási idő alapján rendezett többi vonat követi — egy vonat megtartja a legfelső pozícióját akkor is, amíg fel van ajánlva vagy el van fogadva a következő állomás felé, és csak a tényleges indulás után tűnik el a tábláról. A megjelenített állomáson végző vonatok soha nem szerepelnek a táblán, mivel onnan sosem indulnak tovább. A tábla élőben frissül a vonat érkezésekor, indulásakor vagy vágányváltáskor — kézi frissítésre nincs szükség. Nem igényel bejelentkezést, így külön kijelzőre vagy az állomás második monitorára is alkalmas.

---

### Aktívak felül

Alapértelmezés szerint a rendezés a Grafikonból exportált indulási idő szerint történik. Nagyobb állomásokon hasznos lehet az aktív vonatokat a lista tetején tartani. Kapcsolja be az **Aktívak felül** opciót a hamburger menüben, hogy a vonatlista három csoportra rendeződjön, felülről lefelé: **befejezett**, **aktív**, **közelgő** — mindegyik csoport belsőleg továbbra is indulási idő szerint van rendezve.

![image](./images/dispatcher/dispatcher_active_on_top_menu.png "Aktívak felül")

Bekapcsolva minden aktív vonatsoron kis fel/le nyilak jelennek meg, amelyekkel a forgalomirányító manuálisan átrendezheti az aktív vonatokat a csoportjukon belül (pl. a vágányhozzárendelés szerint). Amint egy aktív vonat befejezettnek minősül a forgalomirányító számára (pl. megerősítették az érkezését a következő állomáson), automatikusan a befejezett csoport tetejére kerül.

![image](./images/dispatcher/dispatcher_train_reorder.png "Vonatok átrendezése")

Használja a **Rendezés visszaállítása** opciót a hamburger menüben a kézi rendezés elvetéséhez és az alapértelmezett, indulási idő szerinti rendezéshez való visszatéréshez.

---

### Állomási napló

A képernyő legalján található az Állomási napló. Kibontható egy kis sornyíllal, magassága pedig a felette lévő fogantyú húzásával állítható. A napló tartalmazza, hogy mi történik az állomáson és globálisan, két fülre bontva: **Helyi** (események ezen az állomáson) és **Globális** (események az összes állomáson). A szűrőmezővel kereshet a bejegyzések között vonatszám szerint.

![image](./images/dispatcher/dispatcher_station_log.png "Állomási napló")

![image](./images/dispatcher/dispatcher_station_log_overview.png "Állomási napló áttekintése")

---

### Üzenetküldés

Beépített funkció áll rendelkezésre az azonnali üzenetküldéshez. Kétféleképpen érhető el — általában az üzenetküldés fülön keresztül, vagy közvetlenül a szomszédos állomásnak a blokkon lévő üzenetküldés ikonon keresztül.

![image](./images/dispatcher/dispatcher_messaging.png "Üzenetküldés")

A blokkon keresztüli hozzáférésnél kiválaszthatja a címzettet, vagy körüzenetet küldhet minden állomásnak.

![image](./images/dispatcher/dispatcher_messaging_recipients.png "Üzenet címzettjei")

A blokkon lévő üzenet ikonra kattintva közvetlenül előre kiválasztja a címzettet.

![image](./images/dispatcher/dispatcher_messaging_recipients_pre-select.png "Üzenet címzettjének előválasztása")

Ha olvasatlan bejövő üzenetek vannak, a gomb kékre vált. Ha az üzenet szomszédos blokkról érkezik, a blokkon lévő üzenet ikon is kékre vált.

![image](./images/dispatcher/dispatcher_messaging_incoming.png "Bejövő üzenet")
