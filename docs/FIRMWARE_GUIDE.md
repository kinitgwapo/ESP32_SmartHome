# Firmware setup and behavior

## Hardware configuration

| Room | PlatformIO environment | Board | Device ID |
| --- | --- | --- | --- |
| Kitchen | kitchen | Classic ESP32 | kitchen-01 |
| Bathroom | bathroom | Classic ESP32 | bathroom-01 |
| Bedroom | bedroom | Classic ESP32 | bedroom-01 |
| Living room | livingroom_s3 | ESP32-S3 N16R8 | livingroom-01 |

These are the assigned boards. The S3 build uses 16 MB flash. It does not enable or require PSRAM;
the N16R8 module's reserved flash/PSRAM pins are not used by the application.
The application partition is 3 MB on both targets.

Signal pins for the [four wiring diagrams](WIRING.md)

| Signal | Three classic boards | Living-room S3 |
| --- | --- | --- |
| DHT11 data | GPIO18 | GPIO18 |
| PIR output | Kitchen and bathroom GPIO17, bedroom GPIO27 (D27) | GPIO17 |
| Bare LDR divider / analog module output | GPIO34 / ADC1 channel 6 | GPIO4 / ADC1 channel 3 |
| Servo control | None | GPIO16 |

Do not wire from the mockup illustration. Verify board/module pin labels and
signal levels first. Classic boards with PSRAM can reserve GPIO16/17; confirm
the exact module before adopting this table. Each physical board needs its
own pin table/photo in the final report.

For a bare LDR, the installed divider is `3.3 V -> LDR -> ADC node -> 10 kOhm
resistor -> GND`. Its ADC reading rises with light. `light_raw` is a raw 12-bit
ADC count from 0 to 4095. The firmware sets `light` when
`light_raw >= APP_LIGHT_THRESHOLD`. Grafana displays that decision and the
original count. The system does not measure lux.

### Matching the light indicators

Each environment in `platformio.ini` can override the default cutoff of
2048. The startup log prints the active pin and cutoff. The following
values apply to the dividers tested on December 15, 2026.

| Board | Room light median | Flashlight median | Bright at or above |
| --- | ---: | ---: | ---: |
| Kitchen | 1103 | 2775 | 2048 |
| Bedroom | 985 | 2896 | 2048 |
| Bathroom | 3149 | No steady bright median | 3679 (switching verified) |
| Living room S3 | 2894 | 4095 | 3567 |

The two reference boards averaged 1044 in room light and 2835.5 under
the phone flashlight. Their switching point was about 56% of the way
between those values. Use that fraction with each other board's own
readings to estimate its cutoff.

```text
fraction = (2048 - 1044) / (2835.5 - 1044)
cutoff = round(room_median + fraction * (flash_median - room_median))
```

Kitchen, Bedroom and Living room each use 60 room readings and six or
seven flashlight readings. The S3 reached the ADC maximum.

After the Bathroom wiring correction, 240 readings in the same room
ranged from 2830 to 3479. The old cutoff of 541 classified all of them
as bright. Using 3149 as the baseline and the ADC ceiling of 4095 as a
temporary upper bound gives 3679. Replace 4095 in this calculation with
a measured flashlight median when available. The raw ADC counts still
come directly from each board. Only the bright/below decision changes.

