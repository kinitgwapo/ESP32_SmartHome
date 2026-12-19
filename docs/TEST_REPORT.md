# Verification status

Start with the [five-minute run, serial logs, light checks, alert evaluations
and Grafana screenshots](evidence/2026-12-15/README.md). See the
[acceptance checklist](LAB_CHECKPOINT.md) for outstanding physical evidence.
The [earlier dashboard results](ECC_VERIFICATION.md) and entries below
describe previous tests and the issues open at each date.

## Extended monitoring, 15 December 2026

From **14:06:00 to 14:26:00 SGT**, the HomeMonitoring SQL data source
returned 4,800 rows. This interval includes the first five minutes in the
[detailed capture](evidence/2026-12-15/README.md). Do not add the two totals.
Each row had temperature, humidity, a light count and a motion state.

| Room | Rows | First to last sequence | New drops | New invalid reads |
| --- | ---: | ---: | ---: | ---: |
| Kitchen | 1,200 | 7252–8451 | 0 | 0 |
| Bathroom | 1,200 | 1031–2230 | 0 | 0 |
| Bedroom | 1,200 | 785–1984 | 0 | 0 |
| Living room | 1,200 | 9–1208 | 0 | 0 |

The S3 reported `mqtt_ready` on all 1,200 samples. This check covers
database delivery. Only the shorter browser checks measured panel updates.
Recheck in Grafana Explore using the following UTC query while data is retained.

```sql
SELECT room, COUNT(*) AS rows_seen, MIN(sequence) AS first_sample, MAX(sequence) AS last_sample,
  COUNT(temperature) AS temperatures, COUNT(humidity) AS humidities,
  COUNT(light_raw) AS lights, COUNT(motion) AS motion_levels,
  MAX(dropped)-MIN(dropped) AS drops, MAX(invalid)-MIN(invalid) AS invalid_change,
  SUM(CASE WHEN mqtt_ready THEN 1 ELSE 0 END) AS mqtt_ready_count
  FROM environment
  WHERE time >= TIMESTAMP '2026-12-15 06:06:00' AND time < TIMESTAMP '2026-12-15 06:26:00'
  GROUP BY room ORDER BY room
```

## Physical servo checkpoint

