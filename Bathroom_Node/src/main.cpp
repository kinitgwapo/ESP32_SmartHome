#include "AppWiFi.hpp"
#include "AppSensor.hpp"

namespace
{
    app::AppWiFi app_wifi;
    app::AppSensor app_sensor;
}

extern "C" void app_main()
{
    app_wifi.wifi_init();
    app_wifi.time_sync();

    app_sensor.init();
    app_wifi.set_queue(app_sensor.get_verified_queue());
    app_wifi.queue_init();
}