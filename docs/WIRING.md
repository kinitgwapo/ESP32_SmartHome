# Board wiring

These diagrams show the intended electrical connections for the four builds.
They use GPIO numbers printed on the boards. A number does not indicate a
position along the header. Check the labels with power disconnected.

Each **●** is one connected breadboard row. The photoresistor and the fixed
resistor form a voltage divider. Put the ADC jumper in the same row as the
two resistor ends marked **●**. The other two ends go to opposite supply rails.
The ADC count rises as more light reaches the sensor.

- Use the labels on the **DHT11**. VCC goes to 3V3 for a 3.3 V compatible
  module. Connect a data pull-up to 3V3 if the module needs one and lacks it.
- **PIR supply** below means the voltage specified for that particular module.
  Check its output is compatible with 3.3 V GPIO before connecting OUT.
  Keep 5 V signals off the ESP32 inputs.
- Use the same ground for the board and its sensors. Check for a gap in each
  breadboard rail. The four boards communicate over Wi-Fi and need no signal
  jumper between rooms.

## Kitchen

**Classic ESP32** · `kitchen` · `kitchen-01`

```text
3V3 ───── DHT11 VCC       DHT11 DATA ───────── GPIO18
GND ───── DHT11 GND
PIR supply ─ PIR VCC      PIR OUT ──────────── GPIO17
GND ───── PIR GND

3V3 ───── photoresistor ─── ● ─── 10 kΩ ───── GND
                            └───────────────── GPIO34
```

| Signal | GPIO | Check |
| --- | ---: | --- |
| DHT11 DATA | 18 | Temperature and humidity in `READ` |
| PIR OUT | 17 | High means motion |
| Divider junction | 34 | ADC1 channel 6, bright at 2048 or higher |

## Bathroom

**Classic ESP32** · `bathroom` · `bathroom-01`

```text
3V3 ───── DHT11 VCC       DHT11 DATA ───────── GPIO18
GND ───── DHT11 GND
PIR supply ─ PIR VCC      PIR OUT ──────────── GPIO17
GND ───── PIR GND

3V3 ───── photoresistor ─── ● ─── 10 kΩ ───── GND
                            └───────────────── GPIO34
```

| Signal | GPIO | Check |
| --- | ---: | --- |
| DHT11 DATA | 18 | Temperature and humidity in `READ` |
| PIR OUT | 17 | High means motion |
| Divider junction | 34 | ADC1 channel 6, bright at 3679 or higher |

## Bedroom

**Classic ESP32** · `bedroom` · `bedroom-01`

```text
3V3 ───── DHT11 VCC       DHT11 DATA ───────── GPIO18
GND ───── DHT11 GND
PIR supply ─ PIR VCC      PIR OUT ──────────── GPIO27
GND ───── PIR GND

3V3 ───── photoresistor ─── ● ─── 10 kΩ ───── GND
                            └───────────────── GPIO34
```

| Signal | GPIO | Check |
| --- | ---: | --- |
| DHT11 DATA | 18 | Temperature and humidity in `READ` |
| PIR OUT | 27 | Use the D27 pin on this board |
| Divider junction | 34 | ADC1 channel 6, bright at 2048 or higher |

## Living room

**ESP32-S3 N16R8** · `livingroom_s3` · `livingroom-01`

```text
3V3 ───── DHT11 VCC       DHT11 DATA ───────── GPIO18
GND ───── DHT11 GND
PIR supply ─ PIR VCC      PIR OUT ──────────── GPIO17
GND ───── PIR GND

3V3 ───── photoresistor ─── ● ─── 10 kΩ ───── GND
                            └───────────────── GPIO4

GPIO16 ─────────────────────────── SG90 signal (orange)
External regulated +5 V ────────── SG90 power  (red)
External supply GND ─────── ● ──── SG90 ground (brown)
                            └───── S3 GND
```

| Signal | GPIO | Check |
| --- | ---: | --- |
| DHT11 DATA | 18 | Temperature and humidity in `READ` |
| PIR OUT | 17 | High means motion |
| Divider junction | 4 | ADC1 channel 3, bright at 3567 or higher |
| SG90 control | 16 | 50 Hz PWM, five-second hold followed by automatic return |
| Buzzer driver | 5 | [2N2222A wiring and checks](BUZZER.md) for one shared 5 V active buzzer |

Use a separately rated servo supply with common ground. Never power the motor
from 3V3. Keep the arm free and the prototype detached from any real entrance.
See [servo calibration](SERVO_CALIBRATION.md) before testing travel.

## First check after wiring

Open the monitor at 115200 baud. Match the `HOME` line to the intended room.
Check `READ` for valid temperature and humidity. Move across the PIR's field
of view, cover the photoresistor, then shine a light on it. Compare the count
to that board's cutoff. If it stays at 0 or 4095 through both tests, disconnect
power and check the divider before changing the threshold. [See calibration
measurements](FIRMWARE_GUIDE.md#matching-the-light-indicators).
