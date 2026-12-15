#include "app_config.h"
#include "app_runtime.h"

#if APP_ROOM_ID == 3
#include "app_logic.h"
#include "driver/ledc.h"
#include "driver/gpio.h"
#include "esp_crt_bundle.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/task.h"
#include "mqtt_client.h"
#include <inttypes.h>
#include <string.h>

static const char *TAG = "door";
static QueueHandle_t commands;
static TaskHandle_t mqtt_manager_handle;
static TaskHandle_t buzzer_handle;
static esp_mqtt_client_handle_t client;
static app_runtime_t *door_runtime;
static atomic_bool connected;
#define MQTT_CONNECTED_NOTIFY BIT0
#define POSITION_NOTIFY BIT1

/* The GPIO drives a transistor base through a resistor. The buzzer uses 5 V. */
static void buzzer_task(void *unused)
{
    (void)unused;
    int64_t allow_demo = 0;
    for (;;) {
        uint32_t events = 0;
        xTaskNotifyWait(0, UINT32_MAX, &events, portMAX_DELAY);
        bool demo = !(events & 15);
        if (demo && esp_timer_get_time() < allow_demo) continue;
        if (demo) allow_demo = esp_timer_get_time() + 8000000;
        unsigned code = demo ? events : events & 15;
        atomic_store(&door_runtime->buzzer_event, code);
        ESP_LOGI("BUZZER", "%s | GPIO%d | event=%u", demo ? "DEMO 36 C" : "TEMP ALERT",
                 APP_BUZZER_PIN, code);
        unsigned pulses = demo ? 3 : 5;
        for (unsigned i = 0; i < pulses; ++i) {
            ESP_ERROR_CHECK(gpio_set_level(APP_BUZZER_PIN, 1));
            vTaskDelay(pdMS_TO_TICKS(demo ? 250 : 500));
            ESP_ERROR_CHECK(gpio_set_level(APP_BUZZER_PIN, 0));
            vTaskDelay(pdMS_TO_TICKS(250));
        }
        atomic_store(&door_runtime->buzzer_event, 0);
        ESP_LOGI("BUZZER", "OFF after %u pulses", pulses);
    }
}

static void publish_position(void)
{
    if (client) esp_mqtt_client_enqueue(client, APP_STATE_TOPIC,
        atomic_load(&door_runtime->servo_unlocked) ? "UNLOCKED" : "LOCKED", 0, 1, true, true);
}

static int64_t set_position(bool open)
{
    unsigned pulse = open ? APP_SERVO_UNLOCK_US : APP_SERVO_LOCK_US;
    uint32_t duty = (uint32_t)((uint64_t)pulse * (1U << 14) / 20000U);
    ESP_ERROR_CHECK(ledc_set_duty(LEDC_LOW_SPEED_MODE, LEDC_CHANNEL_0, duty));
    ESP_ERROR_CHECK(ledc_update_duty(LEDC_LOW_SPEED_MODE, LEDC_CHANNEL_0));
    int64_t applied_at = esp_timer_get_time();
    atomic_store(&door_runtime->servo_unlocked, open);
    atomic_store(&door_runtime->servo_ready, true);
    /* Even outbox enqueue can wait for an MQTT mutex: keep it off this task. */
    if (mqtt_manager_handle) xTaskNotify(mqtt_manager_handle, POSITION_NOTIFY, eSetBits);
    ESP_LOGI(TAG, "PWM target=%s pulse_us=%u", open ? "UNLOCKED" : "LOCKED", pulse);
    return applied_at;
}

static void door_task(void *unused)
{
    (void)unused;
    app_door_state_t door = {0};
    set_position(false);
    for (;;) {
        int64_t now = esp_timer_get_time();
        if (app_door_update(&door, now, false, APP_UNLOCK_DURATION_US))
            set_position(door.unlocked);
        TickType_t wait = portMAX_DELAY;
        if (door.unlocked)
            wait = pdMS_TO_TICKS((door.deadline_us - now + 999) / 1000);
        int64_t requested_at;
        if (xQueueReceive(commands, &requested_at, wait) != pdTRUE) continue;
        now = esp_timer_get_time();
        if (now - requested_at > 2000000) {
            ESP_LOGW(TAG, "Ignored stale queued command");
            continue;
        }
        if (app_door_update(&door, now, true, APP_UNLOCK_DURATION_US)) {
            int64_t applied_at = set_position(door.unlocked);
            ESP_LOGI(TAG, "Command-to-PWM scheduling_us=%" PRId64, applied_at - requested_at);
        } else {
            ESP_LOGI(TAG, "Already unlocked; original return deadline unchanged");
        }
    }
}

