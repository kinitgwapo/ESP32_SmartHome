#include "app_config.h"
#include "app_logic.h"
#include "app_runtime.h"
#include "app_portal.h"
#include "esp_crt_bundle.h"
#include "esp_event.h"
#include "app_http_post.h"
#include "esp_log.h"
#include "esp_mac.h"
#include "esp_netif.h"
#include "esp_netif_sntp.h"
#include "esp_sntp.h"
#include "esp_timer.h"
#include "esp_wifi.h"
#include "esp_wifi_config.h"
#include "freertos/task.h"
#include "nvs_flash.h"
#include <inttypes.h>
#include <stdio.h>
#include <string.h>
#include <sys/time.h>

static const char *TAG = "network";
static app_runtime_t *state;
static const char *const time_servers[] = {
    "time.cloudflare.com", "pool.ntp.org", "time.google.com"
};

static void time_synchronized(struct timeval *time)
{
    if (time->tv_sec >= 1700000000) {
        xEventGroupSetBits(state->events, APP_TIME_READY);
        ESP_LOGI("CLOCK", "SYNCED | UTC timestamps ready; cloud upload may proceed");
    }
}

/* The board can have an IP while its first time server never replies.
 * Change the single SNTP slot before the 60-s sample queue overflows.
 * Stop rotating once we have a clock. Normal SNTP refresh remains active. */
static void recover_startup_clock(void *unused)
{
    (void)unused;
    unsigned server = 0;
    uint32_t wait_ms = 15000;
    for (;;) {
        EventBits_t bits = xEventGroupWaitBits(state->events, APP_WIFI_READY | APP_TIME_READY,
                                               pdFALSE, pdFALSE, portMAX_DELAY);
        if (bits & APP_TIME_READY) break;
        bits = xEventGroupWaitBits(state->events, APP_TIME_READY, pdFALSE, pdTRUE,
                                   pdMS_TO_TICKS(wait_ms));
        if (bits & APP_TIME_READY) break;
        if (!(bits & APP_WIFI_READY)) continue;
        server = (server + 1) % (sizeof time_servers / sizeof time_servers[0]);
        esp_sntp_setservername(0, time_servers[server]);
        esp_err_t err = esp_netif_sntp_start();
        ESP_LOGW("CLOCK", "Still waiting for UTC | trying %s | %s",
                 time_servers[server], esp_err_to_name(err));
        if (server == 0) wait_ms = 60000;
    }
    vTaskDelete(NULL);
}

static void connection_event(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    (void)arg;
    if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        const ip_event_got_ip_t *event = data;
        xEventGroupSetBits(state->events, APP_WIFI_READY);
        ESP_LOGI("WIFI", "CONNECTED | IP:" IPSTR " | requesting UTC time", IP2STR(&event->ip_info.ip));
        esp_err_t err = esp_netif_sntp_start();
        if (err != ESP_OK) ESP_LOGW(TAG, "SNTP start: %s", esp_err_to_name(err));
    } else if ((base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) ||
               (base == IP_EVENT && id == IP_EVENT_STA_LOST_IP)) {
        xEventGroupClearBits(state->events, APP_WIFI_READY);
        if (base == WIFI_EVENT) {
            const wifi_event_sta_disconnected_t *event = data;
            ESP_LOGW("WIFI", "OFFLINE | reason:%u | sensor monitoring continues",
                     (unsigned)event->reason);
        } else ESP_LOGW("WIFI", "IP LOST | waiting for Wi-Fi recovery");
    }
}

static size_t collect_batch(char *body, size_t capacity, unsigned *records, int64_t *oldest_us)
{
    size_t used = 0;
    *records = 0;
    wifi_ap_record_t access_point = {0};
    int rssi = esp_wifi_sta_get_ap_info(&access_point) == ESP_OK ? access_point.rssi : -127;
    app_sample_t sample;
    while (*records < APP_BATCH_SIZE &&
           xQueueReceive(state->samples, &sample, 0) == pdTRUE) {
        struct timeval clock;
        gettimeofday(&clock, NULL);
        if (!app_prepare_timestamp(&sample, esp_timer_get_time(),
                (int64_t)clock.tv_sec * 1000000 + clock.tv_usec, APP_MAX_SAMPLE_AGE_US)) {
            atomic_fetch_add(&state->dropped, 1);
            continue;
        }
        int n = app_format_record(body + used, capacity - used, APP_ROOM,
                                   APP_DEVICE_ID, &sample, rssi);
        if (n < 0) {
            atomic_fetch_add(&state->dropped, 1);
            ESP_LOGW(TAG, "Record rejected during serialization");
            continue;
        }
        if (!*records) *oldest_us = sample.acquired_us;
        used += n;
        ++*records;
    }
    return used;
}

