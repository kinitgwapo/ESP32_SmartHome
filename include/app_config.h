#pragma once
#include "sdkconfig.h"

/* Private overrides are optional. Empty cloud settings permit local testing. */
#if __has_include("app_secrets.h")
#include "app_secrets.h"
#endif

#ifndef APP_ROOM_ID
#define APP_ROOM_ID 0
#endif
#if APP_ROOM_ID == 0
#define APP_ROOM "kitchen"
#elif APP_ROOM_ID == 1
#define APP_ROOM "bathroom"
#elif APP_ROOM_ID == 2
#define APP_ROOM "bedroom"
#elif APP_ROOM_ID == 3
#define APP_ROOM "livingroom"
#else
#error "APP_ROOM_ID must be 0..3"
#endif

#ifndef APP_INFLUX_URL
#define APP_INFLUX_URL ""
#endif
#ifndef APP_INFLUX_ORG
#define APP_INFLUX_ORG ""
#endif
#ifndef APP_INFLUX_BUCKET
#define APP_INFLUX_BUCKET ""
#endif
#ifndef APP_INFLUX_TOKEN
#define APP_INFLUX_TOKEN ""
#endif
#ifndef APP_MQTT_URI
#define APP_MQTT_URI ""
#endif
#ifndef APP_GRAFANA_URL
#define APP_GRAFANA_URL ""
#endif
#ifndef APP_GRAFANA_TOKEN
#define APP_GRAFANA_TOKEN ""
#endif
#ifndef APP_GRAFANA_STREAM_PREFIX
#define APP_GRAFANA_STREAM_PREFIX "bca152"
#endif
#ifndef APP_MQTT_USERNAME
#define APP_MQTT_USERNAME ""
#endif
#ifndef APP_MQTT_PASSWORD
#define APP_MQTT_PASSWORD ""
#endif
#ifndef APP_TOPIC_NAMESPACE
#define APP_TOPIC_NAMESPACE "bca152/replace-with-your-group"
#endif
#ifndef APP_PORTAL_PASSWORD
#define APP_PORTAL_PASSWORD "change-this-before-use"
#endif
#ifndef APP_DHT_PIN
#define APP_DHT_PIN 18
#endif
#ifndef APP_PIR_PIN
#define APP_PIR_PIN 17
#endif
#ifndef APP_SERVO_PIN
#define APP_SERVO_PIN 16
#endif
/* 1: bare LDR divider/analog module output; 0: module digital output. */
#ifndef APP_LIGHT_ANALOG
#define APP_LIGHT_ANALOG 1
#endif
#ifndef APP_LIGHT_PIN
#if CONFIG_IDF_TARGET_ESP32S3
#define APP_LIGHT_PIN 4
#else
#define APP_LIGHT_PIN 34
#endif
#endif
#ifndef APP_LIGHT_ACTIVE_LEVEL
#define APP_LIGHT_ACTIVE_LEVEL 0
#endif
#ifndef APP_LIGHT_THRESHOLD
#define APP_LIGHT_THRESHOLD 2048
#endif
#if APP_LIGHT_ANALOG
_Static_assert(APP_LIGHT_THRESHOLD > 0 && APP_LIGHT_THRESHOLD <= 4095,
               "The light threshold must allow both states on a 12-bit ADC");
#endif
#ifndef APP_SERVO_LOCK_US
#define APP_SERVO_LOCK_US 1000
#endif
#ifndef APP_SERVO_UNLOCK_US
#define APP_SERVO_UNLOCK_US 1500
#endif
#define APP_SAMPLE_INTERVAL_MS 1000
#define APP_SAMPLE_QUEUE_LENGTH 60
#define APP_BATCH_SIZE 10
#define APP_MAX_SAMPLE_AGE_US (60LL * 1000000)
#define APP_UNLOCK_DURATION_US (5LL * 1000000)
#define APP_DEVICE_ID APP_ROOM "-01"
#define APP_COMMAND_TOPIC APP_TOPIC_NAMESPACE "/livingroom/door/set"
#define APP_STATE_TOPIC APP_TOPIC_NAMESPACE "/livingroom/door/state"
#define APP_ALARM_TOPIC APP_TOPIC_NAMESPACE "/alerts/temperature"
#ifndef APP_BUZZER_PIN
#define APP_BUZZER_PIN 5
#endif
_Static_assert(APP_ROOM_ID != 3 || (APP_BUZZER_PIN != APP_DHT_PIN &&
               APP_BUZZER_PIN != APP_PIR_PIN && APP_BUZZER_PIN != APP_LIGHT_PIN &&
               APP_BUZZER_PIN != APP_SERVO_PIN), "Buzzer needs a separate GPIO");

_Static_assert(APP_DHT_PIN != APP_PIR_PIN && APP_DHT_PIN != APP_LIGHT_PIN &&
               APP_PIR_PIN != APP_LIGHT_PIN, "Sensor GPIOs must be distinct");
_Static_assert(APP_ROOM_ID != 3 || (APP_SERVO_PIN != APP_DHT_PIN &&
               APP_SERVO_PIN != APP_PIR_PIN && APP_SERVO_PIN != APP_LIGHT_PIN),
               "Servo GPIO must be distinct");
_Static_assert(APP_SERVO_LOCK_US >= 500 && APP_SERVO_UNLOCK_US <= 2500 &&
               APP_SERVO_LOCK_US < APP_SERVO_UNLOCK_US, "Check servo endpoints");
_Static_assert(sizeof(APP_PORTAL_PASSWORD) >= 9 && sizeof(APP_PORTAL_PASSWORD) <= 64,
               "Provisioning password must contain 8..63 characters");
