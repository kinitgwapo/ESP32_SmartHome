# ESP32 Smart Home

BCA152 Project 3: four-room sensing, InfluxDB logging, Grafana monitoring and
MQTT control of a prototype living-room servo lock.

The shared application uses native ESP-IDF C and FreeRTOS. The kitchen,
bathroom and bedroom target classic ESP32 boards; the living room targets
ESP32-S3 N16R8. The group reports instructor approval for DHT11 sensors and
bare photoresistors. The [four-room test](docs/ECC_VERIFICATION.md) recorded
1,200 samples in five minutes. See the [lab checklist](docs/LAB_CHECKPOINT.md)
for remaining hardware, alert and recovery tests.
All four firmware configurations and the host logic checks passed the
[recorded verification run](https://github.com/kinitgwapo/ESP32_SmartHome/actions/runs/49083399145).

- [Setup, task design and proposed pins](docs/FIRMWARE_GUIDE.md)
- [Review of the original four room branches](docs/BRANCH_REVIEW.md)
- [Verification status and physical test procedure](docs/TEST_REPORT.md)

The original groupmate's sensor, Wi-Fi and InfluxDB work remains in the
`Bedroom`, `Bathroom`, `Kitchen` and `Livingroom` branches. The shared C
application adapts that architecture, fixes validation and timing issues, and
adds MQTT/servo control. See the branch review for exact source checkpoints.

Wi-Fi provisioning uses the native C component from
[esp_wifi_config](https://github.com/WiFiConfig/esp_wifi_config/tree/648b887d11abadfd24514e2e7a8d90f15760d807),
under its MIT license. No Arduino framework or Arduino library is used.
