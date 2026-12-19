# ESP32 Smart Home

<p align="center">
  <img src="docs/assets/readme/hero.svg" alt="BCA152 Project 3. Four ESP32 room nodes feed InfluxDB and Grafana." width="896">
</p>

<p align="center">
  <a href="#hardware--simulated-components"><img src="docs/assets/readme/esp32.svg" alt="ESP32, three classic boards and an S3" width="142"></a>
  <a href="#freertos-architecture"><img src="docs/assets/readme/esp-idf.svg" alt="ESP-IDF 5.5.3" width="142"></a>
  <a href="#building-the-project"><img src="docs/assets/readme/platformio.svg" alt="PlatformIO 6.2.0" width="142"></a>
  <a href="src/main.c"><img src="docs/assets/readme/firmware.svg" alt="Native C firmware" width="142"></a>
  <br>
  <a href="#getting-started"><img src="docs/assets/readme/wifi.svg" alt="2.4 GHz Wi-Fi" width="142"></a>
  <a href="#task-design"><img src="docs/assets/readme/freertos.svg" alt="FreeRTOS task scheduling" width="142"></a>
  <a href="#system-architecture"><img src="docs/assets/readme/influxdb.svg" alt="InfluxDB Cloud SQL" width="142"></a>
  <a href="#functional-verification"><img src="docs/assets/readme/grafana.svg" alt="Grafana live dashboard" width="142"></a>
</p>

