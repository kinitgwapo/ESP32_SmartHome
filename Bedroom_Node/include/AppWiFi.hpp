#pragma once

#include "esp_err.h"

namespace app
{
    class AppWiFi
    {
    public:
        esp_err_t wifi_init(void);
        void time_sync(void);
    };
}