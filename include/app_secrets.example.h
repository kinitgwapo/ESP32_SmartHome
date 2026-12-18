#pragma once
/* Copy to app_secrets.h; that file is ignored by Git. Never share real tokens. */
#define APP_INFLUX_URL "" /* https://your-region.example; no trailing slash */
#define APP_INFLUX_ORG ""
#define APP_INFLUX_BUCKET ""
#define APP_INFLUX_TOKEN "" /* Write access to this bucket only. */
#define APP_GRAFANA_URL "" /* https://your-stack.grafana.net; optional Live push */
#define APP_GRAFANA_TOKEN "" /* Private service-account token with live:push permission. */
#define APP_GRAFANA_STREAM_PREFIX "bca152" /* Match dashboard stream prefix. */
#define APP_MQTT_URI "" /* mqtts://your-broker.example:8883 */
#define APP_MQTT_USERNAME ""
#define APP_MQTT_PASSWORD ""
#define APP_TOPIC_NAMESPACE "bca152/replace-with-your-group"
#define APP_PORTAL_PASSWORD "change-this-before-use" /* 8..63 characters. */
/* Adjust servo endpoints only after checking the actual servo and mechanism. */
/* #define APP_SERVO_LOCK_US 1000 */
/* #define APP_SERVO_UNLOCK_US 1500 */
