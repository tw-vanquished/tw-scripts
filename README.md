# tw-scripts

Tribal Wars scripts by **Vanquished**. Licensed under [GPL-3.0](LICENSE).

All scripts are plain quickbar scripts — no userscript manager needed. Each one below comes with a ready-made quickbar entry that loads the latest version straight from this repository: create a new quickbar item in the game (Settings → Quickbar → Add link) and paste the snippet as its target.

> The snippets load through [jsDelivr](https://www.jsdelivr.com/), which serves this repo's files with a JavaScript MIME type. Plain `raw.githubusercontent.com` links will **not** execute in-game (GitHub serves them as `text/plain` with `nosniff`, so the browser refuses to run them).

## Approved Scripts

These scripts are officially approved and available in the Tribal Wars **Script Library**. If one is missing from your local server's library, ask your server's support team to add it. Alternatively, you can load any of them directly from this repository with the quickbar snippets below.

### incomingOrders

Paste a list of target coordinates and export every command your account can see heading to those villages — your own plus your tribe's.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Approved/incomingOrders.js")
```

### renameVillages

Mass village renamer. Build names from ordered segments (fixed text, auto-incrementing number, distance from a coordinate, nearest cluster name) with overwrite/prepend/append modes. Run it on the combined village overview.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Approved/renameVillages.js")
```

### reportsExport

Batch battle-report exporter: on the Reports overview, select attack/defence reports and export them as a `tw-reports-*.json` file. This is **NeilB's** *ReportsToClipboard*, hotfixed by Vanquished so it works on the Spanish servers (world id from any TW domain, ES date format, localized table labels). Approved by the Tribal Wars .es support team — ticket **#20659456**.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Approved/reportsExport.js")
```

### supportSender

Mass support sender (custom version of Costache Madalin's Support Sender): send support to a list of targets, including full support-plan imports.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Approved/supportSender.js")
```

### tribeInfov3

Tribe info exporter (v3 of lodi94's Download Tribe Info): export tribe members' troops, defenses and building levels as `.txt` and `.json`.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Approved/tribeInfov3.js")
```

### villageSupports

Paste a list of village coordinates and export every support stationed in those villages that your account can see.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Approved/villageSupports.js")
```

### dynamicFakeWindow (v1.0)

Fake planner for the Rally Point: paste a target list and an arrival time window, and each run picks a target whose attack (sent now, at your fake template's slowest-unit speed) lands inside the window, then fills the target and units for you. Configurable units, English/Spanish UI, settings saved per world.

v1.0 is approved by the Tribal Wars .es support team — ticket **#20684174**. The file keeps its original path so quickbar links installed during the review keep working:

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/dynamicFakeWindow.js")
```

## Pending Scripts

These scripts have been **submitted for review but are not officially approved yet**. You can already load them with the snippets below — **at your own risk** — until they are approved and reach the Script Library.

### dynamicFakeWindow v1.2

*Submitted for review (v1.0 above is the approved version). v1.1 was returned with one request — drop the automatic focus on the *Attack* button after filling — and v1.2 is v1.1 with exactly that change.*

Same planner as the approved v1.0; **v1.2** adds a *Target order* setting in the panel: **Random** (as before), **Random (no repeats)** and **List order**. A target counts as used when you click *Attack*; once every eligible target has been used the cycle starts over, and editing the list (or the *Reset* button) clears the progress.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/dynamicFakeWindowv1-2.js")
```

### supportSender v1.1

*Submitted for review (the supportSender above is the approved v1.0).*

Same support sender, plus a **k / units** switch above the troop table: type amounts in thousands (as before, still the default) or as plain numbers (500 instead of 0.5). Switching converts what is already typed, and the choice is remembered per world. Fixes: with *packets land between* on, villages whose rams also land in the window no longer get a ram added (it slowed the whole packet to ram speed); per-village shares below one unit are no longer lost; *Fill inputs* also clears unit boxes in columns hidden by the unit filter; totals in k show three decimals, so sending the full shown amount is no longer refused.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/supportSenderv1-1.js")
```

### supportSender v1.2

*Not approved: the review asked for a shared village-list cache with at least one hour between downloads (v1.2 downloaded the list again on every Load plan). Fixed in v1.3 below; v1.2 includes everything in v1.1.*

v1.1 plus an **exact split**: the shares always add up to the amounts typed (7 spies over 10 villages = 1 spy from the 7 villages holding the most), and *Fill inputs* / *Fill current target* can be pressed again without deselecting the villages. Fixes: village names that contain coordinates no longer confuse the rows or the target; the sigil counts in the plan's *send by* time and *TOO LATE* check for the current target; two plan orders from the same village are typed together; plan times are shown in server time; a missing target is reported; a broken saved theme colour no longer stops the script; the village list is not downloaded again for coordinates without a village; the mobile site and sitter links are handled. The *pop* column is now labelled *def pop* (heavy cavalry counts 4, spies 0).

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/supportSenderv1-2.js")
```

### supportSender v1.3

*Not yet submitted for review.* v1.2 plus a **shared village-list cache**: the game's village list (`/map/village.txt`, used to link each plan target to its village) is kept once per world for every plan, tab and run, and downloaded at most once an hour — and only when a plan target is not in it yet. Loading a new plan no longer downloads it.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/supportSenderv1-3.js")
```

### incomingOrders v2.0

*Not yet submitted for review.* Same exporter as the approved incomingOrders, but the per-command details (origin, exact arrival, units) are read from the game's lightweight hover-preview data instead of each command's full info page, and requests run asynchronously so the tab never freezes. Same CSV/JSON output, plus `arrival_epoch_ms` in the JSON.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/incomingOrdersv2.js")
```

### incomingOrders v2.1

*Not yet submitted for review.* Same as v2.0, plus the **catapult target**: for every command that carries catapults the export now includes the building they aim at (`catapult_target` = the game's building key, `catapult_target_name` = its name in your game language; both empty for commands without catapults). The CSV gains a last `CatapultTarget` column. Everything else is unchanged.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/incomingOrdersv2-1.js")
```

### incomingOrders v2.2

*Not yet submitted for review.* Same as v2.1, plus **returning filters**: the single *Export returning* switch is replaced by a row of boxes mirroring the attack filters — large / medium / small returning attacks, returning with a noble, and **returning with scouts** (the command came back with spies, so a report with the target's troops exists) — plus an *All returning* box that also covers cancelled orders and support heading back. Your previous *returning* setting is carried over on the first run. Export format unchanged.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/incomingOrdersv2-2.js")
```

### outgoingCommands

*Not yet submitted for review.* Run it on the tribe troop overview (Tribe → Members → Troops) to get a compact list of every member's active outgoing commands: player and command count, sortable by either column, with a link to the player's profile and a mail icon that opens a new message to them. Reads the page only, nothing is fetched. The dialog can be resized from its bottom-right corner; the size is remembered.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/outgoingCommands.js")
```

### loginLocations

*Not yet submitted for review.* Run it on Settings → Logins (`screen=settings&mode=logins`) to see **where** your last 20 logins came from: the script looks up every unique IP (IPv4 and IPv6) once through the free ipwho.is geolocation service (ipinfo.io as fallback) and adds a *Location (approx.)* column next to the IP with city, region, country and ISP — hover a cell for the ASN, coordinates and source. Results are cached in the browser for a week, so re-running only looks up new addresses. If the logins come from more than one place, the minority rows are marked in red so an unfamiliar login stands out. Works on any language server (the IP column is detected by its content). Geo-IP data is approximate by nature.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/loginLocations.js")
```

### apoyosEntrantes

*Not yet submitted for review.* Run it on any village's info page (`screen=info_village&id=…`) to summarise the **incoming support** heading there. For every support command listed on the page the script reads the game's lightweight hover-preview data for the travelling units, writes them next to each command in the table, and prepends a summary table: one row per **sending player** with their order count, units and farm population, plus a total row — and the same table ready to paste into the tribe forum as BB-code. Works on your own villages and on a tribe-mate's, commands disappear from the table as they land, and the units of each command are cached in the browser, so re-running only fetches the commands it has not seen before. The interface is in Spanish. This is a rework of **plainte**'s incoming-supports script, with earlier changes by **oreg** and **numlock**.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/apoyosEntrantes.js")
```

### resourceSender

*Not yet submitted for review.* This is an **edit of the original resource sender by Shinko to Kuma (Sophie)**: everything except the mode selector is the original script. Enter a target coordinate to get one row per village with a send button, and each click sends that village's resources. The new **Mode** selector sets how much each row sends. **Balanced (Minting)** is the original behaviour: it always sends the coin ratio (28,000 : 30,000 : 25,000), so the scarcest resource limits the send. **Unbalanced (Send All)** sends that balanced share, then fills the village's remaining free merchants with whatever is left of each resource. *Keep WH%* applies in both modes. Pick the mode before your first send, because changing it redraws the list from the data loaded when the script started. The script does not check the target's warehouse, so anything over its capacity is lost.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/resourceSender.js")
```

### reportsExport v2

*Not yet approved, and not yet submitted for review (the reportsExport above is the approved version).* Same exporter, buttons and file name, but it **exports everything the report page says**: each report gets one new field, `extra`, with the luck's sign, who won, the exact milliseconds, the sent, return and forwarded times, flags and bonuses, building damage from rams and catapults, loyalty, haul, the scouted relic, and every other row of the page as text (a conquest's list of villages with the defender's troops included). All the fields from before are unchanged. It reads more of the same report pages: no extra requests.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/reportsExportv2.js")
```

### sendingActivity

*Not yet submitted for review.* Run it on the tribe troop overview (Tribe → Members → Troops, with no member picked) to see how much the tribe is sending: the total of active commands, how many members are sending and how many have no commands, and every member with their active commands, most first, with a link to their profile and a mail icon that opens a new message to them in one click. Two buttons copy the reading: **Copy data** as JSON text, to paste by hand into a tribe tool that keeps the history and compares readings, and **Copy BB code** for the tribe forum or a mail. Reads the page only: nothing is fetched, sent or stored, and nothing is copied until you click. Works on any world and language (with or without archers); the interface is in Spanish on Spanish servers and in English elsewhere.

```
javascript:$.getScript("https://cdn.jsdelivr.net/gh/tw-vanquished/tw-scripts@main/Pending/sendingActivity.js")
```
