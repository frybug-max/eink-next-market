// Hello Folio: a small eink-next ABI 1.2 application.
//
//   PREVIOUS / NEXT   change a counter that survives restarts (private storage)
//   VOLUME +          fetch a page over Wi-Fi (asks for the "network" permission)
//   VOLUME -          list the SD card's top folder (asks for "shared_files")
//   hold NEXT         switch between black/white and 16-level gray (gradient image)
//   hold PREVIOUS     vibrate and step the frontlight (restored when the app ends)
//   touch             draws a square; hold the power key and choose Close to leave
// A one-second timer keeps the clock and battery line current.
//
// Package with --permission private_storage --permission network --permission shared_files
// --permission vibration --permission frontlight.
#include <stdio.h>
#include <string.h>

#include "enx_app.h"

#define TEST_URL "https://frybug-max.github.io/eink-next-market/catalog.json"

static char status_line[160] = "音量+ 联网测试 · 音量− 列出 SD 卡文件";
static char listing[480] = "";
static bool gray_mode;
static int light_level;

static void clock_line(char *line, size_t size) {
    enx_datetime_t now;
    enx_battery_t battery;
    enx_time_local(&now);
    enx_battery(&battery);
    char clock[32] = "时间未知";
    if (now.valid) snprintf(clock, sizeof(clock), "%04u-%02u-%02u %02u:%02u", now.year, now.month, now.day, now.hour, now.minute);
    if (battery.percent >= 0) {
        snprintf(line, size, "%s · 电量 %d%%%s", clock, battery.percent, battery.charging ? "（充电中）" : "");
    } else {
        snprintf(line, size, "%s", clock);
    }
}

static void draw_gradient(const enx_display_info_t *info, int y) {
    static uint8_t pixels[16 * 24 * 24];  // 16 steps of 24 x 24 px
    const int step = 24;
    for (int row = 0; row < step; ++row) {
        for (int x = 0; x < 16 * step; ++x) pixels[row * 16 * step + x] = (uint8_t)((x / step) * 17);
    }
    const int x = (info->width - 16 * step) / 2;
    enx_display_image(x, y, 16 * step, step, pixels, 16 * step);
}

// ABI 1.10: a field at the bottom that opens the system keyboard (tap it) and moves above
// it while it is up; the text comes in events.
static char typed[256];
static int field_y0, field_y1;  // where the field is drawn (for taps)
static int keyboard_top;        // 0: no keyboard

static void frame(int x, int y, int w, int h) {
    enx_display_fill_rect(x, y, w, 2, ENX_BLACK);
    enx_display_fill_rect(x, y + h - 2, w, 2, ENX_BLACK);
    enx_display_fill_rect(x, y, 2, h, ENX_BLACK);
    enx_display_fill_rect(x + w - 2, y, 2, h, ENX_BLACK);
}

