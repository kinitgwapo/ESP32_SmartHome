# Verification status

Report date: 2026-12-13. Record measured results; do not mark a test complete
from source inspection, generated artwork or compilation alone.

## Computer-side verification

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
| Firmware flashed to a physical board | Not performed |

Verified source revision: `d9fb55b1edac1c93f9ce7f248867981b24b3a52a`.
[GitHub verification run](https://github.com/kinitgwapo/ESP32_SmartHome/actions/runs/49083399145)
completed successfully: all five jobs passed. Firmware uses ESP-IDF 5.5.3,
Espressif32 6.13.0 and PlatformIO Core 6.2.0. Report-only edits after this
revision do not change the verified source/configuration files.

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
Download/build helpers were stopped. No global ESP-IDF installation was repaired
or replaced, and no board was flashed. Local PlatformIO still needs its pinned
dependencies installed before local builds/uploads can run.

The first CI run exposed a missing PlatformIO generation rule for the Wi-Fi
portal's embedded assets. `board_build.embed_files` now lists the same three
assets as the pinned Wi-Fi component's CMake configuration. The first combined
GCC analyzer/sanitizer compile also produced an analyzer diagnostic; independent
static-analysis and sanitizer builds now both pass without suppressing warnings.
The application was compiled for both chip families, but compilation does not
verify sensor timing, physical power, servo travel or live service behavior.

## Hardware and live services

| Test | Required evidence | Result |
| --- | --- | --- |
| Board identity | Four boards, room IDs and serial boot logs | Pending |
| Wiring | Per-board photo, pin table, verified supply/signal voltages | Pending |
| DHT | Compare valid values and unplug sensor to show invalid read handling | Pending |
| PIR | Trigger rising/falling changes, including sustained HIGH | Pending |
| Light | Cover/illuminate every LDR and record raw/threshold values | Pending |
| InfluxDB | Current UTC-tagged records from all four simultaneous nodes | Pending |
| Grafana | Current/history panels, units, room legends and tested alert | Pending |
| Valid unlock | MQTT client command, servo movement and five-second return | Pending |
| Invalid command | Wrong payload/topic and retained command produce no motion | Pending |
| Concurrent RTOS | Sensor sequence advances throughout servo hold | Pending |
| Wi-Fi recovery | Disconnect/reconnect without manual board reset | Pending |
| MQTT recovery | Broker disconnect/reconnect; command works again afterward | Pending |
| Integrated run | Four concurrent nodes for at least five minutes | Pending |

For the integrated run, record start/end times, sample sequences, invalid and
dropped counters, HTTP duration, command-to-PWM scheduling time, and observations
of the physical servo. Preserve serial logs, database samples, Grafana images,
photographs and a short demonstration video. Measure maximum and typical
latency under normal operation and during a deliberate disconnection.

Check actual stack high-water marks and reset/brownout messages. Do not call
the system delay-free, hard real-time or a secure lock. Report DHT11 accuracy,
PIR hold time, light threshold calibration, finite RAM buffering, network
availability and Grafana refresh as limitations.
