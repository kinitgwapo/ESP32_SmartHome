#include "app_config.h"
#include "app_dht.h"
#include "app_logic.h"
#include "app_runtime.h"
#include "driver/gpio.h"
#include "esp_adc/adc_oneshot.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "esp_system.h"
#include "freertos/task.h"
#include <inttypes.h>
#include <math.h>
#include <sys/time.h>

static const char *TAG = "sensors";
static TaskHandle_t input_task_handle;
#if APP_LIGHT_ANALOG
static adc_oneshot_unit_handle_t adc;
static adc_channel_t light_channel;
#endif

static void motion_interrupt(void *unused)
{
    (void)unused;
    BaseType_t wake = pdFALSE;
    vTaskNotifyGiveFromISR(input_task_handle, &wake);
    if (wake) portYIELD_FROM_ISR();
}

static void input_task(void *unused)
{
    (void)unused;
    for (;;) {
        uint32_t edges = ulTaskNotifyTake(pdTRUE, portMAX_DELAY);
        ESP_LOGI("PIR", "%s | %s | edges:%" PRIu32,
                 APP_ROOM, gpio_get_level(APP_PIR_PIN) ? "MOTION" : "CLEAR", edges);
    }
}

static void sensor_task(void *argument)
{
    app_runtime_t *runtime = argument;
    TickType_t next;
    uint32_t sequence = 0;
    bool dht_was_valid = true;
    /* DHT11 requires a power-up settling period. This yields only this task. */
    vTaskDelay(pdMS_TO_TICKS(1000));
    next = xTaskGetTickCount();
    for (;;) {
        int64_t started = esp_timer_get_time();
        app_sample_t sample = {.temperature = NAN, .humidity = NAN};
        esp_err_t result = app_dht_read(&sample.temperature, &sample.humidity);
        sample.dht_valid = result == ESP_OK;
        sample.temperature_valid = isfinite(sample.temperature);
        sample.humidity_valid = isfinite(sample.humidity);
        if (!sample.dht_valid) {
            atomic_fetch_add(&runtime->invalid, 1);
            if (result != ESP_ERR_INVALID_RESPONSE && (dht_was_valid || sequence % 10 == 0))
                ESP_LOGW("DHT", "NO DATA | %s | check DATA GPIO%d, power and pull-up",
                         esp_err_to_name(result), APP_DHT_PIN);
        } else if (!dht_was_valid) {
            ESP_LOGI("DHT", "Sensor recovered; valid temperature and humidity received");
        }
        dht_was_valid = sample.dht_valid;
#if APP_LIGHT_ANALOG
        sample.light_valid = adc_oneshot_read(adc, light_channel,
                                              &sample.light_raw) == ESP_OK;
        sample.light = sample.light_raw >= APP_LIGHT_THRESHOLD;
#else
        sample.light_raw = gpio_get_level(APP_LIGHT_PIN);
        sample.light_valid = true;
        sample.light = sample.light_raw == APP_LIGHT_ACTIVE_LEVEL;
#endif
        if (!sample.light_valid) {
            atomic_fetch_add(&runtime->invalid, 1);
            ESP_LOGW(TAG, "Light ADC read rejected");
        }
        sample.motion = gpio_get_level(APP_PIR_PIN) != 0;
        sample.servo_ready = atomic_load(&runtime->servo_ready);
        sample.servo_unlocked = atomic_load(&runtime->servo_unlocked);
        sample.mqtt_ready = atomic_load(&runtime->mqtt_ready);
        sample.buzzer_ready = atomic_load(&runtime->buzzer_ready);
        sample.buzzer_event = atomic_load(&runtime->buzzer_event);
        sample.acquired_us = esp_timer_get_time();
        struct timeval now;
        if (xEventGroupGetBits(runtime->events) & APP_TIME_READY) {
            gettimeofday(&now, NULL);
            sample.timestamp_us = (int64_t)now.tv_sec * 1000000 + now.tv_usec;
        }
        sample.sequence = ++sequence;
        sample.dropped = atomic_load(&runtime->dropped);
        sample.invalid = atomic_load(&runtime->invalid);
        if (runtime->live_samples) xQueueOverwrite(runtime->live_samples, &sample);
        if (xQueueSend(runtime->samples, &sample, 0) != pdTRUE) {
            app_sample_t discarded;
            /* One producer: discard the oldest queued record, not the newest. */
            if (xQueueReceive(runtime->samples, &discarded, 0) == pdTRUE)
                atomic_fetch_add(&runtime->dropped, 1);
            if (xQueueSend(runtime->samples, &sample, 0) != pdTRUE)
                atomic_fetch_add(&runtime->dropped, 1);
        }
        char display[128];
        if (app_format_sample(display, sizeof(display), &sample) > 0)
            ESP_LOGI("READ", "%s", display);
        if (sequence == 1 || sequence % 10 == 0) {
            EventBits_t bits = xEventGroupGetBits(runtime->events);
            const char *network = !(bits & APP_WIFI_READY) ? "OFFLINE" :
                                  !(bits & APP_TIME_READY) ? "SYNCING CLOCK" : "READY";
            ESP_LOGI("HEALTH", "NET:%s | queue:%u/%d | dropped:%u invalid:%u | read:%" PRId64 "ms stack:%uB",
                     network, (unsigned)uxQueueMessagesWaiting(runtime->samples), APP_SAMPLE_QUEUE_LENGTH,
                     (unsigned)atomic_load(&runtime->dropped), (unsigned)atomic_load(&runtime->invalid),
                     (esp_timer_get_time() - started) / 1000, (unsigned)uxTaskGetStackHighWaterMark(NULL));
            ESP_LOGI("MEM", "free:%uB minimum:%uB", (unsigned)esp_get_free_heap_size(),
                     (unsigned)esp_get_minimum_free_heap_size());
        }
        xTaskDelayUntil(&next, pdMS_TO_TICKS(APP_SAMPLE_INTERVAL_MS));
    }
}

