# Living-room S3 flash checkpoint

Date: December 14, 2026 (Singapore time).
Source: feature branch at `57e804e`; application source was not changed for this upload.

## Confirmed board and upload

- Port: COM10. Esptool identified ESP32-S3, revision v0.2.
- Detected flash: 16 MB, quad flash, 3.3 V; embedded PSRAM: 8 MB.
- Environment: `livingroom_s3`, native ESP-IDF 5.5.3 / PlatformIO Core 6.2.0.
- Build passed; application binary was 1,123,056 bytes.
- Reported internal RAM: 39,788 / 327,680 bytes; application flash: 35.7%.
- Upload passed and written flash hashes were verified. The device was reset afterward.
- Private configuration and credential-bearing binaries remain outside Git.

The missing-manifest failure came from an incomplete cached
`toolchain-riscv32-esp@14.2.0+20251107` package. That exact folder was preserved
under the parent workspace's `tmp/incomplete-riscv32-14.2.0-20251107` and the
pinned official package was reinstalled. Compilation/linking then succeeded,
but verbose image generation encountered the documented
[PlatformIO/SCons output bug](https://github.com/platformio/platform-espressif32/issues/1769).
Repeating the build without `-v` succeeded. Firmware source and platform pins
were preserved; no package manifests were fabricated.

## Observed startup, not complete hardware acceptance

A 25-second COM10 capture after reset recorded:

| Check | Observation |
| --- | --- |
| Node identity | `livingroom-01`, room `livingroom` |
| Pin configuration | DHT18, PIR17, analog light4, servo16 |
| Acquisition | 24 periodic readings; no brownout or panic observed in this capture |
| DHT11 | `NO DATA`; requires wiring/power/pull-up investigation |
| PIR | CLEAR observed; physical motion stimulus not tested |
| Light | Approximately 19–21 ADC counts; cover/illuminate and threshold calibration pending |
| Servo | Software logged resting PWM target, 1000 microseconds; physical position/travel not verified |
| Wi-Fi | Offline; setup AP `Home-livingroom-15A0` advertised |
| InfluxDB / Grafana | No S3 cloud delivery observed while offline |
| MQTT | No on-board subscription observed while offline |

The saved MQTT credentials separately passed a certificate-verified TLS login
and command-topic subscription from the computer. That check published no door
commands and does not prove the S3's MQTT operation or physical servo movement.

Sanitized build/upload/startup logs are saved in the parent workspace's `tmp`
folder. COM10 was released after capture. A short capture does not prove lasting
power stability, sensor accuracy, recovery or the required integrated run.

## Next physical steps

1. Join the setup AP with the private `APP_PORTAL_PASSWORD`, then open
   `http://192.168.4.1` and save an Internet-connected 2.4 GHz Wi-Fi network.
2. Confirm Wi-Fi address, UTC synchronization, accepted Influx/Live delivery
   and MQTT subscription in actual serial logs.
3. Resolve the DHT11 `NO DATA` result and exercise PIR/light changes.
4. With the servo unlinked from the door, verify a valid command and timed
   return before calibrating mechanical positions. Then test invalid commands,
   reconnect and continued acquisition during servo operation.
5. Flash/test the remaining bathroom and bedroom boards and complete the
   four-node, five-minute acceptance run and alert demonstration.
