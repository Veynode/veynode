/**
 * Builds the program through which files are dragged out of a screen of Windows, and out of a page into the apps there, by
 * Zig. `bring-for-windows.ts` puts it beside the node, whose `src/bench/file-drag.ts` starts it.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { WORDS } from "./build-file-drag-linux";
import { targetOf, zig } from "./build-store-starter";

const SOURCE = String.raw`
/*
 * file-drag held: prints as JSON the files that are being dragged now, by whatever app. Windows tells that only to a window
 * under the pointer, so for a moment there is one that nobody sees. It takes nothing: while there are files it stays under
 * the pointer until the button is up, and they are where they were. Escape would be heard only by the window in front.
 *
 * file-drag take <folder>: drags on what somebody at this computer drags already with the button down, out of a window that
 * is not to have it any more. It reads and says the same as on a Mac (build-file-drag.ts). Files that are not here yet are
 * to come into the folder, once they were let go and an app asks for what is in them; it gets them as from an archive.
 *
 * file-drag give [<folder>]: has files under the pointer for the next press of the mouse, which the engine of the screen
 * makes, as on a Mac. The folder is for files that are not here yet. After "give up" nothing gets them any more.
 */
#define WIN32_LEAN_AND_MEAN
#define INITGUID
#include <new>
#include <windows.h>
#include <ole2.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shldisp.h>
#include <shlwapi.h>
#include <fcntl.h>
#include <io.h>
${WORDS}
enum { SIDE = 40, READY_MS = 1000, LOOK_MS = 300, NUDGE_MS = 30, PRESS_MS = 1000, STAY_MS = 3000, IDLE_MS = 60000 };
enum { SAID = WM_APP, SAID_BACK = 1, SAID_AWAY, SAID_DONE, SAID_FAILED, SAID_UP, SAID_OVER };

static WCHAR *wide(const char *text) {
  int length = MultiByteToWideChar(CP_UTF8, 0, text, -1, NULL, 0);
  WCHAR *it = (WCHAR *)malloc(length * sizeof *it);
  MultiByteToWideChar(CP_UTF8, 0, text, -1, it, length);
  return it;
}
static char *narrow(const WCHAR *text) {
  int length = WideCharToMultiByte(CP_UTF8, 0, text, -1, NULL, 0, NULL, NULL);
  char *it = (char *)malloc(length);
  WideCharToMultiByte(CP_UTF8, 0, text, -1, it, length, NULL, NULL);
  return it;
}

/* The left one of the person, whichever of the two that is. */
static bool is_down() { return GetAsyncKeyState(GetSystemMetrics(SM_SWAPBUTTON) ? VK_RBUTTON : VK_LBUTTON) & 0x8000; }

static void mouse(const DWORD *what, int count, int aside = 0) {
  INPUT inputs[2] = {};
  for (int i = 0; i < count; i++) {
    inputs[i].type = INPUT_MOUSE;
    inputs[i].mi.dwFlags = what[i];
    inputs[i].mi.dx = aside;
  }
  SendInput(count, inputs, sizeof *inputs);
}

static bool is_pressed;
static LRESULT CALLBACK hear(HWND window, UINT message, WPARAM w, LPARAM l) {
  if (message == WM_LBUTTONDOWN || message == WM_RBUTTONDOWN) is_pressed = true;
  if (message == WM_MOUSEACTIVATE) return MA_NOACTIVATE;
  return DefWindowProcW(window, message, w, l);
}

/* Under the pointer, and as good as clear: what is wholly clear gets nothing. */
static HWND show() {
  WNDCLASSW kind = {};
  kind.lpfnWndProc = hear;
  kind.hInstance = GetModuleHandleW(NULL);
  kind.lpszClassName = L"VeynodeDrag";
  RegisterClassW(&kind);
  POINT at;
  GetCursorPos(&at);
  HWND window = CreateWindowExW(WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, kind.lpszClassName, L"",
                                WS_POPUP, at.x - SIDE / 2, at.y - SIDE / 2, SIDE, SIDE, NULL, NULL, kind.hInstance, NULL);
  SetLayeredWindowAttributes(window, 0, 1, LWA_ALPHA);
  ShowWindow(window, SW_SHOWNOACTIVATE);
  return window;
}

