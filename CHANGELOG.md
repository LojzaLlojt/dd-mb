# Changelog

All notable changes to this project will be documented in this file.

## [vxx-yy-zz]

### Added

- Dashboard: when accepting an incoming train offer, the accepting station can now pre-select the track the train will arrive on while it is still en route (not only after it physically arrives). The pre-selected track is applied automatically the moment arrival is confirmed.
- Dashboard: the model clock is now shown larger and centred in the dispatcher header. When paused, it alternates every ~3 seconds between the actual time and a "PAUSED" label so the header still looks "live".
- Dashboard: the burger menu now shows the current time speed (accelerator) and running/paused status.
- Simplified (driver) view: the burger menu now includes a font-size (S/M/L/XL) selector that scales the whole train-button/card area, matching the dispatcher view's font-size control.
- Simplified (driver) view: a new collapsible panel on the right edge of the screen lists trains whose circulation was ended early by the driver (removed mid-route, not at the terminus) — collapsed by default, expandable via an arrow, sorted by scheduled arrival time, with per-train info shown on click.

### Fixed

- Track numbers no longer leak between stations: on arrival, a train's track now resets to the destination station's own predefined track (from its layout/timetable setup) unless the destination pre-selected one, instead of carrying over the departing station's custom track or internal block-slot number.
- Closed a server-side gap where a station could overwrite another station's live track for a train it did not currently hold.
- Hardcoded "Unassigned" roster label and several other untranslated admin/dispatcher strings now use the translation system in all 6 languages.
- Fixed a session/socket bug where alert sounds (and other room-targeted events like incoming offers and station messages) silently stopped working after a WebSocket reconnect (e.g. idle/backgrounded tab, network blip, or a server restart during a layout reset) — the client now re-joins its station/role rooms on every reconnect instead of only once at login, so a logoff/login was previously needed to restore notifications.
- Model-clock time (used for the activity log and server-side display) no longer rounds up to the next minute early; it now truncates ("floors") the seconds component to "00", matching the frontend clock display, so a newly-set or running time no longer appears to jump to the next minute after only a few moments.
- Simplified (driver) view: mid-route "ended trains" removal was silently rejected by the server because the confirm dialog never sent the required removal password, so the train stayed active and the new "Ended trains" panel always appeared empty. The dialog now prompts for the removal password (same as the dispatcher view) and the panel correctly lists trains once authorized.
- Simplified (driver) view: the "Ended trains" panel now also lists trains properly closed out via the terminus "End circulation" button (not just premature mid-route removals) — it previously excluded them because they are marked `done`.
- Simplified (driver) view: the "Ended trains" panel now sorts by the model-time moment each circulation actually ended (most recent first), instead of by scheduled arrival time.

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
