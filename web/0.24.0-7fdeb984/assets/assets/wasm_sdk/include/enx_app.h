/*
 * eink-next application ABI 1.5
 *
 * Native applications are position-independent ELF files built with this header
 * (see sdk/examples). The firmware resolves only the symbols declared here plus a small
 * libc subset (memory, string and formatting functions, malloc family). Anything else
 * fails to load. Applications never see ESP-IDF, FreeRTOS or physical file paths.
 *
 * Lifecycle: the host calls `int app_main(int argc, char *argv[])` on a dedicated task.
 * Returning from app_main ends the application; every allocation it still holds is
 * released by the host. "Close" in the power menu (hold the power key; or a system power
 * action) delivers
 * ENX_EVENT_EXIT_REQUEST: return promptly, the application is ended after 3 s. HOME on
 * its own does not close applications (since this firmware, for every ABI version).
 * Without the permission "keep_awake" an application that sees no input for 10 minutes is
 * sent ENX_EVENT_EXIT_REQUEST and the device then sleeps (ABI 1.3).
 *
 * Compatibility: ABI major must match the firmware exactly; the firmware accepts
 * applications whose ABI minor is lower than or equal to its own. Never reorder or
 * change existing declarations; additions bump the minor version.
 */
#pragma once

#include <stdarg.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define ENX_ABI_MAJOR 1
#define ENX_ABI_MINOR 12

/* ---- System ------------------------------------------------------------------------ */

/* (major << 16) | minor of the running firmware. */
uint32_t enx_abi_version(void);
/* Milliseconds since boot. */
uint32_t enx_time_ms(void);
/* Sleeps at least ms (ABI 1.7: to the millisecond below 20 ms; earlier, whole 10 ms ticks). */
void enx_sleep_ms(uint32_t ms);
/* printf-style message to the developer log, prefixed with the application id. */
void enx_log(const char *format, ...) __attribute__((format(printf, 1, 2)));

/* ---- Display ----------------------------------------------------------------------- */

/* Gray levels: 0 = black ... 15 = white. ABI 1.0 renders black/white: levels below 8
 * become black. Coordinates are logical portrait pixels, origin top-left. */
#define ENX_BLACK 0
#define ENX_WHITE 15

typedef enum {
    ENX_FONT_TITLE = 0,
    ENX_FONT_BODY = 1,
    ENX_FONT_META = 2,
} enx_font_t;

typedef struct {
    uint16_t width;
    uint16_t height;
    uint8_t gray_levels;  /* native panel levels (2 or 16) */
    uint8_t font_px[3];   /* pixel size of ENX_FONT_TITLE/BODY/META */
} enx_display_info_t;

void enx_display_info(enx_display_info_t *info);
/* Drawing calls are recorded and shown together by enx_display_present(). */
void enx_display_clear(uint8_t level);
void enx_display_fill_rect(int32_t x, int32_t y, int32_t width, int32_t height, uint8_t level);
/* UTF-8 text with the system font; wraps inside max_width when it is > 0. */
void enx_display_text(int32_t x, int32_t y, int32_t max_width, enx_font_t font, uint8_t level,
                      const char *utf8);
/* Shows everything recorded since the last present; returns 0 on success. Blocks until
 * the frame is on its way to the panel. */
int enx_display_present(void);

/* ---- Input ------------------------------------------------------------------------- */

