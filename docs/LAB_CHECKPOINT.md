# Project 3 lab checklist

**15 December 2026** · Checked against the six-page BCA152 Project 3 handout.
The [five-minute report](evidence/2026-12-15/README.md) contains the samples,
serial excerpts, Grafana screenshots and threshold tests. The instructor
assesses the working hardware as well as what is in GitHub.

| Requirement | Evidence | Status |
| --- | --- | --- |
| Four physical nodes and distinct IDs, pp. 1–2 | Kitchen, Bathroom, Bedroom and S3 Living room each supplied 300 rows with its own device ID. | Verified |
| Wiring, p. 3 | [Circuits and pin tables](WIRING.md) match the four environments. Add pictures of the actual nodes and verify the module labels against them. | Photos needed |
| Native ESP-IDF and FreeRTOS, pp. 2–3 | [Task priorities, timing, stacks and queues](../README.md#task-design), [firmware guide](FIRMWARE_GUIDE.md). | Implemented |
| Current, tagged readings, pp. 3–4 | 1,200 samples from 14:06 to 14:11 SGT. Largest interval 1.001 s. No new invalid or dropped readings. | Verified |
| Sensor response, p. 4 | [Light changes](evidence/2026-12-15/light.csv) crossed each board's threshold in both directions. Both PIR states and valid climate fields occurred in every room. | Verified in records |
| Grafana, p. 4 | [History and states](evidence/2026-12-15/history.png), [climate](evidence/2026-12-15/rooms.png) and [browser checks](evidence/2026-12-15/grafana.csv). | 64 light values matched |
| Temperature alert, p. 4 | Main rule enabled above 35 °C for one minute. [Temporary copy](../grafana/README.md#alert) fired for all four rooms at a lower test threshold and recovered after it was restored. | Verified in Grafana |
| Servo and concurrent sampling, p. 4 | [Recorded cycle](evidence/servo-cycle.log) and [observer report](S3_FLASH_CHECKPOINT.md). Five samples during the 5,000 ms hold at 1000/1500 µs. | Earlier travel verified |
| Malformed commands, p. 4 | [Host tests](../tests/test_logic.c) exercise the validator. Record the rejected command and stationary servo on the actual S3. | Hardware check pending |
| Disconnect, reconnect and operate again, pp. 4–5 | The S3 resumed on power restoration. A deliberate network interruption without restarting the board still needs evidence. | Hardware check pending |
| Reproduction, photos and demo, p. 5 | [Setup](../README.md#getting-started), [unit tests](../README.md#unit-testing), [static analysis](../README.md#static-code-analysis) and [dashboard export](../grafana/smart-home-dashboard.styled.json). | Terminal evidence included. Add hardware photos and a demo video or link |

The handout specifies DHT22 sensors and LDR modules. The team reports permission
to use DHT11s and bare photoresistors with dividers. State this substitution
in the demonstration. Avoid presenting ADC counts as calibrated lux or the
PIR high-sample count as the number of people.

## Record the remaining demonstration

1. **Show the hardware.** Photograph all four powered boards with room labels.
   Include close-ups of the wiring and the SG90 supply ground. Keep credentials
   and unrelated screens out of view. Show the matching device identifiers.
2. **Show the data path.** Select the last 15 minutes in Grafana. Cover and
   illuminate one photoresistor, then move across its PIR. Show the matching
   room and timestamps in InfluxDB and both history panels. Open the alert
   rule to distinguish Normal from Paused. The padlock represents a servo target.
3. **Show movement.** Use only an unloaded, free-moving bench servo at a
   verified range. The local 2500 µs setting is experimental. Follow the
   [calibration notes](SERVO_CALIBRATION.md) before moving it. Open the S3
   monitor at 115200 baud. In [MQTTX](MQTT_CONTROL.md) subscribe to the state
   topic and send `UNLOCK` once to the command topic with QoS 1 and Retain off.
   Film the arm moving and returning while `READ` counters keep increasing.
4. **Show rejection.** Wait for the automatic return, then send `UNLOCKED` on
   that same command topic. This is a state label. Expect the serial rejection
   diagnostic and no movement. Retained messages alone cannot verify a new cycle.
5. **Show network recovery.** Keep USB power connected. Briefly interrupt only
   the test network with the group's permission. Restore it without pressing
   reset. Capture `WIFI: OFFLINE` or `MQTT disconnected`, increasing sample
   numbers, `MQTT command subscription acknowledged` and a fresh cloud upload.
   Repeat the valid command once. Check for physical movement and return, then
   record any change in the invalid or dropped counters.
6. **Finish the report.** Include the observed outcome and times, the four
   photographs and a short demonstration video or accessible video link in
   [the report](TEST_REPORT.md). Check that the instructor can open the link
   and that no Wi-Fi password, broker password or API token is visible.
