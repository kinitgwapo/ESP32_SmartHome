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

## Subsequent network and command checkpoint

After the user provisioned Wi-Fi, an 18-second passive COM10 capture observed
19 readings, NET:READY, accepted Influx HTTP 204 and Grafana Live HTTP 200.
DHT11 communication recovered: approximately 21.4 C and 69% RH were reported.
No brownout was observed during that capture. Light raw remained saturated at
4095, so controlled cover/illuminate testing and threshold calibration remain
necessary; this reading alone does not prove correct light wiring or lux.

One authorized non-retained QoS 1 `UNLOCK` was then sent through EMQX. The
broker acknowledged publication. A state-topic subscription first received a
retained LOCKED value, followed by new, non-retained UNLOCKED and LOCKED values
about 1.437 and 5.937 seconds after publication. These are message arrival times,
not measured motor travel or exact firmware hold duration. The initial retained
state is not evidence of a fresh physical position.

The concurrent serial capture could not open the port (`SerialException`), so
continued acquisition during this specific actuation was not verified. The user
missed observing the arm; physical movement and return remain unverified.
No second command was sent automatically. Use the MQTT client to trigger a
deliberately observed test before claiming physical servo acceptance.

## Observed automatic-return diagnostic

The user subsequently confirmed physical unlock movement but reported that it
did not return. With the serial monitor closed and the arm unloaded/in view,
one recorded non-retained command was sent after the user confirmed readiness.
This time the user explicitly observed movement and return. No firmware or
servo calibration setting was changed between the reported failure and this pass.

- Serial PWM target: UNLOCKED, 1500 microseconds, at uptime 1,383,783 ms.
- Serial PWM target: LOCKED, 1000 microseconds, at uptime 1,388,783 ms.
- Software target interval: exactly 5,000 ms; physical travel timing was not measured.
- Sensor sequences 1383..1389 were consecutive, spaced 1000 ms apart in the log.
  Five acquisitions (1384..1388) occurred between the two PWM target logs.
- Command-to-PWM software scheduling log: 170 microseconds for this command.
- New UNLOCKED/LOCKED MQTT messages arrived about 1.437/5.844 seconds after
  publication. Those arrival times include network delay.
- Serial opened successfully; no brownout was observed during this test.

Result: one physically observed unlock/automatic-return cycle and continued
acquisition during its hold passed. The earlier non-return was not reproduced;
its cause is unknown. Repeatability, mechanical calibration, invalid commands,
recovery and the full four-node acceptance run still require evidence.

Subsequent calibration preparation: the local private S3 configuration was
widened to 1000/2000 microseconds, built and flash/hash-verified on COM10.
Source defaults remain unchanged. Physical travel at this wider range is not
yet tested; the earlier observed pass applies to 1000/1500 microseconds.
See [servo calibration](SERVO_CALIBRATION.md) for the measurement guide and limits.

At the user's subsequent request, the local unlock target was changed from
2000 to 2500 microseconds. The S3 build passed and upload/hash verification on
COM10 succeeded. Resting target remains 1000 microseconds. This experimental
range has not had a physical movement test; 2500 microseconds is not a measured
maximum or guaranteed safe endpoint for this unit. No movement command was
issued by the agent after either calibration upload.
A passive ten-second capture after the 2500-microsecond upload observed ten
readings, NET:READY, accepted Influx/Live delivery, and no brownout or panic.

## Servo telemetry upload: December 15, 2026

The S3 was rebuilt and uploaded on COM10 after the user closed its Serial Monitor.
Upload completed successfully in 47.156 seconds and verified the flash hash.
GPIO4 and the private 1000/2500-microsecond targets were preserved. The update
adds `servo_ready`, `servo_unlocked` and `mqtt_ready` to living-room samples;
classic room nodes omit those fields. Servo state is a commanded PWM target,
not encoder feedback. MQTT readiness means the command subscription was acknowledged.

Initial passive serial capture found one-second sampling, DHT:NO DATA and
Wi-Fi reason 201 (saved AP not found). After the user enabled the network,
another capture showed NET:READY, Influx HTTP 204, Live HTTP 200, ten readings
in ten seconds, and no brownout or panic observed. DHT still returned no data.
No actuator command was sent during these captures.

The subsequent 185-second cloud observation verified all 185 consecutive stored
records and fresh servo/MQTT fields. Six sequences were skipped by the latest
Live stream, with no missing record in the corresponding Influx history. See
[the Grafana control checkpoint](GRAFANA_SERVO_CONTROL.md) for evidence limits
and the remaining physical movement/return check.
