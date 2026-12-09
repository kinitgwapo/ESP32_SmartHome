#pragma once

#include "esp_err.h"

namespace app
{
    class AppWiFi
    {
    public:
        esp_err_t init(void);
    };
}