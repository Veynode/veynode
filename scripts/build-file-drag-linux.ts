/**
 * Builds the program through which files are dragged out of a screen of Linux, and out of a page into the apps there, by
 * Zig. `bring-for-linux.ts` puts it beside the node, whose `src/bench/file-drag.ts` starts it. It needs X11: under Wayland
 * a program can neither see what another one drags nor go on with it.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { zig } from "./build-store-starter";

/** What it reads and says, in C and for the program of Windows too. */
export const WORDS = String.raw`
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* The files of the first line: "paths", or "names" of those that are not here yet, each with whether it is a "folder". */
typedef struct { char *text; int is_folder; } File;
static File *files;
static int file_count, are_names, are_copies;

static void add_file(char *text) {
  files = (File *)realloc(files, (file_count + 1) * sizeof *files);
  files[file_count].text = text;
  files[file_count++].is_folder = 0;
}

/* The string of JSON that begins after its quote, and where it ends. What is escaped is never more than of three bytes. */
static char *unquote(const char **from) {
  const char *at = *from;
  char *text = (char *)malloc(strlen(at) + 1), *to = text;
  for (; *at && *at != '"'; at++) {
    if (*at != '\\') { *to++ = *at; continue; }
    if (!*++at) break;
    if (*at != 'u') {
      *to++ = *at == 'n' ? '\n' : *at == 't' ? '\t' : *at == 'r' ? '\r' : *at == 'b' ? '\b' : *at == 'f' ? '\f' : *at;
      continue;
    }
    unsigned code = 0;
    for (int i = 0; i < 4 && at[1]; i++) {
      char digit = *++at;
      code = code * 16 + (digit <= '9' ? digit - '0' : (digit | 32) - 'a' + 10);
    }
    if (code < 0x80) *to++ = code;
    else if (code < 0x800) { *to++ = 0xc0 | code >> 6; *to++ = 0x80 | (code & 63); }
    else { *to++ = 0xe0 | code >> 12; *to++ = 0x80 | (code >> 6 & 63); *to++ = 0x80 | (code & 63); }
  }
  *to = 0;
  *from = *at ? at + 1 : at;
  return text;
}

static void read_files(const char *json) {
  char *key = NULL;
  while (*json) {
    if (*json == '"') {
      json++;
      char *text = unquote(&json);
      while (*json == ' ') json++;
      if (*json == ':') {
        free(key);
        key = text;
      } else if (key && (!strcmp(key, "paths") || !strcmp(key, "name"))) {
        are_names = !strcmp(key, "name");
        add_file(text);
      } else free(text);
      continue;
    }
    if (*json == 't' && key) {
      if (!strcmp(key, "folder") && file_count) files[file_count - 1].is_folder = 1;
      if (!strcmp(key, "copies")) are_copies = 1;
    }
    json++;
  }
  free(key);
}

static void quote(const char *text) {
  putchar('"');
  for (; *text; text++) {
    if (*text == '"' || *text == '\\') printf("\\%c", *text);
    else if ((unsigned char)*text < 32) printf("\\u%04x", *text);
    else putchar(*text);
  }
  putchar('"');
}

static void say(const char *word) {
  puts(word);
  fflush(stdout);
}

static void say_held(void) {
  for (int only_folders = 0; only_folders < 2; only_folders++) {
    fputs(only_folders ? "],\"folders\":[" : "{\"paths\":[", stdout);
    for (int i = 0, some = 0; i < file_count; i++) {
      if (only_folders && !files[i].is_folder) continue;
      if (some++) putchar(',');
      quote(files[i].text);
    }
  }
  say("]}");
}

/* Where each of those that are not here yet is to come. */
static void say_where(const char *folder, char slash) {
  for (int i = 0; i < file_count; i++) {
    char *path = (char *)malloc(strlen(folder) + strlen(files[i].text) + 2);
    sprintf(path, "%s%c%s", folder, slash, files[i].text);
    fputs("to {\"name\":", stdout);
    quote(files[i].text);
    fputs(",\"path\":", stdout);
    quote(path);
    say("}");
    free(path);
  }
}
`;

