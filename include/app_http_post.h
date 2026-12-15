#pragma once
#include "esp_http_client.h"

/* One blocking write attempt per call. Keep healthy connections reusable.
 * A timeout while fetching response headers can leave ESP-IDF waiting for
 * the previous response. Changing the POST body does not reset that state.
 * Abandon the incomplete exchange before the caller reuses its buffer. */
static inline esp_err_t app_http_post(esp_http_client_handle_t client,
                                      const char *body, int length, int *status)
{
    *status = -1;
    esp_err_t err = esp_http_client_set_post_field(client, body, length);
    if (err == ESP_OK) err = esp_http_client_perform(client);
    if (err != ESP_OK) {
        (void)esp_http_client_close(client);
        return err;
    }
    *status = esp_http_client_get_status_code(client);
    return ESP_OK;
}
