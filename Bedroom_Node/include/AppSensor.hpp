#pragma once

#include <stdint.h>

namespace app
{
    class AppSensor
    {
    private:
        static constexpr uint8_t RAW_SENSOR_DATA_QUEUE_LENGTH = 5;
        static constexpr uint8_t VERIFIED_SENSOR_DATA_QUEUE_LENGTH = 10;

        static constexpr uint16_t SENSOR_INTERVAL_MS = 1000;

        void *raw_sensor_data_queue;
        void *verified_sensor_data_queue;

        static void sensor_task(void *pvParameters);
        void queue_init(void);

    public:
        typedef struct
        {
            float temperature;
            float humidity;
            uint8_t light;
            uint8_t motion;
        } sensor_data_t;

        void init(void);
    };
}