static void transmit_task(void *unused)
{
    (void)unused;
    char org[384], bucket[384], url[1024], authorization[384];
    if (!app_uri_component(org, sizeof(org), APP_INFLUX_ORG) ||
        !app_uri_component(bucket, sizeof(bucket), APP_INFLUX_BUCKET)) {
        ESP_LOGE(TAG, "Influx org/bucket too long");
        vTaskDelete(NULL);
        return;
    }
    int url_length = snprintf(url, sizeof(url), "%s/api/v2/write?org=%s&bucket=%s&precision=us",
                              APP_INFLUX_URL, org, bucket);
    int auth_length = snprintf(authorization, sizeof(authorization), "Token %s", APP_INFLUX_TOKEN);
    if (url_length < 0 || (size_t)url_length >= sizeof(url) || auth_length < 0 ||
        (size_t)auth_length >= sizeof(authorization)) {
        ESP_LOGE(TAG, "Influx configuration exceeds buffer limits");
        vTaskDelete(NULL);
        return;
    }
    esp_http_client_config_t config = {.url = url, .method = HTTP_METHOD_POST,
        .timeout_ms = 3000, .keep_alive_enable = true,
        .crt_bundle_attach = esp_crt_bundle_attach, .disable_auto_redirect = true};
    esp_http_client_handle_t client = esp_http_client_init(&config);
    if (!client) {
        ESP_LOGE(TAG, "HTTP client allocation failed; local sensing continues");
        vTaskDelete(NULL);
        return;
    }
    ESP_ERROR_CHECK(esp_http_client_set_header(client, "Authorization", authorization));
    ESP_ERROR_CHECK(esp_http_client_set_header(client, "Content-Type", "text/plain; charset=utf-8"));
    char body[APP_BATCH_SIZE * 384];
    unsigned successful_batches = 0;
    bool previous_failure = false;
    for (;;) {
        xEventGroupWaitBits(state->events, APP_WIFI_READY | APP_TIME_READY,
                             pdFALSE, pdTRUE, portMAX_DELAY);
        /* Wake on acquisition, not one second after the last HTTP request.
         * Peek leaves the first record for collect_batch to validate/drain. */
        app_sample_t pending;
        if (xQueuePeek(state->samples, &pending, portMAX_DELAY) != pdTRUE) continue;
        if (!(xEventGroupGetBits(state->events) & APP_WIFI_READY)) continue;
        unsigned records;
        int64_t oldest_us = 0;
        size_t size = collect_batch(body, sizeof(body), &records, &oldest_us);
        bool delivered = false;
        for (unsigned attempt = 0; records && attempt < 3; ++attempt) {
            // Keep the in-flight batch across a brief Wi-Fi outage. Check age
            // against the oldest record before retrying the identical payload.
            int64_t remaining = APP_MAX_SAMPLE_AGE_US -
                                (esp_timer_get_time() - oldest_us);
            if (remaining <= 0) break;
            EventBits_t bits = xEventGroupWaitBits(state->events, APP_WIFI_READY,
                pdFALSE, pdTRUE, pdMS_TO_TICKS(remaining / 1000));
            if (!(bits & APP_WIFI_READY)) break;
            int64_t started = esp_timer_get_time();
            int status;
            esp_err_t err = app_http_post(client, body, (int)size, &status);
            if (err == ESP_OK && status == 204) {
                if (successful_batches++ % 10 == 0 || previous_failure)
                    ESP_LOGI("CLOUD", "DELIVERED | HTTP:204 records:%u | send:%" PRId64 "ms | batches:%u",
                             records, (esp_timer_get_time() - started) / 1000, successful_batches);
                previous_failure = false;
                delivered = true;
                break;
            }
            previous_failure = true;
            ESP_LOGW("CLOUD", "SEND FAILED | HTTP:%d %s | attempt:%u/3 records:%u",
                     status, esp_err_to_name(err), attempt + 1, records);
            /* Redirects/configuration errors need correction, not infinite retries. */
            if (err == ESP_OK && status >= 300 && status < 500 && status != 408 && status != 429) break;
            if (attempt < 2) vTaskDelay(pdMS_TO_TICKS(250U << attempt));
        }
        if (records && !delivered) {
            atomic_fetch_add(&state->dropped, records);
            ESP_LOGW(TAG, "Dropped %u records after bounded send attempts", records);
        }
    }
}

