#include "app_config.h"
#include "app_logic.h"
#include "app_runtime.h"
#include "esp_log.h"

void app_main(void)
{
    /* Keep warnings/errors; hide routine driver chatter after boot. */
    const char *quiet_tags[] = {"wifi", "wifi_init", "wifi_cfg", "wifi_cfg_net",
        "wifi_cfg_http", "wifi_cfg_webui", "wifi_cfg_dns", "wifi_cfg_ap", "esp_netif_lwip"};
    for (unsigned i = 0; i < sizeof(quiet_tags) / sizeof(quiet_tags[0]); ++i)
        esp_log_level_set(quiet_tags[i], ESP_LOG_WARN);
    static app_runtime_t runtime;
    atomic_init(&runtime.dropped, 0);
    atomic_init(&runtime.invalid, 0);
    atomic_init(&runtime.servo_ready, false);
    atomic_init(&runtime.servo_unlocked, false);
    atomic_init(&runtime.mqtt_ready, false);
    atomic_init(&runtime.buzzer_ready, false);
    atomic_init(&runtime.buzzer_event, 0);
    runtime.samples = xQueueCreate(APP_SAMPLE_QUEUE_LENGTH, sizeof(app_sample_t));
    if (APP_GRAFANA_URL[0] && APP_GRAFANA_TOKEN[0]) {
        runtime.live_samples = xQueueCreate(1, sizeof(app_sample_t));
        ESP_ERROR_CHECK(runtime.live_samples ? ESP_OK : ESP_ERR_NO_MEM);
    }
    runtime.events = xEventGroupCreate();
    ESP_ERROR_CHECK(runtime.samples && runtime.events ? ESP_OK : ESP_ERR_NO_MEM);
    ESP_LOGI("HOME", "ROOM:%s | DEVICE:%s | DHT:%d PIR:%d LIGHT:%d | analog:%d servo:%d",
             APP_ROOM, APP_DEVICE_ID, APP_DHT_PIN, APP_PIR_PIN, APP_LIGHT_PIN,
             APP_LIGHT_ANALOG, APP_ROOM_ID == 3 ? APP_SERVO_PIN : -1);
#if APP_LIGHT_ANALOG
    ESP_LOGI("HOME", "Light GPIO%d | BRIGHT at %d/4095 or higher",
             APP_LIGHT_PIN, APP_LIGHT_THRESHOLD);
#endif
    app_sensors_start(&runtime);
    app_door_start(&runtime);
    /* Wi-Fi/time synchronization never gate local sensor or servo tasks. */
    app_network_start(&runtime);
    app_live_start(&runtime);
}