static void draw(const enx_display_info_t *info, int counter, int touch_x, int touch_y) {
    const int margin = 32;
    const int width = info->width - 2 * margin;
    char line[96];

    enx_display_clear(ENX_WHITE);
    enx_display_text(margin, margin, width, ENX_FONT_TITLE, ENX_BLACK, "你好，Folio");
    enx_display_fill_rect(margin, margin + info->font_px[ENX_FONT_TITLE] + 16, width, 2, ENX_BLACK);

    int y = margin + info->font_px[ENX_FONT_TITLE] + 48;
    enx_display_text(margin, y, width, ENX_FONT_BODY, ENX_BLACK,
                     "这是从 SD 卡加载运行的原生应用。上一页 / 下一页改变计数（退出后保留），触摸屏幕画方块，长按电源键选择“退出”离开。");
    y += 5 * info->font_px[ENX_FONT_BODY];  // three lines at the system's line spacing

    snprintf(line, sizeof(line), "计数：%d", counter);
    enx_display_text(margin, y, width, ENX_FONT_TITLE, ENX_BLACK, line);
    y += 2 * info->font_px[ENX_FONT_TITLE];

    enx_display_text(margin, y, width, ENX_FONT_BODY, ENX_BLACK, status_line);
    y += 3 * info->font_px[ENX_FONT_BODY];
    if (listing[0]) {
        enx_display_text(margin, y, width, ENX_FONT_META, ENX_BLACK, listing);
        y += 6 * info->font_px[ENX_FONT_META];
    }
    clock_line(line, sizeof(line));
    enx_display_text(margin, y, width, ENX_FONT_BODY, ENX_BLACK, line);
    y += 2 * info->font_px[ENX_FONT_BODY];
    if (gray_mode) {
        enx_display_text(margin, y, width, ENX_FONT_META, ENX_BLACK, "16 级灰度（长按下一页切回黑白）");
        draw_gradient(info, y + 2 * info->font_px[ENX_FONT_META]);
    }

    const uint32_t abi = enx_abi_version();
    uint32_t used = 0;
    uint32_t quota = 0;
    enx_storage_usage(&used, &quota);
    snprintf(line, sizeof(line), "ABI %lu.%lu · %ux%u · 运行 %lu 秒 · 存储 %lu B", (unsigned long)(abi >> 16),
             (unsigned long)(abi & 0xffff), info->width, info->height, (unsigned long)(enx_time_ms() / 1000),
             (unsigned long)used);
    enx_display_text(margin, info->height - margin - info->font_px[ENX_FONT_META], width, ENX_FONT_META, ENX_BLACK,
                     line);

    // The text field (system keyboard): above the bottom line, or above the keyboard.
    const int field_h = 2 * info->font_px[ENX_FONT_BODY] + 32;
    const int bottom = keyboard_top > 0 ? keyboard_top - 16 : info->height - margin - 2 * info->font_px[ENX_FONT_META];
    field_y0 = bottom - field_h;
    field_y1 = bottom;
    enx_display_fill_rect(margin, field_y0, width, field_h, ENX_WHITE);
    frame(margin, field_y0, width, field_h);
    enx_display_text(margin + 16, field_y0 + 12, width - 32, ENX_FONT_BODY, ENX_BLACK,
                     typed[0] ? typed : "点这里输入文字（系统键盘，ABI 1.10）");

    if (touch_x >= 0) enx_display_fill_rect(touch_x - 24, touch_y - 24, 48, 48, ENX_BLACK);
}

static int load_counter(void) {
    int32_t value = 0;
    return enx_kv_get("counter", &value, sizeof(value)) == (int32_t)sizeof(value) ? (int)value : 0;
}

static void save_counter(int counter) {
    const int32_t value = counter;
    const int result = enx_kv_set("counter", &value, sizeof(value));
    if (result != ENX_OK) enx_log("cannot save the counter (%d)", result);
}

static void network_test(void) {
    static char body[2048];
    uint32_t size = 0;
    const int32_t status = enx_http_get(TEST_URL, body, sizeof(body), &size);
    if (status == ENX_ERR_PERMISSION) {
        snprintf(status_line, sizeof(status_line), "联网：未获授权（可在应用详情的“权限”页更改）");
    } else if (status == ENX_ERR_OFFLINE) {
        snprintf(status_line, sizeof(status_line), "联网：未连接 Wi-Fi");
    } else if (status < 0) {
        snprintf(status_line, sizeof(status_line), "联网：失败（%ld）", (long)status);
    } else {
        snprintf(status_line, sizeof(status_line), "联网：HTTP %ld，市场目录 %lu 字节", (long)status,
                 (unsigned long)size);
    }
    listing[0] = '\0';
}

static void list_card(void) {
    enx_dir_entry_t entry;
    size_t used = 0;
    listing[0] = '\0';
    int count = 0;
    for (uint32_t i = 0;; ++i) {
        const int result = enx_shared_list("/", i, &entry);
        if (result == ENX_ERR_NOT_FOUND) break;
        if (result != ENX_OK) {
            snprintf(status_line, sizeof(status_line), result == ENX_ERR_PERMISSION
                                                           ? "SD 卡：未获授权（可在应用详情的“权限”页更改）"
                                                           : "SD 卡：读取失败（%d）",
                     result);
            return;
        }
        ++count;
        const int written = snprintf(listing + used, sizeof(listing) - used, "%s%s%s", used ? " · " : "",
                                     entry.name, entry.is_dir ? "/" : "");
        if (written < 0 || (size_t)written >= sizeof(listing) - used) break;
        used += (size_t)written;
    }
    snprintf(status_line, sizeof(status_line), "SD 卡根目录：%d 项", count);
}

