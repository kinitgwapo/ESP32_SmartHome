# Measure the actual SG90 travel

The three-wire SG90 accepts a position-control pulse but does not report its
shaft angle to the ESP32. Model identification alone does not establish exact
degrees, electrical endpoints or usable mechanical travel. Do not label pulse
limits as measured 0/180 degree positions without measurement.

The source defaults remain 1000 microseconds locked / 1500 microseconds unlocked.
That range passed an observed move/return test. The user then requested exploring
the servo's maximum travel and confirmed it is detached from the door, with no
protractor available.

## Current local test stage

The ignored private configuration now overrides:

```c
#define APP_SERVO_LOCK_US 1000
#define APP_SERVO_UNLOCK_US 2500
```

The first broader 1000/2000 microsecond build was uploaded, but physical travel
was not measured. The user then requested 2500 instead of 2000 microseconds.
That local S3 build passed and was uploaded/hash-verified on COM10. No movement
command was sent with either wider range by the agent at this checkpoint.
The current 1000/2500 range is experimental: 2500 microseconds can reach a
mechanical stop on some servos. It is not a verified maximum or calibrated angle
pair. The five-second automatic return and exact `UNLOCK` command are unchanged.

## Observe before extending

1. Keep the servo free of a door linkage. Fit its supplied plastic arm with
   power off; keep the case fixed during measurement.
2. Open/print the [angle guide](assets/servo-angle-guide.svg). After powering up
   and allowing the arm to settle, align its resting direction with the chart's
   zero line and its shaft centre with the cross.
3. Send one plain-text, non-retained `UNLOCK`. Observe the movement and return.
   If it buzzes, strains or reaches a stop, disconnect the servo's external power.
4. Record the angular travel and whether both positions are reached without
   strain. A straight-on photograph with the chart can support an approximate
   reading when a separate protractor is unavailable.
5. Only after that observation, consider small outward pulse adjustments.
   Stop before a mechanical stop; retain a margin inside the usable range.
   Do not use a blind sweep to find the hard stop or assume 500..2500 microseconds
   is safe for this individual servo.

The chart measures geometry and does not send commands. Software logs show
commanded PWM targets, not an independent physical-angle measurement. A safe
door design can use a smaller measured travel; the PDF does not require forcing
the servo through its full mechanical range.

Reference: [servo pulse/position variability and mechanical limits](https://www.pololu.com/blog/17/servo-control-interface-in-detail).