static void mqtt_event(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    (void)arg;
    (void)base;
    esp_mqtt_event_handle_t event = data;
    if (id == MQTT_EVENT_CONNECTED) {
        atomic_store(&door_runtime->buzzer_ready, false);
        atomic_store(&connected, true);
        atomic_store(&door_runtime->mqtt_ready, false);
        xTaskNotify(mqtt_manager_handle, MQTT_CONNECTED_NOTIFY, eSetBits);
    } else if (id == MQTT_EVENT_DISCONNECTED) {
        atomic_store(&door_runtime->buzzer_ready, false);
        atomic_store(&connected, false);
        atomic_store(&door_runtime->mqtt_ready, false);
        ESP_LOGW(TAG, "MQTT disconnected; automatic reconnect enabled");
    } else if (id == MQTT_EVENT_SUBSCRIBED) {
        // An MQTT 3 SUBACK can explicitly refuse the requested subscription.
        bool reply = atomic_load(&connected) && event->data && event->data_len == 2;
        bool door = reply && (uint8_t)event->data[0] < 0x80;
        bool alarm = reply && (uint8_t)event->data[1] < 0x80;
        atomic_store(&door_runtime->mqtt_ready, door);
        atomic_store(&door_runtime->buzzer_ready, alarm);
        if (door) ESP_LOGI(TAG, "MQTT command subscription acknowledged");
        if (alarm) ESP_LOGI("BUZZER", "Temperature subscription acknowledged");
        if (!door || !alarm) ESP_LOGW(TAG, "Subscription failed | door=%d alarm=%d", door, alarm);
    } else if (id == MQTT_EVENT_DATA) {
        if (event->topic && event->topic_len == sizeof(APP_ALARM_TOPIC) - 1 &&
            !memcmp(event->topic, APP_ALARM_TOPIC, sizeof(APP_ALARM_TOPIC) - 1)) {
            unsigned code = app_alarm_event(event->data, event->data_len, event->total_data_len,
                                             event->current_data_offset, event->retain);
            if (code) xTaskNotify(buzzer_handle, code, eSetBits);
            else ESP_LOGW("BUZZER", "Rejected malformed or retained alarm");
            return;
        }
        if (!app_unlock_valid(event->topic, event->topic_len, event->data,
            event->data_len, event->total_data_len, event->current_data_offset,
            event->retain, APP_COMMAND_TOPIC)) {
            ESP_LOGW(TAG, "Rejected topic/payload, retained command or message fragment");
            return;
        }
        int64_t requested_at = esp_timer_get_time();
        if (xQueueSend(commands, &requested_at, 0) != pdTRUE)
            ESP_LOGW(TAG, "Command queue full; ignored duplicate/burst command");
    } else if (id == MQTT_EVENT_ERROR) {
        ESP_LOGW(TAG, "MQTT transport error; check URI, TLS, credentials and connectivity");
    }
}

