#include "app_config.h"
#include "app_logic.h"
#include "app_runtime.h"
#include "esp_crt_bundle.h"
#include "esp_event.h"
#include "esp_http_client.h"
#include "esp_log.h"
#include "esp_mac.h"
#include "esp_netif.h"
#include "esp_netif_sntp.h"
#include "esp_timer.h"
#include "esp_wifi.h"
#include "esp_wifi_config.h"
#include "freertos/task.h"
#include "nvs_flash.h"
#include <inttypes.h>
#include <stdio.h>
#include <string.h>

static const char *TAG = "network";
static app_runtime_t *state;

static void time_synchronized(struct timeval *time)
{
    if (time->tv_sec >= 1700000000) {
        xEventGroupSetBits(state->events, APP_TIME_READY);
        ESP_LOGI(TAG, "UTC synchronized; timestamped upload enabled");
    }
}

static void connection_event(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    (void)arg;
    (void)data;
    if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        xEventGroupSetBits(state->events, APP_WIFI_READY);
        ESP_LOGI(TAG, "Wi-Fi has IP; requesting time synchronization");
        esp_err_t err = esp_netif_sntp_start();
        if (err != ESP_OK) ESP_LOGW(TAG, "SNTP start: %s", esp_err_to_name(err));
    } else if ((base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) ||
               (base == IP_EVENT && id == IP_EVENT_STA_LOST_IP)) {
        xEventGroupClearBits(state->events, APP_WIFI_READY);
        ESP_LOGW(TAG, "Wi-Fi offline; sensing continues, reconnect is automatic");
    }
}

static size_t collect_batch(char *body, size_t capacity, unsigned *records)
{
    size_t used = 0;
    *records = 0;
    wifi_ap_record_t access_point = {0};
    int rssi = esp_wifi_sta_get_ap_info(&access_point) == ESP_OK ? access_point.rssi : -127;
    app_sample_t sample;
    while (*records < APP_BATCH_SIZE &&
           xQueueReceive(state->samples, &sample, 0) == pdTRUE) {
        if (!sample.timestamp_us ||
            esp_timer_get_time() - sample.acquired_us > APP_MAX_SAMPLE_AGE_US) {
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
    for (;;) {
        xEventGroupWaitBits(state->events, APP_WIFI_READY | APP_TIME_READY,
                             pdFALSE, pdTRUE, portMAX_DELAY);
        unsigned records;
        size_t size = collect_batch(body, sizeof(body), &records);
        bool delivered = false;
        for (unsigned attempt = 0; records && attempt < 3; ++attempt) {
            if (!(xEventGroupGetBits(state->events) & APP_WIFI_READY)) break;
            ESP_ERROR_CHECK(esp_http_client_set_post_field(client, body, size));
            int64_t started = esp_timer_get_time();
            esp_err_t err = esp_http_client_perform(client);
            int status = esp_http_client_get_status_code(client);
            ESP_LOGI(TAG, "HTTP status=%d result=%s records=%u duration_us=%" PRId64,
                     status, esp_err_to_name(err), records, esp_timer_get_time() - started);
            if (err == ESP_OK && status == 204) {
                delivered = true;
                break;
            }
            /* Redirects/configuration errors need correction, not infinite retries. */
            if (err == ESP_OK && status >= 300 && status < 500 && status != 429) break;
            vTaskDelay(pdMS_TO_TICKS(250U << attempt));
        }
        if (records && !delivered) {
            atomic_fetch_add(&state->dropped, records);
            ESP_LOGW(TAG, "Dropped %u records after bounded send attempts", records);
        }
        vTaskDelay(pdMS_TO_TICKS(APP_UPLOAD_INTERVAL_MS));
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
    esp_sntp_config_t clock = ESP_NETIF_SNTP_DEFAULT_CONFIG("pool.ntp.org");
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
    config.retry_interval_ms = 1000;
    config.retry_max_interval_ms = 10000;
    config.max_reconnect_attempts = 0;
    config.stop_provisioning_on_connect = true;
    config.http_post_prov_mode = WIFI_HTTP_DISABLED;
    config.http.enable_auth = true;
    config.http.auth_password = APP_PORTAL_PASSWORD;
    config.always_use_ap_defaults = true;
    uint8_t mac[6];
    ESP_ERROR_CHECK(esp_read_mac(mac, ESP_MAC_WIFI_STA));
    snprintf(config.default_ap.ssid, sizeof(config.default_ap.ssid), "Home-%s-%02X%02X",
             APP_ROOM, mac[4], mac[5]);
    snprintf(config.default_ap.password, sizeof(config.default_ap.password), "%s", APP_PORTAL_PASSWORD);
    err = wifi_cfg_init(&config);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "Wi-Fi init failed: %s; local sensing continues", esp_err_to_name(err));
        return;
    }
    err = esp_wifi_set_ps(WIFI_PS_NONE);
    if (err != ESP_OK) ESP_LOGW(TAG, "Wi-Fi power-save setting: %s", esp_err_to_name(err));
    if (strncmp(APP_INFLUX_URL, "https://", 8) || !APP_INFLUX_ORG[0] ||
        !APP_INFLUX_BUCKET[0] || !APP_INFLUX_TOKEN[0]) {
        ESP_LOGW(TAG, "Influx upload disabled: set private HTTPS configuration");
        return;
    }
    if (xTaskCreate(transmit_task, "influx", 12288, NULL, 3, NULL) != pdPASS)
        ESP_ERROR_CHECK(ESP_ERR_NO_MEM);
}
