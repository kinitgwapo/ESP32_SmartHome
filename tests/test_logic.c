#include "app_logic.h"
#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

int main(void)
{
    app_door_state_t door = {0};
    assert(app_door_update(&door, 100, true, 5000000));
    assert(door.unlocked && door.deadline_us == 5000100);
    assert(!app_door_update(&door, 200, true, 5000000));
    assert(door.deadline_us == 5000100); /* Repeated commands cannot extend hold. */
    assert(!app_door_update(&door, 5000099, false, 5000000));
    assert(app_door_update(&door, 5000100, true, 5000000));
    assert(!door.unlocked); /* Deadline has priority over a simultaneous command. */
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
    puts("PASS: sensor validity, command boundary checks, UTC line protocol");
    return 0;
}
