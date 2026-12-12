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

        xTaskCreate(transmit_task, "transmit", 4096, this, 3, nullptr);
    }

    void AppWiFi::transmit_task(void *pvParameters)
    {
        AppWiFi *self = static_cast<AppWiFi *>(pvParameters);

        AppSensor::sensor_data_t sensor_data_new = {};
        AppSensor::sensor_data_t sensor_data_old = {};

        esp_http_client_config_t cfg =
        {
            .url = influxDB_credentials::URL,
            .method = HTTP_METHOD_POST,
            .timeout_ms        = 10000,
            .keep_alive_enable = true,
        };
        cfg.crt_bundle_attach = esp_crt_bundle_attach;

        self->client = esp_http_client_init(&cfg);
        if () 

        self->transmit_status = true;

        while (true)
        {
            if (wifi_cfg_is_connected())
            {
                if (self->transmit_status == true)
                {
                    xQueueReceive(static_cast<QueueHandle_t>(self->verified_queue), &sensor_data_new, portMAX_DELAY);

                    sensor_data_old.temperature = sensor_data_new.temperature;
                    sensor_data_old.humidity = sensor_data_new.humidity;
                    sensor_data_old.light = sensor_data_new.light;
                    sensor_data_old.motion = sensor_data_new.motion;

                    
                    self->transmit_status = esp_http_client_get_status_code();
                }
            }
        }
    }
}