int enx_app_enter(const enx_app_context_t *context) {
    (void)context;
    return ENX_OK;
}

void enx_app_exit(int reason) {
    enx_log("closing (reason %d)", reason);
}

int enx_app_run(void) {
    enx_display_info_t info;
    enx_display_info(&info);
    listing[0] = '\0';
    gray_mode = false;
    light_level = 0;
    enx_timer_start(0, 1000, true);
    enx_log("started on %ux%u", info.width, info.height);

    int counter = load_counter();
    int touch_x = -1;
    int touch_y = -1;
    draw(&info, counter, touch_x, touch_y);
    enx_display_present();

    char shown_clock[96] = "";
    for (;;) {
        enx_event_t event;
        if (!enx_input_next(&event, 1000)) continue;
        bool redraw = false;
        switch (event.type) {
            case ENX_EVENT_TIMER: {
                char now[96];
                clock_line(now, sizeof(now));
                if (strcmp(now, shown_clock) != 0) {  // redraw only when the minute or level changes
                    strcpy(shown_clock, now);
                    redraw = true;
                }
                break;
            }
            case ENX_EVENT_KEY_LONG_PRESS:
                if (event.key == ENX_KEY_NEXT) {
                    gray_mode = !gray_mode;
                    enx_display_set_mode(gray_mode ? ENX_DISPLAY_GRAY : ENX_DISPLAY_MONO);
                    redraw = true;
                } else if (event.key == ENX_KEY_PREVIOUS) {
                    enx_vibrate(80);
                    light_level = (light_level + 3) % 12;
                    if (enx_frontlight_set(light_level > 10 ? 0 : light_level, -1) == ENX_OK) {
                        snprintf(status_line, sizeof(status_line), "前光 %d/10（退出后恢复）", light_level > 10 ? 0 : light_level);
                    }
                    redraw = true;
                }
                break;
            case ENX_EVENT_EXIT_REQUEST:
                save_counter(counter);
                enx_log("exit requested at %d", counter);
                return 0;
            case ENX_EVENT_KEY_CLICK:
                if (event.key == ENX_KEY_NEXT) counter++;
                if (event.key == ENX_KEY_PREVIOUS) counter--;
                if (event.key == ENX_KEY_NEXT || event.key == ENX_KEY_PREVIOUS) save_counter(counter);
                if (event.key == ENX_KEY_VOLUME_UP) {
                    snprintf(status_line, sizeof(status_line), "联网中…");
                    draw(&info, counter, touch_x, touch_y);
                    enx_display_present();
                    network_test();
                }
                if (event.key == ENX_KEY_VOLUME_DOWN) list_card();
                redraw = true;
                break;
            case ENX_EVENT_TOUCH_UP:
                if (!keyboard_top && event.y >= field_y0 && event.y < field_y1) {
                    const enx_text_input_t input = {ENX_INPUT_TEXT, ENX_INPUT_NO_FIELD, {0, 0}, sizeof(typed) - 1, typed,
                                                     "完成"};
                    if (enx_text_input_open(&input) != ENX_OK) enx_log("no keyboard");
                    break;
                }
                touch_x = event.x;
                touch_y = event.y;
                redraw = true;
                break;
            case ENX_EVENT_TEXT_CHANGED:
            case ENX_EVENT_TEXT_DONE:
                enx_text_input_get(typed, sizeof(typed));
                redraw = true;
                break;
            case ENX_EVENT_TEXT_OPENED:
                keyboard_top = event.y;
                redraw = true;
                break;
            case ENX_EVENT_TEXT_CLOSED:
                keyboard_top = 0;
                redraw = true;
                break;
            default:
                break;
        }
        if (redraw) {
            draw(&info, counter, touch_x, touch_y);
            enx_display_present();
        }
    }
}

#include "enx_app_entry.h"