void app_sensors_start(app_runtime_t *runtime)
{
    ESP_ERROR_CHECK(app_dht_init(APP_DHT_PIN));
    gpio_config_t pir = {.pin_bit_mask = 1ULL << APP_PIR_PIN,
        .mode = GPIO_MODE_INPUT, .pull_down_en = GPIO_PULLDOWN_ENABLE,
        .intr_type = GPIO_INTR_ANYEDGE};
    ESP_ERROR_CHECK(gpio_config(&pir));
#if APP_LIGHT_ANALOG
    adc_unit_t unit_id;
    ESP_ERROR_CHECK(adc_oneshot_io_to_channel(APP_LIGHT_PIN, &unit_id, &light_channel));
    ESP_ERROR_CHECK(unit_id == ADC_UNIT_1 ? ESP_OK : ESP_ERR_INVALID_ARG);
    adc_oneshot_unit_init_cfg_t unit = {.unit_id = ADC_UNIT_1};
    ESP_ERROR_CHECK(adc_oneshot_new_unit(&unit, &adc));
    adc_oneshot_chan_cfg_t channel = {.atten = ADC_ATTEN_DB_12,
        .bitwidth = ADC_BITWIDTH_12};
    ESP_ERROR_CHECK(adc_oneshot_config_channel(adc, light_channel, &channel));
#else
    gpio_config_t light = {.pin_bit_mask = 1ULL << APP_LIGHT_PIN,
        .mode = GPIO_MODE_INPUT};
    ESP_ERROR_CHECK(gpio_config(&light));
#endif
    if (xTaskCreatePinnedToCore(input_task, "motion", 3072, NULL, 6,
                                &input_task_handle, 1) != pdPASS) ESP_ERROR_CHECK(ESP_ERR_NO_MEM);
    ESP_ERROR_CHECK(gpio_install_isr_service(0));
    ESP_ERROR_CHECK(gpio_isr_handler_add(APP_PIR_PIN, motion_interrupt, NULL));
    if (xTaskCreatePinnedToCore(sensor_task, "sensors", 4096, runtime, 4,
                                NULL, 1) != pdPASS) ESP_ERROR_CHECK(ESP_ERR_NO_MEM);
}
