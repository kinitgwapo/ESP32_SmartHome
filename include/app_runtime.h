#pragma once
#include <stdatomic.h>
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "freertos/queue.h"

#define APP_WIFI_READY BIT0
#define APP_TIME_READY BIT1
typedef struct {
    QueueHandle_t samples;
    QueueHandle_t live_samples;
    EventGroupHandle_t events;
    atomic_uint dropped, invalid;
    atomic_bool servo_ready, servo_unlocked, mqtt_ready;
    atomic_bool buzzer_ready;
    atomic_uint buzzer_event;
} app_runtime_t;

void app_sensors_start(app_runtime_t *runtime);
void app_network_start(app_runtime_t *runtime);
void app_door_start(app_runtime_t *runtime);
void app_live_start(app_runtime_t *runtime);
