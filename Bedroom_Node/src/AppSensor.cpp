#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"

#include "sys/time.h"
#include "driver/gpio.h"

#include "AppSensor.hpp"

namespace app
{
    void AppSensor::sensor_task(void *pvParameters)
    {
        AppSensor *self = static_cast<AppSensor *>(pvParameters);

        TickType_t time_reference = xTaskGetTickCount();

        sensor_data_t sensor_data;
        timeval device_timestamp = {};

        while (true)
        {
            self->dht_sensor(&sensor_data.temperature, &sensor_data.humidity);
            self->ldr_sensor(&sensor_data.light);

            sensor_data.motion = self->is_motion ? true : false;

            gettimeofday(&device_timestamp, nullptr);
            sensor_data.sec = device_timestamp.tv_sec + UTC_OFFSET;
            sensor_data.usec = device_timestamp.tv_usec;

            if (self->is_motion) self->is_motion = false; // Safe: Typical PIR cannot process the next rising-edge in less than 100 ms

            xQueueSend(static_cast<QueueHandle_t>(self->raw_sensor_data_queue), &sensor_data, 0);

            xTaskDelayUntil(&time_reference, pdMS_TO_TICKS(SENSOR_INTERVAL_MS));
        }
    }

    void AppSensor::data_process_task(void *pvParameters)
    {
        AppSensor *self = static_cast<AppSensor *>(pvParameters);

        sensor_data_t sensor_data;
        timeval device_timestamp_old = {};

        while (true)
        {
            xQueueReceive(static_cast<QueueHandle_t>(self->raw_sensor_data_queue), &sensor_data, portMAX_DELAY);

            if (sensor_data.sec < device_timestamp_old.tv_sec) continue;

            if (sensor_data.temperature < self->MIN_TEMP_C || sensor_data.temperature > self->MAX_TEMP_C) continue;

            if (sensor_data.humidity < self->MIN_HUMID_PERCENT || sensor_data.humidity > self->MAX_HUMID_PERCENT) continue;

            if (sensor_data.light != self->MIN_LDR_STATE || sensor_data.light != self->MAX_LDR_STATE) continue;

            xQueueSend(static_cast<QueueHandle_t>(self->verified_sensor_data_queue), &sensor_data, 0);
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
    }

    void AppSensor::pir_isr_init(void)
    {
        gpio_config_t config =
        {
            .pin_bit_mask = (1ULL << PIR_DATA_PIN),
            .mode = GPIO_MODE_INPUT,
            .pull_up_en = GPIO_PULLUP_DISABLE,
            .pull_down_en = GPIO_PULLDOWN_ENABLE,
            .intr_type = GPIO_INTR_POSEDGE
        };

        ESP_ERROR_CHECK(gpio_config(&config));

        gpio_install_isr_service(0);
        gpio_isr_handler_add(gpio_num_t(PIR_DATA_PIN), pir_isr_handler, nullptr);
    }

    void AppSensor::init(void)
    {
        queue_init();
        pir_isr_init();
        xTaskCreate(sensor_task, "sensor", 4096, this, 3, nullptr);
    }

    void AppSensor::dht_sensor(float *temperature, float *humidity)
    {
    }

    void AppSensor::ldr_sensor(uint8_t *light)
    {
    }
}