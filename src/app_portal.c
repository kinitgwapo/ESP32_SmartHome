#include "app_portal.h"
#include "esp_wifi_config.h"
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
    if (!strcmp(path, "/index.html")) {
        out->data = html_start; out->len = html_end - html_start;
        out->content_type = "text/html; charset=utf-8";
    } else if (!strcmp(path, "/setup.js")) {
        out->data = js_start; out->len = js_end - js_start;
        out->content_type = "application/javascript; charset=utf-8";
    } else if (!strcmp(path, "/setup.css")) {
        out->data = css_start; out->len = css_end - css_start;
        out->content_type = "text/css; charset=utf-8";
    } else return false;
    return true;
}

esp_err_t app_portal_register(void)
{
    return wifi_cfg_webui_set_asset_provider(asset, NULL);
}