/* Goes on until this is so, or for so many ms. */
static void pump(DWORD within, const bool &is_so) {
  MSG message;
  for (ULONGLONG late = GetTickCount64() + within; !is_so && GetTickCount64() < late;) {
    MsgWaitForMultipleObjects(0, NULL, FALSE, 10, QS_ALLINPUT);
    while (!is_so && PeekMessageW(&message, NULL, 0, 0, PM_REMOVE)) {
      TranslateMessage(&message);
      DispatchMessageW(&message);
    }
  }
}

/* What there is only one of, for as long as the program runs. */
#define ONE_OF_THESE \
  STDMETHODIMP_(ULONG) AddRef() override { return 2; } \
  STDMETHODIMP_(ULONG) Release() override { return 1; }

/* ---- held ---- */

static bool has_looked;
struct Looks : IDropTarget {
  ONE_OF_THESE
  STDMETHODIMP QueryInterface(REFIID id, void **it) override {
    bool is = id == IID_IUnknown || id == IID_IDropTarget;
    *it = is ? this : NULL;
    return is ? S_OK : E_NOINTERFACE;
  }
  STDMETHODIMP DragEnter(IDataObject *data, DWORD, POINTL, DWORD *effect) override {
    *effect = DROPEFFECT_NONE;
    FORMATETC form = {CF_HDROP, NULL, DVASPECT_CONTENT, -1, TYMED_HGLOBAL};
    STGMEDIUM medium;
    if (!has_looked && SUCCEEDED(data->GetData(&form, &medium))) {
      HDROP drop = (HDROP)medium.hGlobal;
      for (UINT i = 0, count = DragQueryFileW(drop, 0xFFFFFFFF, NULL, 0); i < count; i++) {
        UINT length = DragQueryFileW(drop, i, NULL, 0) + 1;
        WCHAR *path = (WCHAR *)malloc(length * sizeof *path);
        DragQueryFileW(drop, i, path, length);
        DWORD about = GetFileAttributesW(path);
        if (about != INVALID_FILE_ATTRIBUTES) {
          add_file(narrow(path));
          files[file_count - 1].is_folder = (about & FILE_ATTRIBUTE_DIRECTORY) != 0;
        }
        free(path);
      }
      ReleaseStgMedium(&medium);
    }
    has_looked = true;
    return S_OK;
  }
  STDMETHODIMP DragOver(DWORD, POINTL, DWORD *effect) override { *effect = DROPEFFECT_NONE; return S_OK; }
  STDMETHODIMP DragLeave() override { return S_OK; }
  STDMETHODIMP Drop(IDataObject *, DWORD, POINTL, DWORD *effect) override { *effect = DROPEFFECT_NONE; return S_OK; }
};

static void held() {
  if (!is_down()) return say_held();
  static Looks looks;
  HWND window = show();
  RegisterDragDrop(window, &looks);
  /* A pointer that rests is over the window only once it moves. */
  const DWORD move = MOUSEEVENTF_MOVE;
  for (int i = 0; i < LOOK_MS / NUDGE_MS && !has_looked; i++) {
    pump(NUDGE_MS, has_looked);
    if (!has_looked) mouse(&move, 1, i % 2 ? 1 : -1);
  }
  say_held();
  const bool never = false;
  POINT at;
  for (ULONGLONG late = GetTickCount64() + STAY_MS; file_count && is_down() && GetTickCount64() < late; pump(10, never)) {
    GetCursorPos(&at);
    SetWindowPos(window, HWND_TOPMOST, at.x - SIDE / 2, at.y - SIDE / 2, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE);
  }
  /* The app still asks it once what becomes of them. */
  if (file_count) pump(LOOK_MS, never);
  RevokeDragDrop(window);
  DestroyWindow(window);
}

/* ---- take ---- */

static WCHAR *folder;
static bool is_given_up, is_back, is_let_go, is_told, is_there, has_failed, is_settled, is_over, is_taken;
static int streams;
static ULONGLONG used_at;

