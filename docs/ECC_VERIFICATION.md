# Steady acquisition and dashboard verification

The [14:06 integrated run](evidence/2026-12-15/README.md) supersedes the earlier
pending light and alert checks below. This file preserves the timing and
outcomes of earlier investigations.

## December 15, 2026 · Grafana v66

The earlier dashboard kept advancing during a 335-second browser check.
A separate test reproduced a freeze when the chart first appeared late,
its SQL request lacked range metadata and its resolved end time was old.
The chart now checks the dashboard's live range in that case. The cause of
the original browser incident remains unconfirmed.

In the preview, a browser test withheld Bathroom Live messages for about
50 seconds. The database continued receiving the actual device readings.
Over 207 seconds, 41 checks of the two charts showed advancing time axes.
All 164 light values displayed beside the four room names matched InfluxDB
at the indicated second. Some consecutive checks showed the same sample
during the interruption. The oldest displayed sample was about seven
seconds old. The browser resumed Live updates without a reload.

A second browser scrolled away for 128 seconds. When the chart came back
into view, the four sample times were within two seconds of the browser
clock. Zoom in, zoom out and Follow live worked. The automated continuity
test also replayed 20 simulated minutes through the generated dashboard.

After publication, both charts advanced at all 29 checks over 147 seconds.
All 116 displayed room readings matched InfluxDB at the indicated second.
The oldest displayed sample was 5.8 seconds old. The browser reported no
page errors. COM5 matched 100 consecutive InfluxDB light values and states
from 13:22:48 to 13:24:27 SGT. The 19 Bathroom labels observed during
that capture matched both the serial readings and the database.
This run covered room lighting only.

## December 15, 2026 · Bathroom after rewiring

