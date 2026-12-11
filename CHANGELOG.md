# Changelog

All notable changes to this project will be documented in this file.

## [v26-12-11]

### Added

- Extras: added `apply_patch_gui.bat`/`apply_patch_gui.ps1` — a simple graphical alternative to `apply_patch.bat` for Windows users who aren't comfortable passing a command-line path argument. Double-click to open a dialog, browse to the Grafikon folder, and click "Apply Patch".
- Documentation: added the Example Layout guide in all six languages, covering the supplied Grafikon GTM files, exported timetables and configuration, and DD-MB export setup; linked it from the main README.

### Fixed

- **Station config import** — fixed unresolved block neighbours by exporting each station's actual Grafikon abbreviation (`_abbr`) in the "DD-MB - Station configuration to JSON" template and importing it into the shortcut map, overriding existing mappings and automatic resolution. Older exports without `_abbr` also benefit from a fallback matching the first three letters of each word (e.g. `OdbSta`, `MalKonSkr`). Re-import the updated template from `extras/` into Grafikon and re-export the JSON to preserve custom abbreviations; the bundled example configs already include them.
- Extras: all patch scripts now find `grafikon-templates-*.jar` recursively under the selected Grafikon folder, supporting Windows `runtime/lib` and Linux/macOS layouts and preferring the shallowest match. The shell script also resolves the installation path to an absolute path before patching, fixing relative paths such as `./apply_patch.sh ./`.

## [v26-12-06]

### Fixed

- Admin portal: an expired (idle 15+ min) admin session used to leave the screen looking logged in while every action silently failed as unauthorized. The client now proactively auto-logs-off exactly when the session would expire server-side, instead of only reacting to a failed action.
- Dashboard: a station that re-offers an accepted-but-not-yet-arrived train onward (pass-through) could no longer pre-select its own arrival track — the track field incorrectly became read-only and the backend silently rejected the update, since forwarding the offer clears `acceptedBy`. It's now editable again in this state.
- Admin panel: the graphical-timetables section title and the whole time-synchronization (TK) settings block fell back to Czech/English text in Slovak, Polish, German and Hungarian due to missing/misplaced translation keys. All languages now have matching translations.
- Admin panel & Rosters view: translated several remaining hardcoded/mistranslated strings — the Rosters JSON import description (was hardcoded English), the Czech/Slovak/German portal name used in it ("Turnusy"/"Turnusov"/"Turnusse-Portal"), the Rosters header's "circ." count abbreviation, and the Czech/Slovak/Polish "Driver statistics" button (was mistranslated as dispatcher statistics).
- Czech translations: replaced "Strojvůdce" with "Strojvedoucí" throughout the app.
- Dashboard: with "Active on top" sorting and "Departed trains delimiter" both enabled, every train confirmed-arrived at the next station got its own thick border, creating repeated delimiter lines. Now only a single delimiter is drawn, after the last such train.
- Removing a train from layout without checking "permanent removal" could leave it permanently stuck: the reset incorrectly recorded the removal station as the train's "last station" (a field meant only for genuine departures), which made the dispatcher board treat it as already done right there and hide its "Add train" button, so it could never be assigned back.

### Changed

- Admin panel: renamed "Phone shortcut" to "Phone" (and all translations). Rosters view: renamed the day-switch button to "Switch to another day". About menu: "Moduly Brno" is now a clickable link to https://www.modulybrno.cz/.

### Added

- Dashboard: when "Active on top" sorting is enabled, a new "Hide completed trains" option lets the existing collapse-done button hide finished trains (removed/arrived at the next station) entirely instead of just collapsing their rows.

## [v26-11-26]

### Added

- Clock view: added a second line below the big time showing "PAUSE" (translated) while the clock is paused, at 75% of the time display's font size.

### Changed

- Clock view: removed the speed/accelerator and running/paused status bar, and the old time/"PAUSED" text-alternation; the clock now always shows the real time.
- Clock view: the time and "PAUSE" text no longer change color based on running/paused state — plain black in light theme, light gray in dark theme.
- Simplified (driver) view: "arrived, not yet offered" (right after arrival confirmation or retracting an offer) now shows the neutral/idle page background instead of green; green is reserved for "accepted by the adjacent station".
- Simplified (driver) view, light theme: the "offered" (orange) page background is now `#d58650`.
- New favicon.

### Fixed

- Simplified (driver) view, light theme: train ID and status text on the offered/arrived/departed status cards, and the train-info preview on upcoming-train buttons, were dark-on-dark and barely readable — now forced light/readable.

## [v26-11-24]

### Added

