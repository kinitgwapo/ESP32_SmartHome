# Steady acquisition and dashboard verification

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