The [S3 serial extract](evidence/servo-cycle.log) shows unlock at uptime
1,383,783 ms and return at 1,388,783 ms. Samples 1384 through 1388 arrived
between those targets. The operator saw the arm move and return. This was
the earlier 1000/1500 µs configuration. The [current configuration](SERVO_CALIBRATION.md)
needs a separate physical check. The [final demo gallery](evidence/final-demo/README.md)
contains the circuit photos and the Grafana recording. The invalid-command
and recovery observations are still on the
[demonstration checklist](LAB_CHECKPOINT.md#physical-demonstration-checklist).

## Computer-side verification

### Earlier checkpoint · continuous bands and steady zoom

Main dashboard version 60 is published and read back. Motion/light show the
latest two minutes by default, merge adjacent matching sampled states, preserve
unknown gaps, and retain zoom through incoming readings. All 11 SQL targets
passed. Desktop/narrow preview and actual expanded views were inspected.
The real kitchen stream delivered 126 consecutive unique readings over about
125 seconds; ten database comparisons reported no field mismatches. Kitchen
cloud delivery is verified. The S3 was subsequently flashed on COM10, provisioned
and observed delivering Influx/Live records with valid DHT11 readings. Bathroom
and bedroom still need flashing/testing. EMQX accepted one non-retained UNLOCK;
fresh UNLOCKED/LOCKED reports followed. A subsequent recorded test confirmed a
5,000 ms software hold, five acquisitions during the hold, and user-observed
physical movement/return. An earlier reported non-return was not reproduced;
repeatability remains to test. The alert remains paused.
See the [S3 flash checkpoint](S3_FLASH_CHECKPOINT.md) for actual startup results.
See [ECC verification](ECC_VERIFICATION.md) for exact scope, coverage, browser
interaction checks and remaining lab acceptance work. Firmware was unchanged.

### Previous checkpoint: chart controls and refresh continuity

Main dashboard version 59 is published. Zoom/expand controls are present only
on the four histories; heading, room cards, Room light and Door & alerts are
plain status displays. The saved panels were verified against the export.
The existing high-temperature alert remains paused.
Version 59 separates state-history subtitles, controls and selected timestamps.
The actual expanded motion/light views rendered and were inspected; control
styles also load when viewing a history without the dashboard heading.

The light-refresh investigation recorded 74 consecutive real kitchen samples
over 75 seconds (sequences 513..586), using one socket with no observed close
or connection error. Maximum inter-arrival gap was 1,130 ms; this is not an
end-to-end latency result. Transport remained active during that observation.
A separate regression reproduced removal of the visible light chart's Live
subscription on SQL effect cleanup. The repaired binding remains active while
SQL loads, replaces its context without extra listeners, and cleans up on
disposal or DOM removal. All 90 simulated light timestamps advanced. A real
browser DOM fixture also passed 90 updates through 18 SQL replacements for
the cards/table, plus zoom, room isolation, expiry and cleanup checks.

Chart zoom tests cover live-edge sliding, historical centering, minimum window
width and follow-live reset. Desktop (1800px), narrow (1100px) and the native
expanded panel were visually inspected for version 57; the version 58 review
removes the unneeded status toolbars. No firmware changes or reflash were made.
The user's intermittent browser symptom still requires their post-update check;
the controlled regressions do not prove every browser/network fault is resolved.

The PDF was reread on December 14. See [lab checkpoint](LAB_CHECKPOINT.md) for
requirements, evidence limits and remaining acceptance tests.

### Earlier dashboard checkpoint: loading regression repaired

The user's screenshot exposed blank sensor panels after version 54. Direct
SQL tests, native-frame adapter tests and the earlier preview value check had
not verified first paint through the Mixed query runner. Grafana's Mixed
implementation buffers its batches until completion; a Live stream remains
open, so stored SQL results were blocked too. The saved stack metadata also
marks Mixed as non-streaming. This corrects the earlier dashboard readiness claim.

Version 55 restored independent, finite SQL requests. Version 56 retains that
first paint and attaches an independent shared Live client. The loading
regression failed on the old export and passes on the corrected export.
Lifecycle tests passed for one socket across widgets, namespace discovery,
cached/native frames, heartbeat responses, reconnect and final cleanup.
All four history wrappers render SQL before Live and redraw on a stream event.
Isolated browser DOM tests passed for all four cards and light-table rows,
including live updates, room isolation, preserved units, expiry and cleanup.
The exact new client received real kitchen sequences 126..130 through one
authenticated host WebSocket. This verifies protocol delivery; it does not
substitute for checking a viewer's session-cookie authentication in the browser.

The full corrected preview rendered in 7.3 seconds and was visually inspected:
all cards/charts appeared, kitchen values were fresh and the other rooms stale.
The same panels were published to main version 56 and verified by API readback.
The actual main render completed in 7.8 seconds and was visually inspected;
all panels appeared, including fresh kitchen light state and advancing history.
The paused alert was preserved. No firmware was changed or flashed for this fix.
Local screenshots remain outside Git. Test fixtures never enter InfluxDB.

### Earlier firmware checkpoint: native Live streaming

Firmware revision `a375c0c9d14dc2f83a4f7f47f0707f5048e1ad65` passed host
tests and all four firmware builds in
[CI run 49211769176](https://github.com/kinitgwapo/ESP32_SmartHome/actions/runs/49211769176).
The local kitchen build passed, and the streaming image was uploaded to COM3
with flash hashes verified. The remaining three boards have not been flashed
with this revision. The local S3 package-manifest problem remains separate from
the successful CI build.

A 35-second kitchen capture contained 35 READ samples, valid DHT values
(31.8 C, 83% RH), 51..52 ms acquisition and no observed panic/brownout.
After connection, HEALTH showed queue 0/60 and invalid 0; the cumulative
dropped count was 14 from startup before UTC was ready. Minimum reported
free heap was about 73,600 bytes with both HTTPS clients running.
Influx accepted HTTP 204 deliveries (797..867 ms observed send durations).
Live summaries showed 405..470 ms sends and 410..477 ms acquisition-to-HTTP
acknowledgement ages, measured on the board's monotonic clock. One transient
`ESP_ERR_HTTP_EAGAIN` recovered. A separate authenticated WebSocket check
received 15 consecutive samples, sequences 59..73.

These are short-run observations, not guaranteed end-to-end latency. Subtracting
the computer's wall clock from the board's UTC timestamp produced negative
ages because their clocks differed; those values are excluded from latency
claims. Browser rendering and physical stimulus response still need timed tests.

Grafana version 54 merges native Live frames with SQL history on all sensor
panels. All 11 SQL targets passed against the actual cloud data source.
Actual-frame template/chart checks and isolated merge/timeline regressions
passed. The user confirmed the isolated preview advanced without manual refresh.
Native labels containing comma-space separators are normalized. Server image
renders of continuous queries timed out/returned HTTP 500; prior screenshots
remain evidence for the earlier layout. The temperature alert stays paused;
MQTT/servo operation, the four-board run and alert firing/recovery remain pending.

The tables and earlier checkpoints below retain the development history.

| Check | Current result |
| --- | --- |
| Review all five branch tips | Completed; checkpoints in BRANCH_REVIEW.md |
| Windows host C tests, warnings as errors and GCC static analysis | Passed |
| Linux host C tests and separate GCC static analysis | Passed in CI |
| Linux AddressSanitizer and UndefinedBehaviorSanitizer tests | Passed in CI |
| Kitchen / classic ESP32 build | Passed in CI |
| Bathroom / classic ESP32 build | Passed in CI |
| Bedroom / classic ESP32 build | Passed in CI |
| Living room / ESP32-S3 N16R8 build | Passed in CI |
| Kitchen local Windows build with private configuration | Passed, including streaming revision |
| Firmware flashed to a physical board | Kitchen streaming image uploaded to COM3; flash hashes verified |
| Portal API flow tests and sample formatting tests | Passed locally |
| Setup page browser checks with simulated API | Wrong password, failed scan/retry, safe SSID text and open-network connection passed |

### December 14 portal and serial verification

Firmware revision `84fd9f60988273b71639d046e2629271c4493a64` passed all
five jobs in [the updated verification run](https://github.com/kinitgwapo/ESP32_SmartHome/actions/runs/49195033442):
host tests (including the new portal tests), kitchen, bathroom, bedroom, and
livingroom_s3. The final committed kitchen image also passed its local build.
Local bathroom and bedroom builds passed. The local S3 build stopped before
compilation because `toolchain-riscv32-esp@14.2.0+20251107` lacks its package
manifest; the independent CI S3 build passed. Installed packages were not
modified to work around that local installation issue.

Browser checks used a simulated API, not the physical ESP32. They verified
wrong setup-password errors, failed scan/retry, scan-result selection, escaped
network names, open and password-protected network saves, DHCP confirmation,
and the completed state hiding further connection controls. The simulated
address and readings are test fixtures, not live cloud evidence.

The updated kitchen image was subsequently uploaded successfully to COM3 after
closing the identified PlatformIO monitor and entering manual BOOT mode.
Esptool verified the written flash hashes. A following 25-second serial capture
contained 25 new-format READ lines (sequences 13–37), valid DHT values of
31.3 C and 83% RH, no brownout messages and no panic messages. HEALTH reported
NET:OFFLINE, zero invalid/dropped samples during that capture, and a sensor
stack high-water mark of 1948 bytes. ADC readings around 849–867 were below
the configured threshold; physical light calibration remains pending.

The capture was saved locally as `tmp/kitchen-portal-startup.log` in the parent
workspace, with credential-bearing lines withheld. COM3 was released afterward.
The user subsequently supplied startup logs showing a Wi-Fi address, UTC sync
and accepted Influx HTTP 204. A separate read through the actual Grafana data
source confirmed fresh timestamped kitchen temperature/humidity, motion and
light records on December 14. Dashboard version 51 was read back after its
refresh fix; all 11 queries passed, and desktop/narrow renders showed current
kitchen values and history. The remaining three nodes, controlled sensor
stimulus tests, the four-node integrated run and servo movement remain pending.

Earlier CI-verified source revision: `d9fb55b1edac1c93f9ce7f248867981b24b3a52a`.
[GitHub verification run](https://github.com/kinitgwapo/ESP32_SmartHome/actions/runs/49083399145)
completed successfully: all five jobs passed. Firmware uses ESP-IDF 5.5.3,
Espressif32 6.13.0 and PlatformIO Core 6.2.0. Report-only edits after this
revision initially left the verified source/configuration files unchanged.
The December 14 portal/log improvements change firmware and require fresh
builds and physical verification; earlier CI is not evidence for those changes.

Host tests include 1,536 command-byte variations, checksum and pulse decoding, malformed/fragmented/retained
MQTT commands, repeat-command relock behavior, UTC line protocol, invalid-read
omission, URI encoding and serialization limits. Actual interrupt scheduling,
RMT capture and network/servo behavior require the checks below.

## Build investigation

The exact pinned `platformio/toolchain-xtensa-esp-elf@14.2.0+20251107`
Windows archive is 385,551,090 bytes. Standard PlatformIO downloads repeatedly
stalled or restarted. A workspace-only cache, finite read-timeout retry and
bounded-range transfer through official mirrors were attempted. No complete,
checksum-verified Windows compiler archive was obtained, so local firmware
compilation was not reached. Cloud runners subsequently completed all builds.
That was the earlier build checkpoint. On December 14 the installed Windows
toolchain successfully built the kitchen image, uploaded it to the confirmed
COM3 ESP32-D0WD-V3, and verified its flash hashes. The first serial capture
reported repeated brownouts during radio initialization. A later 25-second
capture had 25 periodic samples, no brownout and no panic messages; the earlier
power fault has not been explained or proved permanently resolved.

User-provided serial output later showed kitchen samples 118–129 with valid
DHT communication (30.8 C, 82–83% RH), PIR input transitions and ADC values.
These are communication observations, not calibration or complete sensor tests.
The board still reported zero saved Wi-Fi networks, and its offline queue
discarded old records. Live kitchen Influx delivery was not yet demonstrated.

The first CI run exposed a missing PlatformIO generation rule for the Wi-Fi
portal's embedded assets. `board_build.embed_files` now lists the same three
assets as the pinned Wi-Fi component's CMake configuration. The first combined
GCC analyzer/sanitizer compile also produced an analyzer diagnostic; independent
static-analysis and sanitizer builds now both pass without suppressing warnings.
The application was compiled for both chip families, but compilation does not
verify sensor timing, physical power, servo travel or live service behavior.

## Hardware and live services

This matrix reflects the recorded evidence after the checkpoints above.
See the [dashboard development captures](evidence/development/README.md) for
the visual checks and the [lab checklist](LAB_CHECKPOINT.md) for remaining
hardware and submission evidence.

| Test | Required evidence | Result |
| --- | --- | --- |
| Board identity | Four boards, room IDs and serial boot logs | Distinct room and device tags in [the four-room capture](evidence/2026-12-15/README.md) |
| Wiring | Per-board photo, pin table, verified supply/signal voltages | Pending |
| DHT | Compare valid values and unplug sensor to show invalid read handling | Valid readings on all four boards in the run. Host tests cover partial and invalid frames. A controlled unplug test is still open |
| PIR | Trigger rising/falling changes, including sustained HIGH | Both input levels recorded in all four rooms. A timed hold test is still open |
| Light | Cover/illuminate every LDR and record raw/threshold values | [Both crossings measured on every board](evidence/2026-12-15/light.csv) |
| InfluxDB | Current UTC-tagged records from all four simultaneous nodes | 300 consecutive samples from each room in the same five minutes |
| Grafana | Current/history panels, units, room legends and tested alert | [Dashboard](evidence/2026-12-15/rooms.png) and [controlled alert firing/recovery](evidence/2026-12-15/alert.csv) recorded |
| Valid unlock | MQTT client command, servo movement and five-second return | One recorded S3 cycle passed; user observed move/return; repeatability and mechanical calibration pending |
| Invalid command | Wrong payload/topic and retained command produce no motion | Pending |
| Concurrent RTOS | Sensor sequence advances throughout servo hold | S3 serial sequences 1383..1389 at 1 s; five acquisitions during the 5,000 ms software hold |
| Buzzer simulation | Dashboard command, S3 pulse sequence and audible response | [Simulation and pulse log](BUZZER.md#recorded-check-on-15-december-2026) recorded. Operator subsequently confirmed audible output |
| Wi-Fi recovery | Disconnect/reconnect without manual board reset | Pending |
| MQTT recovery | Broker disconnect/reconnect; command works again afterward | Pending |
| Integrated run | Four concurrent nodes for at least five minutes | Passed on December 15, 11:11:12 to 11:16:12 SGT. See [measured results](ECC_VERIFICATION.md) |

For the integrated run, record start/end times, sample sequences, invalid and
dropped counters, HTTP duration, command-to-PWM scheduling time, and observations
of the physical servo. Preserve serial logs, database samples, Grafana images,
photographs and a short demonstration video. Measure maximum and typical
latency under normal operation and during a deliberate disconnection.

Check actual stack high-water marks and reset/brownout messages. Do not call
the system delay-free, hard real-time or a secure lock. Report DHT11 accuracy,
PIR hold time, light threshold calibration, finite RAM buffering, network
availability and Grafana refresh as limitations.
