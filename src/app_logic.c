#include "app_logic.h"
#include <inttypes.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

/* Low nibble = real, high nibble = simulation. No alarm input is a door command. */
unsigned app_alarm_event(const char *data, size_t len, size_t total, size_t offset, bool retained)
{
    static const char *const rooms[] = {"kitchen", "bathroom", "bedroom", "livingroom"};
    if (!data || retained || offset || len != total || len > 18) return 0;
    bool demo = len >= 8 && memcmp(data, "DEMO:36:", 8) == 0;
    if (!demo && (len < 4 || memcmp(data, "HOT:", 4))) return 0;
    size_t prefix = demo ? 8 : 4;
    for (unsigned i = 0; i < 4; ++i) {
        size_t n = strlen(rooms[i]);
        if (len == prefix + n && !memcmp(data + prefix, rooms[i], n))
            return 1u << (i + (demo ? 4u : 0u));
    }
    return 0;
}

bool app_door_update(app_door_state_t *door, int64_t now, bool unlock, int64_t hold_us)
{
    if (!door || hold_us <= 0) return false;
    if (door->unlocked && now >= door->deadline_us) {
        door->unlocked = false;
        return true;
    }
    if (!door->unlocked && unlock) {
        door->unlocked = true;
        door->deadline_us = now + hold_us;
        return true;
    }
    return false;
}

bool app_dht11_decode(const uint8_t b[5], float *temperature, float *humidity)
{
    if (!b || !temperature || !humidity ||
        (uint8_t)(b[0] + b[1] + b[2] + b[3]) != b[4]) return false;
    float t = b[2] + b[3] * 0.1f;
    float h = b[0] + b[1] * 0.1f;
    if (t < 0 || t > 50 || h < 20 || h > 90 || b[1] > 9 || b[3] > 9)
        return false;
    *temperature = t;
    *humidity = h;
    return true;
}

bool app_unlock_valid(const char *topic, size_t topic_len, const char *payload,
                      size_t payload_len, size_t total_len, size_t offset,
                      bool retained, const char *expected)
{
    return topic && payload && expected && !retained && offset == 0 &&
           payload_len == 6 && total_len == 6 &&
           topic_len == strlen(expected) &&
           memcmp(topic, expected, topic_len) == 0 &&
           memcmp(payload, "UNLOCK", 6) == 0;
}

app_dht_result_t app_dht11_parse(const uint16_t *d, const uint8_t *levels, size_t count,
                      float *temperature, float *humidity)
{
    if (!d || !levels || count < 4) return DHT_NO_RESPONSE;
    app_dht_result_t reason = DHT_TIMING;
    for (size_t start = 0; start + 82 <= count; ++start) {
        if (levels[start] != 0 || levels[start + 1] != 1 ||
            d[start] < 60 || d[start] > 110 ||
            d[start + 1] < 60 || d[start + 1] > 110) continue;
        uint8_t bytes[5] = {0};
        bool valid = true;
        for (size_t bit = 0; bit < 40; ++bit) {
            size_t low = start + 2 + bit * 2, high = low + 1;
            if (levels[low] != 0 || levels[high] != 1 ||
                d[low] < 30 || d[low] > 80 || d[high] < 15 || d[high] > 90) {
                valid = false;
                break;
            }
            bytes[bit / 8] = (bytes[bit / 8] << 1) | (d[high] > 50);
        }
        if (!valid) continue;
        if (app_dht11_decode(bytes, temperature, humidity)) return DHT_OK;
        if ((uint8_t)(bytes[0] + bytes[1] + bytes[2] + bytes[3]) != bytes[4]) {
            reason = DHT_CHECKSUM;
            continue;
        }
        reason = DHT_RANGE;
        // A partial reading still needs a well-formed, checksum-verified
        // nonzero frame. Never treat an empty frame as a zero temperature.
        if (!temperature || !humidity || bytes[1] > 9 || bytes[3] > 9 ||
            bytes[0] > 100 || bytes[2] > 60 || !(bytes[0] || bytes[1] || bytes[2] || bytes[3]))
            continue;
        float t = bytes[2] + bytes[3] * 0.1f;
        float h = bytes[0] + bytes[1] * 0.1f;
        if (t <= 50 && h > 0 && h <= 100) {
            *temperature = t;
            return DHT_TEMP_ONLY;
        }
        if (h >= 20 && h <= 90) {
            *humidity = h;
            return DHT_RH_ONLY;
        }
    }
    return reason;
}

bool app_dht11_pulses(const uint16_t *d, const uint8_t *levels, size_t count,
                      float *temperature, float *humidity)
{
    float t, h;
    if (!temperature || !humidity || app_dht11_parse(d, levels, count, &t, &h) != DHT_OK)
        return false;
    *temperature = t;
    *humidity = h;
    return true;
}

/* Only reconstruct boot samples after SNTP has supplied a real UTC anchor.
 * The monotonic counter and RAM queue share the same boot lifetime. */
bool app_prepare_timestamp(app_sample_t *s, int64_t uptime_us, int64_t utc_us,
                           int64_t max_age_us)
{
    if (!s || s->acquired_us < 0 || uptime_us < s->acquired_us ||
        utc_us < 1700000000000000LL) return false;
    int64_t age = uptime_us - s->acquired_us;
    if (age > max_age_us) return false;
    if (!s->timestamp_us) {
        if (utc_us - age < 1700000000000000LL) return false;
        s->timestamp_us = utc_us - age;
    }
    return s->timestamp_us >= 1700000000000000LL;
}