[Architecture](#system-architecture) · [Setup](#getting-started) · [Build](#building-the-project) · [Tests](#unit-testing) · [Evidence](#functional-verification) · [Development notes](#engineering-decisions)

## Project Overview

This is our BCA152 Project 3 submission. Four physical nodes monitor the kitchen, bathroom, bedroom, and living room. Each board acquires temperature, relative humidity, motion, and light about once per second. The living-room ESP32-S3 also controls a bench servo and sounds a shared buzzer for temperature alerts from any room.

We built on our group's original room branches and consolidated the room settings into one native ESP-IDF C application. In the recorded five-minute run, each board delivered 300 sensor rows. [Open the run report and CSVs](docs/evidence/2026-12-15/README.md).

## Features

- **Monitoring.** Each sample carries a room and device ID, UTC acquisition time, validity flags, and a sequence number.
- **History.** Grafana shows per-room climate, motion, and light. InfluxDB supplies stored data, with an optional Grafana Live stream for new samples.
- **Provisioning.** Each board can start its own password-protected setup portal for 2.4 GHz Wi-Fi.
- **Actuators.** A validated MQTT command unlocks the bench servo for five seconds. The buzzer has separate real-alert and simulation messages.
- **Diagnostics.** Serial logs show sensor values, network state, queue depth, invalid readings, and dropped samples.

## Learning Objectives

1. Schedule local acquisition and output deadlines while network work waits or retries.
2. Use a GPIO interrupt, task notifications, queues, and event-group bits to communicate across FreeRTOS tasks.
3. Trace one sample from its physical sensor through InfluxDB to the dashboard. Explain why acquisition and display times can differ.
4. Exercise the pure C logic on a host and verify physical behavior separately on the boards.

<a name="how-the-four-boards-communicate"></a>

## System Architecture

```mermaid
flowchart LR
    R["Kitchen · Bathroom · Bedroom · Living room"] -->|"HTTPS over Wi-Fi"| I[("InfluxDB")]
    I -->|"SQL history"| G["Grafana"]
    R -.->|"Optional Live push"| G
    X["MQTTX or authorized dashboard controls"] --> E["EMQX broker"]
    G -->|"Temperature alarm"| E
    E -->|"MQTT over TLS"| S["Living-room ESP32-S3"]
    S -->|"Target state"| E
    S -->|"GPIO16 PWM"| D["SG90 servo"]
    S -->|"GPIO5 + driver"| B["5 V buzzer"]
```

Each room has its own input circuitry and publishes its own samples. The boards share no sensor bus. InfluxDB stores the `environment` measurement in `home_monitoring`. The dashboard labels match the firmware's `room` and `device_id` tags. [Read the schema and timing notes](docs/FIRMWARE_GUIDE.md#influxdb-and-grafana).

## FreeRTOS Architecture

[The entry point](src/main.c) creates the sample queues and readiness bits, then starts local acquisition and actuator tasks before the network tasks. A network or clock problem therefore leaves local sampling active. The motion, sensor, and servo tasks are pinned to core 1. The ESP-IDF scheduler places the remaining application tasks.

The sensor task uses `xTaskDelayUntil` for a 1,000 ms acquisition period. The servo task uses a monotonic deadline for its return. UTC is used for sample timestamps and cloud records.

## Hardware / Simulated Components

| Qty | Component | Use |
| ---: | --- | --- |
| 3 | Classic ESP32 dev boards | Kitchen, bathroom, and bedroom |
| 1 | ESP32-S3 N16R8 | Living room, servo, and buzzer |
| 4 | DHT11 modules | Temperature and humidity |
| 4 | PIR modules | Motion input |
| 4 each | Bare photoresistor and 10 kΩ resistor | Analog light divider |
| 1 | SG90 servo and suitable 5 V supply | Bench door mechanism |
| 1 set | 5 V active buzzer, 2N2222A, and rated driver parts | Shared temperature alarm |

The team reports permission to use DHT11 modules and bare photoresistors with dividers in the physical build. The temperature simulation sends a simulated 36 °C alarm command. It leaves the sensor history intact. The host HTTP tests use a fake client to exercise timeout and retry paths. [See the buzzer driver and simulation steps](docs/BUZZER.md).

## Pin Configuration

| Environment | Device ID | DHT11 | PIR | Light ADC | Bright at | Outputs |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| `kitchen` | `kitchen-01` | GPIO18 | GPIO17 | GPIO34 | 2048 | — |
| `bathroom` | `bathroom-01` | GPIO18 | GPIO17 | GPIO34 | 3679 | — |
| `bedroom` | `bedroom-01` | GPIO18 | GPIO27 | GPIO34 | 2048 | — |
| `livingroom_s3` | `livingroom-01` | GPIO18 | GPIO17 | GPIO4 | 3567 | GPIO16 servo, GPIO5 buzzer driver |

Thresholds are 12-bit ADC counts. Connect grounds as shown and check the markings on your actual board before applying power. [Open the room wiring diagrams](docs/WIRING.md).

<a name="freertos-scheduling"></a>

## Task Design

Higher priorities run first when runnable tasks compete for the same core. The values below are the stack allocations in bytes passed to the ESP-IDF FreeRTOS API.

| Task | Priority | Stack | Work |
| --- | ---: | ---: | --- |
| `motion` | 6 | 3,072 | Wakes on a PIR edge and reads the pin |
| `servo` | 5 | 4,096 | Applies valid S3 unlocks and returns at the deadline |
| `sensors` | 4 | 4,096 | Reads sensors and emits one sample per period |
| `influx` | 3 | 12,288 | Sends queued samples over HTTPS in batches |
| `grafana_live` | 3 | 12,288 | Sends the newest sample when Live is configured |
| `mqtt_setup` | 3 | 4,096 | Manages the S3 broker connection and publishes target changes |
| `buzzer` | 3 | 3,072 | Handles alarm events on the S3 |
| `clock_retry` | 2 | 4,096 | Retries time synchronization until it succeeds |

## Inter-Task Communication

| Mechanism | Sender → receiver | Behavior |
| --- | --- | --- |
| Task notification | PIR ISR → motion task | Wakes the task on either edge |
| Sample queue | Sensor task → Influx task | Up to 60 samples. The oldest is dropped if the queue fills |
| Overwrite queue | Sensor task → Grafana Live task | Holds only the newest sample |
| Event-group bits | Wi-Fi and clock callbacks → network tasks | Signal connectivity and a synchronized clock |
| Door command queue | MQTT callback → servo task | Holds a pending unlock. A full queue rejects further commands |
| Alarm notification and atomic flags | MQTT callback and output tasks → buzzer or sample task | Delivers alarms and reports targets, readiness, and counters |

See [shared runtime data](include/app_runtime.h) and the [firmware guide](docs/FIRMWARE_GUIDE.md) for the implementation.

## State Machine

```mermaid
stateDiagram-v2
    [*] --> Locked: Boot applies locked PWM
    Locked --> Unlocked: Valid UNLOCK starts five-second timer
    Unlocked --> Locked: Return deadline reached
    Unlocked --> Unlocked: Duplicate command keeps original deadline
```

The S3 validates the exact topic and payload before enqueueing the command. Retained, fragmented, malformed, and stale commands are ignored. The servo state reports the commanded PWM target. The SG90 has no shaft-position sensor. [Review command validation and transitions](src/app_logic.c).

## Repository Structure

| Path | Contents |
| --- | --- |
| [`src/`](src/) | Firmware tasks, network code, and Wi-Fi setup portal |
| [`include/`](include/) | Configuration template, interfaces, and shared runtime state |
| [`platformio.ini`](platformio.ini) | Four ESP-IDF environments and the native host test environment |
| [`grafana/`](grafana/) | Dashboard exports, alert definition, widget sources, and tests |
| [`tests/`](tests/) | Host C tests, PlatformIO runner, portal tests, and evidence replay |
| [`docs/`](docs/) | Wiring, firmware design, lab checklist, development history, and verification evidence |
| [`.github/workflows/`](.github/workflows/) | Native test job and firmware build matrix |

<a name="build-and-run"></a>

## Getting Started

1. Clone the repository and open its folder in VS Code with PlatformIO. For the review version, check out `feature/project3-realtime-firmware`.
2. Wire the selected board; see [the diagrams](docs/WIRING.md). Connect USB and run `pio device list` to find its port.
3. Copy [`include/app_secrets.example.h`](include/app_secrets.example.h) to `include/app_secrets.h` for live deployment. Set the setup password, InfluxDB target and scoped write token. Configure the S3's TLS MQTT connection and unique topics. The private header is ignored by Git.
4. After uploading, join `Home-ROOM-XXXX` with the setup password. Open `192.168.4.1` and choose your 2.4 GHz network.
5. Configure the [Grafana data source and dashboard](grafana/README.md). Import the supplied dashboard export and point it at your own data source.

## Building the Project

The project uses ESP-IDF 5.5.3 with Espressif32 6.13.0. From the PlatformIO terminal:

```powershell
pio run -e kitchen -e bathroom -e bedroom -e livingroom_s3
```

To load one board, replace `kitchen` and `COM3` with the selected environment and detected USB port.

```powershell
pio device list
pio run -e kitchen -t upload --upload-port COM3
pio device monitor --port COM3 --baud 115200
```

Look for the room ID in `HOME`, sample lines under `READ`, then `CLOCK: SYNCED` and a cloud delivery acknowledgement. [Open the firmware setup guide](docs/FIRMWARE_GUIDE.md).

<a name="offline-checks"></a>

## Unit Testing

Run these from the repository root with GCC and Node.js on your PATH. The native runner executes on the computer.

```powershell
pio test -e native
```

The 16 checks cover command validation, sensor parsing, serialization, servo deadlines, HTTP retry handling, the Wi-Fi portal, the live dashboard, the dashboard export, and the recorded evidence. PlatformIO groups them under one host suite.

![Live PowerShell terminal running pio test -e native with 16 successful checks](docs/evidence/platformio/unit-testing.png)

## Static Code Analysis

```powershell
pio check --skip-packages --fail-on-defect high --fail-on-defect medium
```

Cppcheck analyzes the four room builds. The displayed run reported zero medium or high findings and 68 low-severity style findings across the environments. The command leaves those style findings visible.

![Live PowerShell terminal showing the PlatformIO check summary for all four rooms](docs/evidence/platformio/static-analysis.png)

[![Firmware verification on main](https://img.shields.io/github/actions/workflow/status/kinitgwapo/ESP32_SmartHome/firmware.yml?branch=main&style=plastic&logo=githubactions&logoColor=white&label=Firmware%20verification&labelColor=24282e)](https://github.com/kinitgwapo/ESP32_SmartHome/actions/workflows/firmware.yml?query=branch%3Amain)

<a name="demonstrate-and-verify"></a>

## Functional Verification

### Circuit photos

| Circuit overview | Servo and buzzer wiring |
| --- | --- |
| [![Overhead view of the assembled circuits](docs/evidence/final-demo/circuit-overview.jpg)](docs/evidence/final-demo/circuit-overview.jpg) | [![Angled close-up of the actuator breadboard](docs/evidence/final-demo/actuator-breadboard-angle.jpg)](docs/evidence/final-demo/actuator-breadboard-angle.jpg) |

[See all five circuit angles](docs/evidence/final-demo/README.md).

### Demo video

The 46-second recording shows the Grafana room readings, motion history, light states, and door and alert panel.

https://github.com/user-attachments/assets/802b2127-12ea-4735-95a5-a843aaa35f39

[Download the MP4](docs/evidence/final-demo/esp32-smart-home-demo.mp4?raw=true) if the attachment asks for a GitHub sign-in.

### Recorded results

| Check | Recorded result |
| --- | --- |
| Four concurrent physical rooms | 1,200 valid rows in five minutes, 300 per room. Largest acquisition interval was 1.001 s |
| Motion and light | Both motion levels appeared. Each light channel crossed its threshold in both directions |
| Grafana | Room cards, climate, and state histories populated. 64 browser readings matched cloud records in the earlier comparison |
| Temperature rule | A controlled lower-threshold test fired and recovered in all four rooms. The main rule is configured above 35 °C for one minute |
| Servo and concurrent sampling | The operator observed motion and return at the earlier 1000/1500 µs range. Five samples occurred during the hold |
| Buzzer simulation | Grafana and the S3 acknowledged the Kitchen simulation. The firmware produced three pulses, and the operator later confirmed the buzzer sounded after checking the wiring |

![Grafana room cards and sensor histories during the four-board run](docs/evidence/2026-12-15/rooms.png)

<details>
<summary>Additional dashboard and alarm screenshots</summary>

**Motion and light history**

![Grafana history charts showing motion and light from all four rooms](docs/evidence/2026-12-15/history.png)

**Temperature simulation**

![Grafana showing the Kitchen temperature simulation acknowledged by the S3](docs/evidence/buzzer-simulation.png)

**Earlier four-room capture and light checks**

![Earlier four-room dashboard verification](docs/evidence/earlier-four-room-run/01-room-cards.png)

![First earlier light-state capture](docs/evidence/earlier-four-room-run/02-light-at-121212.png)

![Second earlier light-state capture](docs/evidence/earlier-four-room-run/03-light-at-121428.png)

</details>

The [verification report](docs/TEST_REPORT.md) links the [samples](docs/evidence/2026-12-15/samples.csv), [light transitions](docs/evidence/2026-12-15/light.csv), [serial log](docs/evidence/2026-12-15/serial.log), and [physical checklist](docs/LAB_CHECKPOINT.md). The [development screenshot gallery](docs/evidence/development/README.md) records the dashboard fixes across versions. The [live dashboard](https://gracefuldahlia3470.grafana.net/d/levzskv/smart-home-monitoring?from=now-15m&to=now) requires group access.

## Engineering Decisions

| What we encountered | What changed | How we checked it |
| --- | --- | --- |
| Local startup waited for Wi-Fi and time sync. | Started the acquisition tasks first and moved connectivity and clock waiting into network tasks. | Compared `READ`, `WIFI`, and `CLOCK` messages during startup and confirmed cloud delivery after sync. |
| Partial or invalid DHT11 frames could obscure which field had failed. | Checked pulse timing and checksum, tracked temperature and humidity validity separately, and reported empty captures as no response. | Tested valid, short, empty, invalid, and partially valid frames in the host suite. |
| An HTTP timeout could leave a previous response pending. | Isolated failed requests before reusing the client, and tracked the batch that each response acknowledges. | Reproduced the timeout with a fake HTTP client and checked the original retry body and queue acknowledgement. [Timeout investigation](docs/ECC_VERIFICATION.md#timeout-handling). |
| Grafana sometimes stopped advancing a timeline or showed a stale room. | Separated the live stream from the SQL query, used stored data as a fallback, and repaired history follow mode after dragging or leaving a panel. | Ran the live client, refresh, and history regression tests and compared browser readings with InfluxDB. [Dashboard investigation](docs/ECC_VERIFICATION.md). |
| The same light threshold behaved differently across boards. | Recalibrated thresholds per room after the sensor wiring checks. | Covered and illuminated each photoresistor and recorded crossings in both directions. [Light data](docs/evidence/2026-12-15/light.csv). |
| The buzzer command reached the S3 while the physical buzzer stayed silent. | Verified that the buzzer sounded under its rated DC supply, then checked the transistor circuit and shared ground. | Compared the dashboard acknowledgement and GPIO pulse log with the operator's subsequent audio check. [Buzzer notes](docs/BUZZER.md). |

## Limitations

- DHT11 accuracy and response depend on the module and environment. Light readings are ADC counts, and PIR readings report motion state.
- A long network interruption can fill the 60-sample Influx queue. Grafana updates also depend on the connection and refresh interval.
- A PWM target shows what the S3 requested. Actual shaft travel needs a physical check. The extended 2500 µs bench setting remains experimental.
- The alert is a classroom demonstration. An actual sustained high-temperature event through to audible output still needs a recorded test.
- Deliberate network recovery and invalid-command checks on hardware are still listed in the [lab checklist](docs/LAB_CHECKPOINT.md).

## Future Improvements

- Measure the servo travel and add position feedback to verify each movement.
- Record controlled Wi-Fi and MQTT interruption tests while all four boards remain powered.
- Calibrate the light channels against a common reference and compare DHT11 readings with a reference instrument.
- Evaluate persistent storage for periods longer than the RAM queue can cover.

<a name="contributions-and-license"></a>

## References and Acknowledgments

- BCA152 Project 3 handout and the work contributed by the Kitchen, Bathroom, Bedroom, and Livingroom branch authors. [Original branch review](docs/BRANCH_REVIEW.md).
- [ESP-IDF 5.5.3 documentation](https://docs.espressif.com/projects/esp-idf/en/v5.5.3/esp32/) and [FreeRTOS documentation](https://www.freertos.org/Documentation/RTOS_book.html).
- [PlatformIO Unit Testing](https://docs.platformio.org/en/latest/advanced/unit-testing/index.html) and [Static Code Analysis](https://docs.platformio.org/en/latest/advanced/static-code-analysis/index.html).
- [InfluxDB Cloud Serverless](https://docs.influxdata.com/influxdb3/cloud-serverless/) and [Grafana documentation](https://grafana.com/docs/grafana/latest/).
- [esp_wifi_config](https://github.com/WiFiConfig/esp_wifi_config/tree/648b887d11abadfd24514e2e7a8d90f15760d807) provides the native Wi-Fi component under its MIT license. [Lucide license](grafana/design/LUCIDE-LICENSE.txt).
