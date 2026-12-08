#include "AppWiFi.hpp"

#include "esp_wifi_config.h"
#include "esp_event.h"
#include "esp_log.h"

#include "nvs_flash.h"

static const char *TAG = "AppWiFi";

static void WiFiEventHandler(
    void *arg,
    esp_event_base_t event_base,
    int32_t event_id,
    void *event_data)
{
    ESP_LOGI(TAG, "Wi-Fi Config event: %s",
             wifi_cfg_event_name((wifi_cfg_event_t)event_id));
}

namespace AppWiFi
{
    esp_err_t Init()
    {
        esp_err_t err;

        // Initialize NVS
        err = nvs_flash_init();

        if (err == ESP_ERR_NVS_NO_FREE_PAGES ||
            err == ESP_ERR_NVS_NEW_VERSION_FOUND)
        {
            ESP_ERROR_CHECK(nvs_flash_erase());
            err = nvs_flash_init();
        }

        if (err != ESP_OK)
        {
            ESP_LOGE(TAG, "NVS initialization failed: %s",
                     esp_err_to_name(err));
            return err;
        }

        // Create the default event loop
        err = esp_event_loop_create_default();

        if (err != ESP_OK && err != ESP_ERR_INVALID_STATE)
        {
            ESP_LOGE(TAG, "Event loop creation failed: %s",
                     esp_err_to_name(err));
            return err;
        }

        // Register Wi-Fi Config event handler
        err = esp_event_handler_register(
            WIFI_CFG_EVENT,
            ESP_EVENT_ANY_ID,
            WiFiEventHandler,
            nullptr);

        if (err != ESP_OK)
        {
            ESP_LOGE(TAG, "Event registration failed: %s",
                     esp_err_to_name(err));
            return err;
        }

        // Start with the library's documented defaults
        wifi_cfg_config_t config = WIFI_CFG_DEFAULT_CONFIG();

        // Provisioning behavior
        config.provisioning_mode = WIFI_PROV_ON_FAILURE;

        // Keep the SoftAP available
        config.enable_ap = true;
        config.stop_provisioning_on_connect = false;

        // Use the full HTTP interface
        config.http_post_prov_mode = WIFI_HTTP_FULL;

        // Initialize the Wi-Fi Config component
        err = wifi_cfg_init(&config);

        if (err != ESP_OK)
        {
            ESP_LOGE(TAG, "Wi-Fi Config initialization failed: %s",
                     esp_err_to_name(err));
            return err;
        }

        ESP_LOGI(TAG, "Wi-Fi Config initialized");

        // Explicitly start the SoftAP
        err = wifi_cfg_start_ap(nullptr);

        if (err != ESP_OK)
        {
            ESP_LOGE(TAG, "SoftAP startup failed: %s",
                     esp_err_to_name(err));
            return err;
        }

        ESP_LOGI(TAG, "SoftAP startup requested");

        return ESP_OK;
    }
}