- Dashboard: when accepting an incoming train offer, the accepting station can now pre-select the track the train will arrive on while it is still en route (not only after it physically arrives). The pre-selected track is applied automatically the moment arrival is confirmed.
- Dashboard: the model clock is now shown larger and centred in the dispatcher header. When paused, it alternates every ~3 seconds between the actual time and a "PAUSED" label so the header still looks "live".
- Dashboard: the burger menu now shows the current time speed (accelerator) and running/paused status.
- Simplified (driver) view: the burger menu now includes a font-size (S/M/L/XL) selector that scales the whole train-button/card area, matching the dispatcher view's font-size control.
- Simplified (driver) view: a new collapsible panel on the right edge of the screen lists trains whose circulation was ended early by the driver (removed mid-route, not at the terminus) — collapsed by default, expandable via an arrow, sorted by scheduled arrival time, with per-train info shown on click.
- New public "Clock" view at `/clock` — a standalone, unauthenticated page showing one big model-time clock in the centre, plus the current time speed (accelerator) and running/paused status. Supports Light/Dark theme and alternates with a "PAUSED" label when the model clock isn't running, like the dispatcher header clock. Linked from the login screen as a fourth tab alongside Dispatcher/Rosters/Admin.
- Clock view: added a delegated "clock admin" login next to the theme toggle buttons, granting password-only access to the model-clock controls (initial time, accelerator, start/pause) without needing to share the global admin password. The clock-admin password is configurable from the Admin portal's password-settings section (defaults to `clock123` via `CLOCK_ADMIN_PASSWORD` env var) and its session never idle-times-out, so a delegated clock operator stays logged in indefinitely (persisted in the browser).
- Clock view: added a local language selector (CZ/SK/PL/DE/HU/EN) in the top-right corner, same as the login screen, so the page's own display language can be switched directly on `/clock` without needing a `?lang=` query parameter.
- Clock view: the delegated clock-admin panel now also includes the TimeKeeper time-synchronization controls (mode off/client/server, protocol MRclock/Cafebahn, multicast address/port, broadcast interval) — the same external-device sync setup available in the Admin portal — so a delegated clock operator can configure time sync without needing the global admin password.
- Clock view: the big clock display now turns green while the model clock is running (matching the running/paused status badge below it), instead of staying plain white/gray regardless of state.
- Dashboard: new burger-menu toggle "Departed trains delimiter" (enabled by default, only shown/usable when "Active on top" sorting is on) that draws a thick bottom border under any train that has already departed its originating station and whose arrival has been confirmed at the next station — making it easy to spot at a glance which trains are already gone versus still pending.
- Simplified (driver) view: the basic "add train" button grid now shows the train's info (notes/freight items), between the train ID and the scheduled departure time, so a driver can see relevant notes before adding the train. Configurable via a new burger-menu toggle "Show train info" (enabled by default).
- Dashboard: new burger-menu toggle "Automatic train assignment" (enabled by default). When a train's circulation is permanently ended at its own terminus and its notes reference a follow-on train using the same locomotive/consist (e.g. "HV: HV_PN6 na Pn 42001 (0:41)"), that follow-on train is now automatically added to the layout at that same station, inheriting the ended train's actual track — no manual "Add"/track re-entry needed. Detection is language-independent: it recognizes the train ID + departure time pattern itself rather than a specific connector word, so it works regardless of which language the notes are written in.

### Fixed

