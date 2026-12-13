file(GLOB app_sources "*.c")
idf_component_register(SRCS ${app_sources} INCLUDE_DIRS "../include"
    PRIV_REQUIRES esp_wifi_config esp_wifi esp_netif esp_event nvs_flash
    esp_http_client mbedtls esp_timer esp_adc esp_driver_gpio esp_driver_rmt
    esp_driver_ledc mqtt)
