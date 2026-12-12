#pragma once

#include "esp_err.h"

namespace app
{
    class AppWiFi
    {
    private:
        void *client;
        inline static bool transmit_status;

        void *verified_queue = nullptr;

    public:
        void set_queue(void *q)
        {
            verified_queue = q;
        }

        esp_err_t wifi_init(void);
        void time_sync(void);

        static void transmit_task(void *pvParameters);
    };
}