static DWORD WINAPI listen(void *main) {
  char line[256];
  while (fgets(line, sizeof line, stdin)) {
    line[strcspn(line, "\r\n")] = 0;
    WPARAM what = !strcmp(line, "back") ? SAID_BACK : !strcmp(line, "away") ? SAID_AWAY : !strcmp(line, "done") ? SAID_DONE
                : !strcmp(line, "failed") ? SAID_FAILED : !strcmp(line, "give up") ? SAID_UP : 0;
    if (what) PostThreadMessageW((DWORD)(DWORD_PTR)main, SAID, what, 0);
  }
  PostThreadMessageW((DWORD)(DWORD_PTR)main, SAID, SAID_OVER, 0);
  return 0;
}
/* The loop of a drag and the one of a call to another app take the messages too: these are for no window, so a hook has them. */
static LRESULT CALLBACK said(int code, WPARAM removes, LPARAM l) {
  MSG *message = (MSG *)l;
  if (code >= 0 && removes == PM_REMOVE && message->message == SAID && !message->hwnd) {
    if (message->wParam == SAID_UP) is_given_up = true;
    if (message->wParam == SAID_BACK) is_back = true;
    if (message->wParam == SAID_AWAY) is_back = false;
    if (message->wParam == SAID_DONE) is_there = is_settled = true;
    if (message->wParam == SAID_FAILED) has_failed = is_settled = true;
    if (message->wParam == SAID_OVER) {
      is_over = true;
      if (!is_there) has_failed = is_settled = true;
    }
  }
  return CallNextHookEx(NULL, code, removes, l);
}

/* All that has come, each folder before what is in it. The names are as they are in an archive. */
typedef struct { WCHAR name[MAX_PATH]; DWORD attributes; ULARGE_INTEGER size; FILETIME changed; } Item;
static Item *items;
static int item_count;
static Item *add_item() {
  items = (Item *)realloc(items, (item_count + 1) * sizeof *items);
  memset(&items[item_count], 0, sizeof *items);
  return &items[item_count++];
}
/* False when a name is longer than an app can be told. */
static bool walk(const WCHAR *inside, const WCHAR *what) {
  WCHAR pattern[1024];
  if (swprintf(pattern, 1024, L"%ls\\%ls%ls", folder, inside, what) < 0) return false;
  WIN32_FIND_DATAW found;
  HANDLE search = FindFirstFileW(pattern, &found);
  if (search == INVALID_HANDLE_VALUE) return GetLastError() == ERROR_FILE_NOT_FOUND;
  bool is_whole = true;
  do {
    if (!wcscmp(found.cFileName, L".") || !wcscmp(found.cFileName, L"..")) continue;
    if (wcslen(inside) + wcslen(found.cFileName) >= MAX_PATH) { is_whole = false; break; }
    Item *one = add_item();
    wcscpy(one->name, inside);
    wcscat(one->name, found.cFileName);
    one->attributes = found.dwFileAttributes & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_READONLY | FILE_ATTRIBUTE_HIDDEN);
    one->size.LowPart = found.nFileSizeLow;
    one->size.HighPart = found.nFileSizeHigh;
    one->changed = found.ftLastWriteTime;
    if (!(found.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) || found.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) continue;
    WCHAR deeper[MAX_PATH + 1];
    wcscpy(deeper, one->name);
    if (wcslen(deeper) + 1 >= MAX_PATH) { is_whole = false; break; }
    wcscat(deeper, L"\\");
    is_whole = walk(deeper, L"*");
  } while (is_whole && FindNextFileW(search, &found));
  FindClose(search);
  return is_whole;
}

/* Until they were let go only their names are known, and nothing is fetched. */
static void list_names() {
  free(items);
  items = NULL;
  item_count = 0;
  for (int i = 0; i < file_count; i++) {
    WCHAR *name = wide(files[i].text);
    Item *one = add_item();
    lstrcpynW(one->name, name, MAX_PATH);
    one->attributes = files[i].is_folder ? FILE_ATTRIBUTE_DIRECTORY : FILE_ATTRIBUTE_NORMAL;
    free(name);
  }
}

