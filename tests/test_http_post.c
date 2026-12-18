#include "app_http_post.h"
#include <assert.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

struct fake_http {
    const char *body;
    char sent[48];
    int writes, closes, response;
    bool waiting, reject_body, timeout;
};

esp_err_t esp_http_client_set_post_field(esp_http_client_handle_t c, const char *body, int length)
{
    if (c->reject_body) return ESP_FAIL;
    assert((int)strlen(body) == length && strlen(body) < sizeof c->sent);
    c->body = body;
    return ESP_OK;
}

esp_err_t esp_http_client_perform(esp_http_client_handle_t c)
{
    /* A pending response resumes at fetch_headers without a new write. */
    if (!c->waiting) {
        strcpy(c->sent, c->body);
        ++c->writes;
    }
    c->waiting = c->timeout;
    return c->waiting ? ESP_ERR_HTTP_EAGAIN : ESP_OK;
}

esp_err_t esp_http_client_close(esp_http_client_handle_t c)
{
    c->waiting = false;
    ++c->closes;
    return ESP_OK;
}

int esp_http_client_get_status_code(esp_http_client_handle_t c)
{
    assert(!c->waiting);
    return c->response;
}

int main(void)
{
    struct fake_http live = {.response = 200, .timeout = true};
    int status = 200;
    assert(app_http_post(&live, "seq=1", 5, &status) == ESP_ERR_HTTP_EAGAIN);
    assert(status == -1 && live.closes == 1);
    live.timeout = false;
    assert(app_http_post(&live, "seq=2", 5, &status) == ESP_OK);
    assert(status == 200 && live.writes == 2 && !strcmp(live.sent, "seq=2"));
    live.response = 403;
    assert(app_http_post(&live, "seq=3", 5, &status) == ESP_OK);
    assert(status == 403 && live.closes == 1);

    struct fake_http db = {.response = 204, .timeout = true};
    const char batch[] = "temperature=31 1700000000000000";
    assert(app_http_post(&db, batch, sizeof batch - 1, &status) == ESP_ERR_HTTP_EAGAIN);
    db.timeout = false;
    assert(app_http_post(&db, batch, sizeof batch - 1, &status) == ESP_OK);
    assert(db.writes == 2 && status == 204 && !strcmp(db.sent, batch));
    db.reject_body = true;
    assert(app_http_post(&db, "new", 3, &status) == ESP_FAIL);
    assert(status == -1 && db.writes == 2 && db.closes == 2);
    puts("PASS: timeout isolation, newest Live sample, identical batch retry and body failure");
    return 0;
}
