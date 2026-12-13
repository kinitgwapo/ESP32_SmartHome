# Verification status

Report date: 2026-12-13. Record measured results; do not mark a test complete
from source inspection, generated artwork or compilation alone.

## Computer-side verification

| Check | Current result |
| --- | --- |
| Review all five branch tips | Completed; checkpoints in BRANCH_REVIEW.md |
| Host C tests with warnings treated as errors | Passed |
| Classic ESP32 firmware build | Blocked: compiler archive download interrupted |
| ESP32-S3 firmware build | Blocked: same compiler dependency unavailable |
| Firmware flashed to a physical board | Not performed |

Host tests cover checksum and pulse decoding, malformed/fragmented/retained
MQTT commands, repeat-command relock behavior, UTC line protocol, invalid-read
omission, URI encoding and serialization limits. Actual interrupt scheduling,
RMT capture and network/servo behavior require the checks below.

The exact pinned `platformio/toolchain-xtensa-esp-elf@14.2.0+20251107`
Windows archive is 385,551,090 bytes. Standard PlatformIO downloads repeatedly
stalled or restarted. A workspace-only cache, finite read-timeout retry and
bounded-range transfer through official mirrors were attempted. No complete,
checksum-verified compiler archive was obtained, so compilation was not reached.
Download/build helpers were stopped. No global ESP-IDF installation was repaired
or replaced, and no board was flashed. Re-run `pio run` for all environments
once the pinned dependencies are available; resolve compile diagnostics before
any physical test. Source review and host tests do not establish firmware
build success.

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
