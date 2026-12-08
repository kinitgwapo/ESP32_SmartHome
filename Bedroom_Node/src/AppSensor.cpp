#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"

#include "AppSensor.hpp"

namespace app
{
    void AppSensor::sensor_task(void *pvParameters)
    {
        AppSensor *self = static_cast<AppSensor *>(pvParameters);

        TickType_t time_reference = xTaskGetTickCount();

        while (true)
        {
            xTaskDelayUntil(&time_reference, pdMS_TO_TICKS(SENSOR_INTERVAL_MS));
        }
    }

    void AppSensor::queue_init(void)
    {
        raw_sensor_data_queue = xQueueCreate(RAW_SENSOR_DATA_QUEUE_LENGTH, sizeof(sensor_data_t));
        verified_sensor_data_queue = xQueueCreate(VERIFIED_SENSOR_DATA_QUEUE_LENGTH, sizeof(sensor_data_t));
    }

    void AppSensor::init(void)
    {
        queue_init();
        xTaskCreate(sensor_task, "sensor", 4096, this, 3, nullptr);
    }
}