- Dashboard: with the "Departed trains delimiter" enabled, trains whose leg is fully finished (reached its terminus) or was permanently removed by a dispatcher now always sort above the trains that merely departed and had their arrival confirmed at the next station (which get the delimiter border), instead of being interleaved by scheduled time and sometimes appearing below a delimiter-marked row.
- Dashboard: with "Active on top" sorting enabled, clicking "Collapse done trains" now scrolls the view to the first active train (if any), or the first undone train if none are active, since collapsing shortens the list above it.
- Simplified (driver) view: the full-page status background (orange/amber while a train is offered, red while departed, green while all arrived or idle) was being forced to `inherit` (i.e. no tint at all) in light theme via an overly specific CSS rule, so only dark theme showed the correct colors. Light theme now gets matching, clearly visible color tints (the green tint was darkened to green-400 after paler shades proved too subtle against the light page background).
- "Automatic train assignment" now also works when a circulation is ended via the Simplified (driver) view's own "End circulation" button — previously only the Dashboard's remove action passed the required `autoAssign` flag to the backend, so the follow-on train's track was never pre-assigned when a driver (rather than a dispatcher) ended the circulation. This is always enabled in the driver view (no burger-menu toggle there — it's a dispatcher-only setting, controlled from the Dashboard's own toggle).
- "Automatic train assignment" still wasn't triggering for the Dashboard's actual "End circulation" action: for a terminus train, that button is the Departure column (labeled "End train circulation") which emits `train:departureConfirmed`, not `train:remove` — a separate backend handler that the auto-assignment logic had never been wired into. It's now applied there too (gated by the same burger-menu toggle), and also hooked up for the Simplified (driver) view's equivalent departure-confirm action.
- "Automatic train assignment" was only pre-assigning a track for a later, manual "Add" of the follow-on train — it now adds that follow-on train to the layout immediately and automatically (same station, inheriting the ended train's actual track), matching the intended "no manual steps needed" behavior. If the follow-on train isn't available at that exact moment (e.g. not yet present in the imported layout), the track is still queued so a subsequent manual/automatic add picks it up; if it's already active elsewhere, it's left untouched.
- Simplified (driver) view: "Automatic train assignment" now defaults to **disabled** there (it has no burger-menu toggle in this view — it's a dispatcher-only setting controlled from the Dashboard), instead of always being on.
- Admin portal: new "Automatic day switch at midnight" toggle in the Model time section (disabled by default). When enabled, a continuous forward tick of the model clock through 00:00 now automatically triggers a full layout reset (back to the originally imported layout) and switches rosters to the next day's assignments, saving a stats snapshot first — equivalent to using the manual layout reset and "Switch day" actions together, but hands-free. Unlike the manual reset, the model clock itself keeps running (it is not stopped/zeroed), since this fires mid-flow rather than as an explicit operator action. Deliberately setting the time to (or near) 00:00 by hand is never mistaken for this and does not trigger it — only a genuine continuous crossing does.
- Simplified (driver) view: the "train info" (notes/freight) box used a semi-transparent dark yellow overlay meant for a dark background, which looked muddy and was barely readable in light theme. It now uses the standard white panel background in light theme.
- Simplified (driver) view: once a train has been accepted by the adjacent station, the page background now turns green (instead of staying the generic "offered" amber/orange) in both themes, to make the accepted state visually distinct.
- Clock view: the "PAUSED" label (and its translations, some of which are considerably longer than the CZ "POZASTAVENO") now scales its font size based on the label's character length, so it always fits on screen at any resolution instead of overflowing.
- Track numbers no longer leak between stations: on arrival, a train's track now resets to the destination station's own predefined track (from its layout/timetable setup) unless the destination pre-selected one, instead of carrying over the departing station's custom track or internal block-slot number.
- Closed a server-side gap where a station could overwrite another station's live track for a train it did not currently hold.
- Hardcoded "Unassigned" roster label and several other untranslated admin/dispatcher strings now use the translation system in all 6 languages.
- Fixed a session/socket bug where alert sounds (and other room-targeted events like incoming offers and station messages) silently stopped working after a WebSocket reconnect (e.g. idle/backgrounded tab, network blip, or a server restart during a layout reset) — the client now re-joins its station/role rooms on every reconnect instead of only once at login, so a logoff/login was previously needed to restore notifications.
- Model-clock time (used for the activity log and server-side display) no longer rounds up to the next minute early; it now truncates ("floors") the seconds component to "00", matching the frontend clock display, so a newly-set or running time no longer appears to jump to the next minute after only a few moments.
- Simplified (driver) view: mid-route "ended trains" removal was silently rejected by the server because the confirm dialog never sent the required removal password, so the train stayed active and the new "Ended trains" panel always appeared empty. The dialog now prompts for the removal password (same as the dispatcher view) and the panel correctly lists trains once authorized.
- Simplified (driver) view: the "Ended trains" panel now also lists trains properly closed out via the terminus "End circulation" button (not just premature mid-route removals) — it previously excluded them because they are marked `done`.
- Simplified (driver) view: the "Ended trains" panel now sorts by the model-time moment each circulation actually ended (most recent first), instead of by scheduled arrival time.
- Fixed: retracting a departed train back to its origin station (before the next station confirmed arrival) left the accepting station's "accepted-inbound" fields (`acceptedBy`, block keys) stale, so that station's dashboard kept the train's row coloured as "Incoming" even though it was no longer en route. `train:retract` now clears those fields and notifies the accepting station, matching the behaviour already used when an accepted offer is cancelled before departure.
- Dashboard: the train details popup (info modal) can now be closed by pressing "Esc", in addition to the close button.
- Admin portal: layout ZIP import now rejects a layout that has the same train number appearing more than once within a single station's timetable (e.g. two separate runs both numbered "R 503"), since such duplicates silently collided under one internal train key and corrupted dispatch for one of the runs. The error lists every duplicate train number found across the whole layout (e.g. "Duplicate trains: R 503, Pn 47327"), each listed only once even if it recurs in multiple stations.
- Fixed an alert-sound bug where offering a train to a station adjacent to a simplified ("semi-automatic") driver-view station could ring in the *offering* dispatcher's own browser instead of nowhere (as expected, since that station has no dispatcher to notify). The socket's station/role room membership was never cleared on re-login, so a browser tab that had ever joined another station's room (e.g. after switching sessions/stations without reloading) stayed subscribed to it forever. The server now leaves all stale station/role rooms before joining the new ones on every `client:join`.

## [v26-11-05]

### Added

- Departure board: a new burger-menu option available at every station, opening a live, read-only departure board in a new window. Shows Train ID, End station, Direction, "Actually in" (same value as the dispatcher view's current-station column), Departure time and Track (track shown only while the train is in the station); trains currently in the station are listed first, followed by the rest sorted by departure time.

### Fixed

- Departure board: a train no longer disappears from a station's board just because it has been added/activated at a different (neighboring) station — it now stays listed until it actually departs from the displayed station.
- Departure board: trains terminating at the displayed station are no longer listed, since they never depart from there.
- Departure board: "End station" now resolves a raw station abbreviation to its full station name instead of showing the short code.
- Departure board: "Actually in" now correctly shows blank until the train has been added to the layout, and blank again after it is removed from the layout.
- Departure board: a train offered/accepted to the next station stays sorted at the top (with its track shown) until it actually departs, instead of jumping back in time order.
- Departure board: a train manually added at its own origin station (no previous station on its route) no longer vanishes immediately from that station's board.
- Dashboard: a train removed from the layout at one station could no longer be re-added at its origin station afterwards; fixed an out-of-sync train-completion check in the frontend.

## [v26-10-15]

### Added

- JSON import option for Circulations (Rosters) in admin portal, alongside the existing SVG import.

## [v26-10-10]

### Fixed

- Button graphics aligned in simplified end station.
- Removed "Ring" button for arriving train to simplified view.

### Changed

- Light theme reworked to increase contrast.

## [v26-09-09]

### Added

- Added possibility to alert adjacent station.
- Added possibility to load more trains in simplified end station.
- Added multiple-track (block) support between simplified hidden stations and adjacent stations, with a configurable default offering block in admin center.
- Added possibility to add another train and offer it in parallel when a multi-block section has spare capacity.
- Added driver assignment (from Rosters) and next station display in simplified hidden station, each toggled independently via the burger menu; shows "Unassigned" when no driver is assigned.

### Fixed

- "Removing" trains in simplified end station is now called "back" and functionality is restored.
- Clicking on "Back" button in simplified end station did not reset background color in adjacent station.

### Changed

- In simplified end station there is possibility to enable multiple languages at once.

## [v26-09-06]

### Changed

- Block & Train Color States: When an offered train is accepted, the block turns red while the train icon remains yellow. The train icon now turns red only after departure.

## [v26-08-29]

### Added

- Added rosters assignment for another day.
- Added driver statistics to rosters per roster and train drived (total and by type).

## [v26-08-28]

### Added

- Added password protection to remove train if not at terminus. Password is configurable from admin portal. Default is same to admin portal.
- Added rosters password hint for default password in admin portal.
- Added new sorting (accessible via burger menu) - "Active on top" with possibility of reorder active trains.

### Changed

- Extended model time speed to 10x.

### Fixed

- Fixed track number persistency.
- Fixed audio issues when browser process is suspended.

## [v26-08-14a]

### Fixed

- Routing trains via block 2 was not handled properly.
- Automatic hidden station now accepts train and clear blocks properly prior to removal from layout.

## [v26-08-14]

### Changed

- Dimmed "Actually in" stations.

### Fixed

- Translation error when adding extra train.

## [v26-08-13]

### Added

- Added version number to logon screen.

### Changed

- Rosters are sorted alphabetically in Rosters view.

### Fixed

- Fixed rosters import.

## [v26-08-12]

### Fixed

- When adding train next to automatic hidden station and train is confirmed as arrived block between hidden station and adjacent station is not being freed in dispatcher view for hidden station.

## [v26-08-11]

### Added

- Possibility to reorder blocks by drag & drop.

### Changed

- Changed a way how to report incomming and outgoing trains. Removed block arrow and changed to arrow from or into the station.
- Updated INSTALL.md.
- Expanded DISPATCHER.md.

### Fixed

- When added train from automatic hidden station and offered to adjacent station the currently operated station has no power to confirm arrival / departure.

## [v26-08-07]

### Added

- Install documentation.
- Added possibility to change default alert.

### Changed

- Default alert changed to "Default Alert1.mp3".

### Fixed

- Layout import did not prepopulate tracks.
- Added button to delete circulations.
- Fixed placeholder naming for circulations part in admin portal.

### Updated

- Install scripts.
