/**
 * Builds the program that has Veynode beside the clock of Windows: `bun scripts/build-tray.ts <program> <win32-x64 |
 * win32-arm64>`, by Zig. `bring-for-windows.ts` puts it beside the node, whose `src/server/tray.ts` starts it. So the
 * window's Electron need not run for an icon.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { targetOf, zig } from "./build-store-starter";

const SOURCE = String.raw`
/*
 * tray <icon.ico>: each line of its input says what the chats do. It prints open, new or quit when that was pressed,
 * and ends with its input, so not later than whoever has started it.
 */
#include <windows.h>
#include <windowsx.h>
#include <shellapi.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { PRESSED = WM_APP, TOLD, OPEN = 1, NEW, QUIT };

static NOTIFYICONDATAW icon = {.cbSize = sizeof icon, .uID = 1, .uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP | NIF_SHOWTIP, .uCallbackMessage = PRESSED};
static WCHAR words[100];
static UINT taskbar_created;

static void add(void) {
  /* While the person logs in there is no taskbar yet: it says so when it is there. */
  if (!Shell_NotifyIconW(NIM_ADD, &icon)) return;
  icon.uVersion = NOTIFYICON_VERSION_4;
  Shell_NotifyIconW(NIM_SETVERSION, &icon);
}

static void say(const char *what) {
  /* The window is another program's, which Windows lets come to the front only when this one says so. */
  AllowSetForegroundWindow(ASFW_ANY);
  puts(what);
  fflush(stdout);
}

static void menu(HWND window, int x, int y) {
  HMENU all = CreatePopupMenu();
  if (words[0]) {
    AppendMenuW(all, MF_STRING | MF_GRAYED, 0, words);
    AppendMenuW(all, MF_SEPARATOR, 0, NULL);
  }
  AppendMenuW(all, MF_STRING, OPEN, L"Open Veynode");
  AppendMenuW(all, MF_STRING, NEW, L"New chat");
  AppendMenuW(all, MF_SEPARATOR, 0, NULL);
  AppendMenuW(all, MF_STRING, QUIT, L"Quit Veynode");
  SetMenuDefaultItem(all, OPEN, FALSE);
  /* Else it stays when the person presses somewhere else. */
  SetForegroundWindow(window);
  int chosen = TrackPopupMenuEx(all, TPM_RETURNCMD | TPM_RIGHTBUTTON, x, y, window, NULL);
  PostMessageW(window, WM_NULL, 0, 0);
  DestroyMenu(all);
  if (chosen == OPEN) say("open");
  if (chosen == NEW) say("new");
  if (chosen == QUIT) say("quit");
}

static LRESULT CALLBACK hear(HWND window, UINT message, WPARAM w, LPARAM l) {
  if (message == PRESSED) {
    UINT what = LOWORD(l);
    if (what == NIN_SELECT || what == NIN_KEYSELECT) say("open");
    if (what == WM_CONTEXTMENU) menu(window, GET_X_LPARAM(w), GET_Y_LPARAM(w));
    return 0;
  }
  if (message == TOLD) {
    WCHAR *told = (WCHAR *)l;
    lstrcpynW(words, told, ARRAYSIZE(words));
    free(told);
    lstrcpyW(icon.szTip, L"Veynode\n");
    lstrcatW(icon.szTip, words);
    Shell_NotifyIconW(NIM_MODIFY, &icon);
    return 0;
  }
  if (message == WM_CLOSE) {
    Shell_NotifyIconW(NIM_DELETE, &icon);
    PostQuitMessage(0);
    return 0;
  }
  if (taskbar_created && message == taskbar_created) add();
  return DefWindowProcW(window, message, w, l);
}

static DWORD WINAPI hear_node(void *window) {
  char line[400];
  while (fgets(line, sizeof line, stdin)) {
    line[strcspn(line, "\r\n")] = 0;
    WCHAR *told = calloc(400, sizeof *told);
    if (!told) break;
    MultiByteToWideChar(CP_UTF8, 0, line, -1, told, 399);
    PostMessageW(window, TOLD, 0, (LPARAM)told);
  }
  PostMessageW(window, WM_CLOSE, 0, 0);
  return 0;
}

int WINAPI wWinMain(HINSTANCE self, HINSTANCE before, LPWSTR line, int show) {
  (void)before; (void)line; (void)show;
  int count;
  WCHAR **given = CommandLineToArgvW(GetCommandLineW(), &count);
  if (!given || count < 2) return 2;
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  /* So that its menu is dark where Windows is. It has no name there, and no other way is known. */
  HMODULE theme = LoadLibraryExW(L"uxtheme.dll", NULL, LOAD_LIBRARY_SEARCH_SYSTEM32);
  FARPROC prefer = theme ? GetProcAddress(theme, MAKEINTRESOURCEA(135)) : NULL;
  if (prefer) ((int(WINAPI *)(int))(void *)prefer)(1);

  int size = GetSystemMetricsForDpi(SM_CXSMICON, GetDpiForSystem());
  icon.hIcon = LoadImageW(NULL, given[1], IMAGE_ICON, size, size, LR_LOADFROMFILE);
  if (!icon.hIcon) return 1;
  lstrcpyW(icon.szTip, L"Veynode");
  taskbar_created = RegisterWindowMessageW(L"TaskbarCreated");
  WNDCLASSW kind = {.lpfnWndProc = hear, .hInstance = self, .lpszClassName = L"VeynodeTray"};
  if (!RegisterClassW(&kind)) return 1;
  /* Never shown. One only for messages would not hear of a new taskbar. */
  icon.hWnd = CreateWindowExW(WS_EX_TOOLWINDOW, kind.lpszClassName, L"Veynode", WS_POPUP, 0, 0, 0, 0, NULL, NULL, self, NULL);
  if (!icon.hWnd) return 1;
  add();
  CreateThread(NULL, 0, hear_node, icon.hWnd, 0, NULL);
  MSG message;
  while (GetMessageW(&message, NULL, 0, 0) > 0) DispatchMessageW(&message);
  return 0;
}
`;

export async function buildTray(program: string, kind: string): Promise<void> {
  const source = `${program}.c`;
  mkdirSync(dirname(program), { recursive: true });
  writeFileSync(source, SOURCE);
  const target = targetOf(kind === "win32-x64" ? "x64" : "arm64");
  const how = ["-Os", "-s", "-municode", "-Wall", "-Werror", "-Wl,--subsystem,windows"];
  await Bun.$`${zig()} cc -target ${target} ${how} -o ${program} ${source} -luser32 -lshell32`;
  rmSync(source);
  rmSync(program.replace(/\.exe$/, ".pdb"), { force: true });
}

if (import.meta.main) await buildTray(process.argv[2]!, process.argv[3]!);