void app_network_start(app_runtime_t *runtime)
{
    state = runtime;
    esp_err_t err = nvs_flash_init();
    if (err != ESP_OK) {
        /* Do not silently erase provisioned networks when NVS needs recovery. */
        ESP_LOGE(TAG, "NVS init: %s; local sensing continues", esp_err_to_name(err));
        return;
    }
    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());
    esp_sntp_config_t clock = ESP_NETIF_SNTP_DEFAULT_CONFIG(time_servers[0]);
    clock.start = false;
    clock.wait_for_sync = false;
    clock.sync_cb = time_synchronized;
    ESP_ERROR_CHECK(esp_netif_sntp_init(&clock));
    ESP_ERROR_CHECK(esp_event_handler_register(IP_EVENT, ESP_EVENT_ANY_ID, connection_event, NULL));
    ESP_ERROR_CHECK(esp_event_handler_register(WIFI_EVENT, WIFI_EVENT_STA_DISCONNECTED,
                                               connection_event, NULL));
    wifi_cfg_config_t config = WIFI_CFG_DEFAULT_CONFIG();
    config.enable_ap = true;
    config.auto_reconnect = true;
    config.max_retry_per_network = 1;
    config.retry_interval_ms = 1000;
    config.retry_max_interval_ms = 10000;
    config.max_reconnect_attempts = 0;
    config.stop_provisioning_on_connect = true;
    /* Let the browser confirm DHCP success before its hotspot disappears. */
    config.provisioning_teardown_delay_ms = 30000;
    config.http_post_prov_mode = WIFI_HTTP_DISABLED;
    config.http.enable_auth = true;
    config.http.auth_password = APP_PORTAL_PASSWORD;
    config.always_use_ap_defaults = true;
    uint8_t mac[6];
    ESP_ERROR_CHECK(esp_read_mac(mac, ESP_MAC_WIFI_STA));
    snprintf(config.default_ap.ssid, sizeof(config.default_ap.ssid), "Home-%s-%02X%02X",
             APP_ROOM, mac[4], mac[5]);
    snprintf(config.default_ap.password, sizeof(config.default_ap.password), "%s", APP_PORTAL_PASSWORD);
    ESP_ERROR_CHECK(app_portal_register());
    ESP_LOGI(TAG, "SETUP | join %s | open http://192.168.4.1 | use private setup password",
             config.default_ap.ssid);
    err = wifi_cfg_init(&config);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "Wi-Fi init failed: %s; local sensing continues", esp_err_to_name(err));
        return;
    }
    err = esp_wifi_set_ps(WIFI_PS_NONE);
    if (err != ESP_OK) ESP_LOGW(TAG, "Wi-Fi power-save setting: %s", esp_err_to_name(err));
    if (xTaskCreate(recover_startup_clock, "clock_retry", 4096, NULL, 2, NULL) != pdPASS)
        ESP_LOGW("CLOCK", "Clock retry task unavailable. Default SNTP retry remains active.");
    if (strncmp(APP_INFLUX_URL, "https://", 8) || !APP_INFLUX_ORG[0] ||
        !APP_INFLUX_BUCKET[0] || !APP_INFLUX_TOKEN[0]) {
        ESP_LOGW(TAG, "Influx upload disabled: set private HTTPS configuration");
        return;
    }
    if (xTaskCreate(transmit_task, "influx", 12288, NULL, 3, NULL) != pdPASS)
        ESP_ERROR_CHECK(ESP_ERR_NO_MEM);
}
