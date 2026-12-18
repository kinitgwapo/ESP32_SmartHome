#pragma once
#include "esp_err.h"
esp_err_t app_dht_init(int pin);
esp_err_t app_dht_read(float *temperature, float *humidity);
