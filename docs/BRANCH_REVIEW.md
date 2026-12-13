# Firmware review and implementation plan

Reviewed against all six pages of BCA152 Project 3 on 2026-12-13.

## Source checkpoints

| Branch | Commit | Contents |
| --- | --- | --- |
| main | 0a38f55 | References-only README |
| Bedroom | 525c531 | Sensor, processing, Wi-Fi and InfluxDB tasks |
| Bathroom | 9946fa0 | Copy of the bedroom application |
| Kitchen | 7f284c0 | Copy of the bedroom application |
| Livingroom | da8b4f2 | Copy of the bedroom application; no door controller |

Application sources were compared across the room branches. Their functional
sensor/network implementation is the same; directory names, project names,
generated configuration and whitespace differ. The original branches and
their authorship remain available unchanged. New work uses one shared native
C application instead of maintaining four copies of the same fixes.

## Hardware assignment

- Kitchen, bathroom and bedroom: one classic ESP32 each.
- Living room: ESP32-S3 N16R8 and the servo.
- Each room: DHT11, PIR and a light sensing circuit.
- The student reports that DHT11 substitution is permitted. The handout names
  DHT22; document the actual hardware and its limitations in the submission.
- A bare photoresistor is an LDR and needs a voltage divider. Module digital
  outputs and analog divider readings need different GPIO configurations.
- Servo model, power supply, resistor values and physical board pin labels
  still require inspection. Proposed pins are not evidence of actual wiring.

## Findings from source inspection

1. `app_main` waits for both Wi-Fi and SNTP before starting sensor tasks.
   An unavailable network prevents local acquisition indefinitely.
2. The DHT return code is ignored. Failed reads can reuse old or zero values,
   and processing replaces out-of-range values with historical readings.
3. The DHT library polls the waveform in a critical section. Its header warns
   that interrupts can be disabled for about 26 ms per transaction.
4. PIR is a rising-edge Boolean latch. Resetting it from another task can
   lose an event, and a sustained high output becomes a false no-motion state.
5. The LDR GPIO is read without explicit input configuration. Bare LDR
   dividers require ADC acquisition rather than a digital threshold assumption.
6. An eight-hour offset is added to Unix time. Unix timestamps must remain
   UTC; Grafana performs local-time display conversion.
7. The Influx line has `device_time` as a field but no explicit point timestamp.
   The server therefore timestamps receipt rather than acquisition.
8. The example credentials omit `ROOM`, which transmission requires, and
   copying the template unchanged leaves the wrong namespace.
9. Retrying one old sample indefinitely prevents newer samples from being
   uploaded. Full queues drop data without reporting the loss.
10. Wi-Fi initialization errors are returned but ignored by the caller.
11. Every PlatformIO configuration targets classic ESP32, not ESP32-S3.
    Some tracked generated configurations also disagree about flash size.
12. MQTT command validation, servo control and automatic relocking are absent.
13. Application code uses C++, whereas the supplied handout requests C.
14. Reproducible Grafana setup, alerts, wiring and integrated test evidence are
    not present in the reviewed branches.

## Changes and commit boundaries

Commits follow complete engineering changes, not a fixed number of lines.

1. Record this review and preserve the reviewed source checkpoints.
2. Add shared room configuration and host-testable data/command validation.
3. Add RMT-assisted DHT acquisition, analog/digital light inputs and PIR
   interrupt notifications without long interrupt-disabled polling.
4. Add independent Wi-Fi/time/upload tasks, UTC timestamps, bounded queues,
   bounded retry and diagnostics.
5. Add validated MQTT commands and a separate PWM door task with timed return.
6. Complete firmware integration, build both chip targets and document tests.

The original Wi-Fi configuration component remains the provisioning and
reconnect implementation, pinned to the reviewed revision. Its ESP-IDF C
component is used; its Arduino wrapper is not part of the application.

## Responsiveness targets

- Acquire room measurements approximately once per second.
- Wake the input task on PIR edges, including the falling edge.
- Keep MQTT callbacks short: validate and enqueue; do not wait for the servo.
- Generate servo PWM in hardware and wait only inside the door task.
- Keep HTTP, TLS, retries and SNTP waiting outside acquisition and door tasks.
- Record command-to-PWM scheduling latency and HTTP duration in diagnostics.
- Keep acquisition running while offline; count invalid and discarded data.

These are design targets, not measured guarantees. DHT11 conversion timing,
PIR module hold time, Wi-Fi contention, TLS, Internet latency and Grafana
refresh limit observed response. This is a responsive monitoring prototype,
not a hard-real-time or security-rated door lock.

## Validation still required

- Host tests for malformed commands, fragmented/retained messages, checksum
  failure, sensor range rejection and correct Influx point timestamps.
- PlatformIO compilation for the three classic room environments and S3.
- Physical sensor voltage, pin, calibration and servo endpoint checks.
- All four nodes running concurrently for at least five minutes.
- InfluxDB/Grafana correspondence, alert and Wi-Fi/MQTT recovery tests.

No hardware, live database, broker or dashboard result is implied by this
source review. Never commit actual Wi-Fi, InfluxDB or MQTT credentials.