typedef enum {
    ENX_EVENT_NONE = 0,
    ENX_EVENT_TOUCH_DOWN = 1,
    ENX_EVENT_TOUCH_MOVE = 2,
    ENX_EVENT_TOUCH_UP = 3,
    ENX_EVENT_KEY_DOWN = 4,
    ENX_EVENT_KEY_UP = 5,
    ENX_EVENT_KEY_CLICK = 6,
    ENX_EVENT_KEY_LONG_PRESS = 7,
    ENX_EVENT_EXIT_REQUEST = 8,
    ENX_EVENT_TIMER = 9,  /* ABI 1.2: key holds the timer id */
    /* ABI 1.9: the device goes to standby with the app kept in memory (SUSPEND, a moment
     * before; save what must not be lost) and is back (RESUME: the app's screen is shown
     * again as it was). In between the app does not run. Sound and follow mode are off after
     * a resume, network connections may have dropped. If the standby turns into deep sleep
     * the app is closed (enx_app_exit(ENX_EXIT_SLEEP)) and started again at the next wake
     * with context->launch == ENX_LAUNCH_RESTORE. Older apps get neither event. */
    ENX_EVENT_SUSPEND = 10,
    ENX_EVENT_RESUME = 11,
    /* ABI 1.10, the system keyboard (enx_text_input_open): event.y holds the keyboard's top
     * edge, so the app can keep what is being edited above it. */
    ENX_EVENT_TEXT_CHANGED = 12,  /* read it with enx_text_input_get() */
    ENX_EVENT_TEXT_DONE = 13,     /* the enter key */
    ENX_EVENT_TEXT_CLOSED = 14,   /* the keyboard went away (HOME, closed, after DONE) */
    ENX_EVENT_TEXT_OPENED = 15,   /* the keyboard is up: move the field above event.y */
} enx_event_type_t;

typedef enum {
    ENX_KEY_NONE = 0,
    ENX_KEY_PREVIOUS = 1,
    ENX_KEY_NEXT = 2,
    ENX_KEY_VOLUME_UP = 3,
    ENX_KEY_VOLUME_DOWN = 4,
    ENX_KEY_POWER = 5,  /* never delivered since ABI 1.4: the power key belongs to the system */
    ENX_KEY_HOME = 6,   /* ABI 1.4, only when listed in the manifest's "keys" */
} enx_key_t;

/* Keys (ABI 1.4): an application receives key events only with the permission "keys" and
 * for the keys listed in its manifest ("keys": ["previous", "next", "volume_up",
 * "volume_down", "home"]; page and volume keys when the list is omitted). Each entry is a
 * single key: the cover keys cannot be detected together. The power key (click: sleep,
 * hold: power menu with "Close <app>") and the BOOT key always stay with the system.
 * Applications built for ABI 1.3 and
 * earlier receive the page and volume keys without the permission, never HOME. */

typedef struct {
    uint8_t type;  /* enx_event_type_t */
    uint8_t key;   /* enx_key_t for key events */
    int16_t x;     /* touch position for touch events */
    int16_t y;
    uint32_t time_ms;
} enx_event_t;

/* Waits up to timeout_ms for the next event; returns true when *event was filled. */
bool enx_input_next(enx_event_t *event, uint32_t timeout_ms);

/* ---- Results (ABI 1.1) ------------------------------------------------------------- */

#define ENX_OK 0
#define ENX_ERR_PERMISSION (-1)  /* permission not declared in the manifest, or denied */
#define ENX_ERR_NOT_FOUND (-2)
#define ENX_ERR_INVALID (-3)     /* bad name, key or size */
#define ENX_ERR_NO_SPACE (-4)    /* storage quota or SD card full */
#define ENX_ERR_IO (-5)
#define ENX_ERR_OFFLINE (-6)     /* no network connection */
#define ENX_ERR_EXISTS (-7)      /* target already exists (or a folder is not empty) */
#define ENX_ERR_LIMIT (-8)       /* ABI 1.3: rate or time limit reached; try again later */

/* ---- Permissions (ABI 1.1) ---------------------------------------------------------- */

/* Permissions are declared in the manifest. "private_storage" is granted by declaring it;
 * every other one is asked for the first time it is used, and the answer is remembered
 * (it can be changed in the application's Permissions page). This asks right away for a
 * declared permission, e.g. "network": ENX_OK when granted, ENX_ERR_PERMISSION when
 * denied or not declared, ENX_ERR_INVALID for an unknown name. */
int enx_permission_request(const char *name);

/* ---- Private storage (ABI 1.1, permission "private_storage") ------------------------ */