The [later light test](evidence/2026-12-15/README.md#separate-light-test-before-the-run)
showed Bathroom switching at 3131 → 4019 → 4095 → 3600. This confirms both
directions of the threshold decision. The short peak clipped at 4095, so it
does not provide a steady bright reference for a new calculation.

To repeat the test, record steady room light for one minute. Then hold
the same flashlight 15 cm from each sensor for 15 seconds, one at a time.
Check that each row in Room light goes from below to above and back below
after the beam moves away. For a more precise comparison, use a weaker
beam that avoids clipping and repeat with the same angle and distance.
Recalibrate after replacing a sensor or resistor.

For an LDR module's digital output, override `APP_LIGHT_ANALOG` to 0 and set
an appropriate input pin in the private configuration. Default digital active
level is LOW. Never feed an unverified 5 V module output into an ESP32 input.

DHT11 data needs an external pull-up to 3.3 V, typically 4.7..10 kOhm, unless
the sensor board already provides one. The internal pull-up is only a fallback.
Use a power supply compatible with the exact sensor module. The firmware
accepts checksum-valid DHT11 values within 0..50 C and 20..90% RH. Values
outside this conservative operating range are flagged invalid. If a
checksum-verified, well-formed frame has only one usable value, the node
sends that value with `dht_partial=true` and `dht_valid=false`. A bad
checksum or missing response leaves both climate fields absent. The serial
log identifies the failing channel. The invalid count includes partial frames. Sensor substitution and accuracy limitations belong in the
final submission.

Use a separate adequately rated servo supply if needed, with a common ground
to the ESP32. Do not power the servo from the ESP32 3.3 V pin. Confirm the
servo model's voltage, current and 3.3 V control compatibility before wiring.
The source defaults are 1000 µs locked and 1500 µs unlocked at 50 Hz.
The bench build overrides the unlocked target to 2500 µs. Read the
[calibration notes](SERVO_CALIBRATION.md) before using a wider range.
These pulse widths specify targets. There is no position sensor.

## Configure and build

Use VS Code with PlatformIO. The project pins Espressif32 6.13.0 and
ESP-IDF 5.5.3. Wi-Fi configuration is pinned to a reviewed Git commit.

1. Open the repository root, which contains the shared `platformio.ini`.
2. Copy `include/app_secrets.example.h` to `include/app_secrets.h` locally.
3. Fill in the InfluxDB HTTPS base URL, organization, bucket and a narrowly
   scoped write token. Do not put a trailing slash on the URL.
4. Set a TLS MQTT URI (`mqtts://...:8883`) and broker credentials when required.
5. Replace the topic namespace with a unique group identifier. Use this same
   namespace in your mobile/desktop MQTT client. Change the provisioning
   password (8..63 characters). The included password is a public placeholder.
6. For streaming, configure the private `APP_GRAFANA_URL`,
   `APP_GRAFANA_TOKEN` and `APP_GRAFANA_STREAM_PREFIX`. The service-account token
   needs permission to push Live data (`live:push`); the dashboard's channel
   prefix must match. Renew temporary tokens before expiry. Keep tokens in the
   ignored private header, never in dashboard JSON or Git.
7. Build the environments independently:

```console
pio run -e kitchen
pio run -e bathroom
pio run -e bedroom
pio run -e livingroom_s3
```

Without private credentials, local sensing still builds and runs; InfluxDB,
Grafana Live and MQTT are explicitly disabled. A blank URI is never treated as a live
service. PSRAM is deliberately unused. Verify the actual S3 board's USB port
and serial interface before choosing a port; the build does not assume native
USB CDC for every N16R8 board.

After wiring and power checks, flash only the matching board:

```console
pio run -e kitchen -t upload --upload-port YOUR_PORT
pio device monitor --port YOUR_PORT --baud 115200
```

Substitute the corresponding environment for each other board. Do not flash
all four environments to one connected board. On first provisioning, connect
to `Home-ROOM-XXXX`, using your configured password, and open `192.168.4.1`.
Unlock the page with the same private provisioning password. It sends explicit
HTTP Basic authentication as `admin`; credentials stay in page memory and are
not saved in browser storage. Scan results and errors appear on the page.
Choose a scanned network or type a hidden network's exact name. Select the
no-password option only for an open network, then use **Save & connect**.
Saving alone is not considered a successful connection: the page waits for
the requested network and a DHCP address. The portal stops 30 seconds after
the board obtains an IP address, allowing the page to show confirmation.
If the page becomes unreachable before confirmation, it reports that connection
cannot be verified; check the serial monitor before assuming success or failure.

A manual scan while offline first pauses automatic reconnection so the radio
can scan. Press Save & connect to resume connection attempts. Buttons are
disabled during scan/connect operations to avoid overlapping requests. Each
saved network gets one attempt per reconnect cycle, with bounded backoff
between cycles. The normal automatic reconnection policy remains enabled.
This follows the [ESP-IDF scan/connection constraint](https://docs.espressif.com/projects/esp-idf/en/v5.5.2/esp32/api-reference/network/esp_wifi.html):
a scan can fail while the station is connecting.
Saved Wi-Fi networks are kept in NVS and automatically retried. An NVS error
is reported without silently erasing provisioned settings.

The setup page is application-owned (`src/portal/`), served through the pinned
component's asset-provider API. It requires no CDN or package downloads on the
phone. `tests/test_portal.cjs` exercises API error handling, UTF-8 length checks,
open-network saving and connection verification. The browser uses timeouts
and inserts scanned network names as text, not HTML.

### Read the serial monitor

The monitor opens at 115200 baud with RTS/DTR deasserted. Close any other serial
monitor before uploading. Bootloader messages remain visible; after boot, routine
Wi-Fi driver information is quieted while warnings and errors remain enabled.

```text
I (...) READ: #00123 | TEMP:30.8 C | RH:83.0% | PIR:CLEAR | LIGHT:BRIGHT 2300
I (...) HEALTH: NET:READY | queue:1/60 | dropped:0 invalid:0 | read:49ms stack:2004B
I (...) CLOUD: DELIVERED | HTTP:204 records:1 | send:180ms | batches:11
```

This example illustrates the format; its delivery/timing values are not measured
results. READ appears every second. HEALTH and successful cloud summaries appear
about every ten samples/batches. Cloud failures are logged immediately, and a
recovery delivery is shown immediately. `NET:READY` means Wi-Fi and UTC are ready;
only a CLOUD delivery confirms an accepted upload. `DHT:NO DATA` means the current
read was invalid; repeated DHT warnings are summarized every ten failures.
`LIGHT:DARK/BRIGHT` is the configured photoresistor threshold, not lamp power or
calibrated lux. Dropped/invalid counters are cumulative since the last boot.

## Task allocation

| Task | Priority | Stack bytes | Timing / communication |
| --- | --- | --- | --- |
| sensors | 4 | 4096 | Core 1; 1000 ms period; sends samples to queue |
| motion | 6 | 3072 | Core 1; wakes on rising/falling PIR interrupt notification |
| influx | 3 | 12288 | Waits for Wi-Fi and UTC event bits; batches up to 10 records |
| grafana_live | 3 | 12288 | Optional; waits for Wi-Fi, UTC and the newest sample |
| clock_retry | 2 | 4096 | Startup only, rotates time servers until first UTC synchronization |
| servo | 5 | 4096 | Living room, core 1; waits on command queue or return deadline |
| mqtt_setup | 3 | 4096 | Living room; starts client and resubscribes on connection notification |

ESP-IDF and the Wi-Fi/MQTT components also have their own service tasks.
Stack allocations are starting values; serial stack high-water diagnostics
and physical stress tests are required before calling them tuned.

The GPIO interrupt only notifies the motion task. The task logs the current
PIR level and number of coalesced edges. Each periodic sample reads the actual
PIR level, so a sensor that stays HIGH remains motion-detected. A PIR's module
hold time still limits physical event resolution.

RMT hardware captures DHT11 pulses, including the host start pulse. The sensor
task yields for the 20 ms start pulse and then waits for an RMT completion
notification. It does not disable interrupts for the full DHT transaction.
The 30 ms RMT stop threshold permits capture of the start pulse and adds
bounded acquisition latency without blocking the door or network tasks.

The 60-entry sample queue preserves about one minute of measurements. A full
queue discards its oldest record and increments a counter. Once SNTP synchronizes, the uploader estimates UTC for recent boot
samples by subtracting elapsed monotonic time from the synchronized clock.
Samples older than 60 seconds are discarded. A short Wi-Fi outage preserves
an in-flight batch until its oldest record reaches the retry cutoff. HTTP has
a 3-second socket timeout and at most three attempts per batch, with backoff.
DNS/TLS and Internet behavior still prevent a hard timing guarantee. Failed
batches are counted as dropped, rather than retried forever ahead of new data.
RAM buffering does not survive power loss.

Influx uploads wake when acquisition enqueues a sample; there is no additional
one-second sleep after a successful request. Grafana Live has a separate
one-entry queue: acquisition overwrites it with the newest sample. A slow Live
request therefore cannot block sensing or fill the Influx history queue.
Live skips samples over three seconds old and uses bounded failure backoff.
Use a separate Grafana service account with the Live writer role for
`APP_GRAFANA_TOKEN`. Keep it in the ignored local header. On HTTP 401 or
403, check expiry and permissions. The device waits one minute before
trying Live again. InfluxDB uploads continue. Renew the device token and
reflash before expiration to maintain Live updates.
Its HTTPS client has a 2.5-second socket timeout and validates certificates.
DNS/TLS scheduling can still exceed a socket timeout or delay delivery.

`LIVE: PUSHED` confirms Grafana accepted the sample. Its `age` uses the board's
monotonic clock from acquisition to HTTP acknowledgement; it does not measure
browser rendering. The kitchen check observed ages of 410..477 ms, with
minimum free heap about 73,600 bytes while both TLS clients ran. These are
observations from a short run, not guarantees for every board or network.
`MEM` periodically reports heap; `skipped` reports sequence gaps between
successful Live sends. Influx preserves eligible history independently.

Wi-Fi power saving is disabled to reduce radio wake latency on these powered
prototypes; this increases power consumption. Sampling begins before Wi-Fi
provisioning and time synchronization. SNTP runs asynchronously. Disconnects
clear the Wi-Fi event bit, while a synchronized clock continues tracking UTC.

If the monitor stays at `NET:SYNCING CLOCK`, the board has an IP but lacks a
usable timestamp. At startup it tries `time.cloudflare.com`, then switches to
`pool.ntp.org` and `time.google.com` at 15-second intervals if needed. After
the first round, it waits 60 seconds between changes. First sync ends the
retry task. Normal SNTP refresh continues. A network that blocks all time
requests can still fill the 60-sample queue. Check the drop counter and
wait for both `CLOCK: SYNCED` and a successful upload before judging the
dashboard.

After a transport error the uploader closes the incomplete HTTP exchange.
Live takes the newest available sample on its next attempt. The InfluxDB
worker retries the same records with unchanged timestamps within its existing
retry and age limits.

## InfluxDB and Grafana

Use an InfluxDB deployment compatible with its v2 write API. The group's
Cloud Serverless bucket is `home_monitoring` with 30-day retention as shown
in the setup screenshot. Confirm the retention setting on a new deployment. Store only
its scoped write token on the devices. Grafana should use separate read access.
Grafana is the required monitoring dashboard; MQTT does not replace InfluxDB.

Measurement: `environment`. Tags: `room`, `device_id`.

| Fields | Meaning |
| --- | --- |
| temperature, humidity | °C and % RH. Omit each invalid channel. A failed checksum omits both. |
| motion | Integer 0/1; actual PIR level |
| light | Integer 0/1; calibrated light threshold state |
| light_raw | ADC counts in analog mode; GPIO level in digital mode |
| dht_valid, light_valid | Boolean validity indicators |
| dht_partial | Present and true if only one DHT channel is usable |
| servo_ready, servo_unlocked, mqtt_ready | S3 only, PWM initialized, target state and MQTT subscription acknowledgement |
| rssi | Wi-Fi signal at upload, in dBm |
| sequence | Per-boot sample counter |
| dropped, invalid | Cumulative per-boot diagnostic counters |

Every uploaded point has an explicit UTC acquisition timestamp in microseconds.
It is the final value of the line protocol record; `precision=us` matches it.
Do not add a local timezone offset to Unix time. Choose the display timezone
in Grafana. Offline diagnostics and a static dataset do not prove cloud logging.

The optional Live endpoint uses the same fields and tags with **nanosecond**
timestamps, as required by Grafana Live line protocol. Firmware converts the
acquisition timestamp without changing the Influx microsecond format. The
published dashboard merges Live frames with SQL history; its five-second
refresh remains for backfill and fallback. Sensor widgets also update when
Live frames arrive, without waiting for that polling interval.

Create a single Grafana dashboard with a date/time selector and room legends.
Add temperature and humidity time-series panels (C and %), plus room-specific
motion and light state panels (0/1). Include `light_raw` if using analog inputs.
Refresh stored history at a service-supported period, initially 5 seconds.
This project's Cloud Serverless dashboard uses SQL; for a separate InfluxDB 2
Flux data source, a temperature query can start with:

```flux
from(bucket: "YOUR_BUCKET")
  |> range(start: v.timeRangeStart, stop: v.timeRangeStop)
  |> filter(fn: (r) => r._measurement == "environment" and r._field == "temperature")
  |> aggregateWindow(every: v.windowPeriod, fn: mean, createEmpty: false)
```

Use the room tag in each legend. Repeat with humidity; use `last` for motion
and light states. Missing invalid readings must remain gaps, not synthetic
last-known valid values. Configure an alert, for example temperature >35 C
for one minute, and record its actual firing/recovery. Adjust the threshold
temporarily to test safely; do not heat hardware beyond rated limits. Export
the dashboard and alert configuration without credentials after live setup.

## MQTT door sequence

- Subscribe/publish topic: `YOUR_NAMESPACE/livingroom/door/set`.
- Valid payload: exactly `UNLOCK`, uppercase, six bytes, no spaces/newline.
- Publish the command with retain OFF. QoS 1 is supported.
- Command target: unlocked PWM position, followed by automatic locked PWM
  position after five seconds. Continued commands do not extend that deadline.
- State topic: `YOUR_NAMESPACE/livingroom/door/state`; retained `LOCKED` or
  `UNLOCKED` reports the commanded PWM target, not physical position feedback.
- An unexpected topic, malformed/unsupported payload, retained command,
  fragmented message or full command queue is rejected with diagnostics.
- Reconnect is automatic, with a new subscription on each connection.

The callback validates the message and enqueues its request time without
waiting for servo movement. The servo task performs PWM changes and manages
the monotonic deadline independently of Wi-Fi, UTC adjustments and cloud I/O.
Commands that have waited over two seconds in the queue are discarded.
Servo position changes notify the MQTT setup task; even MQTT outbox operations
run there, so waiting for an MQTT mutex does not delay the servo's return.
Command-to-PWM time is a software scheduling measurement, not motor travel time.
Retained state can be stale while a device is offline; inspect connection logs.
Use a broker ACL permitting only your group's authorized publisher to write
the command topic. A unique topic on a public broker is not authentication.
This is an isolated demonstration, not a real entrance lock.

## Computer-side tests

With GCC installed, from the repository root:

```console
gcc -std=c11 -Wall -Wextra -Werror -I include src/app_logic.c tests/test_logic.c -o tests/logic_tests
```

Run that executable (`tests/logic_tests.exe` on Windows). Tests cover checksum
and range rejection, pulse decoding, exact command boundaries, retained and
fragmented message rejection, relock deadlines, URI escaping, timestamp units,
invalid field omission and output buffer limits. They do not test GPIO timing,
radio behavior, actual TLS, the servo mechanism or a live dashboard.

The `Firmware verification` GitHub workflow performs these checks on the
feature branch and on pull requests targeting `main`: strict GCC static
analysis, separate AddressSanitizer/UndefinedBehaviorSanitizer tests, and native
ESP-IDF builds for all four environments. A successful run verifies compilation
and host logic; record physical results separately in the test report.

Reference APIs: [RMT](https://docs.espressif.com/projects/esp-idf/en/v5.5.3/esp32/api-reference/peripherals/rmt.html),
[MQTT](https://docs.espressif.com/projects/esp-idf/en/v5.5.3/esp32/api-reference/protocols/mqtt.html),
[GPIO](https://docs.espressif.com/projects/esp-idf/en/v5.5.3/esp32/api-reference/peripherals/gpio.html).
