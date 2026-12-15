#pragma once

typedef struct fake_http *esp_http_client_handle_t;
typedef int esp_err_t;
enum { ESP_OK, ESP_ERR_HTTP_EAGAIN, ESP_FAIL };
esp_err_t esp_http_client_set_post_field(esp_http_client_handle_t client, const char *body, int length);
esp_err_t esp_http_client_perform(esp_http_client_handle_t client);
esp_err_t esp_http_client_close(esp_http_client_handle_t client);
int esp_http_client_get_status_code(esp_http_client_handle_t client);