/* Every application gets its own storage area, kept across updates and removed with the
 * application (or with "Clear data"). Key-value entries and files share a 16 MB quota.
 * Keys: 1-64 bytes. Values: up to 4096 bytes, replaced atomically.
 * File names: 1-64 characters of A-Z a-z 0-9 space . _ -, not starting with '.' or a
 * space; case-insensitive. One call moves at most 256 KB. */
int enx_kv_set(const char *key, const void *value, uint32_t size);
/* Copies up to capacity bytes into buffer and returns the full value size (which may be
 * larger than capacity), or a negative ENX_ERR_*. */
int32_t enx_kv_get(const char *key, void *buffer, uint32_t capacity);
int enx_kv_delete(const char *key);

/* Replaces the whole file atomically. */
int enx_file_write(const char *name, const void *data, uint32_t size);
int enx_file_append(const char *name, const void *data, uint32_t size);
/* Returns the number of bytes read (0 at the end of the file) or a negative ENX_ERR_*. */
int32_t enx_file_read(const char *name, uint32_t offset, void *buffer, uint32_t capacity);
/* Returns the file size or a negative ENX_ERR_*. */
int32_t enx_file_size(const char *name);
int enx_file_delete(const char *name);
/* Writes the name of the index-th file (in no particular order) into name and returns its
 * size; ENX_ERR_NOT_FOUND past the last file. */
int32_t enx_file_list(uint32_t index, char *name, uint32_t capacity);
/* Bytes used and the quota; either pointer may be NULL. */
int enx_storage_usage(uint32_t *used, uint32_t *quota);

/* ---- Shared files (ABI 1.1, permission "shared_files") ---------------------------- */

/* The user's files on the SD card (the ones the file manager shows), outside the system
 * folder. Paths are '/'-separated from the card root, e.g. "/Books/notes.txt"; "." and
 * ".." components are rejected. One call moves at most 256 KB. */
typedef struct {
    char name[256];
    uint32_t size;   /* bytes; 0 for folders */
    uint8_t is_dir;
    uint8_t reserved[3];
} enx_dir_entry_t;

/* Folders first, then files, sorted by name. ENX_ERR_NOT_FOUND past the last entry. Reads
 * the folder when index is 0 and reuses that listing for the following indices. */
int enx_shared_list(const char *dir, uint32_t index, enx_dir_entry_t *entry);
/* Bytes read (0 at the end) or a negative ENX_ERR_*. */
int32_t enx_shared_read(const char *path, uint32_t offset, void *buffer, uint32_t capacity);
int32_t enx_shared_size(const char *path);
/* Replaces (or creates) the file atomically; the folder must exist. */
int enx_shared_write(const char *path, const void *data, uint32_t size);
int enx_shared_append(const char *path, const void *data, uint32_t size);
int enx_shared_mkdir(const char *path);
/* Deletes a file or an empty folder. */
int enx_shared_delete(const char *path);
int enx_shared_rename(const char *from, const char *to);

/* ---- Network (ABI 1.1, permission "network") --------------------------------------- */

/* HTTP or HTTPS GET (server certificates are checked against the system bundle; redirects
 * are followed). Copies up to capacity bytes of the body (capacity <= 256 KB) into buffer
 * and stores the full body size in *body_size when known (it may exceed capacity; the
 * copy is then truncated). Returns the HTTP status (200, 404, ...) or a negative ENX_ERR_*
 * (ENX_ERR_OFFLINE without Wi-Fi). Blocks for at most about 30 s. At most 30 requests a
 * minute (ENX_ERR_LIMIT). */
int32_t enx_http_get(const char *url, void *buffer, uint32_t capacity, uint32_t *body_size);

/* ---- Display, more (ABI 1.2) ------------------------------------------------------- */

typedef enum {
    ENX_DISPLAY_MONO = 0,  /* default: black/white, fast refresh */
    ENX_DISPLAY_GRAY = 1,  /* 16 gray levels on panels with gray_levels == 16, slower exact refresh */
    ENX_DISPLAY_GRAY_QUICK = 2,  /* ABI 1.12: 16 gray levels, the quicker waveform the system's own pages
                                  * use (about half the time, a little ghosting); enx_display_request_full()
                                  * still refreshes exactly. For games and pages that change often. */
} enx_display_mode_t;