static bool fetch() {
  if (!is_told) {
    is_told = true;
    say("took");
    char *there = narrow(folder);
    say_where(there, '\\');
    free(there);
    pump(INFINITE, is_settled);
    if (is_there) {
      free(items);
      items = NULL;
      item_count = 0;
      if (!walk(L"", L"*")) has_failed = true;
    }
  } else pump(INFINITE, is_settled);
  return is_there && !has_failed;
}

/* The program is not to end before the app has read all of it. */
struct Reads : IStream {
  LONG count = 1;
  IStream *file;
  Reads(IStream *file) : file(file) { streams++; }
  STDMETHODIMP QueryInterface(REFIID id, void **it) override {
    bool is = id == IID_IUnknown || id == IID_IStream || id == IID_ISequentialStream;
    *it = is ? this : NULL;
    if (is) AddRef();
    return is ? S_OK : E_NOINTERFACE;
  }
  STDMETHODIMP_(ULONG) AddRef() override { return ++count; }
  STDMETHODIMP_(ULONG) Release() override {
    ULONG left = --count;
    if (!left) {
      file->Release();
      streams--;
      used_at = GetTickCount64();
      free(this);
    }
    return left;
  }
  STDMETHODIMP Read(void *to, ULONG size, ULONG *got) override { used_at = GetTickCount64(); return file->Read(to, size, got); }
  STDMETHODIMP Write(const void *, ULONG, ULONG *) override { return STG_E_ACCESSDENIED; }
  STDMETHODIMP Seek(LARGE_INTEGER by, DWORD from, ULARGE_INTEGER *at) override { return file->Seek(by, from, at); }
  STDMETHODIMP SetSize(ULARGE_INTEGER) override { return STG_E_ACCESSDENIED; }
  STDMETHODIMP CopyTo(IStream *to, ULARGE_INTEGER size, ULARGE_INTEGER *read, ULARGE_INTEGER *written) override { return file->CopyTo(to, size, read, written); }
  STDMETHODIMP Commit(DWORD) override { return S_OK; }
  STDMETHODIMP Revert() override { return S_OK; }
  STDMETHODIMP LockRegion(ULARGE_INTEGER, ULARGE_INTEGER, DWORD) override { return STG_E_INVALIDFUNCTION; }
  STDMETHODIMP UnlockRegion(ULARGE_INTEGER, ULARGE_INTEGER, DWORD) override { return STG_E_INVALIDFUNCTION; }
  STDMETHODIMP Stat(STATSTG *about, DWORD how) override { return file->Stat(about, how); }
  STDMETHODIMP Clone(IStream **) override { return E_NOTIMPL; }
};

static CLIPFORMAT names_form, contents_form, effect_form;
static bool in_operation;
static LONG held_by = 1;

