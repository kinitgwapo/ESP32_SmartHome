# Approved gradient design

Version 66 shows each room's most recent light reading and sample time.
Motion and light history default to a two-minute live
window, with continuous matching sampled-state bands and explicit unknown gaps.
Use + for a shorter time window, minus for longer, the slider for inspection,
Follow live to resume, and Expand / Back for Grafana's larger view. Controls
appear only on histories. Room gradients and compact status layouts are retained.
See [verification evidence](../../docs/ECC_VERIFICATION.md) for current results.

## Reading light history

In live mode, each room label shows its raw value and the sample time in
Singapore. A gray bar can remain solid for hours while its time changes
every few seconds. Color changes only when a reading crosses the board's
[configured cutoff](../../docs/FIRMWARE_GUIDE.md#matching-the-light-indicators).

If Room light receives a newer InfluxDB result first, the light chart
can use it immediately. This reuses the table query. A light-only result
cannot refresh the room's motion, climate or door status. Live readings
take priority once they catch up. When a panel opens late and its request
omits the range, it also checks the dashboard URL for `to=now`.
An explicit fixed range still takes priority.

The subtitle shows the room, raw light reading out of 4095 and Singapore time
of the newest valid reading. A continuous band means the threshold state
stayed the same. Check each room's **Raw / 4095** and **Last sample** in
Room light. A zero is a measured value. A dash means the value is unavailable.

If a room stops sending fresh light data for 6.5 seconds, the next check
requests up to two minutes of recent InfluxDB samples through Grafana. All
panels share the request. A late reply cannot displace newer live data.
The subtitle shows **InfluxDB** for a recent recovered sample and
**Waiting · last sample** when the latest valid sample reaches ten seconds old.
After 30 seconds Room light hides stale values. The chart leaves actual gaps.
Use the slider to inspect history. Dragging the plot no longer pauses following.
Run `node grafana/design/test-live-client.cjs` to test an interrupted room.

The chart remembers a rolling range during an incomplete SQL refresh, resumes
after a temporary page detach or interrupted drag, and keeps stored light data
when a live frame omits light. Explicitly invalid readings still leave gaps.
Run `node grafana/design/test-history-continuity.cjs` from the repository root
to exercise these cases against the generated dashboard. The test also
simulates 20 minutes with all four room clocks, including a threshold
change after the first 15 minutes.

## Panel layout

This design replaces the split native Stat bars with a single continuous room
surface, side-by-side temperature/humidity, Lucide icons and a compact data
freshness label. The door panel has its own amber/slate gradient and icon-led
status lines. Shared dashboard-scoped styles also tint the history, motion and
light panels. Inspected SQL queries remain in place; ECharts functions handle
chart styling, room legends, Singapore timestamps, gaps and empty ranges.

Requires the official **Business Text** plugin, ID
`marcusolsson-dynamictext-panel`, and **Business Charts**, ID
`volkovlabs-echarts-panel`, from the Grafana catalog. Verified installed
versions are Business Text 6.3.1 and Business Charts 7.3.0. Seven HTML/template
panels and four ECharts panels render the approved design. Install both plugins
before importing this export into another stack.

No HTML sanitization setting is disabled. No credentials are embedded in HTML,
CSS, dashboard JSON or plugin JavaScript. Icons are embedded SVG images from
Lucide's official repository. Values come from InfluxDB history and Live streams;
missing or stale measurements stay empty. The door status reports the servo
target. The prototype has no position feedback. The temperature alert is paused.

`dashboard.css` is the shared source. `build_styled_dashboard.py` reads the
current exported dashboard and writes a separate styled proposal. Native
Grafana control bars, time selectors, panel editing and navigation are retained.

The prepared export's 11 SQL targets passed against the actual data source;
all Handlebars fields matched returned columns, embedded SVGs parsed, and the
panel scripts passed JavaScript syntax checks. Chart functions were executed
against actual returned data frames, including null gaps, time bounds, positive
and negative states, and empty-data cases. Table helpers were checked against
the existing Singapore timestamps. Rebuilding an already styled export produces
stable positions instead of shifting the layout again.

Version 52 design checkpoint on December 14, 2026 (Singapore time). The saved panel
configuration matched the export by readback. Actual rendered screenshots at
1800px and 1100px widths were inspected, including all four light-table rows,
room freshness labels, icons and the door footer. The paused alert state was
shown from the actual rule API. Screenshots are stored locally outside Git at
`tmp/grafana-refresh-desktop.png` and `tmp/grafana-refresh-narrow.png`.

The approved light table now has freshness badges and a visible history panel.
The approved door component has a large pending-state display, a distinct
temperature-rule section and a direct rule link. Its layout adapts to its width.

Motion and light bars support pinned selection, full dated SGT window labels,
an amber axis marker, a white selected outline, exact window endpoints in the
tooltip, and a fit/full-range toggle. These are aggregation windows: do not
describe them as exact motion-event durations. Sparse historical data starts
fitted to recorded samples; query time boundaries remain unchanged.
Automatic fitting and the default selected bar are recomputed on refresh when
live data arrives. Only a user click pins a previous selection. Manual slider
zooms persist, and the follow-live control resets both synchronized zoom ranges.
Changing the dashboard duration clears obsolete manual bounds. The default
dashboard range is now the last 15 minutes, refreshed every five seconds.

The regression reproduces an old-only dataset followed by new kitchen samples
on the same chart instance. This formerly retained its initial historical fit.
Both the regression and a browser test with real ECharts 5.6.0 now confirm the
transition to live data, preservation of intentional zoom, and follow-live reset.

Version 52 extends that check to constant-zero light samples and pinned-marker
recovery. Follow live resets the selected window, visible date and axis marker
immediately. A zoom at the live edge retains its width and advances with the
dashboard range; a zoom into older history is held for inspection. The chart
subtitle shows its current mode. The real browser ECharts instance passed ten
successive simulated refreshes for each panel, including unchanged light states.

Run `node grafana/design/test-state-chart.cjs` for isolated regression checks.
The fixture stays local to the test process and is never written to InfluxDB.
It covers midnight, null/zero states, window widths, selection, zoom, listener
cleanup and empty data. Visual renders confirm the initial selection marker;
interactive callback checks do not claim a manual browser interaction test.

Before replacing the live dashboard, validate its 11 SQL targets, compare the
live version against the saved baseline, and preserve a rollback export. After
publication inspect the real Grafana render at desktop and narrower widths.

## Version 54 streaming integration (superseded)

Published December 14, 2026. The saved export keeps the approved layout and
adds Mixed SQL/Live targets to all sensor panels. Native Grafana queries use
`queryType: measurements` and `stream/PREFIX-ROOM/environment`; Grafana adds
the stack namespace. Each Live buffer holds 15 minutes. SQL supplies stored
history and a five-second fallback; incoming Live frames update sensor widgets.

`live-data.js` merges frames by room and second, preserves zero/null values,
checks freshness, accepts comma-space label separators, and advances relative
time ranges on stream events. Both chart scripts and all-data Handlebars helpers
use it. A small device/browser clock offset is allowed without hiding new data.

Run `node grafana/design/test-live-data.cjs` alongside the state-chart test.
Actual SQL and native WebSocket frames also passed card, light-table and chart
checks. The user confirmed the isolated live preview updated automatically.
Continuous-query server renders timed out/returned HTTP 500, so the screenshots
listed above verify the earlier layout. They do not verify a version 54 render.
Only the kitchen board has been flashed and physically observed streaming.

## Version 56: independent first paint and Live updates

Version 54's Mixed query blocked first paint: Grafana buffers that data-source
batch until completion, while the Live branch never completes. Finite SQL now
renders each panel on its own. A shared client in `live-client.js` subscribes
after rendering and keeps at most 900 samples/15 minutes per room. Native
WebSocket heartbeats and bounded reconnect backoff preserve the SQL fallback.
The stack namespace is read from same-origin frontend settings. Authentication
uses the viewer's session; credentials and external libraries are not embedded.

`live-widgets.js` updates card text and light-table cells without replacing
icons or units. A timer expires stale live labels. Charts use Business Charts'
version-2 result with a cleanup function, combining stored frames with the
shared Live buffer on each incoming message. Widget cleanup releases listeners;
the socket closes after the last widget leaves. SQL refresh remains five seconds.

The loading regression failed against version 54 and passes against the new
export. Client, chart binding, data merge and timeline tests pass. Isolated real
browser DOM checks passed for card updates, light state, room isolation, units,
expiry and cleanup. The exact client received five consecutive kitchen samples
from the real Grafana stream through one authenticated test socket. This host
test supplies its own private credential; browser widgets use session cookies.
The complete preview rendered in 7.3 seconds, with every panel visible.
Main version 56 was published after comparing its panels with that preview.
The earlier continuous-query renderer failures were part of the loading bug,
not evidence that a blank streaming dashboard was acceptable.

## Version 58: refresh continuity and chart-only controls

Version 57 moved chart ownership into `live-chart.js`. SQL effect cleanup no
longer removes Live delivery from a still-visible chart. One binding per chart
updates its SQL context; disposal or DOM removal releases its listener/timer.
`live-widgets.js` similarly retains one binding per visible element and refreshes
its stored context. The light timestamp therefore continues during SQL loading.
The failing cleanup regression now passes through 90 updates and verifies the
displayed timestamp, context replacement and actual unmount cleanup.

`chart-zoom.js` bounds zoom windows, preserves historical centering and slides
a zoom at the live edge. Temperature/humidity gain the same inside/slider zoom
as the state histories. `panel-tools.js` attaches accessible HTML buttons to
history charts. Follow live releases the pin and manual zoom; Expand / Back
uses Grafana's native view-panel route. Version 58 removes these controls from
the heading, room cards, light table and door status, and restores their compact
layout. A scope regression prevents reintroducing the extra toolbars.

The real stream stayed active for 75 seconds (74 consecutive readings).
Browser fixtures passed 90 updates/18 SQL replacements, room isolation, light
updates, expiry and cleanup. Desktop/narrow renders and the version 57 native
expanded view were inspected. Version 58's saved panels match its export.
Version 59 moves state-history controls below the subtitle and reserves a
separate selected-time row. Scoped control styling also loads in native expanded
history views. Actual expanded motion/light renders were inspected after
publication; their subtitle, control and selected-time rows do not overlap.

## Partial readings in version 63

If a frame passes the checksum but only one value is usable, the room
card keeps that value and identifies the missing metric. No previous
reading fills the gap. The matching history keeps its valid samples.

## Live monitoring in version 62

The room cards show **DHT unavailable** when the node still sends samples
but climate data is missing. **No recent data** means the last report is
older than 30 seconds. Light, motion and door reports work independently.
The light table requests one latest sample per room and retains the last
sample time even when a room has gone offline.

The shared Live client reconnects after a silent socket or stalled handshake.
A change in the sensor columns no longer removes previous valid values.
The database provides history when Live is unavailable.

The door button requires fresh servo and MQTT reports plus dashboard operator
permissions. A broker response only confirms submission. Check for a new
unlocked target followed by a locked target and watch the actual servo arm.
The dashboard does not retry commands. The alert badge checks the rule every
minute and shows when the rule status cannot be read.

## Version 60: readable state intervals and persistent interaction

`state-bands.js` keeps SQL and Live resolutions separate, overlays raw samples
and coalesces adjacent equal states. Invalid raw light samples cut an unknown
gap even when a stored aggregate exists. The helper is tested independently;
renderer tests cover pinning, timestamp preservation, live windows and zoom.
State labels use 14px room text, wider bands and adaptive seconds on the axis.
The tooltip explains that sampled ranges are not exact physical event durations.

`live-chart.js` merges options, avoids duplicate lifecycle paints and defers
stream redraws during pointer interaction. The stream remains subscribed.
`chart-zoom.js` uses one redraw owner per button change, keeps inspected ranges
fixed and restores the two-minute default on Follow live. The old fit-recorded
button and unused text-panel zoom implementation were removed.