Between 13:06:47 and 13:10:46 SGT, 240 Bathroom samples ranged from
2830 to 3479 with a median of 3149. The old 541 cutoff was below the
entire range. The [new estimate](FIRMWARE_GUIDE.md#matching-the-light-indicators)
uses the ADC maximum until a new bright reference is measured.

Only Bathroom was flashed. COM5 passed flash verification and reported
GPIO34 with a cutoff of 3679. All 39 startup light values and states
matched InfluxDB. Between 13:15:30 and 13:17:46 SGT, all four boards
reported below threshold for all 137 readings per room. This checks
agreement in room light. The bright transition still needs a physical test.

## December 15, 2026 · Light calibration before rewiring

The [calibration table](FIRMWARE_GUIDE.md#matching-the-light-indicators)
records the bench measurements. Both uploads passed flash verification.
The boot logs reported 541 on Bathroom GPIO34 and 3567 on Living Room
GPIO4. Kitchen and Bedroom kept their previous firmware and cutoff of 2048.

After startup, 39 light readings per board matched InfluxDB. Two later
USB captures matched another 183 readings per board, including the raw
value and classification. From 12:58:28 to 13:01:44 SGT, all 64 Grafana
Room light checks per board matched the database at the displayed second.
Both displayed rows switched above and then below threshold during the
retest. No manual page refresh was needed.

Bathroom later returned to 4095 for 40 seconds from 13:01:14 SGT.
The same sensor had previously alternated between 0 and 4095 with the
flashlight off. Both DHT11 data lines also intermittently stopped replying.
Treat the Bathroom cutoff as provisional. Confirm the divider, power and
ground connections before repeating the test under steady light. Matching
the stored data confirms delivery but cannot establish sensor accuracy.

## December 15, 2026 · Updated firmware on all four boards

The [build and test run](https://github.com/kinitgwapo/ESP32_SmartHome/actions/runs/49460401903)
passed the host checks and all four firmware targets at `4ba99ca`. This
revision includes the HTTP retry fix from `9f49b4b`. Each USB upload passed
flash hash verification. Each board then identified itself by room and
sent 39 serial readings that matched InfluxDB by sequence, approximate
capture time, temperature, humidity, motion and raw light.

| Room | USB at upload | Clock synchronized after boot | Startup matches |
| --- | --- | ---: | ---: |
| Kitchen | COM3 | 3.127 s | 39/39 |
| Bathroom | COM5 | 15.121 s | 39/39 |
| Bedroom | COM16 | 3.911 s | 39/39 |
| Living room (S3) | COM10 | 6.570 s | 39/39 |

An earlier Bedroom boot had an IP address but never acquired UTC during
the observation. Its 60-sample queue filled and it dropped 70 readings
by 130 seconds. The revised firmware rotates time servers while waiting
for the first synchronization. The successful reboots verify startup.
The tests did not deliberately block the primary server to force failover.

Bathroom moved from COM11 to COM5. All 11 readings captured on COM5
matched the Bathroom stream before flashing. Bedroom moved to a power
brick for the combined test. Bathroom retried Wi-Fi, briefly queued data
and saw a timeout on each upload path at startup. Its first 39 samples
still reached storage. The S3 had two invalid DHT11 pairs at 12:08:34
and 12:08:50 SGT before the combined test.

### Five minutes on the updated firmware

From **12:11:45 to 12:16:45 SGT** (end excluded), InfluxDB stored 1,200
consecutive readings with valid temperature and humidity. Every board
reported zero drops. The S3 reported MQTT and servo ready on all 300
samples. This is a software readiness check. No door command was issued.

| Room | Sequence | Valid DHT11 pairs | Max interval | Raw light | Samples with motion |
| --- | --- | ---: | ---: | ---: | ---: |
| Kitchen | 397–696 | 300 | 1.002 s | 951–1142 | 12 |
| Bathroom | 16–315 | 300 | 1.001 s | 0–259 | 0 |
| Bedroom | 127–426 | 300 | 1.001 s | 848–1002 | 40 |
| Living room | 325–624 | 300 | 1.001 s | 3068–3194 | 52 |

Motion counts represent samples, so a single movement may span several.
Bathroom stayed below the light threshold and its PIR stayed clear. For
the demo, verify both with a light change and a walk past the sensor.

### Serial and browser checks after all four uploads

The simultaneous USB capture covered Kitchen (210 samples), Bathroom
(210) and the living-room S3 (211). All 631 matched InfluxDB, including
motion and raw light. These logs contained seven HTTP timeout warnings
across the storage and Live paths. All three reported network ready at
the end of the capture. Bedroom ran on external power, so its readings
were checked through InfluxDB and Grafana.

Chrome loaded the published v65 dashboard with a rolling 15-minute range
and five-second refresh. From 12:12:00 to 12:14:28 SGT, each of the four
Room light timestamps advanced at every check. Light threshold history
redrew on all 30 checks, including after scrolling away and back. There
were no page errors or manual reloads. All 120 browser samples matched
the stored timestamp, DHT validity, raw light, temperature and humidity.

The median age of the latest Live sample in the browser ranged from
0.512 to 0.594 seconds across rooms. The oldest sample was 8.033 seconds
old in Kitchen. These are observations of the shared browser data, not a
guaranteed latency for individual readings. On the history chart, one solid
bar can cover the entire two-minute view if the light remains on the same
side of the threshold. Check **Latest** and **Last sample** for freshness.

## December 15, 2026 · Five minutes after sensor recovery

Bathroom began sending valid temperature and humidity again at 11:49:14 SGT.
The living-room S3 followed at 11:50:25. Its first 65 captured serial samples
after recovery matched InfluxDB. The cause of the earlier dropouts remains
unconfirmed.

From **11:50:35 to 11:55:35 SGT** (end excluded) the four devices recorded
1,200 consecutive room samples in total. All 1,200 had complete DHT11 pairs.
The longest interval between acquisitions was 1.001 seconds. No drop
counter increased. The S3 reported MQTT ready on every sample.

| Room | Sequence | Temperature (°C) | Humidity (% RH) | Raw light | Serial matches |
| --- | --- | ---: | ---: | ---: | ---: |
| Kitchen | 2973–3272 | 30.8–31.3 | 85–86 | 929–1125 | 131/131 |
| Bathroom | 645–944 | 30.5–31.1 | 70–71.5 | 0–299 | Cloud only |
| Bedroom | 2637–2936 | 30.8–31.3 | 70–71 | 112–679 | 133/133 |
| Living room | 980–1279 | 32.8–33.3 | 82–84 | 3091–3230 | 133/133 |

Chrome monitored the published v65 dashboard from 11:52:07 to 11:54:35.
All 120 room snapshots matched the corresponding stored temperature, humidity,
validity and raw light values. The light panel redrew at all 30 checks with
no page errors. No room timestamp moved backward. The living-room table
timestamp repeated once. The browser used the InfluxDB backup for four S3
snapshots and resumed Live without reloading. The oldest observed S3 sample
in the browser's shared stream cache was 8.159 seconds old.

### Timeout handling

This run used the boards' previously installed firmware. COM10 reported
repeated HTTP timeouts followed by a Live success with 25 skipped sequence
numbers. The database still had the full sequence. In the installed ESP-IDF
client, a header timeout can leave the client waiting for the previous
response. Replacing the body alone can then misattribute the next success.

Commit `9f49b4b` closes unfinished requests before the next write, keeps
completed connections reusable, and tests both latest-only Live delivery
and a retry of an unchanged, timestamped database batch. Run the isolated
test from the repository root with GCC.

```sh
gcc -std=c11 -Wall -Wextra -Werror -I tests/fakes -I include tests/test_http_post.c -o tests/logic_tests
./tests/logic_tests
```

The simulated timeout checks request handling. The 11:50 run predates the
firmware change. The updated hardware results are at the top of this page.

## Earlier December 15 run · Four rooms and Grafana v65

InfluxDB recorded 1,200 samples between 11:11:12 and 11:16:12 SGT
(end excluded). Each room contributed 300 consecutive sequence numbers.
The largest interval between sensor timestamps was 1.004 seconds.
The drop counters below are cumulative. None increased during this test.

| Room | Sequence | Complete DHT11 pairs | Raw light range | Motion-positive samples | Drops at start and end |
| --- | --- | ---: | ---: | ---: | ---: |
| Kitchen | 610–909 | 298 | 1098–3781 | 10 | 0 |
| Bathroom | 3055–3354 | 300 | 0–918 | 17 | 400 |
| Bedroom | 274–573 | 300 | 419–2855 | 11 | 121 |
| Living room | 599–898 | 300 | 3135–4095 | 58 | 0 |

Kitchen sample 784 lacked both climate values. Sample 785 had only
temperature. Both values returned at 786. Bathroom light read zero on
291 samples and never crossed 2048. Cover and illuminate that sensor in
turn while watching **Room light → Raw / 4095**. A flat threshold band
alone cannot diagnose a stopped stream.

Kitchen COM3 and bedroom COM16 each matched 195 serial readings to InfluxDB
by sequence, temperature, humidity, motion and raw light. A second capture
matched another 49 and 50 respectively. PlatformIO held COM11 open.
The S3 used a power brick. Only cloud data was available for those two rooms
during the initial run.

The S3 reported MQTT and servo readiness on all 300 records. Samples
865–869 reported the unlocked target, followed by a locked target at 870.
The separate Grafana-to-EMQX transport check used a non-retained diagnostics
message. Neither test measured the actual arm position.

### Dashboard and delivery checks

The 155-second stream comparison received 610 of 620 expected frames.
All 610 matched stored sensor data. The saved panel code passed 1,220 checks
of motion and light. Database history covered the live gaps. A healthy
socket can keep receiving heartbeats when an individual room falls behind.
The original browser stall was not captured directly.

Version 65 monitors each room separately. A stalled room can recover from
InfluxDB with its original acquisition times. The 11 SQL targets returned
HTTP 200 and data at 5 minutes, 15 minutes and 24 hours. The main dashboard
matched the preview panels and the server rendered Light threshold history.

In a separate Chrome session, blocking all live publications for 35 seconds
on the preview triggered stored readings. On the published dashboard,
blocking only Bathroom for 35 seconds kept Kitchen live. Bathroom switched
to stored samples, then resumed Live without a reload. After scrolling away
and returning, the clock still advanced beyond the two-minute window.
These tests interrupted the browser feed only. Wi-Fi loss and broker
reconnection on hardware still need a controlled demonstration.

### Follow-up

At 11:31:08 SGT, living-room sequence 1795 was missing both DHT11 values.
Motion, light and MQTT reports continued. Bathroom and bedroom also had
intermittent invalid DHT11 samples.

The operator disconnected Bathroom to free a laptop port and moved the S3
to USB. On COM10, all 66 samples from sequences 63–128 reported missing
climate values. GPIO18 registered a single pulse and no sensor reply.
All 66 matched InfluxDB by time, sequence, climate availability, motion
and raw light. This isolates the missing values to acquisition on the S3.
The log cannot distinguish a loose data wire, lost sensor power or a failed
sensor. Inspect the DHT11 and observe a fresh test before replacing it.

The temperature alert remained paused. Test firing and recovery before
claiming the alert requirement.

### Repeat run after checking the S3 wiring

The S3 sent 21 valid climate pairs intermittently from 11:39:32 through
11:40:08 SGT. Its sample counter kept advancing across the reported wire
change, so a full power cycle could not be confirmed. Another 136 COM10
samples across three captures matched their InfluxDB records. The last
36 all lacked DHT11 data and GPIO18 still reported no reply.

From 11:42:35 to 11:47:35 SGT (end excluded), all four rooms again logged
300 consecutive samples each without increasing their drop counters.

| Room | Sequence | Complete DHT11 pairs | Raw light range |
| --- | --- | ---: | ---: |
| Kitchen | 2493–2792 | 299 | 752–1054 |
| Bathroom | 165–464 | 239 | 0–3499 |
| Bedroom | 2157–2456 | 300 | 256–623 |
| Living room | 500–799 | 0 | 155–3539 |

Bathroom crossed the light threshold in this run. Its climate readings
began dropping out at 11:46:34 SGT and briefly returned later. We could
only verify its cloud data. The S3 reported MQTT ready on all 300 samples.
Treat both climate channels as unresolved until they pass a repeat test.

The [host checks and all four firmware builds](https://github.com/kinitgwapo/ESP32_SmartHome/actions/runs/49456647708)
passed. On the published light panel, zoom in shortened the window from
two minutes to one, zoom out restored two minutes, and Follow live kept
receiving fresh timestamps. No firmware was flashed during this audit.

## Earlier December 15, 2026 · Grafana v63 and two-board audit

All four PlatformIO environments built locally. Flash hashes matched on
kitchen COM3 and living-room COM10. No other serial ports were flashed.
The host C tests with GCC static analysis, portal tests, all ten Grafana
test scripts and the offline dashboard comparison passed.

- The Grafana preview and saved dashboard matched. All 11 queries passed
  against the 15-minute and 24-hour views. The alert remained paused.
- During an intermediate 185-second window InfluxDB held 185 distinct
  sequence numbers per active board. The S3 Live stream skipped three
  sequence numbers. Stored history covered the gaps.
- On the final firmware the S3 stream ran for 145 seconds with no observed
  sequence gaps. Both zoom windows followed the clock in 294 ECharts checks.
  The 836 repeated comparisons against InfluxDB had no mismatches. This was
  a script using the saved panel code and a real stream. Browser interaction
  and a four-board soak still need separate tests.
- S3 temperature, light, motion and MQTT readiness arrived in InfluxDB.
  Humidity was outside the configured range and was omitted. The room
  card reports the failed metric. No servo command was sent during this audit.
- Kitchen initially posted light and motion but GPIO18 returned no DHT
  response. After the wiring check the USB interface was detected but the
  board sent no serial bytes or fresh database samples. The operator
  reported warmth and disconnected the board. The operator later reported
  the kitchen working again. The original cause remains unconfirmed.
- The ignored private configuration now uses a separate Live writer account.
  The device token expires January 14, 2027 at 09:12 SGT. Renew and reflash
  before then. The database uses independent credentials.

## Earlier December 15 checkpoint for dashboard v61

These results describe the earlier deployment and broker status.
The S3 telemetry build/upload on COM10 passed, with its flash hash verified.
Both InfluxDB and Live now carry fresh commanded servo target and MQTT
subscription readiness fields. [Servo control](GRAFANA_SERVO_CONTROL.md)
records the precise limits and remaining user-observed button test.

- Build: all four local native firmware builds passed: kitchen 380.831 s,
  bathroom 165.756 s, bedroom 168.596 s and livingroom_s3 168.064 s. Only the
  S3 was uploaded in this update. Build evidence is distinct from flashing.
  GitHub host tests also passed, including AddressSanitizer/UndefinedBehaviorSanitizer;
  [the code checkpoint CI run](https://github.com/kinitgwapo/ESP32_SmartHome/actions/runs/49432052824)
  was still building its firmware matrix at the final local-build checkpoint.
- Types/lint: plain JavaScript is used; generated scripts passed the regression
  harness. C host compilation passed `-Wall -Wextra -Werror -fanalyzer`.
- Tests: all ten dashboard suites, the setup-portal suite and C host tests
  passed. The new door suite checks no render/timer actuation, one-click sends,
  stale/offline/permission guards, non-retained commands, cooldown and failures.
  Numerical line coverage was not measured locally.
- History regressions failed before their fixes: a selected time could outlive
  the visible live window, and a lost pointer release could strand redraws.
  Both now pass six simulated minutes for motion/light, including inspection
  and Follow live recovery. A real ECharts ten-minute simulation also passed.
- Real browser fixture: plus changed 120 to 60 seconds and persisted through
  subsequent arrivals and SQL replacements; minus/Follow live restored 120.
  An expired selection cleared while the window continued advancing. These
  fixture samples were not written to cloud storage.
- Target transport: over 185 seconds, 179 distinct S3 Live records arrived on
  one socket, six Live sequences were skipped, and maximum arrival spacing was
  3368 ms. InfluxDB retained all 185 consecutive records, sequences 380..564.
  Fourteen SQL checks yielded 1319 matching comparisons, including repeats.
  Both history renderers passed 358 live-window checks; no query/transport
  error, restart or field mismatch was observed in this bounded run.
- Deployment: all eleven SQL queries passed; preview v9 and main v61 readbacks
  matched the candidate panels. Desktop 1800px, narrow 1100px and expanded
  history/servo renders were inspected. Existing alert remained paused.
- Control transport: Grafana/Infinity/EMQX reached a temporary diagnostics
  subscriber with exact payload and retain false. No actuator command was sent
  by this transport check; physical movement at 2500 microseconds is unverified.
- Security/diff: configured private strings were absent from tracked files.
  EMQX secret is in the server credential store; dedicated data-source human
  Viewer/Editor grants were removed. Managed Grafana service grants remain.

Outstanding: current S3 DHT:NO DATA, physical button movement/return at the
experimental endpoint, two remaining boards, deliberate recovery, alert
firing/recovery and the full five-minute four-node PDF demonstration.

## Earlier checkpoint

Checked December 14, 2026 (Singapore time), using ECC's verification-loop and
security-review workflows. This report separates source checks from deployment
and physical acceptance. It does not claim a delay-free system.

This records the version-60 deployment checkpoint. The subsequent
[S3 flash checkpoint](S3_FLASH_CHECKPOINT.md) supersedes its pending broker/flash
status: the S3 is flashed and online with valid DHT11 readings; a recorded command
cycle now has observed physical move/return and concurrent acquisition. The
earlier non-return remains unexplained; repeatability and recovery are pending.

## Verification result

| Phase | Result and scope |
| --- | --- |
| Build | PASS: dashboard generation and generated-script parsing; all four unchanged firmware targets passed the linked CI run. |
| Types | Not applicable: native C and plain JavaScript, with no TypeScript project. C compiler diagnostics are included below. |
| Lint / diagnostics | PASS: strict C warnings and GCC analyzer; JavaScript parsing, Python AST parsing and `git diff --check`. No separate JavaScript lint configuration exists. |
| Tests | PASS: eight dashboard suites, portal-flow suite and native C protocol/logic suite. |
| Coverage | Native `app_logic.c`: 100% of 97 executable lines, 100% of eight calls; 99.03% of branches executed and 74.76% of branch outcomes taken. This is host-module coverage, not whole-firmware coverage. |
| Security | PASS within the checked scope: private header is untracked; no current private token/password literal found in tracked files. No full-history secret audit was performed. |
| Diff | Reviewed dashboard sources, regressions, builder, workflow, export and verification documentation. Firmware behavior and private configuration were not changed. |

Firmware build evidence: [five successful CI jobs at source 2c1d647](https://github.com/kinitgwapo/ESP32_SmartHome/actions/runs/49234098208),
covering kitchen, bathroom, bedroom, livingroom_s3 and host checks. The C sources
and firmware configuration are unchanged by this dashboard update.

## What changed and why

SQL buckets and raw Live samples now retain their own interval widths. Previously,
the minimum difference across both resolutions could turn five-second SQL buckets
into narrow one-second marks. `state-bands.js` overlays raw samples on stored
buckets and joins adjacent matching sampled states. Invalid readings and actual
missing intervals remain unknown; another room cannot overwrite a room's state.

Motion and light initially show the latest two minutes of the selected dashboard
range. Zoom in halves that window; zoom out doubles it within the available range.
Historical inspection holds its absolute bounds while acquisition continues.
Follow live clears inspection and restores the two-minute window. Climate charts
retain the full selected range by default. Only the four histories have controls.

Live redraws merge chart options instead of tearing down the chart. A lifecycle
timer avoids duplicating normal stream paints. Pointer interaction suspends those
stream paints while reception continues, then catches up on release. SQL effect
cleanup continues to preserve one subscription on the still-visible chart.

Bands describe sampled states, not exact physical event durations. PIR motion is
the sensor's observed output; the UI does not invent continued occupancy. Light
means a photoresistor threshold, not lamp power or calibrated lux.

## Executed target checks

| Target | Acceptance evidence |
| --- | --- |
| Kitchen Live transport | VERIFIED: 126 unique consecutive samples in about 125 seconds, one connection, no sequence gaps, restart or transport error observed. Maximum arrival spacing was 1,135 ms. This is not physical-to-browser latency. |
| InfluxDB persistence | VERIFIED: ten read-only SQL checks compared matching stored and Live records, with no field mismatches or query errors. The 674 comparisons include repeated records across overlapping checks. |
| Grafana SQL | VERIFIED: all 11 actual dashboard queries succeeded against HomeMonitoring with a one-second query interval. |
| Grafana deployment | VERIFIED: main UID `levzskv`, version 60, saved panels equal the reviewed preview/export. Five-second SQL fallback and Singapore timezone preserved. |
| Visual layout | VERIFIED: actual preview renders at 1800px and 1100px, plus expanded light history; published expanded motion chart also rendered and was inspected. Controls, subtitle and selected-time rows are separated. |
| Chart engine | VERIFIED in an isolated browser fixture using ECharts 5.6.0: actual + click changed 120s to 60s and remained 60s through 55 further updates and SQL refreshes. Minus returned to 120s. |
| Interaction continuity | VERIFIED in that fixture: reception continued during a pointer hold and caught up on release; historical inspection stayed fixed through further arrivals; actual Follow live click restored 120s. Fixture readings were never sent to cloud storage. |
| Remaining three boards | NOT PERFORMED: firmware builds passed, but fresh physical acquisition/upload is still required for each board. |
| MQTT / servo | NOT PERFORMED: no broker configured yet. User requested broker setup after the dashboard. Physical motion, timed return, invalid commands and recovery remain to test. |
| Alert | NOT PERFORMED: existing >35 C for one minute rule remains paused. Firing/recovery and any notification claim require demonstration. |
| Full PDF acceptance | NOT PERFORMED: four simultaneous boards, at least five minutes, induced sensor changes and deliberate network recovery remain required. |

No synthetic records were written to InfluxDB for these checks. Private credentials
were used locally for authorized cloud reads/publication and are absent from the
dashboard export and report. Browser panels authenticate through the viewer's
Grafana session. Existing TLS certificate validation and strict MQTT command
validation were inspected; neither source inspection nor host tests prove physical
recovery or servo movement.

Overall: **dashboard update verified; complete laboratory acceptance pending**.
Next: configure a TLS MQTT broker for the living-room board, then run the physical
checks in [TEST_REPORT.md](TEST_REPORT.md) and [LAB_CHECKPOINT.md](LAB_CHECKPOINT.md).

## Repeatable computer checks

```powershell
Get-ChildItem grafana/design/test-*.cjs | ForEach-Object {
  node $_.FullName
  if ($LASTEXITCODE -ne 0) { throw "Dashboard regression failed" }
}
node tests/test_portal.cjs
gcc -std=c11 -Wall -Wextra -Werror -fanalyzer -I include src/app_logic.c tests/test_logic.c -o tests/logic_tests
git diff --check
```

Run the compiled host executable as well. Firmware builds use `pio run -e ROOM`
with the four environment names above. Keep generated binaries and private tokens
out of Git; local build success does not replace the physical acceptance checks.
