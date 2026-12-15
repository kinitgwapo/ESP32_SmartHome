# Project 3 lab checkpoint

Checked against the six-page BCA152 Project No. 3 PDF on December 14, 2026.
The PDF's requirements are the assignment specification; dashboard appearance
and optional Live streaming do not replace its acceptance tests.

The [December 15 verification](ECC_VERIFICATION.md) covers four simultaneous
nodes, Grafana v65 and the [servo control](GRAFANA_SERVO_CONTROL.md).
Bathroom light crossed the threshold during the repeat run. Check DHT11
reliability in the bathroom and living room before the final demo.

| PDF requirement | Current implementation / evidence |
| --- | --- |
| Four distinct physical room nodes (pp. 1-2) | Kitchen COM3, bathroom COM11, bedroom COM16 and separately powered living-room S3 all reported distinct room streams. Serial capture covered COM3 and COM16 during the run and COM10 later. |
| Native ESP-IDF C and FreeRTOS; no Arduino (pp. 1-3) | `framework = espidf`, `app_main`, separate acquisition/network tasks, and separate living-room command/servo handling. All four firmware targets passed CI. |
| About one-second sensor acquisition (p. 3) | All four rooms recorded 300 consecutive samples each. The longest interval was 1.004 s. Two kitchen DHT readings were incomplete. |
| Timestamped, room-tagged InfluxDB records (pp. 3-4) | InfluxDB held all 1,200 records. All 390 captured serial samples matched their stored readings. |
| Grafana temperature, humidity, motion, light, range selector and legends (p. 4) | Present. SQL reads InfluxDB; optional Live frames supplement it. Light is a photoresistor threshold, not lamp power or calibrated lux. |
| At least one meaningful alert (p. 4) | Temperature >35 C for one minute is configured but paused. Firing/recovery and any claimed notification delivery need demonstration. |
| MQTT living-room servo: valid command, timed return, invalid command rejection, reconnect (p. 4) | One recorded S3 cycle passed with user-observed move/return and a 5,000 ms software hold. Earlier non-return was not reproduced; repeatability, invalid commands and recovery remain pending. The PDF asks for a documented delay, not a specific five seconds. |
| Recovery and continued acquisition during actuation (pp. 4-5) | S3 serial confirms five acquisitions during the servo hold. Deliberate physical Wi-Fi/MQTT interruption and recovery remain pending. |
| Four boards running together for at least five minutes (p. 5) | Verified December 15 from 11:11:12 to 11:16:12 SGT. No new drops during that interval. See the verification table for readings and limitations. |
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
