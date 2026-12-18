#include "app_portal.h"
#include "esp_wifi_config.h"
#include <stdint.h>
#include <string.h>

extern const uint8_t html_start[] asm("_binary_setup_html_start");
extern const uint8_t html_end[] asm("_binary_setup_html_end");
extern const uint8_t js_start[] asm("_binary_setup_js_start");
extern const uint8_t js_end[] asm("_binary_setup_js_end");
extern const uint8_t css_start[] asm("_binary_setup_css_start");
extern const uint8_t css_end[] asm("_binary_setup_css_end");

static bool asset(const char *path, wifi_cfg_webui_asset_t *out, void *ctx)
{
    (void)ctx;
    const uint8_t *start, *end;
    const char *content_type;
    if (!strcmp(path, "/index.html")) {
        start = html_start;
        end = html_end;
        content_type = "text/html; charset=utf-8";
    } else if (!strcmp(path, "/setup.js")) {
        start = js_start;
        end = js_end;
        content_type = "application/javascript; charset=utf-8";
    } else if (!strcmp(path, "/setup.css")) {
        start = css_start;
        end = css_end;
        content_type = "text/css; charset=utf-8";
    } else return false;

    /* ESP-IDF exports separate linker symbols at the bounds of each file. */
    if ((uintptr_t)end <= (uintptr_t)start) return false;
    *out = (wifi_cfg_webui_asset_t){
        .data = start, .len = (uintptr_t)end - (uintptr_t)start,
        .gzipped = false, .content_type = content_type,
    };
    return true;
}

esp_err_t app_portal_register(void)
{
    return wifi_cfg_webui_set_asset_provider(asset, NULL);
}