/* Files that are not here yet. */
struct Promises : IDataObject, IDataObjectAsyncCapability {
  STDMETHODIMP_(ULONG) AddRef() override { return ++held_by; }
  STDMETHODIMP_(ULONG) Release() override { return --held_by; }
  STDMETHODIMP QueryInterface(REFIID id, void **it) override {
    *it = id == IID_IUnknown || id == IID_IDataObject ? (void *)(IDataObject *)this
        : id == IID_IDataObjectAsyncCapability ? (void *)(IDataObjectAsyncCapability *)this : NULL;
    if (*it) AddRef();
    return *it ? S_OK : E_NOINTERFACE;
  }
  STDMETHODIMP QueryGetData(FORMATETC *form) override {
    if (form->cfFormat == names_form || form->cfFormat == effect_form) return form->tymed & TYMED_HGLOBAL ? S_OK : DV_E_TYMED;
    if (form->cfFormat == contents_form) return form->tymed & TYMED_ISTREAM ? S_OK : DV_E_TYMED;
    return DV_E_FORMATETC;
  }
  STDMETHODIMP GetData(FORMATETC *form, STGMEDIUM *medium) override {
    memset(medium, 0, sizeof *medium);
    HRESULT is = QueryGetData(form);
    if (is != S_OK) return is;
    if (form->cfFormat == effect_form) {
      HGLOBAL room = GlobalAlloc(GHND, sizeof(DWORD));
      *(DWORD *)GlobalLock(room) = DROPEFFECT_COPY;
      GlobalUnlock(room);
      medium->tymed = TYMED_HGLOBAL;
      medium->hGlobal = room;
      return S_OK;
    }
    /* The page that has them back knows them itself. */
    bool comes = is_let_go && !is_back;
    if (comes && !fetch()) return HRESULT_FROM_WIN32(ERROR_CANCELLED);
    if (form->cfFormat == contents_form) {
      if (!comes || form->lindex < 0 || form->lindex >= item_count) return comes ? DV_E_LINDEX : E_FAIL;
      if (items[form->lindex].attributes & FILE_ATTRIBUTE_DIRECTORY) return DV_E_LINDEX;
      WCHAR path[2048];
      if (swprintf(path, 2048, L"%ls\\%ls", folder, items[form->lindex].name) < 0) return E_FAIL;
      IStream *file;
      HRESULT opened = SHCreateStreamOnFileEx(path, STGM_READ | STGM_SHARE_DENY_WRITE, 0, FALSE, NULL, &file);
      if (FAILED(opened)) return opened;
      void *room = malloc(sizeof(Reads));
      medium->tymed = TYMED_ISTREAM;
      medium->pstm = new (room) Reads(file);
      return S_OK;
    }
    if (!item_count) return E_FAIL;
    HGLOBAL room = GlobalAlloc(GHND, sizeof(FILEGROUPDESCRIPTORW) + (item_count - 1) * sizeof(FILEDESCRIPTORW));
    if (!room) return E_OUTOFMEMORY;
    FILEGROUPDESCRIPTORW *all = (FILEGROUPDESCRIPTORW *)GlobalLock(room);
    all->cItems = item_count;
    for (int i = 0; i < item_count; i++) {
      FILEDESCRIPTORW *one = &all->fgd[i];
      one->dwFlags = FD_ATTRIBUTES | FD_UNICODE | FD_PROGRESSUI;
      one->dwFileAttributes = items[i].attributes;
      wcscpy(one->cFileName, items[i].name);
      if (!comes) continue;
      one->dwFlags |= FD_WRITESTIME;
      one->ftLastWriteTime = items[i].changed;
      if (items[i].attributes & FILE_ATTRIBUTE_DIRECTORY) continue;
      one->dwFlags |= FD_FILESIZE;
      one->nFileSizeLow = items[i].size.LowPart;
      one->nFileSizeHigh = items[i].size.HighPart;
    }
    GlobalUnlock(room);
    medium->tymed = TYMED_HGLOBAL;
    medium->hGlobal = room;
    return S_OK;
  }
  STDMETHODIMP GetDataHere(FORMATETC *, STGMEDIUM *) override { return E_NOTIMPL; }
  STDMETHODIMP GetCanonicalFormatEtc(FORMATETC *, FORMATETC *to) override { to->ptd = NULL; return E_NOTIMPL; }
  STDMETHODIMP SetData(FORMATETC *, STGMEDIUM *, BOOL) override { return E_NOTIMPL; }
  STDMETHODIMP EnumFormatEtc(DWORD way, IEnumFORMATETC **all) override {
    if (way != DATADIR_GET) return E_NOTIMPL;
    FORMATETC forms[] = {{names_form, NULL, DVASPECT_CONTENT, -1, TYMED_HGLOBAL},
                         {contents_form, NULL, DVASPECT_CONTENT, -1, TYMED_ISTREAM},
                         {effect_form, NULL, DVASPECT_CONTENT, -1, TYMED_HGLOBAL}};
    return SHCreateStdEnumFmtEtc(3, forms, all);
  }
  STDMETHODIMP DAdvise(FORMATETC *, DWORD, IAdviseSink *, DWORD *) override { return OLE_E_ADVISENOTSUPPORTED; }
  STDMETHODIMP DUnadvise(DWORD) override { return OLE_E_ADVISENOTSUPPORTED; }
  STDMETHODIMP EnumDAdvise(IEnumSTATDATA **) override { return OLE_E_ADVISENOTSUPPORTED; }
  /* So the app that takes them goes on meanwhile. */
  STDMETHODIMP SetAsyncMode(BOOL) override { return S_OK; }
  STDMETHODIMP GetAsyncMode(BOOL *is) override { *is = TRUE; return S_OK; }
  STDMETHODIMP StartOperation(IBindCtx *) override { in_operation = true; return S_OK; }
  STDMETHODIMP InOperation(BOOL *is) override { *is = in_operation; return S_OK; }
  STDMETHODIMP EndOperation(HRESULT, IBindCtx *, DWORD) override { in_operation = false; is_taken = true; return S_OK; }
};