/* Applies from the next present (which then refreshes the whole screen). */
void enx_display_set_mode(enx_display_mode_t mode);
/* 8-bit luminance image (0 black .. 255 white, rows `stride` bytes apart), clipped to the
 * screen. In mono mode pixels below 128 are black. The pixels are copied at the call. */
void enx_display_image(int32_t x, int32_t y, int32_t width, int32_t height, const uint8_t *pixels,
                       uint32_t stride);
/* The next present redraws the whole screen with a clean refresh (clears ghosting). At
 * most one per second: a request sooner than that is carried out when the second is up. */
void enx_display_request_full(void);

/* ---- Follow mode (ABI 1.3) -------------------------------------------------------- */

/* Low-latency black/white drawing for pens, dragging and simple games: while it is on,
 * every present reaches the panel within a frame or two (pixels settle in about 70 ms) and
 * gray is shown as black/white. It leaves light ghosting, which the system clears with a
 * full refresh when follow mode ends (also when the app exits). Applies from the next
 * present. Needs the permission "display_follow"; one activation lasts at most 10 minutes
 * (call it again to continue). ENX_ERR_NOT_FOUND on panels without it (gray_levels == 2). */
int enx_display_follow(bool enable);

/* ---- Time and battery (ABI 1.2) --------------------------------------------------- */

typedef struct {
    uint16_t year;
    uint8_t month;    /* 1-12 */
    uint8_t day;      /* 1-31 */
    uint8_t hour;
    uint8_t minute;
    uint8_t second;
    uint8_t weekday;  /* 0 = Sunday */
    bool valid;       /* false until the clock was set (RTC or network) */
} enx_datetime_t;

void enx_time_local(enx_datetime_t *now);

typedef struct {
    int8_t percent;        /* -1 when unknown */
    bool charging;
    uint16_t millivolts;
} enx_battery_t;

void enx_battery(enx_battery_t *battery);

/* ---- Timers (ABI 1.2) ------------------------------------------------------------- */

/* Up to 8 timers (id 0-7) deliver ENX_EVENT_TIMER events (event.key = id) through
 * enx_input_next(). period_ms >= 50. Starting a running timer restarts it. All timers stop
 * when the application ends. */
int enx_timer_start(uint8_t id, uint32_t period_ms, bool repeat);
int enx_timer_stop(uint8_t id);

/* ---- Feedback (ABI 1.2) ----------------------------------------------------------- */

/* Runs the vibration motor for 10-500 ms (permission "vibration"); at most one pulse every
 * 150 ms (ENX_ERR_LIMIT). */
int enx_vibrate(uint32_t ms);
/* Frontlight level 0-10 and warmth 0 (cool) - 4 (warm); -1 keeps the current value. The
 * user's own setting comes back when the application ends. Needs the permission
 * "frontlight" (ABI 1.3). ENX_ERR_NOT_FOUND without a frontlight. */
int enx_frontlight_set(int level, int warmth);

/* ---- Audio (ABI 1.5, permission "audio") ------------------------------------------ */

/* Music through the speaker. The system decodes MP3 and WAV files from the card's /Music
 * folder (and its subfolders) on a task of its own; the application names tracks and sees
 * their names, never the files (no "shared_files" needed). Playback stops when the
 * application ends; while it plays the application does not count as idle. Every call
 * returns ENX_ERR_NOT_FOUND on devices without a speaker. */
typedef enum {
    ENX_AUDIO_STOPPED = 0,
    ENX_AUDIO_PLAYING = 1,
    ENX_AUDIO_PAUSED = 2,
    ENX_AUDIO_LOADING = 3, /* opening the file / powering the speaker (about 2 s from cold) */
} enx_audio_state_t;

