#include "app_logic.h"
#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

static void test_command_mutations(void)
{
    const char *topic = "group/livingroom/door/set";
    const size_t topic_length = strlen(topic);
    char payload[] = "UNLOCK";
    for (size_t position = 0; position < 6; ++position) {
        char original = payload[position];
        for (unsigned byte = 0; byte <= 255; ++byte) {
            payload[position] = (char)byte;
            bool accepted = app_unlock_valid(topic, topic_length, payload, 6,
                                               6, 0, false, topic);
            assert(accepted == (payload[position] == original));
        }
        payload[position] = original;
    }
    for (size_t length = 0; length < topic_length; ++length)
        assert(!app_unlock_valid(topic, length, payload, 6, 6, 0, false, topic));
    assert(!app_unlock_valid(topic, topic_length, payload, 6, 7, 0, false, topic));
    assert(!app_unlock_valid(topic, topic_length, payload, 6, 6, 1, false, topic));
    assert(!app_unlock_valid(topic, topic_length, NULL, 0, 0, 0, false, topic));
}

static void test_sensor_and_record_boundaries(void)
{
    float temperature = -999, humidity = -999;
    const uint8_t below_humidity[] = {19, 0, 26, 0, 45};
    const uint8_t above_humidity[] = {91, 0, 26, 0, 117};
    const uint8_t above_temperature[] = {55, 0, 51, 0, 106};
    const uint8_t invalid_fraction[] = {55, 10, 26, 0, 91};
    assert(!app_dht11_decode(below_humidity, &temperature, &humidity));
    assert(!app_dht11_decode(above_humidity, &temperature, &humidity));
    assert(!app_dht11_decode(above_temperature, &temperature, &humidity));
    assert(!app_dht11_decode(invalid_fraction, &temperature, &humidity));
    assert(temperature == -999 && humidity == -999);
    const uint8_t low[] = {20, 0, 0, 0, 20};
    const uint8_t high[] = {90, 0, 50, 0, 140};
    assert(app_dht11_decode(low, &temperature, &humidity));
    assert(temperature == 0 && humidity == 20);
    assert(app_dht11_decode(high, &temperature, &humidity));
    assert(temperature == 50 && humidity == 90);
    char buffer[512];
    app_sample_t sample = {.timestamp_us = 1797123456789000LL};
    int size = app_format_record(buffer, sizeof(buffer), "bedroom", "bedroom-01", &sample, -80);
    assert(size > 0);
    assert(!strstr(buffer, "temperature=") && !strstr(buffer, "light_raw="));
    assert(strstr(buffer, "dht_valid=false,light_valid=false"));
    assert(app_format_record(buffer, (size_t)size, "bedroom", "bedroom-01", &sample, -80) < 0);
    assert(app_format_record(buffer, (size_t)size + 1, "bedroom", "bedroom-01", &sample, -80) == size);
    assert(app_format_record(buffer, sizeof(buffer), "bedroom\ninjected", "node", &sample, -80) < 0);
    assert(!app_uri_component(buffer, 0, "bucket"));
    assert(app_uri_component(buffer, sizeof(buffer), "test/bucket?x=1"));
    assert(strcmp(buffer, "test%2Fbucket%3Fx%3D1") == 0);
}

static void test_boot_samples(void)
{
    const int64_t utc = 1797123456789000LL, ttl = 60000000;
    app_sample_t sample = {.acquired_us = 2000000};
    assert(!app_prepare_timestamp(NULL, 5000000, utc, ttl));
    assert(!app_prepare_timestamp(&sample, 5000000, 0, ttl));
    assert(!app_prepare_timestamp(&sample, 1000000, utc, ttl));
    assert(!app_prepare_timestamp(&sample, 62000001, utc, ttl));
    assert(sample.timestamp_us == 0);
    assert(app_prepare_timestamp(&sample, 5000000, utc, ttl));
    assert(sample.timestamp_us == utc - 3000000);
    // Retries never change the record identity.
    assert(app_prepare_timestamp(&sample, 62000000, utc + 58000000, ttl));
    assert(sample.timestamp_us == utc - 3000000);
    assert(!app_prepare_timestamp(&sample, 62000001, utc + 58000001, ttl));
}

