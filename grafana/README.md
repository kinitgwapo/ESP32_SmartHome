# Smart home dashboard

Grafana monitoring for four physical ESP32 room nodes. Install **Business Text**
(`marcusolsson-dynamictext-panel`) and **Business Charts** (`volkovlabs-echarts-panel`). Import
`smart-home-dashboard.styled.json` and select the existing InfluxDB SQL data source.
This export refers to data-source UID `ag6n7vyl2sbnka`; replace that UID when
importing into another Grafana stack. No API tokens are included.

## Behavior

- Four room cards show temperature, humidity and whether each room has a stored
  sample from the last 30 seconds. They do not prove every sensor or actuator works.
- Live temperature/humidity cards and the light table hide states older than 30
  seconds. Live cards intentionally ignore the historical time selector.
- History uses the selected range and adapts bucket size to limit the number
  of results. Temperature/humidity use averages; motion/light use the maximum
  observed state. Short events remain visible in aggregated motion buckets.
- Explicit null markers stop lines and state bars across missing time buckets
  and after the final observed bucket. Missing data is not reported as zero.
- Both `living_room` and `livingroom` are treated as the same logical room.
  New firmware continues to write `livingroom`.
- Light labels describe a photoresistor threshold, not a lamp's ON/OFF state.
- The default view is 15 minutes, and timestamps display in Singapore time.
  Sensor widgets update on Grafana Live frames. SQL history/backfill refreshes
  every five seconds and remains usable when boards are idle.
- Kitchen uses amber (`#F5A623`), bathroom aqua (`#38BDF8`), bedroom lavender
  (`#B39DDB`) and living room sage (`#8DBF9B`). Cards use continuous CSS gradients
  and embedded Lucide icons; history charts use opacity-gradient fills and
  distinct line styles.
- Motion segments and light history use each room's color for positive states,
  gray for negative states, and gaps for unknown data. Room labels remain visible.
- The light table contains real last-sample timestamps and freshness badges.
  Historical light states are shown in a visible Light threshold history panel.
- Click a motion/light bar to pin its date and start/end window above the chart.
  Its white outline and amber axis marker identify the selected interval. Hover
  tooltips include seconds and full dates, including when crossing midnight.
  All displayed times use Singapore time (SGT).
- Bars summarize observed samples in adaptive buckets, not exact event durations.
  Sparse historical data initially fits the recorded activity. Use the fit/full
  range button or zoom slider to inspect it; the global query range is retained.
- Automatic fitting and selection follow newly arriving samples. A click pins
  a window deliberately; a slider zoom remains in place until Follow live /
  full range is selected or the dashboard duration changes. Both zoom controls
  use the same explicit time bounds to avoid retaining an old historical range.
- Business Text handles room cards, the light table and the door/alert card.
  Business Charts handles climate and state histories. The door card reads the
  current alert pause state from Grafana without sending notifications.
- Grafana retains its native time controls, editing, sidebar and navigation.
  Design sources and the rebuild script are in [design](design/README.md).

## Alert

The [temperature rule](high-temperature-alert.json) is enabled. Every minute
Grafana checks each room's maximum temperature over the preceding 30 seconds.
A value above 35 °C starts a pending period. If it is still above 35 °C at
the next evaluation one minute later, Grafana raises an alert for that room.
Short peaks between evaluation windows can be missed. Use this for the lab only.
Before provisioning, create a Grafana folder named `BCA152 Smart home` with
UID `bca152-smart-home`, or use an existing project folder's UID in the template.
It uses room labels and accepts both living-room tag spellings.