typedef struct {
    uint8_t state;         /* enx_audio_state_t */
    uint8_t volume;        /* 0-100 */
    uint8_t finished;      /* 1: the last track played to its end (state is then STOPPED) */
    uint8_t failed;        /* 1: the last track could not be played (format, hardware) */
    uint32_t position_ms;
    uint32_t duration_ms;  /* 0 when unknown; MP3 durations are estimated from the bit rate */
    uint32_t sequence;     /* counts enx_audio_play() calls */
    char track[256];       /* the current track, named as enx_audio_list() names it */
} enx_audio_status_t;

/* Tracks (.mp3 and .wav) under /Music, sorted by path and named relative to it
 * ("Album/01 Song.mp3"); entry->size is the file size. Reads the folder when index is 0;
 * ENX_ERR_NOT_FOUND past the last track (or without a /Music folder). */
int enx_audio_list(uint32_t index, enx_dir_entry_t *entry);
/* Starts a track from the beginning (replacing the one playing). */
int enx_audio_play(const char *track);
int enx_audio_pause(void);
int enx_audio_resume(void);
int enx_audio_stop(void);
int enx_audio_seek(uint32_t position_ms);
/* Sets this application's volume 0-100 (-1 only reads it) and returns the volume in
 * effect. The system volume (System -> Settings) is the ceiling: asking for more gives the
 * system volume, and when it is off nothing is heard. The setting lasts for this run. */
int enx_audio_volume(int volume);
int enx_audio_status(enx_audio_status_t *status);

/* ---- Multi-touch and sample stream (ABI 1.6) -------------------------------------- */

typedef struct {
    int16_t x;
    int16_t y;
} enx_touch_point_t;

/* The fingers on the screen right now, in screen coordinates (no permission): copies up to
 * capacity points and returns how many there are (0 when none). The Metalio 470 reports
 * two, other devices one. Touch events keep coming as before (for the first finger). */
int enx_touch_points(enx_touch_point_t *points, uint32_t capacity);

/* Follow mode only (permission "display_follow"): shows an 8-bit luminance rectangle
 * (black below 128) at once, straight to the follow engine, without enx_display_present()
 * and without the frame pipeline: a few milliseconds for 480x432, so games and video can
 * reach the panel's ~60-85 Hz. Pixels settle like other follow-mode drawing (~70 ms).
 * ENX_ERR_INVALID when follow mode is off; ENX_ERR_NOT_FOUND on panels without it. */
int enx_display_follow_blit(int32_t x, int32_t y, int32_t width, int32_t height, const uint8_t *pixels,
                            uint32_t stride);
/* Follow mode only: drives the area again towards what it already shows, without a flash.
 * Fast changes leave light gray behind; re-driving a band of a moving picture every frame
 * (a rolling clean) keeps it crisp. Same results as enx_display_follow_blit(). */
int enx_display_follow_redrive(int32_t x, int32_t y, int32_t width, int32_t height);

/* Video window (follow mode, permission "display_follow"): the fastest path, for games and
 * animation. The system keeps a drive state for every pixel of the window and pushes each
 * one towards its latest colour on every panel scan (~85 Hz), restarting at once when it
 * flips, so motion stays crisp. y and height must be multiples of 8; the window should be
 * white when it starts. Frames are 1 bit per pixel (bit 7 = leftmost, 1 = white), `stride`
 * bytes per row, height rows; call as often as you have pictures (60 Hz is fine). Stopping
 * (or leaving follow mode, or exiting) ends it. */
int enx_display_video_start(int32_t x, int32_t y, int32_t width, int32_t height);
int enx_display_video_frame(const uint8_t *bits, uint32_t stride);
int enx_display_video_stop(void);
/* ABI 1.7: a frame already in the panel's order, which skips the 90-degree turn of
 * enx_display_video_frame (several ms a picture): `width` rows (the window's columns from
 * the right edge to the left: row i is column width - 1 - i), each height / 8 bytes running
 * down the window, bit 7 = top, 1 = white. */
int enx_display_video_frame_panel(const uint8_t *bits);

/* Sound the app makes itself (games, synths), permission "audio": 16-bit signed mono
 * samples at `rate` Hz (8000-48000), resampled by the system and played at the app's
 * volume like music, which the stream stops. Up to half a second is queued;
 * enx_audio_stream_write() never blocks and returns how many samples it took (0 when the
 * queue is full: write the rest later) or a negative ENX_ERR_*. Silence fills in when the
 * queue runs dry. The speaker powers up in the background (about 2 s from cold).
 * The stream closes when the application ends. */
