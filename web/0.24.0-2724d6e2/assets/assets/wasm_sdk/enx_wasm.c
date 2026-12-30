// Part of every WebAssembly eink-next app (linked by tools/enx_app.py): the pieces of
// enx_app.h that are not plain host imports.
#include <stdarg.h>
#include <stdio.h>

#include "enx_app.h"

__attribute__((import_module("env"), import_name("enx_log_text"))) void enx_log_text(const char *text);

// Formatted in the app (WAMR's vsnprintf builtin), printed by the host.
void enx_log(const char *format, ...) {
    char line[256];
    va_list args;
    va_start(args, format);
    vsnprintf(line, sizeof(line), format, args);
    va_end(args);
    enx_log_text(line);
}