int main(void)
{
    const char *rooms[] = {"kitchen", "bathroom", "bedroom", "livingroom"};
    for (unsigned i = 0; i < 4; ++i) {
        char msg[32];
        size_t n = snprintf(msg, sizeof(msg), "DEMO:36:%s", rooms[i]);
        assert(app_alarm_event(msg, n, n, 0, false) == (16u << i));
        assert(!app_alarm_event(msg, n, n, 0, true));
        assert(!app_alarm_event(msg, n - 1, n, 0, false));
        assert(!app_alarm_event(msg, n, n, 1, false));
        msg[6] = '5';
        assert(!app_alarm_event(msg, n, n, 0, false));
        n = snprintf(msg, sizeof(msg), "HOT:%s", rooms[i]);
        assert(app_alarm_event(msg, n, n, 0, false) == (1u << i));
        assert(!app_alarm_event(msg, n + 1, n + 1, 0, false));
    }
    assert(!app_alarm_event(NULL, 0, 0, 0, false));
    assert(!app_alarm_event("UNLOCK", 6, 6, 0, false));
    assert(!app_alarm_event("HOT:garage", 10, 10, 0, false));
    test_boot_samples();
    char display[128];
    app_sample_t displayed = {.sequence = 25, .temperature = 30.8f, .humidity = 83,
        .dht_valid = true, .light_valid = true, .light = true, .light_raw = 2300};
    assert(app_format_sample(display, sizeof(display), &displayed) > 0);
    assert(strstr(display, "30.8 C") && strstr(display, "83.0%"));
    assert(strstr(display, "CLEAR") && strstr(display, "BRIGHT 2300"));
    displayed.dht_valid = false;
    displayed.temperature = NAN;
    displayed.light_valid = false;
    displayed.motion = true;
    assert(app_format_sample(display, sizeof(display), &displayed) > 0);
    assert(strstr(display, "DHT:NO DATA") && strstr(display, "LIGHT:NO DATA"));
    assert(strstr(display, "MOTION") && !strstr(display, "nan"));
    assert(app_format_sample(display, 5, &displayed) < 0);
    assert(app_format_sample(NULL, 0, &displayed) < 0);
    test_command_mutations();
    test_sensor_and_record_boundaries();
    app_door_state_t door = {0};
    assert(app_door_update(&door, 100, true, 5000000));
    assert(door.unlocked && door.deadline_us == 5000100);
    assert(!app_door_update(&door, 200, true, 5000000));
    assert(door.deadline_us == 5000100); /* Repeated commands cannot extend hold. */
    assert(!app_door_update(&door, 5000099, false, 5000000));
    assert(app_door_update(&door, 5000100, true, 5000000));
    assert(!door.unlocked); /* Deadline has priority over a simultaneous command. */
    assert(!app_door_update(NULL, 1, true, 1));
    assert(!app_door_update(&door, 1, true, 0));
    assert(!door.unlocked);
    float t = -999, h = -999;
    uint8_t bytes[] = {55, 0, 26, 0, 81};
    assert(app_dht11_decode(bytes, &t, &h) && t == 26 && h == 55);
    bytes[4]++;
    assert(!app_dht11_decode(bytes, &t, &h));
    assert(t == 26 && h == 55); /* A failure must not manufacture new data. */
    uint8_t invalid[] = {0, 0, 0, 0, 0};
    assert(!app_dht11_decode(invalid, &t, &h));
    uint16_t pulses[84] = {20000, 25, 80, 80};
    uint8_t levels[84] = {0, 1, 0, 1};
    bytes[4] = 81;
    for (size_t bit = 0; bit < 40; ++bit) {
        size_t low = 4 + bit * 2;
        pulses[low] = 50;
        pulses[low + 1] = (bytes[bit / 8] & (1 << (7 - bit % 8))) ? 70 : 27;
        levels[low] = 0;
        levels[low + 1] = 1;
    }
    assert(app_dht11_pulses(pulses, levels, 84, &t, &h));
    assert(!app_dht11_pulses(pulses, levels, 83, &t, &h));
    assert(app_dht11_parse(pulses, levels, 0, &t, &h) == DHT_NO_RESPONSE);
    assert(t == 26 && h == 55);
    assert(app_dht11_parse(pulses, levels, 2, &t, &h) == DHT_NO_RESPONSE);
    assert(app_dht11_parse(pulses, levels, 83, &t, &h) == DHT_TIMING);
    pulses[83] = 27; // Corrupt the last checksum bit.
    assert(app_dht11_parse(pulses, levels, 84, &t, &h) == DHT_CHECKSUM);
    assert(t == 26 && h == 55);
    pulses[83] = 70;
    assert(app_dht11_parse(pulses + 2, levels + 2, 82, &t, &h) == DHT_OK);
    const uint8_t partial[][5] = {{98,0,29,5,132},{65,0,52,0,117},{0,0,0,0,0}};
    const app_dht_result_t expected[] = {DHT_TEMP_ONLY, DHT_RH_ONLY, DHT_RANGE};
    for (int i = 0; i < 3; i++) {
        for (size_t bit = 0; bit < 40; bit++)
            pulses[5 + 2 * bit] = partial[i][bit/8] & (1 << (7-bit%8)) ? 70 : 27;
        t = h = NAN;
        assert(app_dht11_parse(pulses, levels, 84, &t, &h) == expected[i]);
        assert(i == 0 ? t == 29.5f : isnan(t));
        assert(i == 1 ? h == 65 : isnan(h));
        app_sample_t part = {.temperature=t, .humidity=h, .temperature_valid=isfinite(t),
            .humidity_valid=isfinite(h), .timestamp_us=1797123456789000LL};
        char record[384];
        assert(app_format_record(record, sizeof(record), "kitchen", "k1", &part, -50)>0);
        assert((strstr(record, "temperature=")!=NULL) == (i==0));
        assert((strstr(record, "humidity=")!=NULL) == (i==1));
        assert((strstr(record, "dht_partial=true")!=NULL) == (i!=2));
        assert(!strstr(record, "nan"));
    }
    pulses[5] = 1;
    assert(!app_dht11_pulses(pulses, levels, 84, &t, &h));
    const char *topic = "group/livingroom/door/set";
    size_t len = strlen(topic);
    assert(app_unlock_valid(topic, len, "UNLOCK", 6, 6, 0, false, topic));
    assert(!app_unlock_valid(topic, len, "UNLOCK", 6, 6, 0, true, topic));
    assert(!app_unlock_valid(topic, len, "UNLOCKx", 7, 7, 0, false, topic));
    assert(!app_unlock_valid(topic, len, "UNL", 3, 6, 0, false, topic));
    assert(!app_unlock_valid(topic, len, "OCK", 3, 6, 3, false, topic));
    assert(!app_unlock_valid(topic, len - 1, "UNLOCK", 6, 6, 0, false, topic));
    assert(!app_unlock_valid(NULL, 0, "UNLOCK", 6, 6, 0, false, topic));
    assert(!app_unlock_valid(topic, len, "unlock", 6, 6, 0, false, topic));
    char line[512];
    assert(app_uri_component(line, sizeof(line), "room data&a=b"));
    assert(strcmp(line, "room%20data%26a%3Db") == 0);
    assert(!app_uri_component(line, 3, " "));
    app_sample_t s = {.temperature = 26, .humidity = 55, .dht_valid = true,
        .light_valid = true, .timestamp_us = 1797123456789000LL, .sequence = 2};
    assert(app_format_record(line, sizeof(line), "kitchen", "kitchen-01", &s, -55) > 0);
    assert(strstr(line, "temperature=26.0,humidity=55.0"));
    assert(strstr(line, " 1797123456789000\n")); /* Explicit UTC acquisition time. */
    s.servo_ready = true; s.servo_unlocked = true; s.mqtt_ready = true;
    s.buzzer_ready = true; s.buzzer_event = 128;
    assert(app_format_record(line, sizeof(line), "livingroom", "livingroom-01", &s, -55) > 0);
    assert(strstr(line, ",servo_ready=true,servo_unlocked=true,mqtt_ready=true"));
    assert(strstr(line, ",buzzer_ready=true,buzzer_event=128i"));
    s.servo_unlocked = false; s.mqtt_ready = false;
    assert(app_format_live_record(line, sizeof(line), "livingroom", "livingroom-01", &s, -55) > 0);
    assert(strstr(line, ",servo_ready=true,servo_unlocked=false,mqtt_ready=false"));
    assert(strstr(line, " 1797123456789000000\n"));
    assert(app_format_record(line, sizeof(line), "kitchen", "kitchen-01", &s, -55) > 0);
    assert(!strstr(line, "servo_") && !strstr(line, "mqtt_ready"));
    assert(!strstr(line, "buzzer_"));
    s.servo_ready = false;
    assert(app_format_record(line, sizeof(line), "livingroom", "livingroom-01", &s, -55) > 0);
    assert(!strstr(line, "servo_"));
    assert(app_format_live_record(line, sizeof(line), "kitchen", "kitchen-01", &s, -55) > 0);
    assert(strstr(line, " 1797123456789000000\n")); /* Live ingestion requires nanoseconds. */
    assert(strstr(line, "temperature=26.0,humidity=55.0"));
    assert(app_format_live_record(line, 12, "kitchen", "kitchen-01", &s, -55) < 0);
    app_sample_t oversized = s;
    oversized.timestamp_us = INT64_MAX;
    assert(app_format_live_record(line, sizeof(line), "kitchen", "kitchen-01", &oversized, -55) < 0);
    s.dht_valid = false;
    s.temperature = NAN;
    assert(app_format_record(line, sizeof(line), "kitchen", "kitchen-01", &s, -55) > 0);
    assert(!strstr(line, "temperature=") && strstr(line, "dht_valid=false"));
    s.dht_valid = true;
    assert(app_format_record(line, sizeof(line), "kitchen", "kitchen-01", &s, -55) < 0);
    s.dht_valid = false;
    assert(app_format_record(line, 8, "kitchen", "kitchen-01", &s, -55) < 0);
    assert(app_format_record(line, sizeof(line), "bad,tag", "node", &s, -55) < 0);
    s.timestamp_us = 0;
    assert(app_format_record(line, sizeof(line), "kitchen", "kitchen-01", &s, -55) < 0);
    puts("PASS: command mutations, sensor/pulse boundaries, servo deadlines and UTC records");
    return 0;
}