static void mqtt_manager(void *argument)
{
    app_runtime_t *runtime = argument;
    xEventGroupWaitBits(runtime->events, APP_WIFI_READY | APP_TIME_READY,
                         pdFALSE, pdTRUE, portMAX_DELAY);
    esp_mqtt_client_config_t config = {
        .broker.address.uri = APP_MQTT_URI,
        .broker.verification.crt_bundle_attach = esp_crt_bundle_attach,
        .credentials.username = APP_MQTT_USERNAME[0] ? APP_MQTT_USERNAME : NULL,
        .credentials.authentication.password = APP_MQTT_PASSWORD[0] ? APP_MQTT_PASSWORD : NULL,
        .network.reconnect_timeout_ms = 2000,
        .network.timeout_ms = 3000,
        .session.keepalive = 15,
    };
    // Keep the notification target alive even if allocation fails at boot.
    for (;;) {
        client = esp_mqtt_client_init(&config);
        if (client && esp_mqtt_client_register_event(client, ESP_EVENT_ANY_ID,
                mqtt_event, NULL) == ESP_OK && esp_mqtt_client_start(client) == ESP_OK)
            break;
        if (client) esp_mqtt_client_destroy(client);
        client = NULL;
        ESP_LOGW(TAG, "MQTT startup failed; retrying in 10 seconds");
        vTaskDelay(pdMS_TO_TICKS(10000));
    }
    for (;;) {
        uint32_t notifications = 0;
        // A lost SUBACK need not wait for the next Wi-Fi disconnect.
        bool waiting = atomic_load(&connected) && (!atomic_load(&runtime->mqtt_ready) ||
                                                   !atomic_load(&runtime->buzzer_ready));
        BaseType_t notified = xTaskNotifyWait(0, UINT32_MAX, &notifications,
            waiting ? pdMS_TO_TICKS(10000) : portMAX_DELAY);
        if (!atomic_load(&connected)) continue;
        if ((notifications & MQTT_CONNECTED_NOTIFY) ||
            (!notified && waiting)) {
            static const esp_mqtt_topic_t topics[] = {
                {.filter = APP_COMMAND_TOPIC, .qos = 1}, {.filter = APP_ALARM_TOPIC, .qos = 1}
            };
            int message = esp_mqtt_client_subscribe_multiple(client, topics, 2);
            if (message < 0) ESP_LOGW(TAG, "Subscribe failed; retrying in 10 seconds");
            else ESP_LOGI(TAG, "Requested door and temperature subscriptions");
        }
        if (notified) publish_position();
    }
}

void app_door_start(app_runtime_t *runtime)
{
    door_runtime = runtime;
    ESP_ERROR_CHECK(gpio_set_level(APP_BUZZER_PIN, 0));
    ESP_ERROR_CHECK(gpio_set_direction(APP_BUZZER_PIN, GPIO_MODE_OUTPUT));
    if (xTaskCreate(buzzer_task, "buzzer", 3072, NULL, 3, &buzzer_handle) != pdPASS)
        ESP_ERROR_CHECK(ESP_ERR_NO_MEM);
    ledc_timer_config_t timer = {.speed_mode = LEDC_LOW_SPEED_MODE,
        .duty_resolution = LEDC_TIMER_14_BIT, .timer_num = LEDC_TIMER_0,
        .freq_hz = 50, .clk_cfg = LEDC_AUTO_CLK};
    ESP_ERROR_CHECK(ledc_timer_config(&timer));
    ledc_channel_config_t channel = {.gpio_num = APP_SERVO_PIN,
        .speed_mode = LEDC_LOW_SPEED_MODE, .channel = LEDC_CHANNEL_0,
        .timer_sel = LEDC_TIMER_0};
    ESP_ERROR_CHECK(ledc_channel_config(&channel));
    commands = xQueueCreate(1, sizeof(int64_t));
    ESP_ERROR_CHECK(commands ? ESP_OK : ESP_ERR_NO_MEM);
    if (strncmp(APP_MQTT_URI, "mqtts://", 8) ||
        strstr(APP_TOPIC_NAMESPACE, "replace-with")) {
        ESP_LOGW(TAG, "MQTT disabled: configure TLS URI and a unique group topic");
    } else {
        /* Publish the handle before the servo task can send notifications. */
        if (xTaskCreate(mqtt_manager, "mqtt_setup", 4096, runtime, 3,
                        &mqtt_manager_handle) != pdPASS) ESP_ERROR_CHECK(ESP_ERR_NO_MEM);
    }
    if (xTaskCreatePinnedToCore(door_task, "servo", 4096, NULL, 5, NULL, 1) != pdPASS)
        ESP_ERROR_CHECK(ESP_ERR_NO_MEM);
}
#else
void app_door_start(app_runtime_t *runtime) { (void)runtime; }
#endif
