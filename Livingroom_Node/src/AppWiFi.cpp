#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#include "esp_http_client.h"
#include "esp_crt_bundle.h"
#include "esp_wifi_config.h"
#include "esp_netif_sntp.h"
#include "nvs_flash.h"
#include "esp_log.h"

#include "AppWiFi.hpp"
#include "AppSensor.hpp"
#include "influxDB_credentials.hpp"

namespace app
{
    esp_err_t AppWiFi::wifi_init(void)
    {
        esp_err_t err = nvs_flash_init();

        if (err == ESP_ERR_NVS_NO_FREE_PAGES ||
            err == ESP_ERR_NVS_NEW_VERSION_FOUND)
        {
            ESP_ERROR_CHECK(nvs_flash_erase());
            err = nvs_flash_init();
        }

        if (err != ESP_OK)
            return err;

        wifi_cfg_config_t config = WIFI_CFG_DEFAULT_CONFIG();

        config.provisioning_mode = WIFI_PROV_ON_FAILURE;
        config.enable_ap = true;
        config.stop_provisioning_on_connect = false;
        config.http_post_prov_mode = WIFI_HTTP_FULL;

        err = wifi_cfg_init(&config);
        if (err != ESP_OK)
            return err;

        err = wifi_cfg_start_ap(nullptr);
        if (err != ESP_OK)
            return err;

        return ESP_OK;
    }

    void AppWiFi::time_sync(void)
    {
        while (wifi_cfg_wait_connected(10000) != ESP_OK);

        esp_sntp_config_t sntp_config = ESP_NETIF_SNTP_DEFAULT_CONFIG("pool.ntp.org");
        ESP_ERROR_CHECK(esp_netif_sntp_init(&sntp_config));

        while (esp_netif_sntp_sync_wait(pdMS_TO_TICKS(10)) != ESP_OK)
        {
            ESP_LOGI("AppWiFi", "UTC synchronization failed. Retrying...");
            vTaskDelay(pdMS_TO_TICKS(2000));
        }
    }

    void AppWiFi::queue_init(void)
    {
        BaseType_t result = xTaskCreate(transmit_task, "transmit", 10240, this, 3, nullptr);
        if (result != pdPASS)
        {
            ESP_LOGI("AppWiFi", "Failed to create queue");
            abort();
        }
    }

    void AppWiFi::transmit_task(void *pvParameters)
    {
        AppWiFi *self = static_cast<AppWiFi *>(pvParameters);

        AppSensor::sensor_data_t sensor_data_new = {};
        AppSensor::sensor_data_t sensor_data_old = {};

        static char s_url[256];
        static char s_auth[300];

        snprintf(s_url, sizeof(s_url), "%s/api/v2/write?org=%s&bucket=%s&precision=us", influxDB_credentials::URL, influxDB_credentials::ORG, influxDB_credentials::BUCKET);
        snprintf(s_auth, sizeof(s_auth), "Token %s", influxDB_credentials::TOKEN);

        esp_http_client_config_t cfg = {};
        cfg.url               = s_url,
        cfg.method            = HTTP_METHOD_POST,
        cfg.timeout_ms        = 10000,
        cfg.keep_alive_enable = true,
        cfg.crt_bundle_attach = esp_crt_bundle_attach;

        self->client = esp_http_client_init(&cfg);
        if (self->client == nullptr)
        {
            ESP_LOGE("AppWiFi", "Failed to initialize HTTP Client");
            abort();
        }

        esp_http_client_handle_t client = static_cast<esp_http_client_handle_t>(self->client);
        esp_http_client_set_header(client, "Authorization", s_auth);
        esp_http_client_set_header(client, "Content-Type", "text/plain; charset=utf-8");

        self->transmit_status = true;

        while (true)
        {
            if (!wifi_cfg_is_connected())
            {
                vTaskDelay(pdMS_TO_TICKS(1000));
                continue;
            }

            // pick the sample: a fresh one normally, the failed one when retrying
            const AppSensor::sensor_data_t *sample;

            if (self->transmit_status)
            {
                if (xQueueReceive(static_cast<QueueHandle_t>(self->verified_queue),
                                &sensor_data_new, portMAX_DELAY) != pdTRUE)
                    continue;
                sample = &sensor_data_new;
            }
            else
            {
                sample = &sensor_data_old;
            }

            int64_t device_time_ms = (int64_t)sample->sec * 1000LL + sample->usec / 1000;

            char body[192];
            int n = snprintf(body, sizeof(body),
                            "environment,room=%s,device_id=%s "
                            "temperature=%.1f,humidity=%.1f,motion=%di,light=%di,device_time=%lldi",
                            influxDB_credentials::ROOM, influxDB_credentials::DEVICE_ID,
                            (double)sample->temperature, (double)sample->humidity,
                            (int)sample->motion, (int)sample->light,
                            (long long)device_time_ms);

            if (n <= 0 || n >= (int)sizeof(body))
            {
                ESP_LOGE("AppWiFi", "line protocol buffer overflow, dropping sample");
                self->transmit_status = true;
                continue;
            }

            esp_http_client_set_post_field(client, body, n);          // n, not sizeof(body)
            esp_err_t result = esp_http_client_perform(client);
            int status = esp_http_client_get_status_code(client);

            if (result == ESP_OK && status == 204)
            {
                self->transmit_status = true;                          // delivered
            }
            else if (result == ESP_OK && status >= 400 && status < 500 && status != 429)
            {
                // server rejected the line itself, so retrying can never work
                ESP_LOGE("AppWiFi", "rejected with HTTP %d, dropping sample", status);
                self->transmit_status = true;
            }
            else
            {
                ESP_LOGW("AppWiFi", "send failed: %s, status=%d", esp_err_to_name(result), status);

                if (sample == &sensor_data_new)
                    sensor_data_old = sensor_data_new;                 // keep it for the retry

                self->transmit_status = false;
                vTaskDelay(pdMS_TO_TICKS(2000));                       // back off, then retry
            }
        }
    }
}