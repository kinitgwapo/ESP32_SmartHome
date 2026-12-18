<p align="center">
  <img src="docs/assets/readme/hero.svg" alt="BCA152 final project. ESP32 Smart Home monitors the kitchen, bathroom, bedroom and living room." width="896">
</p>

<p align="center">
  <a href="#hardware"><img src="docs/assets/readme/esp32.svg" alt="ESP32 · 3 × ESP32 + S3" width="142"></a>
  <a href="docs/FIRMWARE_GUIDE.md"><img src="docs/assets/readme/esp-idf.svg" alt="ESP-IDF · 5.5.3" width="142"></a>
  <a href="platformio.ini"><img src="docs/assets/readme/platformio.svg" alt="PlatformIO · 6.2.0" width="142"></a>
  <a href="src/main.c"><img src="docs/assets/readme/firmware.svg" alt="Firmware · Native C" width="142"></a>
  <br>
  <a href="#build-and-run"><img src="docs/assets/readme/wifi.svg" alt="Wi-Fi · 2.4 GHz" width="142"></a>
  <a href="#freertos-scheduling"><img src="docs/assets/readme/freertos.svg" alt="FreeRTOS · RTOS tasks" width="142"></a>
  <a href="docs/FIRMWARE_GUIDE.md#influxdb-and-grafana"><img src="docs/assets/readme/influxdb.svg" alt="InfluxDB · Cloud SQL" width="142"></a>
  <a href="grafana/README.md"><img src="docs/assets/readme/grafana.svg" alt="Grafana · Live dashboard" width="142"></a>
</p>

# ESP32 Smart Home

Four ESP32 nodes monitor temperature, humidity, motion and light. The
living-room ESP32-S3 adds an MQTT-controlled servo and a shared
temperature-alert buzzer. InfluxDB stores readings and Grafana displays
the room histories.

[Wiring](docs/WIRING.md) · [Firmware](docs/FIRMWARE_GUIDE.md) · [Dashboard](grafana/README.md) · [Test report](docs/TEST_REPORT.md) · [Lab checklist](docs/LAB_CHECKPOINT.md)

## Four-room dashboard

![Grafana showing the four physical boards, 15 December 2026](docs/evidence/2026-12-15/rooms.png)

