#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

typedef struct {
    float temperature, humidity;
    int light_raw;
    bool light, motion, dht_valid, light_valid;
    bool temperature_valid, humidity_valid;
    bool servo_ready, servo_unlocked, mqtt_ready;
    bool buzzer_ready;
    unsigned buzzer_event;
    int64_t timestamp_us, acquired_us;
    uint32_t sequence, dropped, invalid;
} app_sample_t;

typedef struct { bool unlocked; int64_t deadline_us; } app_door_state_t;
unsigned app_alarm_event(const char *data, size_t len, size_t total, size_t offset, bool retained);
bool app_door_update(app_door_state_t *door, int64_t now, bool unlock, int64_t hold_us);

bool app_dht11_decode(const uint8_t bytes[5], float *temperature, float *humidity);
typedef enum {
    DHT_OK, DHT_NO_RESPONSE, DHT_TIMING, DHT_CHECKSUM, DHT_RANGE, DHT_TEMP_ONLY, DHT_RH_ONLY
} app_dht_result_t;
app_dht_result_t app_dht11_parse(const uint16_t *durations, const uint8_t *levels,
                                 size_t count, float *temperature, float *humidity);
bool app_dht11_pulses(const uint16_t *durations, const uint8_t *levels,
                      size_t count, float *temperature, float *humidity);
bool app_prepare_timestamp(app_sample_t *sample, int64_t uptime_us, int64_t utc_us,
                           int64_t max_age_us);
bool app_uri_component(char *output, size_t capacity, const char *input);
bool app_unlock_valid(const char *topic, size_t topic_len, const char *payload,
                      size_t payload_len, size_t total_len, size_t offset,
                      bool retained, const char *expected_topic);
int app_format_record(char *buffer, size_t capacity, const char *room,
                      const char *device, const app_sample_t *sample, int rssi);
int app_format_sample(char *buffer, size_t capacity, const app_sample_t *sample);
int app_format_live_record(char *buffer, size_t capacity, const char *room,
                          const char *device, const app_sample_t *sample, int rssi);