int enx_audio_stream_open(uint32_t rate);
int32_t enx_audio_stream_write(const int16_t *samples, uint32_t count);
/* Milliseconds of sound queued and not yet played. */
int32_t enx_audio_stream_queued(void);
int enx_audio_stream_close(void);

/* ---- Fast memory (ABI 1.8) ---------------------------------------------------------- */

/* On-chip memory, several times faster than the heap (external PSRAM) for data touched
 * all the time: an emulator's RAM, a picture rendered every frame. The manifest asks for
 * an amount ("memory": {"internalKb": n}, enx-app.json "internalKb"): up to 16 KB is
 * always granted, up to 128 KB when the market grants it with the release. Before the app
 * starts the system makes room (Wi-Fi is switched off for apps without the "network"
 * permission) or refuses to start it. enx_malloc_fast() returns NULL once the quota is
 * used up (fall back to malloc); release with free(). The video window's turn buffer
 * (enx_display_video_frame, width * height / 8 bytes) also comes out of the quota while
 * it fits. WebAssembly apps get NULL (their memory is the module's own). */
void *enx_malloc_fast(size_t size);
/* Bytes of the quota still free. */
size_t enx_fast_memory_left(void);

/* ---- Lifecycle (ABI 1.7) ------------------------------------------------------------ */

/* Every application built for ABI 1.7 implements three functions and includes
 * "enx_app_entry.h" in exactly one source file (it provides the program entry):
 *
 *   int  enx_app_enter(const enx_app_context_t *context);  // set up; non-zero aborts
 *   int  enx_app_run(void);                               // the main loop
 *   void enx_app_exit(int reason);                        // save, the app is closing
 *
 * enter runs first: request permissions, load settings, draw the first screen. run is the
 * event loop. When the system closes the app (the user, inactivity, sleep, power off) it
 * calls enx_app_exit(reason) on the app's own task, inside its next enx_input_next(), and
 * then returns ENX_EVENT_EXIT_REQUEST: save there and leave run soon (3 s at most, then the
 * app is stopped). Whatever the app changed (display mode, follow mode, frontlight,
 * volume, touch, network demand, timers) the system restores after it ends, however it
 * ended. A missing function fails the link; an ABI 1.7 app that does not start through
 * the entry is refused. */
typedef enum {
    ENX_EXIT_USER = 1,     /* closed from the power menu */
    ENX_EXIT_IDLE = 2,     /* no input for the idle limit */
    ENX_EXIT_SLEEP = 3,    /* the device goes to sleep */
    ENX_EXIT_POWER = 4,    /* restart or power off */
    ENX_EXIT_SYSTEM = 5,   /* other system reasons (update, low battery) */
} enx_exit_reason_t;

typedef struct {
    uint32_t abi;            /* the firmware's (major << 16) | minor */
    uint16_t width;          /* screen, as enx_display_info() */
    uint16_t height;
    uint8_t gray_levels;
    uint8_t font_px[3];
    int8_t battery_percent;  /* -1 when unknown */
    uint8_t charging;
    uint8_t launch;          /* ABI 1.9: enx_launch_t (0 on older firmware) */
    uint8_t reserved0[1];
    char board[24];          /* "metalio-470" */
    char language[8];        /* "zh-CN" */
    uint32_t reserved[8];
} enx_app_context_t;

/* ---- Text input (ABI 1.10) --------------------------------------------------------- */

/* The system keyboard over the lower part of the app's screen: 26 keys or nine keys, pinyin
 * or English (after the system language), symbols and emoji, with a line showing the text
 * being edited, so an app needs no field of its own. The text arrives as UTF-8. While the
 * keyboard is up, touches on it are the keyboard's and HOME closes it; everything else
 * still reaches the app. */
