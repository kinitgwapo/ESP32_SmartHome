#include "app_config.h"
#include "app_logic.h"
#include "app_runtime.h"
#include "esp_crt_bundle.h"
#include "esp_http_client.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "esp_wifi.h"
#include "freertos/task.h"
#include <inttypes.h>
#include <stdio.h>
#include <string.h>

static void live_task(void *argument)
{
    app_runtime_t *runtime = argument;
    char url[384], auth[384], body[512];
    int n = snprintf(url, sizeof(url), "%s/api/live/push/%s-%s",
                     APP_GRAFANA_URL, APP_GRAFANA_STREAM_PREFIX, APP_ROOM);
    int a = snprintf(auth, sizeof(auth), "Bearer %s", APP_GRAFANA_TOKEN);
    if (n < 0 || (size_t)n >= sizeof(url) || a < 0 || (size_t)a >= sizeof(auth)) {
        ESP_LOGE("LIVE", "Configuration exceeds buffer limits; Influx logging continues");
        vTaskDelete(NULL); return;
    }
    esp_http_client_config_t config = {.url = url, .method = HTTP_METHOD_POST,
        .timeout_ms = 2500, .keep_alive_enable = true,
        .crt_bundle_attach = esp_crt_bundle_attach, .disable_auto_redirect = true};
    esp_http_client_handle_t client = esp_http_client_init(&config);
    if (!client) { ESP_LOGE("LIVE", "HTTP allocation failed"); vTaskDelete(NULL); return; }
    ESP_ERROR_CHECK(esp_http_client_set_header(client, "Authorization", auth));
    ESP_ERROR_CHECK(esp_http_client_set_header(client, "Content-Type", "text/plain"));
    unsigned sent = 0, failures = 0;
    uint32_t last_sequence = 0;
    for (;;) {
        xEventGroupWaitBits(runtime->events, APP_WIFI_READY | APP_TIME_READY,
                             pdFALSE, pdTRUE, portMAX_DELAY);
        app_sample_t sample;
        if (xQueueReceive(runtime->live_samples, &sample, portMAX_DELAY) != pdTRUE) continue;
        if (!sample.timestamp_us || esp_timer_get_time() - sample.acquired_us > 3000000) continue;
        if (!(xEventGroupGetBits(runtime->events) & APP_WIFI_READY)) continue;
        wifi_ap_record_t ap;
        int rssi = esp_wifi_sta_get_ap_info(&ap) == ESP_OK ? ap.rssi : -127;
        int length = app_format_live_record(body, sizeof(body), APP_ROOM, APP_DEVICE_ID, &sample, rssi);
        if (length < 0) continue;
        ESP_ERROR_CHECK(esp_http_client_set_post_field(client, body, length));
        int64_t started = esp_timer_get_time();
        esp_err_t result = esp_http_client_perform(client);
        int status = esp_http_client_get_status_code(client);
        if (result == ESP_OK && status >= 200 && status < 300) {
            if (sent++ % 10 == 0 || failures)
                ESP_LOGI("LIVE", "PUSHED #%" PRIu32 " | HTTP:%d send:%" PRId64 "ms age:%" PRId64 "ms skipped:%" PRIu32,
                         sample.sequence, status, (esp_timer_get_time() - started) / 1000,
                         (esp_timer_get_time() - sample.acquired_us) / 1000,
                         last_sequence ? sample.sequence - last_sequence - 1 : 0);
            last_sequence = sample.sequence;
            failures = 0;
        } else {
            ESP_LOGW("LIVE", "Push failed: HTTP:%d %s; next attempt uses newest sample",
                     status, esp_err_to_name(result));
            if (result == ESP_OK && (status == 401 || status == 403)) {
                ESP_LOGW("LIVE", "Check device token permissions or expiry. Influx logging continues.");
                vTaskDelay(pdMS_TO_TICKS(60000));
                continue;
            }
            if (failures < 4) ++failures;
            vTaskDelay(pdMS_TO_TICKS(500U << failures));
        }
    }
}

void app_live_start(app_runtime_t *runtime)
{
    if (!runtime->live_samples || strncmp(APP_GRAFANA_URL, "https://", 8) || !APP_GRAFANA_TOKEN[0]) {
        ESP_LOGW("LIVE", "Live push disabled; configure private Grafana URL/token"); return;
    }
    if (xTaskCreate(live_task, "grafana_live", 12288, runtime, 3, NULL) != pdPASS)
        ESP_ERROR_CHECK(ESP_ERR_NO_MEM);
}
