#pragma once

#include <stdint.h>

namespace app
{
    class AppSensor
    {
    public:
        typedef struct
        {
            float temperature;
            float humidity;
            uint8_t light;
            uint8_t motion;
        } sensor_data_t;

        void init(void);

    private:
        static constexpr uint8_t RAW_SENSOR_DATA_QUEUE_LENGTH = 5;
        static constexpr uint8_t VERIFIED_SENSOR_DATA_QUEUE_LENGTH = 10;

        static constexpr uint16_t SENSOR_INTERVAL_MS = 1000;

        static constexpr uint8_t PIR_DATA_PIN = 18;

        void *raw_sensor_data_queue;
        void *verified_sensor_data_queue;

        static volatile bool is_motion;

        static void sensor_task(void *pvParameters);
        static void data_process_task(void *pvParameters);

        static void IRAM_ATTR pir_isr_handler(void *arg);

        void queue_init(void);
        void pir_isr_init(void);
        
        void dht_sensor(float *temperature, float *humidity);
        void ldr_sensor(uint8_t *light);
    };
}