struct Drags : IDropSource {
  ONE_OF_THESE
  STDMETHODIMP QueryInterface(REFIID id, void **it) override {
    bool is = id == IID_IUnknown || id == IID_IDropSource;
    *it = is ? this : NULL;
    return is ? S_OK : E_NOINTERFACE;
  }
  STDMETHODIMP QueryContinueDrag(BOOL is_escape, DWORD keys) override {
    /* The keys are for the window in front, which is another one. */
    if (is_escape || is_over || is_given_up || GetAsyncKeyState(VK_ESCAPE)) return DRAGDROP_S_CANCEL;
    if (keys & (MK_LBUTTON | MK_RBUTTON)) return S_OK;
    is_let_go = true;
    return DRAGDROP_S_DROP;
  }
  STDMETHODIMP GiveFeedback(DWORD) override { return DRAGDROP_S_USEDEFAULTCURSORS; }
};

/* BHID_DataObject, which the headers of Zig leave out. */
static const GUID DATA_OF_ITEMS = {0xb8c0bd9f, 0xed24, 0x455c, {0x83, 0xe6, 0xd5, 0x39, 0x0c, 0x4f, 0xe8, 0xc4}};
/* As the Explorer has them, with all that apps ask of it. */
static IDataObject *of_shell() {
  LPITEMIDLIST *ids = (LPITEMIDLIST *)calloc(file_count, sizeof *ids);
  IShellItemArray *all = NULL;
  IDataObject *data = NULL;
  int count = 0;
  for (int i = 0; i < file_count; i++) {
    WCHAR *path = wide(files[i].text);
    if (SUCCEEDED(SHParseDisplayName(path, NULL, &ids[count], 0, NULL))) count++;
    free(path);
  }
  if (count && SUCCEEDED(SHCreateShellItemArrayFromIDLists(count, (LPCITEMIDLIST *)ids, &all))) {
    all->BindToHandler(NULL, DATA_OF_ITEMS, IID_IDataObject, (void **)&data);
    all->Release();
  }
  for (int i = 0; i < count; i++) CoTaskMemFree(ids[i]);
  free(ids);
  return data;
}

static char *first_line() {
  size_t length = 0, room = 4096;
  char *line = (char *)malloc(room);
  for (int one; (one = getchar()) != EOF && one != '\n';) {
    line[length] = one;
    if (++length == room) line = (char *)realloc(line, room *= 2);
  }
  line[length] = 0;
  return line;
}

/* The window goes along until the engine has pressed on it: its pointer may still be on the way there. */
static bool await_press(HWND window) {
  bool is_ready = false;
  for (ULONGLONG late = GetTickCount64() + READY_MS; !is_pressed && !is_given_up && !is_over && GetTickCount64() < late;) {
    POINT at;
    GetCursorPos(&at);
    if (!is_down()) SetWindowPos(window, HWND_TOPMOST, at.x - SIDE / 2, at.y - SIDE / 2, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE);
    /* Something may lie above even this, such as the taskbar, and would get the press. */
    if (!is_ready && WindowFromPoint(at) == window) {
      is_ready = true;
      say("ready");
    }
    pump(10, is_pressed);
  }
  return is_pressed;
}

/* The press was in another program, which keeps the pointer until the button is up. The person has it down still. */
static bool press_again(HWND window) {
  POINT at;
  GetCursorPos(&at);
  if (WindowFromPoint(at) != window) return false;
  bool is_swapped = GetSystemMetrics(SM_SWAPBUTTON);
  const DWORD again[] = {(DWORD)(is_swapped ? MOUSEEVENTF_RIGHTUP : MOUSEEVENTF_LEFTUP),
                         (DWORD)(is_swapped ? MOUSEEVENTF_RIGHTDOWN : MOUSEEVENTF_LEFTDOWN)};
  mouse(again, 2);
  pump(PRESS_MS, is_pressed);
  return is_pressed;
}

