#include "app_config.h"
#include "app_logic.h"
#include "app_runtime.h"
#include "esp_log.h"

void app_main(void)
{
    static app_runtime_t runtime;
    atomic_init(&runtime.dropped, 0);
    atomic_init(&runtime.invalid, 0);
    runtime.samples = xQueueCreate(APP_SAMPLE_QUEUE_LENGTH, sizeof(app_sample_t));
    runtime.events = xEventGroupCreate();
    ESP_ERROR_CHECK(runtime.samples && runtime.events ? ESP_OK : ESP_ERR_NO_MEM);
    ESP_LOGI("main", "room=%s device=%s DHT=%d PIR=%d light=%d analog=%d servo=%d",
             APP_ROOM, APP_DEVICE_ID, APP_DHT_PIN, APP_PIR_PIN, APP_LIGHT_PIN,
             APP_LIGHT_ANALOG, APP_ROOM_ID == 3 ? APP_SERVO_PIN : -1);
    app_sensors_start(&runtime);
    app_door_start(&runtime);
    /* Wi-Fi/time synchronization never gate local sensor or servo tasks. */
    app_network_start(&runtime);
}