typedef enum {
    ENX_INPUT_TEXT = 0,
    ENX_INPUT_SEARCH = 1,    /* the enter key reads "Search" unless enter_label says */
    ENX_INPUT_PASSWORD = 2,  /* English only, no candidates; shown as dots */
    ENX_INPUT_URL = 3,       /* / . .com keys */
    ENX_INPUT_NUMBER = 4,    /* digits */
} enx_input_type_t;

enum {
    ENX_INPUT_STAY_OPEN = 1,  /* keep the keyboard up after the enter key (chat, a list) */
    ENX_INPUT_NO_FIELD = 2,   /* no line with the text over the keys: the app shows it */
};

typedef struct {
    uint8_t type;             /* enx_input_type_t */
    uint8_t flags;            /* ENX_INPUT_* */
    uint8_t reserved[2];
    uint32_t max_bytes;       /* the text's limit in bytes; 0 = 256, at most 1024 */
    const char *text;         /* to start with (UTF-8); NULL = empty */
    const char *enter_label;  /* the enter key; NULL = "Done" */
} enx_text_input_t;

/* Shows the keyboard (replacing one already up). ENX_OK, or ENX_ERR_INVALID. Events:
 * ENX_EVENT_TEXT_OPENED when it is up (event.y: its top edge), ENX_EVENT_TEXT_CHANGED as the text changes, ENX_EVENT_TEXT_DONE on the enter key (then
 * ENX_EVENT_TEXT_CLOSED unless ENX_INPUT_STAY_OPEN), ENX_EVENT_TEXT_CLOSED when HOME or
 * enx_text_input_close() takes it away. */
int enx_text_input_open(const enx_text_input_t *input);
/* The text being edited (or last edited), NUL-terminated; returns its length in bytes, or
 * ENX_ERR_NO_SPACE when it does not fit (nothing copied). */
int32_t enx_text_input_get(char *buffer, uint32_t capacity);
int enx_text_input_close(void);

/* Why the app was started (enx_app_context_t.launch, ABI 1.9). */
typedef enum {
    ENX_LAUNCH_NORMAL = 0,
    ENX_LAUNCH_RESTORE = 1,  /* by the system, to come back to where it was before a deep
                              * sleep: restore what enx_app_exit() saved */
    ENX_LAUNCH_WIDGET = 2,   /* ABI 1.11: from one of its home widgets; enx_launch_place()
                              * says where to open (the widget's "open" in the manifest) */
} enx_launch_t;

/* ---- Home widgets (ABI 1.11, permission "private_storage") ------------------------- */

/* An app declares its widgets in its manifest ("widgets", see docs/WIDGETS.md); the home
 * draws them from a snapshot the app publishes. App code never runs for a widget: the app
 * publishes while the user has it open (on a change, and on exit).
 *
 * enx_widget_publish: the widget's data, a JSON object of at most 4096 bytes whose fields
 * the manifest's layout refers to ("{title}"). It is kept in private storage under the key
 * "widget.<widget_id>" and shown the next time the home is drawn. A field naming a picture
 * names a file the app wrote with enx_file_write(): an ENXI image (as the app icon, 8-bit
 * gray) of at most 32 KB. ENX_OK, ENX_ERR_INVALID (bad id or not an object),
 * ENX_ERR_NO_SPACE, ENX_ERR_PERMISSION. */
int enx_widget_publish(const char *widget_id, const char *json, uint32_t size);

/* Where a widget asked to open the app (when enx_app_context_t.launch is ENX_LAUNCH_WIDGET):
 * copies the place, NUL-terminated, and returns its length; 0 when there is none,
 * ENX_ERR_NO_SPACE when it does not fit. */
int32_t enx_launch_place(char *buffer, uint32_t capacity);

typedef void (*enx_app_exit_fn)(int reason);

int enx_app_enter(const enx_app_context_t *context);
int enx_app_run(void);
void enx_app_exit(int reason);

/* Used by enx_app_entry.h: fills the context and registers the exit callback. */
int enx_app_begin(enx_app_context_t *context, enx_app_exit_fn on_exit);

#ifdef __cplusplus
}
#endif
