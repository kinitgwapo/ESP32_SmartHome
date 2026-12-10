#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"

#include "driver/gpio.h"

#include "AppSensor.hpp"

namespace app
{
    void AppSensor::sensor_task(void *pvParameters)
    {
        AppSensor *self = static_cast<AppSensor *>(pvParameters);

        TickType_t time_reference = xTaskGetTickCount();

        sensor_data_t sensor_data;
        float temperature = 0.0f;
        float humidity = 0.0f;
        uint8_t light = 0;
        uint8_t motion = 0;

        while (true)
        {
            self->dht_sensor(&temperature, &humidity);
            self->ldr_sensor(&light);

            sensor_data.temperature = temperature;
            sensor_data.humidity = humidity;
            sensor_data.light = light;
            sensor_data.motion = is_motion ? true : false;

            if (is_motion) is_motion = false; // Safe: Typical PIR cannot process the next rising-edge in less than 100 ms

            xQueueSend(static_cast<QueueHandle_t>(self->raw_sensor_data_queue), &sensor_data, 0);

            xTaskDelayUntil(&time_reference, pdMS_TO_TICKS(SENSOR_INTERVAL_MS));
        }
    }

    void AppSensor::data_process_task(void *pvParameters)
    {
        AppSensor *self = static_cast<AppSensor *>(pvParameters);

        sensor_data_t sensor_data;

        while (true)
        {
            xQueueReceive(static_cast<QueueHandle_t>(self->raw_sensor_data_queue), &sensor_data, portMAX_DELAY);

            if (sensor_data.temperature)
            {
            };
        }
    }

    void AppSensor::pir_isr_handler(void *arg)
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