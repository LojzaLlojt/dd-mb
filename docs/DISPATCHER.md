# DD-MB - Dispatcher

---

- [English (EN)](#english)
- [Čeština (CZ)](#čeština)
- [Slovenčina (SK)](#slovenčina)
- [Polski (PL)](#polski)
- [Deutsch (DE)](#deutsch)
- [Magyar (HU)](#magyar)

---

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
- [Extra Train](#extra-train)
- [Display Train Drivers](#display-train-drivers)
- [Graphical Timetables](#graphical-timetables)

---

### Basic View

The screenshot below shows the default dispatcher view in DD-MB.

**Main screen:**

![image](./images/dispatcher/dispatcher_init_view.png "Default view")

Highlighted areas:

- **Graphical timetables** — Opens a graphical timetable (SVG) if one has been imported by the admin.
- **Messaging centre** — Instant messaging between stations.
- **Model time** — Current model time. Displays `00:00` when no time source is active.
- **Burger menu** — Additional options and settings for the dispatcher view.
- **Blocks** — Route blocks to adjacent stations on the left and right side of the dispatcher's station.
- **Add train** — Adds a train to the layout. Used primarily at hidden stations or at stations adjacent to an automatic hidden station.
- **Action banner** — Appears when a train or train unit requires dispatcher attention (e.g. incoming offer, departure pending).

**Burger menu:**

![image](./images/dispatcher/dispatcher_burger_menu.png "Burger Menu")

Burger menu options:

| Option | Description |
|---|---|
| **Add extra train** | Adds a train to the layout without restrictions. For special or emergency situations. |
| **Language** | Switches the dispatcher view language. |
| **Text size** | Adjusts font size for readability. |
| **Row colors** | Customises background highlight colours for incoming and stationed trains. |
| **Notification sound** | Selects the alert sound played when an incoming train offer arrives. |
| **Theme** | Switches between Dark (default) and Light theme. |
| **Show Assignments** | Toggles display of assigned driver names per train (requires the Turnusy/Rosters feature). |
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
| **Track** | Platform number from Grafikon. For reference only — has no functional effect. |
| **Arrival** | Scheduled arrival time. Click to confirm train arrival at this station. |
| **Departure** | Scheduled departure time. Click to confirm train departure from this station. |
| **Currently at** | Last station where the train's arrival was confirmed. |
| **To** | Next station the train is heading to. |
| **Offer** | Offer or retract button. Appears once the train is stationed or an offer has been sent. |
| **↕** | Collapse/expand button. In the table header it collapses all processed trains; on a train row it collapses that individual row. |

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
|---|---|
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

**Accepted state** — block turns red. All other information remains the same as offered state:

![image](./images/dispatcher/dispatcher_block_accepted.png "Accepted train in block")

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
> If the adjacent dispatcher does not respond, click the bell icon in the route block to trigger a sound alert at their station.

The offer can be retracted at any time before the train departs by clicking the minus (−) button in the Offer column. To confirm departure, click the highlighted departure time.

![image](./images/dispatcher/dispatcher_offered_train.png "Offered train awaiting acceptance")

If the train has already been dispatched and is occupying the block, it may still be retracted until the adjacent station confirms arrival. The retract button appears as a back-arrow (↩) in the Offer column.

![image](./images/dispatcher/dispatcher_retract_train.png "Retracting a dispatched train")

---

### Removing Trains

Trains can be removed from the layout by clicking the **✕** button.

- **At a terminus station** — the train is permanently removed; its circulation is considered complete. The train cannot be re-added until a layout reset is performed in the Admin portal.
- **At any other station** — a dialog asks whether the removal should be permanent. Permanent removal is unchecked by default. Use permanent removal only in exceptional circumstances (e.g. locomotive failure).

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

Some stations require special operations for certain trains — freight preparation, locomotive changes, uncoupling, etc. When such a note exists (imported from Grafikon), an info (**ℹ**) icon appears on the train row. Clicking it shows the full note.

![image](./images/dispatcher/dispatcher_train_info.png "Train note indicator")

![image](./images/dispatcher/dispatcher_train_info_details.png "Train note details")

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
