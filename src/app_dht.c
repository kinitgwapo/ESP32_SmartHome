#include "app_dht.h"
#include "app_logic.h"
#include "esp_check.h"
#include "esp_log.h"
#include "driver/gpio.h"
#include "driver/rmt_rx.h"
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include "freertos/task.h"

static rmt_channel_handle_t receiver;
static QueueHandle_t completed;
static int data_pin;
static rmt_symbol_word_t symbols[64];

static bool capture_done(rmt_channel_handle_t channel,
                         const rmt_rx_done_event_data_t *event, void *context)
{
    (void)channel;
    (void)context;
    BaseType_t wake = pdFALSE;
    size_t count = event->num_symbols;
    xQueueSendFromISR(completed, &count, &wake);
    return wake == pdTRUE;
}

esp_err_t app_dht_init(int pin)
{
    data_pin = pin;
    completed = xQueueCreate(1, sizeof(size_t));
    if (!completed) return ESP_ERR_NO_MEM;
    rmt_rx_channel_config_t config = {
        .gpio_num = pin, .clk_src = RMT_CLK_SRC_DEFAULT,
        .resolution_hz = 1000000, .mem_block_symbols = 64,
    };
    ESP_RETURN_ON_ERROR(rmt_new_rx_channel(&config, &receiver), "dht", "RX init");
    rmt_rx_event_callbacks_t callbacks = {.on_recv_done = capture_done};
    ESP_RETURN_ON_ERROR(rmt_rx_register_event_callbacks(receiver, &callbacks, NULL),
                        "dht", "RX callbacks");
    /* Keep the input path connected while driving only LOW (open drain). */
    gpio_config_t gpio = {.pin_bit_mask = 1ULL << pin,
        .mode = GPIO_MODE_INPUT_OUTPUT_OD, .pull_up_en = GPIO_PULLUP_ENABLE};
    ESP_RETURN_ON_ERROR(gpio_config(&gpio), "dht", "GPIO init");
    gpio_set_level(pin, 1);
    return rmt_enable(receiver);
}

esp_err_t app_dht_read(float *temperature, float *humidity)
{
    // Include the initial falling edge so an unanswered host pulse can
    // be distinguished from a missing input path. Leave timing headroom.
    rmt_receive_config_t config = {
        .signal_range_min_ns = 1000, .signal_range_max_ns = 30000000,
    };
    xQueueReset(completed);
    ESP_RETURN_ON_ERROR(rmt_receive(receiver, symbols, sizeof(symbols), &config), "DHT", "Arm RX");
    ESP_RETURN_ON_ERROR(gpio_set_level(data_pin, 0), "DHT", "Start pulse");
    vTaskDelay(pdMS_TO_TICKS(20) + 1);
    ESP_RETURN_ON_ERROR(gpio_set_level(data_pin, 1), "DHT", "Release bus");
    size_t count;
    if (xQueueReceive(completed, &count, pdMS_TO_TICKS(80)) != pdTRUE) {
        ESP_RETURN_ON_ERROR(rmt_disable(receiver), "DHT", "RX stop");
        ESP_RETURN_ON_ERROR(rmt_enable(receiver), "DHT", "RX restart");
        return ESP_ERR_TIMEOUT;
    }
    uint16_t durations[128];
    uint8_t levels[128];
    size_t pulses = 0;
    for (size_t i = 0; i < count && i < 64; ++i) {
        durations[pulses] = symbols[i].duration0;
        levels[pulses++] = symbols[i].level0;
        durations[pulses] = symbols[i].duration1;
        levels[pulses++] = symbols[i].level1;
    }
    static unsigned failures;
    static const char *const reasons[] = {
        "OK", "no response", "short frame or pulse timing", "checksum", "out of range",
        "humidity outside 20-90% RH", "temperature outside 0-50 C"
    };
    while (pulses && !durations[pulses - 1]) --pulses;
    /* Empty captures and all-zero padding contain no pulse data to parse. */
    app_dht_result_t result = DHT_NO_RESPONSE;
    if (pulses > 0)
        result = app_dht11_parse(durations, levels, pulses, temperature, humidity);
    if (result == DHT_OK) {
        failures = 0;
        return ESP_OK;
    }
    if (failures++ % 10 == 0)
        ESP_LOGW("DHT", "GPIO%d | %s | pulses:%u idle:%d", data_pin,
                 reasons[result], (unsigned)pulses, gpio_get_level(data_pin));
    return ESP_ERR_INVALID_RESPONSE;
}