const SOURCE = String.raw`
/*
 * file-drag held: prints as JSON the files that are being dragged now, by whatever app. If there are some, a window that
 * nobody sees stays under the pointer until the button is up, and takes nothing: so they are where they were. Of Escape
 * not every app hears in time.
 *
 * file-drag take <folder>: drags on what somebody at this computer drags already with the button down, out of a window that
 * is not to have it any more. It reads and says the same as on a Mac (build-file-drag.ts). Files that are not here yet are
 * to come into the folder, and only then the app under them hears that they were let go.
 *
 * file-drag give [<folder>]: has files under the pointer for the next press of the mouse, which the engine of the screen
 * makes, as on a Mac. The folder is for files that are not here yet. After "give up" nothing gets them any more.
 *
 * The browser has the pointer until the button is up, and X11 gives it to nobody else. To speak with the apps under it as
 * one that drags (freedesktop.org, XDND) takes only where it is.
 */
#define _GNU_SOURCE
#include <ctype.h>
#include <dlfcn.h>
#include <poll.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>
${WORDS}
typedef struct _XDisplay Display;
typedef unsigned long XID;
/* The beginning is the same in all. */
#define ANY int type; unsigned long serial; int send_event; Display *display
typedef struct { ANY; XID window, kind; int format; long l[5]; } Message;
typedef struct { ANY; XID owner, requestor, selection, target, property; unsigned long time; } Request;
typedef struct { ANY; XID requestor, selection, target, property; unsigned long time; } Notify;
typedef struct { ANY; XID window, atom; unsigned long time; int state; } Property;
typedef union { int type; Message message; Request request; Notify notify; Property property; long pad[24]; } XEvent;
typedef struct {
  unsigned long pixmap, pixel, border_pixmap, border_pixel;
  int bit_gravity, win_gravity, backing_store;
  unsigned long planes, backing_pixel;
  int save_under;
  long event_mask, stopped_mask;
  int override_redirect;
  XID colormap, cursor;
} Attributes;
enum { PROPERTY = 28, REQUEST = 30, NOTIFY = 31, MESSAGE = 33, PRESSED = 4, PRESS_MASK = 1 << 2, EVENTS = 1 << 11, XA_ATOM = 4, PROPERTY_MASK = 1 << 22, OVERRIDE = 1 << 9 };
enum { SHIFT = 1, CONTROL = 4, LEFT = 1 << 8, VERSION = 5, ESCAPE = 0xff1b, SHAPE_INPUT = 2 };
enum { STAY_MS = 3000, SIDE = 40, INPUT_ONLY = 2, STEP_MS = 10, AGAIN_MS = 200, ANSWER_MS = 1000, FINISH_MS = 10000, AWAY = 12, WIDTH = 24, HEIGHT = 30 };

#define X11(of) \
  of(Display *, XOpenDisplay, (const char *)) \
  of(XID, XDefaultRootWindow, (Display *)) \
  of(int, XConnectionNumber, (Display *)) \
  of(int, XPending, (Display *)) \
  of(int, XNextEvent, (Display *, XEvent *)) \
  of(int, XFlush, (Display *)) \
  of(int, XSync, (Display *, int)) \
  of(int, XFree, (void *)) \
  of(int, XQueryPointer, (Display *, XID, XID *, XID *, int *, int *, int *, int *, unsigned *)) \
  of(int, XQueryKeymap, (Display *, char *)) \
  of(unsigned char, XKeysymToKeycode, (Display *, XID)) \
  of(XID, XInternAtom, (Display *, const char *, int)) \
  of(XID, XCreateSimpleWindow, (Display *, XID, int, int, unsigned, unsigned, unsigned, unsigned long, unsigned long)) \
  of(XID, XCreateWindow, (Display *, XID, int, int, unsigned, unsigned, unsigned, int, unsigned, void *, unsigned long, Attributes *)) \
  of(int, XDestroyWindow, (Display *, XID)) \
  of(int, XRaiseWindow, (Display *, XID)) \
  of(int, XWarpPointer, (Display *, XID, XID, int, int, unsigned, unsigned, int, int)) \
  of(int, XChangeWindowAttributes, (Display *, XID, unsigned long, Attributes *)) \
  of(int, XSelectInput, (Display *, XID, long)) \
  of(int, XMapRaised, (Display *, XID)) \
  of(int, XMoveWindow, (Display *, XID, int, int)) \
  of(int, XSetSelectionOwner, (Display *, XID, XID, unsigned long)) \
  of(XID, XGetSelectionOwner, (Display *, XID)) \
  of(int, XConvertSelection, (Display *, XID, XID, XID, XID, unsigned long)) \
  of(int, XSendEvent, (Display *, XID, int, long, XEvent *)) \
  of(int, XChangeProperty, (Display *, XID, XID, XID, int, int, const unsigned char *, int)) \
  of(int, XDeleteProperty, (Display *, XID, XID)) \
  of(int, XGetWindowProperty, (Display *, XID, XID, long, long, int, XID, XID *, int *, unsigned long *, unsigned long *, unsigned char **)) \
  of(void *, XSetErrorHandler, (int (*)(Display *, void *)))
#define DECLARE(what, name, takes) static what (*name) takes;
X11(DECLARE)

static Display *display;
static XID root, own;

static long now(void) {
  struct timespec time;
  clock_gettime(CLOCK_MONOTONIC, &time);
  return time.tv_sec * 1000 + time.tv_nsec / 1000000;
}
static XID atom(const char *name) { return XInternAtom(display, name, 0); }

static unsigned long number(XID window, const char *name) {
  XID type;
  int is;
  unsigned long count = 0, rest, *value = NULL, it = 0;
  if (XGetWindowProperty(display, window, atom(name), 0, 1, 0, 0, &type, &is, &count, &rest, (unsigned char **)&value)) return 0;
  if (value && is == 32 && count) it = *value;
  if (value) XFree(value);
  return it;
}

typedef struct { int x, y; unsigned mask; } Pointer;
static Pointer pointer(void) {
  XID of, child;
  Pointer at = {0};
  int x, y;
  XQueryPointer(display, root, &of, &child, &at.x, &at.y, &x, &y, &at.mask);
  return at;
}

/* Waits for the next event, so many ms at the most. */
static int next_event(XEvent *event, int within) {
  if (!XPending(display)) {
    struct pollfd one = {.fd = XConnectionNumber(display), .events = POLLIN};
    if (poll(&one, 1, within) <= 0 || !XPending(display)) return 0;
  }
  XNextEvent(display, event);
  return 1;
}

/* ---- held ---- */

static char *list;
static size_t list_length;
/* Takes what came, and is asked for once more while it comes in parts. */
static size_t take_part(XID name, XID *type) {
  int is;
  unsigned long count = 0, rest = 0;
  unsigned char *value = NULL;
  if (XGetWindowProperty(display, own, name, 0, 1 << 24, 1, 0, type, &is, &count, &rest, &value) || !value) return 0;
  if (is == 8 && count) {
    list = realloc(list, list_length + count + 1);
    memcpy(list + list_length, value, count);
    list[list_length += count] = 0;
  }
  XFree(value);
  return is == 8 ? count : 0;
}

static void add_uri(char *uri) {
  if (strncmp(uri, "file://", 7)) return;
  char *from = strchr(uri + 7, '/'), *path = from, *to = from;
  if (!from) return;
  for (; *from; from++) {
    if (*from == '%' && isxdigit((unsigned char)from[1]) && isxdigit((unsigned char)from[2])) {
      char digits[3] = {from[1], from[2], 0};
      *to++ = strtol(digits, NULL, 16);
      from += 2;
    } else *to++ = *from;
  }
  *to = 0;
  /* The Desktop and the Trash of a file manager give addresses that are no file. */
  struct stat about;
  if (stat(path, &about)) return;
  add_file(path);
  files[file_count - 1].is_folder = S_ISDIR(about.st_mode);
}

static void held(void) {
  XID selection = atom("XdndSelection"), into = atom("VEYNODE_HELD"), type = 0;
  if (!(pointer().mask & LEFT) || !XGetSelectionOwner(display, selection)) return;
  XSelectInput(display, own, PROPERTY_MASK);
  XConvertSelection(display, selection, atom("text/uri-list"), into, own, 0);
  XEvent event;
  int in_parts = 0;
  for (long late = now() + ANSWER_MS; now() < late;) {
    if (!next_event(&event, STEP_MS)) continue;
    if (event.type == NOTIFY && !in_parts) {
      if (!event.notify.property) return;
      take_part(into, &type);
      if (type != atom("INCR")) break;
      in_parts = 1;
    } else if (in_parts && event.type == PROPERTY && event.property.atom == into && event.property.state == 0) {
      if (!take_part(into, &type)) break;
      late = now() + ANSWER_MS;
    }
  }
  for (char *rest = list, *line; rest && (line = strtok_r(rest, "\r\n", &rest));) add_uri(line);
}

/* Under the pointer until the button is up. */
static void cover(void) {
  Pointer at = pointer();
  Attributes attributes = {.override_redirect = 1};
  unsigned long version = VERSION;
  own = XCreateWindow(display, root, at.x - SIDE / 2, at.y - SIDE / 2, SIDE, SIDE, 0, 0, INPUT_ONLY, NULL, OVERRIDE, &attributes);
  XChangeProperty(display, own, atom("XdndAware"), XA_ATOM, 32, 0, (unsigned char *)&version, 1);
  XMapRaised(display, own);
  XSync(display, 0);
  say_held();
  long late = now() + STAY_MS;
  for (int aside = 1; now() < late; aside = -aside) {
    XEvent event;
    while (next_event(&event, STEP_MS)) {
      XID source = event.type == MESSAGE ? event.message.l[0] : 0;
      if (!source || (event.message.kind != atom("XdndPosition") && event.message.kind != atom("XdndDrop"))) continue;
      XID kind = atom(event.message.kind == atom("XdndDrop") ? "XdndFinished" : "XdndStatus");
      XEvent answer = {0};
      answer.message = (Message){.type = MESSAGE, .display = display, .window = source, .kind = kind, .format = 32, .l = {own}};
      XSendEvent(display, source, 0, 0, &answer);
      XFlush(display);
    }
    at = pointer();
    /* The app still says what becomes of them. */
    if (!(at.mask & LEFT) && late > now() + ANSWER_MS) late = now() + ANSWER_MS;
    /* It looks what is under the pointer only when that moves. */
    if (at.mask & LEFT) XWarpPointer(display, 0, 0, 0, 0, 0, 0, at.x ? -aside : aside, 0);
    XMoveWindow(display, own, at.x - SIDE / 2, at.y - SIDE / 2);
    XRaiseWindow(display, own);
    XFlush(display);
  }
  XDestroyWindow(display, own);
  XSync(display, 0);
}

/* ---- take ---- */

static char *uris;
static size_t uris_length;
static void add_to_uris(const char *path) {
  uris = realloc(uris, uris_length + strlen(path) * 3 + 16);
  char *to = uris + uris_length + sprintf(uris + uris_length, "file://");
  for (; *path; path++)
    to += isalnum((unsigned char)*path) || strchr("/-_.~", *path) ? sprintf(to, "%c", *path) : sprintf(to, "%%%02X", (unsigned char)*path);
  to += sprintf(to, "\r\n");
  uris_length = to - uris;
}

/* The window under the pointer that takes what is dragged, and what hears of it for that window. */
typedef struct { XID window, hears; int version; } Target;
static Target target;
static int accepts, awaits, is_finished, was_taken;
static long asked_at;
static unsigned long since;

static int is_aware(XID window, Target *it) {
  XID hears = number(window, "XdndProxy");
  if (!hears || number(hears, "XdndProxy") != hears) hears = window;
  int version = number(hears, "XdndAware");
  if (version < 3) return 0;
  *it = (Target){window, hears, version < VERSION ? version : VERSION};
  return 1;
}
static Target under_pointer(void) {
  Target it = {0};
  XID window = root, of, child;
  int x, y, rx, ry;
  unsigned mask;
  while (XQueryPointer(display, window, &of, &child, &rx, &ry, &x, &y, &mask) && child) {
    window = child;
    if (is_aware(window, &it)) return it;
  }
  is_aware(root, &it);
  return it;
}

static void tell(const char *what, long a, long b, long c, long d) {
  if (!target.window) return;
  XEvent event = {0};
  event.message = (Message){.type = MESSAGE, .display = display, .window = target.window, .kind = atom(what), .format = 32,
                            .l = {own, a, b, c, d}};
  XSendEvent(display, target.hears, 0, 0, &event);
}

static void answer(Request *asked) {
  XID uri = atom("text/uri-list"), targets = atom("TARGETS");
  XEvent event = {0};
  event.notify = (Notify){.type = NOTIFY, .display = display, .requestor = asked->requestor, .selection = asked->selection,
                          .target = asked->target, .property = asked->property ? asked->property : asked->target, .time = asked->time};
  if (asked->target == targets) {
    XID both[] = {targets, uri};
    XChangeProperty(display, asked->requestor, event.notify.property, XA_ATOM, 32, 0, (unsigned char *)both, 2);
  } else if (asked->target == uri) XChangeProperty(display, asked->requestor, event.notify.property, uri, 8, 0, (unsigned char *)uris, uris_length);
  else event.notify.property = 0;
  XSendEvent(display, asked->requestor, 0, 0, &event);
}

static void hear(int within) {
  XEvent event;
  for (; next_event(&event, within); within = 0) {
    if (event.type == REQUEST) answer(&event.request);
    if (event.type != MESSAGE || (XID)event.message.l[0] != target.window) continue;
    if (event.message.kind == atom("XdndStatus")) {
      accepts = event.message.l[1] & 1;
      awaits = 0;
    }
    if (event.message.kind == atom("XdndFinished")) {
      is_finished = 1;
      was_taken = target.version < 5 || event.message.l[1] & 1;
    }
  }
  XFlush(display);
}

/* Which of the two an app is told first. A file manager goes by the disks, and by the keys. */
static XID action_for(unsigned mask) {
  if (are_names) return atom("XdndActionMove");
  return atom(!are_copies && (mask & SHIFT) && !(mask & CONTROL) ? "XdndActionMove" : "XdndActionCopy");
}

static void point(Pointer at) {
  tell("XdndPosition", 0, (long)at.x << 16 | (at.y & 0xffff), since, action_for(at.mask));
  awaits = 1;
  asked_at = now();
}

static void go_to(Target next) {
  if (next.window == target.window) return;
  tell("XdndLeave", 0, 0, 0, 0);
  target = next;
  accepts = awaits = 0;
  tell("XdndEnter", (long)target.version << 24, atom("text/uri-list"), 0, 0);
}

/* The browser keeps its own pointer meanwhile: beside that is a sheet of paper. */
static XID paper(Pointer at) {
  XID window = XCreateSimpleWindow(display, root, at.x + AWAY, at.y + AWAY, WIDTH, HEIGHT, 1, 0x9a9a9a, 0xffffff);
  Attributes attributes = {.override_redirect = 1};
  XChangeWindowAttributes(display, window, OVERRIDE, &attributes);
  for (int line = 0; line < 3; line++) XMapRaised(display, XCreateSimpleWindow(display, window, 5, 8 + line * 6, line == 2 ? 8 : 14, 2, 0, 0, 0xb8b8b8));
  /* What is below it has the pointer. */
  void *extensions = dlopen("libXext.so.6", RTLD_NOW);
  void (*shape)(Display *, XID, int, int, int, void *, int, int, int) = extensions ? dlsym(extensions, "XShapeCombineRectangles") : NULL;
  if (shape) shape(display, window, SHAPE_INPUT, 0, 0, NULL, 0, 0, 0);
  XMapRaised(display, window);
  return window;
}

static unsigned long time_there(void) {
  XEvent event;
  XSelectInput(display, own, PROPERTY_MASK);
  XChangeProperty(display, own, atom("VEYNODE_TIME"), XA_ATOM, 32, 0, (unsigned char *)"", 0);
  while (next_event(&event, ANSWER_MS))
    if (event.type == PROPERTY) return event.property.time;
  return 0;
}

static int is_back, is_there, has_failed, is_over, is_given_up;
/* What was said meanwhile. */
static void listen(void) {
  static char said[256];
  static size_t length;
  struct pollfd input = {.fd = 0, .events = POLLIN};
  while (!is_over && poll(&input, 1, 0) > 0) {
    ssize_t got = read(0, said + length, sizeof said - 1 - length);
    if (got <= 0) { is_over = 1; return; }
    said[length += got] = 0;
    for (char *end; (end = strchr(said, '\n')); length = strlen(said)) {
      *end = 0;
      if (!strcmp(said, "back")) is_back = 1;
      if (!strcmp(said, "away")) is_back = 0;
      if (!strcmp(said, "done")) is_there = 1;
      if (!strcmp(said, "failed")) has_failed = 1;
      if (!strcmp(said, "give up")) is_given_up = 1;
      memmove(said, end + 1, strlen(end + 1) + 1);
    }
    if (length == sizeof said - 1) length = 0;
  }
}

/* One byte after the other: what comes after the line is for listen. */
static char *first_line(void) {
  size_t length = 0, room = 4096;
  char *line = malloc(room);
  while (read(0, line + length, 1) == 1 && line[length] != '\n')
    if (++length == room) line = realloc(line, room *= 2);
  line[length] = 0;
  return line;
}

static int end(const char *word) {
  tell("XdndLeave", 0, 0, 0, 0);
  XSync(display, 0);
  say(word);
  return 0;
}

/*
 * A window under the pointer for the engine to press on, so that no app gets that press. Then it gets out of the way:
 * X11 goes on giving it the pointer until the button is up.
 */
static int await_press(void) {
  Pointer at = pointer();
  Attributes attributes = {.override_redirect = 1, .event_mask = PRESS_MASK};
  XID window = XCreateWindow(display, root, at.x - SIDE / 2, at.y - SIDE / 2, SIDE, SIDE, 0, 0, INPUT_ONLY, NULL, OVERRIDE | EVENTS, &attributes);
  XMapRaised(display, window);
  XSync(display, 0);
  say("ready");
  for (long late = now() + ANSWER_MS; now() < late;) {
    listen();
    if (is_given_up || is_over) break;
    XEvent event;
    if (next_event(&event, STEP_MS) && event.type == PRESSED) {
      XMoveWindow(display, window, -2 * SIDE, -2 * SIDE);
      XSync(display, 0);
      return 1;
    }
    /* Its pointer may still have been on the way. */
    at = pointer();
    if (!(at.mask & LEFT)) XMoveWindow(display, window, at.x - SIDE / 2, at.y - SIDE / 2);
    XRaiseWindow(display, window);
    XFlush(display);
  }
  XDestroyWindow(display, window);
  return 0;
}

static int take(const char *folder, int is_given) {
  read_files(first_line());
  if (!file_count) return 2;
  if (is_given ? !await_press() : !(pointer().mask & LEFT)) return end("refused");
  for (int i = 0; i < file_count; i++) {
    char *path = files[i].text;
    if (are_names && asprintf(&path, "%s/%s", folder, files[i].text) < 0) return 1;
    add_to_uris(path);
  }
  XID selection = atom("XdndSelection"), actions[] = {atom("XdndActionCopy"), atom("XdndActionMove")};
  XID uri = atom("text/uri-list");
  since = time_there();
  XChangeProperty(display, own, atom("XdndTypeList"), XA_ATOM, 32, 0, (unsigned char *)&uri, 1);
  XChangeProperty(display, own, atom("XdndActionList"), XA_ATOM, 32, 0, (unsigned char *)actions, are_copies ? 1 : 2);
  XSetSelectionOwner(display, selection, own, since);
  if (XGetSelectionOwner(display, selection) != own) return end("refused");
  Pointer at = pointer(), told = {-1, -1, 0};
  XID sheet = paper(at);
  int escape = XKeysymToKeycode(display, ESCAPE);
  say("lifted");
  for (;;) {
    listen();
    if (is_over || is_given_up) return end("refused");
    char keys[32];
    XQueryKeymap(display, keys);
    if (keys[escape / 8] & 1 << escape % 8) return end("refused");
    at = pointer();
    if (!(at.mask & LEFT)) break;
    XMoveWindow(display, sheet, at.x + AWAY, at.y + AWAY);
    go_to(under_pointer());
    int is_new = at.x != told.x || at.y != told.y || at.mask != told.mask;
    if (target.window && (awaits ? now() - asked_at > ANSWER_MS : is_new || now() - asked_at > AGAIN_MS)) point(told = at);
    hear(STEP_MS);
  }
  /* What it said last may be about another place. */
  for (long late = now() + ANSWER_MS; awaits && now() < late;) hear(STEP_MS);
  go_to(under_pointer());
  point(at);
  for (long late = now() + ANSWER_MS; awaits && now() < late;) hear(STEP_MS);
  listen();
  if (!target.window || awaits || !accepts) return end("refused");
  if (are_names && !is_back) {
    say("took");
    say_where(folder, '/');
    while (!is_there) {
      listen();
      if (has_failed || (is_over && !is_there)) {
        tell("XdndLeave", 0, 0, 0, 0);
        XSync(display, 0);
        return 0;
      }
      if (now() - asked_at > AGAIN_MS) point(at);
      hear(STEP_MS);
    }
  }
  tell("XdndDrop", 0, since, 0, 0);
  for (long late = now() + FINISH_MS; !is_finished && now() < late;) hear(STEP_MS);
  /* The page has them, which knows itself what they are. */
  if (is_back) say("refused");
  else if (!are_names) say(!is_finished || was_taken ? "took" : "refused");
  return 0;
}

/* A window may be gone before it is asked. Otherwise that would end the program. */
static int go_on(Display *of, void *error) { return 0; }

int main(int count, char **words) {
  void *x11 = dlopen("libX11.so.6", RTLD_NOW);
  if (!x11) return 1;
#define LOAD(what, name, takes) if (!(*(void **)&name = dlsym(x11, #name))) return 1;
  X11(LOAD)
  if (!(display = XOpenDisplay(NULL))) return 1;
  XSetErrorHandler(go_on);
  root = XDefaultRootWindow(display);
  own = XCreateSimpleWindow(display, root, -1, -1, 1, 1, 0, 0, 0);
  int is_given = count > 1 && !strcmp(words[1], "give");
  if (is_given || (count > 2 && !strcmp(words[1], "take"))) return take(count > 2 ? words[2] : NULL, is_given);
  if (count < 2 || strcmp(words[1], "held")) return 2;
  held();
  if (file_count) cover();
  else say_held();
  return 0;
}
`;

const CPUS: Record<string, string> = { x64: "x86_64", arm64: "aarch64" };

/** `kind`: linux-x64 or linux-arm64. */
export async function buildFileDragForLinux(program: string, kind: string): Promise<void> {
  const source = `${program}.c`;
  mkdirSync(dirname(program), { recursive: true });
  writeFileSync(source, SOURCE);
  // As old a glibc as Bun itself takes.
  const target = `${CPUS[kind.split("-")[1]!]}-linux-gnu.2.17`;
  await Bun.$`${zig()} cc -target ${target} -Os -s -Wall -Werror -o ${program} ${source} -ldl`;
  rmSync(source);
}

if (import.meta.main) await buildFileDragForLinux(process.argv[2]!, process.argv[3]!);