**Alert enabled** means the rule is running. **Alert paused** means Grafana
has stopped evaluating it. The padlock is separate and shows the S3's last
reported servo target. A high temperature never commands the servo.
Open [the rule](https://gracefuldahlia3470.grafana.net/alerting/grafana/bca152-high-temperature/view)
to see each room's actual state. Before importing the rule, provision its
[MQTT contact point](../docs/BUZZER.md#configure-automatic-notifications).
Dashboard v67 also has a separate **Simulate 36 °C** button. The simulation
uses a dedicated message and leaves the measured temperatures unchanged.

On 15 December the main rule stayed Normal. We evaluated a temporary copy
against real measurements using a 30 °C threshold, then restored its threshold
to 35 °C. All four rooms followed this sequence in Singapore time.

| Evaluation | Temporary copy | Main rule |
| --- | --- | --- |
| 14:09:20 | Pending | Normal |
| 14:10:20 | Alerting | Normal |
| 14:11:20 | Normal | Normal |

The [evaluation records](../docs/evidence/2026-12-15/alert.csv) contain no
synthetic sensor readings. Recovery followed the threshold change. We removed
the temporary copy after testing. For a repeat demonstration use a separate
test rule with no outbound notification route and show its state transitions.

## Verification history

See [the v66 checks](../docs/ECC_VERIFICATION.md) for the later dashboard.
The following entries record earlier versions starting with v59 on December 14:
[Smart Home Monitoring](https://gracefuldahlia3470.grafana.net/d/levzskv/smart-home-monitoring).
All sensor panels finish their SQL requests independently. After first paint,
one shared, same-origin WebSocket subscribes to the four room streams and
updates cards, the light table and histories. A silent or failed Live stream
cannot block SQL rendering. Configure each board's
private Live URL/token and the matching prefix `bca152-283a51e93b711411`.
The current temporary push token must be renewed before its two-day expiry.

The kitchen firmware was flashed and accepted live samples; an authenticated
WebSocket check received 15 consecutive sequences. The user confirmed the
isolated preview updated without manual refresh. All 11 SQL targets and
actual-frame card, light-table and chart adapter checks passed. Native labels
containing comma-space separators are normalized. The other three
rooms retain their old timestamps until their boards are flashed and running.

Version 54's Mixed SQL/Live requests could remain loading indefinitely because
Mixed waits for query completion and Live streams stay open. A preview value
check and direct query tests missed that integration failure. Version 55
restored finite SQL; version 56 adds an independent Live client with bounded
15-minute/900-sample buffers per room, heartbeats, reconnect backoff and cleanup.
It uses the viewer's existing session; no service token is embedded in it.
Version 57 also repaired refresh cleanup: a visible history chart or light
widget keeps its Live subscription while a replacement SQL request loads.
Unmount/disposal releases the subscription. The regression verifies 90 light
updates and advancing timestamps during that wait. A browser fixture verified
90 updates through 18 SQL context replacements, without duplicate listeners.
A 75-second real stream observation received 74 consecutive kitchen readings
(513..586), one socket, no connection errors and maximum arrival gap 1,130 ms.
That gap measures arrival spacing, not physical-to-browser latency.

Version 58 limits zoom controls to temperature, humidity, motion and light
histories. Use + / - to change the time window, Follow live to resume the latest
range, and Expand / Back for the native larger panel view. The heading, room
cards, Room light table and Door & alerts have no zoom toolbar. Their compact
layout is restored. The earlier text-size toolbar was removed at user request.
Version 59 separates state-history subtitles, controls and selected timestamps
into distinct rows. Controls install their own scoped styles in native expanded
history views, where the dashboard heading is absent.

The exact client previously received five consecutive real kitchen sequences (126..130)
using a single socket in the authenticated host test. This verifies the client
protocol, separately from a logged-in viewer's browser session.

Run the seven `test-*.cjs` scripts in `grafana/design/`. They cover query loading,
the client lifecycle, merging, immediate chart redraw, room isolation, zero/null
values and timeline interaction. Browser DOM fixtures additionally checked
cards, all four light rows, unit preservation, 30-second expiry and cleanup.
Fixtures are never uploaded as device measurements. The full corrected preview
rendered successfully in 7.3 seconds; the actual main version 56 render is
saved locally at `tmp/grafana-main-nonblocking-v56.png`. Version 58
renders are `tmp/grafana-chart-only-desktop-v58.png` and
`tmp/grafana-chart-only-narrow-v58.png`. Version 59 expanded-history checks are
`tmp/grafana-control-spacing-motion-v59.png` and
`tmp/grafana-control-spacing-light-v59.png`, outside Git. Render duration is not
a browser latency guarantee. Reload an open tab once to load the repaired code.

Earlier design checkpoint, December 14, 2026 (Singapore time), version 52:
[Smart Home Monitoring](https://gracefuldahlia3470.grafana.net/d/levzskv/smart-home-monitoring).
The saved dashboard was read back and its panels matched the tested export.
Its actual rendered screenshot was inspected; header spacing, live text sizes
and state legends were corrected from that review. The screenshot is saved
locally outside the repository. The grayscale verification screenshot is
`tmp/grafana-published.png`; the approved gradient version is
`tmp/grafana-gradient-published.png`. Final custom-plugin renders are
`tmp/grafana-refresh-desktop.png` and `tmp/grafana-refresh-narrow.png`.

The version 51 review verified every panel's query against live InfluxDB data
and inspected the actual dashboard at 1800px and 1100px widths. Kitchen values,
temperature/humidity trends, motion/light histories and the light-table timestamp
all showed December 14 samples. The other three rooms remained stale as expected.
The door card correctly showed unverified hardware and a paused alert.
Historical-to-live transitions and manual zoom/reset were also exercised in
an actual browser ECharts 5.6.0 instance, in addition to isolated regression tests.
Reload an already open dashboard after publication to load the new chart code;
query auto-refresh alone does not reload its panel definition.

Version 52 also fixes leaving inspection: Follow live now releases the pinned
bar, redraws the newest date label and resets both zoom controls immediately.
A zoom whose right edge is within ten seconds of the live edge follows new
samples while preserving its width. Older historical zooms stay stationary.
The subtitle distinguishes LIVE following from history inspection. Both motion
and unchanged below-threshold light were tested on the same browser chart
instances across ten simulated refreshes; the marker and range advanced on
each refresh without a page reload. The actual light-panel render is saved
locally as `tmp/grafana-light-follow-v52.png`.

All 11 custom-dashboard SQL targets passed against the actual data source
before publication. The light table returned four room rows with stored sample
timestamps; histories returned bounded, gap-marked results. Stale room cards
return empty measurements and an explicit `No recent data` status. Custom
charts were additionally exercised with actual frames and empty frames; null
gaps stay disconnected. Screenshots were checked at 1800px and 1100px widths.
`node grafana/design/test-state-chart.cjs` checks Singapore midnight rollover,
zero/null handling, bucket widths, pinned selection, zoom controls, refresh
listener cleanup and empty data using isolated fixtures. Existing real-frame
checks also passed. These checks do not constitute a physical device test or
a manual browser hover/click test.

The alert was initially created in folder `bca152-smart-home` and confirmed paused by
API readback. A read-only expression check over existing 24-hour history
returned one temperature result per room and four false threshold results,
without changing records or running the alert scheduler. This does not prove
firing, recovery, or notification delivery. Notification settings were not changed.

The draft panel queries were executed through the real Grafana data source
over 5-minute, 24-hour and 7-day ranges. Live queries correctly returned no
recent data while boards were inactive. The prior movement query returned
2,010 rows; the adaptive version returns a bounded set of observed buckets.
See the local sanitized `tmp/grafana-draft-verification.json` report outside
the repository for exact results.

Initial cloud checklist before the four-room run:

1. Completed: published with Editor access after checking for concurrent edits;
   preserved the original UID and backed up the previous version.
2. Completed: verified saved panels and inspected the rendered dashboard.
3. Run all four boards and confirm status cards, live values and history update.
4. Disconnect one board; its live values must clear within 30 seconds plus
   the dashboard refresh delay and network latency.
5. Exercise motion and light, and inspect short and long history ranges.
6. Enable the alert when ready; demonstrate its firing and recovery with
   controlled readings. Kitchen uploads are confirmed; the remaining three
   boards and alert firing/recovery still need physical validation.

The original dashboard export is backed up locally at
`tmp/smart-home-dashboard-backup.json`, outside this Git repository.

Version 61 introduced a default view where motion and light histories open
on the latest two minutes, group matching sampled states into continuous bands,
and preserve real missing-data gaps. Zoom controls are limited to histories;
Follow live resumes the latest window after inspection. The original Native
dashboard export remains available separately. See [ECC verification](../docs/ECC_VERIFICATION.md)
for the actual Kitchen/Influx/Grafana checks and remaining physical lab tests.

Version 61 also shows fresh S3 servo targets and MQTT subscription status, with
an Admin-operated **Unlock for 5 seconds** button. EMQX credentials stay in the
server-side Infinity connection. See [servo control](../docs/GRAFANA_SERVO_CONTROL.md)
for setup, reported-state limits and the remaining physical button test.

The history fix clears a selected timestamp after it leaves the visible live
window and resumes redraw after an interrupted pointer gesture. Deliberate
historical inspection remains fixed until **Follow live** is selected. This
prevents two demonstrated UI stalls; it does not eliminate network latency.
