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
            long long sec;
            long usec;
        } sensor_data_t;

        void init(void);

        void *get_verified_queue() const
        {
            return verified_sensor_data_queue;
        }

    private:
        static constexpr uint8_t RAW_SENSOR_DATA_QUEUE_LENGTH      = 5;
        static constexpr uint8_t VERIFIED_SENSOR_DATA_QUEUE_LENGTH = 10;

        static constexpr uint16_t SENSOR_INTERVAL_MS = 1000;
        
        static constexpr long long UTC_OFFSET        = 8 * 3600; // 28,800 seconds

        static constexpr uint8_t DHT_DATA_PIN        = 18;
        static constexpr uint8_t LDR_DATA_PIN        = 21;
        static constexpr uint8_t PIR_DATA_PIN        = 17;

        /*
            DHT11 Min & Max reading data
        */
        static constexpr uint8_t MIN_TEMP_C          = 0;
        static constexpr uint8_t MAX_TEMP_C          = 100;
        static constexpr float MIN_HUMID_PERCENT     = 0.00;
        static constexpr float MAX_HUMID_PERCENT     = 100.00;

        /*
            LDR Module state range
        */
        static constexpr uint8_t MIN_LIGHT_STATE     = 0;
        static constexpr uint8_t MAX_LIGHT_STATE     = 1;

        void *raw_sensor_data_queue;
        void *verified_sensor_data_queue;

        inline static volatile bool is_motion;

        static void sensor_task(void *pvParameters);
        static void data_process_task(void *pvParameters);

        static void pir_isr_handler(void *arg);

        void queue_init(void);
        void pir_isr_init(void);

        void ldr_sensor(uint8_t *light);
    };
}