#include "AppWiFi.hpp"

namespace
{
    app::AppWiFi app_wifi;
}

extern "C" void app_main()
{
    app_wifi.wifi_init();
    app_wifi.time_sync();
}
