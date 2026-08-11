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

---

### Basic View

Following screenshot displays basic view of Dispatchers part of DD-MB.

**Default layout control pane:**

![image](./images/dispatcher/dispatcher_init_view.png "Default view")

Highlighted parts:

- Graphical timetables - Allows dispatcher to open graphical timetable from selection if imported.
- Messaging center - Instant messaging between stations.
- Model time - current model time. 00:00 if time is not synced.
- Burger menu - Additional options to Dispatcher view.
- Blocks - Adjacent stations to the left and right from dispatcher's view.
- Adding train to layout - mostly for hidden stations, assigning trains into the layout.
- Train information requiring dispatcher action - Additional info when there is any operation needed for current train or train unit.

**Burger menu:**

![image](./images/dispatcher/dispatcher_burger_menu.png "Burger Menu")

Burger menu details:

- Add extra train - Add train into layout with no restrictions. Used for special cases.
- Language - Language switcher for dispatcher view.
- Text size - Adjust text size for better readability.
- Row colors - Possibility to adjust background highlight of incomming and stationed trains.
- Notification sound - Notification sound when incomming train appears.
- Theme - Dark / Light, dark is default.
- Show Assignments - If Rosters part is used this will toggle display of assigned train drives for each train.
- About - About screen.
- Log off - Logoff from dispatcher view to main screen.

**Dispatcher table:**

![image](./images/dispatcher/dispatcher_train_table.png "Train table")

From left to right:

- Plus button - adding train to layout. Most crucial for hidden stations and adjacent statins to automatic hidden stations.
- From - Train previous station.
- Train - Train name followed by assignment in breckets if enabled.
- Track - Projected platform in Grafikon. For evidence purpose only, it has no functional dependencies.
- Arrival - Expected arrival time, clickable to confirm train arrival.
- Departure - Expected departure time, clickable to confirm departure from station.
- Actually in - Last station where the train has confirmed arrival.
- To - Train next station.
- Offer - Button to offer or retract train will appear when the train offer to current station is accepted by dispatcher.
- Collapsible - Button to collapse all processed trains in header, otherview icon to collapse train line.

### Adding Train to Layout

To add train to layout simply click on "plus" button.

![image](./images/dispatcher/dispatcher_add_train.png "Adding train to layout")

Added train will be visible in the station and highlighted accordingly. The plus button will disappear for this train in all other stations as the train was assigned to the layout.

![image](./images/dispatcher/dispatcher_added_train.png "Added train to layout")

> [!IMPORTANT]
> When dispatcher tries to add train in other location than its origin the alert window will appear to confirm such action. It make break the circulation of train so be caucious when using this feature outside of origin station.

![image](./images/dispatcher/dispatcher_added_train_warning.png "Alert message when adding train outside of its origin")

### Incomming Trains

When the train is offered to the station dispatcher is notified by sound alert, offered train is highlighted and dispatcher must confirm / deny the offer request. Block changes the color to yellow.

![image](./images/dispatcher/dispatcher_incomming_train.png "Incomming train offer")

Dispatcher has two options now - either accept or decline the request. If declining dispatcher must provide reason of decline.

![image](./images/dispatcher/dispatcher_rejecting_offered_train.png "Rejecting offered train")

When dispatcher accepts the offer adjacent block changes color to red as occupied. If the train is currently stationed in adjacent station or within the interstation block arrival time will be highlighted in green and made clickable. Clicking on this time confirms train arrival to the station.

If the train is not yet departed from adjacent station it's still possible to retract the offer by clicking on minus button.

![image](./images/dispatcher/dispatcher_accepted_train.png "Accepted offer")

If the train is at adjacent station it's possible to offer the train to another station making it "pass through". More in **Operating Trains in Station**.

> [!NOTE]
> Keep in mind this system is not interlocking system. Dispatcher can offer another train to the block.

There might be certain situation when incomming train is not within visible area. At that point the yellow alert box will appear with train details and arrow where to scroll to find the train. Also it's possible to click on this box to automatically center the offer.

![image](./images/dispatcher/dispatcher_incomming_train_alert.png "Incomming train alert")

There is one more possibility to scroll to incomming train. When the offer is active and block is yellow dispatcher can click on train name to scroll to it.

![image](./images/dispatcher/dispatcher_incomming_train_block_scroll.png "Incomming train clickable block")

### Operating Trains in Station

When the train arrives at station its background is change to predefined color. By default there are only two buttons clickable:

- ">" - Offering train to another station.
- "x" - Removing train from layout.

![image](./images/dispatcher/dispatcher_train_in_station.png "Train in station")

When clicked on offer button the train is offered to adjacent station. The block changes the color to yellow and now it's waiting the answer from dispatcher.

> [!TIP]
> If dispatcher in adjacent station does not respond to offer click on bell icon in block to trigger sound alert.

Until the train departs from station dispatcher can always retract the offer by clicking on minus button in offer column. To confirm train departure dispatcher must click on highlighted departure time.

![image](./images/dispatcher/dispatcher_offered_train.png "Offered train")

When the train is dispatched and occupying block there might be certain situation when the train must be retracted back to station. Until arrival is confirmed by adjacent station the retract button will be displayed as "go back" arrow.

![image](./images/dispatcher/dispatcher_retract_train.png "Retracting the train")

In specific situations and in end stations dispatcher can remove train from layout by clicking on "X" button.

At end station the train will be permanently removed from layout as circulation ends. This means the train is not possible to be added to layout again until layout reset is triggered within admin portal.

At standard station when clicked dispatcher will be asked if the removal is permanent or not. By default permanent removal is unchecked. This should be used in special cases only, e.g. due to locomotive failure.

#### Pass Through Trains

Specific situation is pass through train. Dispatcher can offer train which is not yet at operated station making is easier to pass through the station. When dispatcher accepts offered train and click on offer button the train is treated as pass through. The departure time will be highlighed in different color than usual to distinguish between standard and pass through trains. Clicking on the departure time will "confirm arrival and confirm departure" at once.

![image](./images/dispatcher/dispatcher_pass_through_train.png "Pass through train")

#### Rejected Trains

In certain situations adjacent station can reject the train offer. When the dispatcher do so there will be new button with litle "i" in circle next to the offer button with rejected reason.

![image](./images/dispatcher/dispatcher_rejected_train.png "Rejected train")

![image](./images/dispatcher/dispatcher_retract_details_train.png "Rejected train details")

#### Train Notes

At some stations it might be necessary to prepare freight trains, change locomotives, uncouple freights, etc. For such situations there is info button visible at the station with more details what to do. This info box comes from stations export from Grafikon.

![image](./images/dispatcher/dispatcher_train_info.png "Info box")

![image](./images/dispatcher/dispatcher_train_info_details.png "Info details")