static bool valid_tag(const char *s)
{
    if (!s || !*s) return false;
    for (; *s; ++s)
        if (!((*s >= 'a' && *s <= 'z') || (*s >= '0' && *s <= '9') ||
              *s == '-' || *s == '_')) return false;
    return true;
}

bool app_uri_component(char *output, size_t capacity, const char *input)
{
    if (!output || !input || !capacity) return false;
    static const char hex[] = "0123456789ABCDEF";
    size_t n = 0;
    for (const unsigned char *p = (const unsigned char *)input; *p; ++p) {
        bool plain = (*p >= 'a' && *p <= 'z') || (*p >= 'A' && *p <= 'Z') ||
                     (*p >= '0' && *p <= '9') || strchr("-._~", *p);
        if (n + (plain ? 1 : 3) >= capacity) return false;
        if (plain) output[n++] = *p;
        else {
            output[n++] = '%'; output[n++] = hex[*p >> 4]; output[n++] = hex[*p & 15];
        }
    }
    output[n] = '\0';
    return true;
}

int app_format_sample(char *buffer, size_t capacity, const app_sample_t *s)
{
    if (!buffer || !capacity || !s) return -1;
    char climate[48] = "DHT:NO DATA", light[32] = "LIGHT:NO DATA";
    if (s->dht_valid && isfinite(s->temperature) && isfinite(s->humidity))
        snprintf(climate, sizeof(climate), "TEMP:%4.1f C | RH:%4.1f%%",
                 (double)s->temperature, (double)s->humidity);
    else if (s->temperature_valid && isfinite(s->temperature))
        snprintf(climate, sizeof(climate), "TEMP:%4.1f C | RH:INVALID", (double)s->temperature);
    else if (s->humidity_valid && isfinite(s->humidity))
        snprintf(climate, sizeof(climate), "TEMP:INVALID | RH:%4.1f%%", (double)s->humidity);
    if (s->light_valid)
        snprintf(light, sizeof(light), "LIGHT:%s %d", s->light ? "BRIGHT" : "DARK", s->light_raw);
    int n = snprintf(buffer, capacity, "#%05" PRIu32 " | %s | PIR:%s | %s",
                     s->sequence, climate, s->motion ? "MOTION" : "CLEAR", light);
    return n > 0 && (size_t)n < capacity ? n : -1;
}

int app_format_live_record(char *buffer, size_t capacity, const char *room,
                          const char *device, const app_sample_t *s, int rssi)
{
    if (!s || s->timestamp_us > INT64_MAX / 1000) return -1;
    if (app_format_record(buffer, capacity, room, device, s, rssi) < 0) return -1;
    char *timestamp = strrchr(buffer, ' ');
    if (!timestamp) return -1;
    ++timestamp;
    size_t prefix = (size_t)(timestamp - buffer);
    int n = snprintf(timestamp, capacity - prefix, "%" PRId64 "\n", s->timestamp_us * 1000);
    return n > 0 && (size_t)n < capacity - prefix ? (int)prefix + n : -1;
}

int app_format_record(char *buffer, size_t capacity, const char *room,
                      const char *device, const app_sample_t *s, int rssi)
{
    if (!buffer || !s || !capacity || !valid_tag(room) || !valid_tag(device) ||
        s->timestamp_us < 1700000000000000LL) return -1;
    bool temp = s->dht_valid || s->temperature_valid;
    bool rh = s->dht_valid || s->humidity_valid;
    if (temp && (!isfinite(s->temperature) || s->temperature < 0 || s->temperature > 50))
        return -1;
    if (rh && (!isfinite(s->humidity) || s->humidity < 20 || s->humidity > 90))
        return -1;
    char dht[80] = "", light[64] = "", servo[128] = "";
    if (temp)
        snprintf(dht, sizeof(dht), ",temperature=%.1f", (double)s->temperature);
    if (rh) {
        size_t used = strlen(dht);
        snprintf(dht + used, sizeof(dht) - used, ",humidity=%.1f", (double)s->humidity);
    }
    if (temp != rh) strcat(dht, ",dht_partial=true");
    if (s->light_valid)
        snprintf(light, sizeof(light), ",light=%di,light_raw=%di", s->light, s->light_raw);
    if (s->servo_ready && !strcmp(room, "livingroom"))
        snprintf(servo, sizeof(servo), ",servo_ready=true,servo_unlocked=%s,mqtt_ready=%s"
                 ",buzzer_ready=%s,buzzer_event=%ui", s->servo_unlocked ? "true" : "false",
                 s->mqtt_ready ? "true" : "false", s->buzzer_ready ? "true" : "false",
                 s->buzzer_event);
    int n = snprintf(buffer, capacity,
        "environment,room=%s,device_id=%s motion=%di,dht_valid=%s,light_valid=%s"
        "%s%s%s,rssi=%di,sequence=%" PRIu32 "i,dropped=%" PRIu32
        "i,invalid=%" PRIu32 "i %" PRId64 "\n",
        room, device, s->motion, s->dht_valid ? "true" : "false",
        s->light_valid ? "true" : "false", dht, light, servo, rssi,
        s->sequence, s->dropped, s->invalid, s->timestamp_us);
    return n > 0 && (size_t)n < capacity ? n : -1;
}