On 15 December, the boards logged **1,200 valid samples in five minutes**.
The [run report](docs/evidence/2026-12-15/README.md) includes serial logs,
SQL results, screenshots, and alert evaluations. The [live dashboard](https://gracefuldahlia3470.grafana.net/d/levzskv/smart-home-monitoring?from=now-15m&to=now)
requires access to the group's Grafana instance.

## Hardware

| Quantity | Part | Use |
| ---: | --- | --- |
| 3 | Classic ESP32 development boards | Kitchen, Bathroom and Bedroom |
| 1 | ESP32-S3 N16R8 | Living room and servo |
| 4 | DHT11 modules | One temperature and humidity sensor per board |
| 4 | PIR modules | Digital motion input |
| 4 each | Bare photoresistor and 10 kΩ resistor | Light voltage divider |
| 1 | Tower Pro SG90 | Demonstration lock on GPIO16 of the S3 |
| 1 set | 5 V active buzzer, 2N2222A, base resistor and protection as required | [Shared temperature alert on S3 GPIO5](docs/BUZZER.md) |
| As needed | Breadboards, jumpers, USB data cables, board power and a suitable 5 V servo supply | Independent nodes, with the servo and S3 sharing ground |
| As needed | DHT data pull-ups to 3V3 | Only when the module lacks one |

The assignment lists DHT22s and LDR modules. The group reports instructor
approval to use DHT11s and bare photoresistors. These readings have different
precision and the divider measures relative light. The count is not lux.
See [each board's circuit and pin table](docs/WIRING.md).

## How the four boards communicate

```mermaid
flowchart LR
  K[Kitchen] --> W[Wi-Fi]
  B[Bathroom] --> W
  R[Bedroom] --> W
  S[Living room S3] --> W
  W -->|HTTPS| I[(InfluxDB)]
  I -->|SQL| G[Grafana dashboard and temperature rule]
  W -.->|Optional Live stream| G
  M[MQTTX] -->|UNLOCK| E[EMQX broker]
  G -->|Temperature alert| E
  E -->|MQTT over TLS| S
  S -->|Reported target| E
  S -->|PWM| A[SG90]
  S -->|GPIO5| Z[Alert buzzer]
```

The boards share no sensor bus. InfluxDB stores acquisition time in UTC in
the `home_monitoring` bucket with 30-day retention. The `environment` measurement
uses tags `room` and `device_id`. Fields include `temperature` (°C), `humidity`
(% RH), `motion`, `light`, `light_raw` (0–4095), validity flags, sequence and
health counters. [Schema and timing](docs/FIRMWARE_GUIDE.md#influxdb-and-grafana).

## Build and run

1. Open this directory in PlatformIO. The shared [platformio.ini](platformio.ini)
   pins Espressif32 6.13.0. The entry point is [app_main](src/main.c).
2. With power off, wire one board using its diagram. Verify its labels and
   choose its environment below. USB port numbers can change.
3. Copy [the example configuration](include/app_secrets.example.h) to
   `include/app_secrets.h` locally. Set the private setup password, database
   URL, organization, bucket and scoped write credentials. Use a separate read
   credential for Grafana. Configure the S3's MQTT TLS endpoint, credentials
   and unique topic. Keep the private header out of Git. For a different
   write token per board, select its token before building that environment.
4. Run the commands below in the PlatformIO terminal. Replace `kitchen` and
   `COM3` with the matching environment and detected port for each board.

| Environment | Device | DHT11 | PIR | Light | Bright at |
| --- | --- | ---: | ---: | ---: | ---: |
| kitchen | kitchen-01 | 18 | 17 | 34 | 2048 |
| bathroom | bathroom-01 | 18 | 17 | 34 | 3679 |
| bedroom | bedroom-01 | 18 | **27** | 34 | 2048 |
| livingroom_s3 | livingroom-01 | 18 | 17 | **4** | 3567 |

```console
pio device list
pio run -e kitchen
pio run -e kitchen -t upload --upload-port COM3
pio device monitor --port COM3 --baud 115200
```

5. At first boot, join `Home-ROOM-XXXX` using the configured setup password.
   Open `192.168.4.1`, unlock setup and choose the 2.4 GHz network. Check
   `HOME` for the room ID, `READ` for changing samples, `CLOCK: SYNCED` for
   time and `CLOUD: DELIVERED` for upload acknowledgement.
6. Configure the [Grafana data source, dashboard and alert](grafana/README.md).
   The [styled dashboard](grafana/smart-home-dashboard.styled.json) includes
   four room cards, climate trends, motion, light and the S3 target. Grafana
   Live is optional. SQL supplies history and fallback. See the separate
   [server-side button setup](docs/GRAFANA_SERVO_CONTROL.md) for authorized users.

## FreeRTOS scheduling

Higher numbers mean higher priority. Each task has its own stack. Motion
notifications and the return deadline take priority over network work.

| Task | Priority | Stack bytes | Wake-up and work |
| --- | ---: | ---: | --- |
| motion | 6 | 3072 | Core 1, notified by either edge on the PIR pin |
| servo | 5 | 4096 | S3 core 1, waits for a command or the five-second return deadline |
| sensors | 4 | 4096 | Core 1, acquires and validates data every 1,000 ms |
| influx | 3 | 12288 | Uploads when data is ready, up to ten queued records per request |
| grafana_live | 3 | 12288 | Optional, uploads the latest sample as it becomes available |
| mqtt_setup | 3 | 4096 | S3, starts MQTT, resubscribes and publishes target changes |
| buzzer | 3 | 3072 | S3, waits for temperature alerts and simulation commands from any room |
| clock_retry | 2 | 4096 | Switches time servers after 15 s, then 60 s after the first round, exits on sync |

The Wi-Fi and time event bits let network tasks wait while local sampling runs.
The Influx queue holds 60 samples. When full, the oldest is discarded and the
drop counter increases. Live uses a separate one-item overwrite queue.
The PIR interrupt wakes a task and the sensor task samples the actual pin
level. Atomic flags share device health and servo state. The MQTT callback
validates the message and queues one command without waiting for movement.

## Demonstrate and verify

1. Run all four boards for at least five minutes. Compare the sequences and
   times using the [report query](docs/evidence/2026-12-15/README.md#recheck-and-limitations).
2. Trigger one PIR and change the light over one divider. Match the room,
   sample time and state in the serial output, database and Grafana.
3. Show the [temperature rule](grafana/README.md#alert) and its separate test.
   The temperature rule has no control over the servo.
4. Follow the [MQTT client steps](docs/MQTT_CONTROL.md) and
   [physical demo checklist](docs/LAB_CHECKPOINT.md). The firmware accepts
   `UNLOCK` and returns automatically after five seconds. Check movement
   visually because the SG90 provides no position feedback.
5. Run `python tests/verify.py` for the [offline checks](#offline-checks). The
   [CI workflow](.github/workflows/firmware.yml) also tests the portal,
   dashboard and C logic and builds all four firmware environments. All
   five jobs passed in the [15 December run](https://github.com/kinitgwapo/ESP32_SmartHome/actions/runs/49478720180).

## Offline checks

[![Firmware verification on main](https://img.shields.io/github/actions/workflow/status/kinitgwapo/ESP32_SmartHome/firmware.yml?branch=main&style=plastic&logo=githubactions&logoColor=white&label=Firmware%20verification&labelColor=24282e)](https://github.com/kinitgwapo/ESP32_SmartHome/actions/workflows/firmware.yml?query=branch%3Amain)

In the PlatformIO terminal, run both commands from the project root.

```powershell
pio check --skip-packages --fail-on-defect high --fail-on-defect medium
pio test -e native
```

The [static scan](https://docs.platformio.org/en/latest/core/userguide/cmd_check.html)
checks project firmware for the four default rooms. It excludes vendor packages
and reports low-priority style notes while failing on medium or high findings.
The [native test command](https://docs.platformio.org/en/latest/core/userguide/cmd_test.html)
runs one host suite on the laptop. The final summary counts the two C suites,
Wi-Fi portal, eleven dashboard suites and two Python checks separately.
Use `pio test -e native -v` for detailed output. No USB board is needed.
PlatformIO may fetch missing tools on first use.

### Standalone Python alternative

Open a terminal in the repository root, next to `platformio.ini`. Have Python 3,
GCC with `-fanalyzer`, Cppcheck and Node.js on PATH. The Windows run used
Python 3.14, GCC 15.2, Cppcheck 2.16 and Node.js 25.

```powershell
python tests/verify.py
```

| Command | Coverage |
| --- | --- |
| `python tests/verify.py static` | Cppcheck on application C and public headers for each room, GCC analysis of both host suites, and JavaScript, Python and JSON syntax checks |
| `python tests/verify.py test` | C logic and HTTP tests, setup portal, dashboard behavior, dashboard export and replay of recorded evidence |

The default command runs both stages. A failed check exits with a nonzero
status. The runner uses temporary build files and excludes private settings,
generated firmware and vendor components. It needs no board or cloud login.
Use `pio run` separately for the four ESP-IDF builds. The physical demo
still checks wiring, sensor response, servo movement and buzzer sound.

## Contributions and license

The group's original sensor, Wi-Fi and InfluxDB implementations remain on
`Bedroom`, `Bathroom`, `Kitchen` and `Livingroom`. The shared C application
adapts that work and adds timing, validation, MQTT and servo handling.
See the [original branch review](docs/BRANCH_REVIEW.md).

Wi-Fi provisioning uses the native C component from
[esp_wifi_config](https://github.com/WiFiConfig/esp_wifi_config/tree/648b887d11abadfd24514e2e7a8d90f15760d807)
under its MIT license. No Arduino framework or Arduino library is used.
