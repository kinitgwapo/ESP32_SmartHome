# Project 3 lab checkpoint

Checked against the six-page BCA152 Project No. 3 PDF on December 14, 2026.
The PDF's requirements are the assignment specification; dashboard appearance
and optional Live streaming do not replace its acceptance tests.

December 15 update: [Grafana v61 servo control](GRAFANA_SERVO_CONTROL.md) and
fresh S3 target/MQTT telemetry are deployed. The 185-second S3 check retained
every sample in InfluxDB, but its DHT11 returned no valid readings. The earlier
valid-DHT observation below is historical; current DHT wiring/readings need
verification. Bathroom/bedroom and full four-node acceptance remain pending.

| PDF requirement | Current implementation / evidence |
| --- | --- |
| Four distinct physical room nodes (pp. 1-2) | Four reproducible environments and room/device IDs; kitchen and living-room S3 flashed/observed. Bathroom/bedroom and the four-node run remain pending. |
| Native ESP-IDF C and FreeRTOS; no Arduino (pp. 1-3) | `framework = espidf`, `app_main`, separate acquisition/network tasks, and separate living-room command/servo handling. All four firmware targets passed CI. |
| About one-second sensor acquisition (p. 3) | Kitchen/S3 acquisition observed; S3 kept 1 s intervals during the servo hold. Bathroom/bedroom and induced sensor changes still need testing. |
| Timestamped, room-tagged InfluxDB records (pp. 3-4) | Fresh kitchen records verified; S3 serial confirms accepted Influx/Live delivery. Simultaneous all-room records still need verification. |
| Grafana temperature, humidity, motion, light, range selector and legends (p. 4) | Present. SQL reads InfluxDB; optional Live frames supplement it. Light is a photoresistor threshold, not lamp power or calibrated lux. |
| At least one meaningful alert (p. 4) | Temperature >35 C for one minute is configured but paused. Firing/recovery and any claimed notification delivery need demonstration. |
| MQTT living-room servo: valid command, timed return, invalid command rejection, reconnect (p. 4) | One recorded S3 cycle passed with user-observed move/return and a 5,000 ms software hold. Earlier non-return was not reproduced; repeatability, invalid commands and recovery remain pending. The PDF asks for a documented delay, not a specific five seconds. |
| Recovery and continued acquisition during actuation (pp. 4-5) | S3 serial confirms five acquisitions during the servo hold. Deliberate physical Wi-Fi/MQTT interruption and recovery remain pending. |
| Four boards running together for at least five minutes (p. 5) | Pending. Record start/end times, drops/invalid reads and recovery observations. |
| Reproducible GitHub source, per-node diagrams/photos, report and demo video (p. 5) | Source, guides and dashboard export exist. Complete actual wiring evidence, acceptance results and the physical demonstration video. |

The PDF names **DHT22 sensors and LDR modules**. The actual build uses DHT11s
and photoresistor circuits; the student reported instructor permission for
these substitutions. That permission is not written in the supplied PDF.
Document the actual parts, electrical interfaces and accuracy limitations.

Status: the implementation follows the lab architecture, but the project is
**not yet fully demonstrated or ready to mark complete**. Visual polish and
successful builds do not establish physical acceptance (p. 6).

Subsequent physical checkpoint: living-room S3 identity/flash size and COM10
upload were verified. After Wi-Fi provisioning, valid DHT11 readings and accepted
Influx/Live delivery were observed. The latest recorded command test passed with
fresh unlock/return reports, concurrent acquisition and user-observed physical
movement/return. The earlier non-return remains unexplained; repeatability is pending.
See [S3 flash checkpoint](S3_FLASH_CHECKPOINT.md).
