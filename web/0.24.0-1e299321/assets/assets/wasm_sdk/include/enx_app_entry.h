/* eink-next application entry (ABI 1.7). Include in exactly one source file of the app,
 * after implementing enx_app_enter(), enx_app_run() and enx_app_exit() (see enx_app.h). */
#ifndef ENX_APP_ENTRY_H
#define ENX_APP_ENTRY_H

#include <string.h>

#include "enx_app.h"

int main(int argc, char *argv[]) {
    (void)argc;
    (void)argv;
    enx_app_context_t context;
    memset(&context, 0, sizeof(context));
    if (enx_app_begin(&context, enx_app_exit) != ENX_OK) return 1;
    if (enx_app_enter(&context) != ENX_OK) return 0;
    return enx_app_run();
}

#endif