static int take(bool is_given) {
  read_files(first_line());
  if (!file_count) return 2;
  names_form = RegisterClipboardFormatW(CFSTR_FILEDESCRIPTORW);
  contents_form = RegisterClipboardFormatW(CFSTR_FILECONTENTS);
  effect_form = RegisterClipboardFormatW(CFSTR_PREFERREDDROPEFFECT);
  SetWindowsHookExW(WH_GETMESSAGE, said, NULL, GetCurrentThreadId());
  static Promises promises;
  static Drags drags;
  if (are_names) list_names();
  IDataObject *data = are_names ? &promises : of_shell();
  if (!data || (!is_given && !is_down())) { say("refused"); return 0; }
  HWND window = show();
  CreateThread(NULL, 0, listen, (void *)(DWORD_PTR)GetCurrentThreadId(), 0, NULL);
  if (!(is_given ? await_press(window) : press_again(window))) { say("refused"); return 0; }
  GetAsyncKeyState(VK_ESCAPE);
  say("lifted");
  /* What is below it takes them. */
  SetWindowLongPtrW(window, GWL_EXSTYLE, GetWindowLongPtrW(window, GWL_EXSTYLE) | WS_EX_TRANSPARENT);
  DWORD effect = DROPEFFECT_NONE, may = are_names || are_copies ? DROPEFFECT_COPY : DROPEFFECT_COPY | DROPEFFECT_MOVE | DROPEFFECT_LINK;
  HRESULT ended = SHDoDragDrop(window, data, &drags, may, &effect);
  DestroyWindow(window);
  /* An app may say none of a move that it has done by itself. */
  bool took = ended == DRAGDROP_S_DROP && !is_back;
  if (!are_names) {
    if (took && effect == DROPEFFECT_NONE) {
      WCHAR *first = wide(files[0].text);
      took = GetFileAttributesW(first) == INVALID_FILE_ATTRIBUTES;
      free(first);
    }
    say(took ? "took" : "refused");
    return 0;
  }
  if (!is_told && (!took || (effect == DROPEFFECT_NONE && !in_operation))) { say("refused"); return 0; }
  /* The app reads them now, and says when it is done if it does so by the way. */
  used_at = GetTickCount64();
  const bool never = false;
  while (in_operation || streams || (held_by > 1 && !is_taken && GetTickCount64() - used_at < IDLE_MS)) pump(20, never);
  if (!is_told) say("refused");
  return 0;
}

int wmain(int count, WCHAR **words) {
  /* Lines that end as everywhere else. */
  _setmode(_fileno(stdout), _O_BINARY);
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  if (FAILED(OleInitialize(NULL))) return 1;
  bool is_given = count > 1 && !wcscmp(words[1], L"give");
  if (is_given || (count > 2 && !wcscmp(words[1], L"take"))) {
    folder = count > 2 ? words[2] : NULL;
    int code = take(is_given);
    fflush(stdout);
    ExitProcess(code);
  }
  if (count < 2 || wcscmp(words[1], L"held")) return 2;
  held();
  ExitProcess(0);
}
`;

/** `kind`: win32-x64 or win32-arm64. */
export async function buildFileDragForWindows(program: string, kind: string): Promise<void> {
  const source = `${program}.cpp`;
  mkdirSync(dirname(program), { recursive: true });
  writeFileSync(source, SOURCE);
  const how = ["-Os", "-s", "-municode", "-Wall", "-Werror", "-fno-exceptions", "-fno-rtti", "-Wl,--subsystem,windows"];
  const target = targetOf(kind.endsWith("arm64") ? "arm64" : "x64");
  await Bun.$`${zig()} c++ -target ${target} ${how} -o ${program} ${source} -lole32 -luuid -lshell32 -lshlwapi -luser32`;
  rmSync(source);
  rmSync(program.replace(/\.exe$/, ".pdb"), { force: true });
}

if (import.meta.main) await buildFileDragForWindows(process.argv[2]!, process.argv[3]!);
