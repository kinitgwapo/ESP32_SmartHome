#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"

#include "sys/time.h"
#include "driver/gpio.h"
#include "esp_log.h"

#include "AppSensor.hpp"
#include "dht.h"

namespace app
{
    void AppSensor::sensor_task(void *pvParameters)
    {
        AppSensor *self = static_cast<AppSensor *>(pvParameters);

        TickType_t time_reference = xTaskGetTickCount();

        sensor_data_t sensor_data = {};
        timeval device_timestamp = {};

        while (true)
        {
            dht_read_float_data(DHT_TYPE_DHT11, (gpio_num_t)DHT_DATA_PIN, &sensor_data.humidity, &sensor_data.temperature);

            sensor_data.light = !gpio_get_level((gpio_num_t)LDR_DATA_PIN);
            
            sensor_data.motion = self->is_motion ? true : false;
            if (self->is_motion) self->is_motion = false; // Safe: Typical PIR cannot process the next rising-edge in less than 100 ms

            gettimeofday(&device_timestamp, nullptr);
            sensor_data.sec = device_timestamp.tv_sec + UTC_OFFSET;
            sensor_data.usec = device_timestamp.tv_usec;

            ESP_LOGI("AppSensor", "%.2f C, %.2f H, %d l, %d m", sensor_data.temperature, sensor_data.humidity, sensor_data.light, sensor_data.motion);

            xQueueSend(static_cast<QueueHandle_t>(self->raw_sensor_data_queue), &sensor_data, 0);

            xTaskDelayUntil(&time_reference, pdMS_TO_TICKS(SENSOR_INTERVAL_MS));
        }
    }

    void AppSensor::data_process_task(void *pvParameters)
    {
        AppSensor *self = static_cast<AppSensor *>(pvParameters);

        sensor_data_t sensor_data_new = {};
        sensor_data_t sensor_data_old = {};
        timeval device_timestamp_old = {};

        while (true)
        {
            xQueueReceive(static_cast<QueueHandle_t>(self->raw_sensor_data_queue), &sensor_data_new, portMAX_DELAY);

            if (sensor_data_new.sec < device_timestamp_old.tv_sec)
            {
                sensor_data_new.sec = device_timestamp_old.tv_sec;
            };

            if (sensor_data_new.temperature < self->MIN_TEMP_C || sensor_data_new.temperature > self->MAX_TEMP_C)
            {
                sensor_data_new.temperature = sensor_data_old.temperature;
            };

            if (sensor_data_new.humidity < self->MIN_HUMID_PERCENT || sensor_data_new.humidity > self->MAX_HUMID_PERCENT)
            {
                sensor_data_new.humidity = sensor_data_old.humidity;
            };

            if (sensor_data_new.light != self->MIN_LIGHT_STATE && sensor_data_new.light != self->MAX_LIGHT_STATE)
            {
                sensor_data_new.light = sensor_data_old.light;
            };

            sensor_data_old.temperature = sensor_data_new.temperature;
            sensor_data_old.humidity = sensor_data_new.humidity;
            sensor_data_old.light = sensor_data_new.light;

            device_timestamp_old.tv_sec = sensor_data_new.sec;
            device_timestamp_old.tv_usec = sensor_data_new.usec;

            xQueueSend(static_cast<QueueHandle_t>(self->verified_sensor_data_queue), &sensor_data_new, 0);
        }
    }

    void IRAM_ATTR AppSensor::pir_isr_handler(void *arg)
    {
        is_motion = true;
    }

    void AppSensor::queue_init(void)
    {
        raw_sensor_data_queue = xQueueCreate(RAW_SENSOR_DATA_QUEUE_LENGTH, sizeof(sensor_data_t));
        verified_sensor_data_queue = xQueueCreate(VERIFIED_SENSOR_DATA_QUEUE_LENGTH, sizeof(sensor_data_t));

        if (raw_sensor_data_queue == nullptr || verified_sensor_data_queue == nullptr)
        {
            ESP_LOGI("AppSensor", "Failed to create queue");
            abort();
        }
    }

    void AppSensor::pir_isr_init(void)
    {
        gpio_config_t config =
        {
            .pin_bit_mask = (1ULL << (gpio_num_t)PIR_DATA_PIN),
            .mode = GPIO_MODE_INPUT,
            .pull_up_en = GPIO_PULLUP_DISABLE,
            .pull_down_en = GPIO_PULLDOWN_ENABLE,
            .intr_type = GPIO_INTR_POSEDGE
        };

        ESP_ERROR_CHECK(gpio_config(&config));
        ESP_ERROR_CHECK(gpio_install_isr_service(0));
        ESP_ERROR_CHECK(gpio_isr_handler_add(gpio_num_t(PIR_DATA_PIN), pir_isr_handler, nullptr));
    }

    void AppSensor::init(void)
    {
        queue_init();
        pir_isr_init();

        BaseType_t result = xTaskCreatePinnedToCore(sensor_task, "sensor", 4096, this, 3, nullptr, 1);
        if (result != pdPASS)
        {
            ESP_LOGI("AppSensor", "Failed to create sensor_task");
            abort();
        }

        result = xTaskCreatePinnedToCore(data_process_task, "sensor", 4096, this, 3, nullptr, 1);
        if (result != pdPASS)
        {
            ESP_LOGI("AppSensor", "Failed to create data_process_task");
            abort();
        }
    }

    void AppSensor::ldr_sensor(uint8_t *light)
    {
    }
}
