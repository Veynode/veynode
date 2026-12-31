/**
 * Builds the program through which the password is typed on a locked Windows from afar: `bun scripts/build-unlock.ts
 * <program> <win32-x64 | win32-arm64>`, by Zig. `bring-for-windows.ts` puts it beside the node, whose
 * `src/bench/unlock.ts` installs and asks it.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { targetOf, zig } from "./build-store-starter";

const SOURCE = String.raw`
/*
 * unlock install <sid> <engine>   as administrator: copies itself and the engine to Program Files and sets the service up
 * unlock remove                   as administrator: takes all of that away
 * unlock service <sid>            the service, which only Windows starts
 * unlock ask <token> <small 0|1> <display|->   asks the service for an engine, and holds it until its input ends
 *
 * The service starts the engine with the rights of the system, which alone see and type on the lock screen. It does so
 * only for the person with that SID, only while their session is locked, and ends it when the session is unlocked or who
 * asked goes away: else a program of theirs could press "Yes" where Windows asks for an administrator. It takes no
 * argument of theirs but these, each checked: "start <token> <small 0|1> <display|->".
 */
#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <windows.h>
#include <sddl.h>
#include <shlobj.h>
#include <wtsapi32.h>
#include <stdio.h>
#include <string.h>
#include <wchar.h>

#define NAME L"VeynodeUnlock"
#define PIPE L"\\\\.\\pipe\\VeynodeUnlock"
/* Read and write, but not to make a pipe of this name: FILE_APPEND_DATA would let them. */
#define RIGHTS L"0x120183"
#define ASK_MS 5000
#define START_MS 8000
#define LOOK_MS 250

static WCHAR folder[MAX_PATH], owner[200];
static HANDLE stopping, unlocked;
static volatile DWORD served = (DWORD)-1;
static SERVICE_STATUS_HANDLE status;

static void path(WCHAR *out, const WCHAR *name) { _snwprintf(out, MAX_PATH, L"%ls\\%ls", folder, name); }

static int find_folder(void) {
  WCHAR programs[MAX_PATH];
  if (SHGetFolderPathW(NULL, CSIDL_PROGRAM_FILES, NULL, 0, programs) != S_OK) return 0;
  _snwprintf(folder, MAX_PATH, L"%ls\\Veynode Unlock", programs);
  return 1;
}

static int is_locked(DWORD session) {
  WTSINFOEXW *info = NULL;
  DWORD size = 0;
  if (!WTSQuerySessionInformationW(WTS_CURRENT_SERVER_HANDLE, session, WTSSessionInfoEx, (LPWSTR *)&info, &size)) return 0;
  int is = info->Level == 1 && info->Data.WTSInfoExLevel1.SessionFlags == WTS_SESSIONSTATE_LOCK;
  WTSFreeMemory(info);
  return is;
}

/* A file of the system alone, as the engine asks of the one with its token. */
static int write_secret(const WCHAR *file, const char *text) {
  SECURITY_ATTRIBUTES who = {sizeof who, NULL, FALSE};
  if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(L"D:P(A;;FA;;;SY)", SDDL_REVISION_1, &who.lpSecurityDescriptor, NULL)) return 0;
  DeleteFileW(file);
  HANDLE out = CreateFileW(file, GENERIC_WRITE, 0, &who, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, NULL);
  LocalFree(who.lpSecurityDescriptor);
  if (out == INVALID_HANDLE_VALUE) return 0;
  DWORD wrote;
  int did = WriteFile(out, text, (DWORD)strlen(text), &wrote, NULL);
  CloseHandle(out);
  return did;
}

static int free_port(void) {
  struct sockaddr_in at = {.sin_family = AF_INET, .sin_addr.s_addr = htonl(INADDR_LOOPBACK)};
  int size = sizeof at, port = 0;
  SOCKET one = socket(AF_INET, SOCK_STREAM, 0);
  if (one == INVALID_SOCKET) return 0;
  if (bind(one, (struct sockaddr *)&at, sizeof at) == 0 && getsockname(one, (struct sockaddr *)&at, &size) == 0) port = ntohs(at.sin_port);
  closesocket(one);
  return port;
}

struct engine { HANDLE process, job, output; char said[600]; HANDLE ready; };

/* What it says has to be read, or it would wait for that. */
static DWORD WINAPI hear(void *given) {
  struct engine *engine = given;
  char part[512], all[2048] = {0};
  size_t length = 0;
  DWORD read;
  int is_ready = 0;
  while (ReadFile(engine->output, part, sizeof part, &read, NULL) && read) {
    if (is_ready) continue;
    if (length + read >= sizeof all) length = 0;
    memcpy(all + length, part, read);
    length += read;
    all[length] = 0;
    if (strstr(all, "\"ready\":true")) {
      is_ready = 1;
      SetEvent(engine->ready);
    }
    const char *line = strstr(all, "failed");
    if (line) _snprintf(engine->said, sizeof engine->said - 1, "%.*s", (int)strcspn(line, "\r\n"), line);
  }
  return 0;
}

static int start(struct engine *engine, DWORD session, int port, int is_small, const char *display) {
  WCHAR line[2000], program[MAX_PATH], run[MAX_PATH];
  path(program, L"relay-engine.exe");
  path(run, L"run");
  _snwprintf(line, 2000,
             L"\"%ls\" --bind 127.0.0.1 --port %d --token-file token --viewer-dir . --audio-attached%ls%ls%hs",
             program, port, is_small ? L" --fps 30 --bitrate-max 8000000" : L"", display[0] == '-' ? L"" : L" --output ",
             display[0] == '-' ? "" : display);

  HANDLE mine, token = NULL, read = NULL, write = NULL;
  if (!OpenProcessToken(GetCurrentProcess(), TOKEN_ALL_ACCESS, &mine)) return 0;
  int made = DuplicateTokenEx(mine, TOKEN_ALL_ACCESS, NULL, SecurityImpersonation, TokenPrimary, &token) &&
             SetTokenInformation(token, TokenSessionId, &session, sizeof session);
  CloseHandle(mine);
  SECURITY_ATTRIBUTES passed = {sizeof passed, NULL, TRUE};
  if (!made || !CreatePipe(&read, &write, &passed, 0)) { if (token) CloseHandle(token); return 0; }
  SetHandleInformation(read, HANDLE_FLAG_INHERIT, 0);

  STARTUPINFOW how = {.cb = sizeof how, .dwFlags = STARTF_USESTDHANDLES, .hStdOutput = write, .hStdError = write, .lpDesktop = L"winsta0\\default"};
  PROCESS_INFORMATION it;
  made = CreateProcessAsUserW(token, program, line, NULL, NULL, TRUE, CREATE_NO_WINDOW | CREATE_SUSPENDED, NULL, run, &how, &it);
  CloseHandle(token);
  CloseHandle(write);
  if (!made) { CloseHandle(read); return 0; }
  /* So that it ends with the service, however that does. */
  engine->job = CreateJobObjectW(NULL, NULL);
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limit = {.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE};
  if (!engine->job || !SetInformationJobObject(engine->job, JobObjectExtendedLimitInformation, &limit, sizeof limit) ||
      !AssignProcessToJobObject(engine->job, it.hProcess)) {
    TerminateProcess(it.hProcess, 1);
  } else ResumeThread(it.hThread);
  CloseHandle(it.hThread);
  engine->process = it.hProcess;
  engine->output = read;
  return 1;
}

static int wait_io(HANDLE pipe, OVERLAPPED *io, DWORD ms) {
  HANDLE both[] = {io->hEvent, stopping};
  DWORD done;
  if (WaitForMultipleObjects(2, both, FALSE, ms) == WAIT_OBJECT_0) return GetOverlappedResult(pipe, io, &done, FALSE) ? (int)done : -1;
  CancelIo(pipe);
  GetOverlappedResult(pipe, io, &done, TRUE);
  return -1;
}

static void reply(HANDLE pipe, const char *text) {
  OVERLAPPED io = {.hEvent = CreateEventW(NULL, TRUE, FALSE, NULL)};
  if (WriteFile(pipe, text, (DWORD)strlen(text), NULL, &io) || GetLastError() == ERROR_IO_PENDING) wait_io(pipe, &io, ASK_MS);
  CloseHandle(io.hEvent);
}

static int is_display(const char *name) {
  if (strcmp(name, "-") == 0) return 1;
  if (strncmp(name, "\\\\.\\DISPLAY", 11) != 0 || !name[11]) return 0;
  return strspn(name + 11, "0123456789") == strlen(name + 11) && strlen(name) < 20;
}

/* One who asks, from the question to their going away. */
static void serve(HANDLE pipe) {
  char asked[200] = {0}, token[65], display[64], rest;
  int is_small;
  OVERLAPPED io = {.hEvent = CreateEventW(NULL, TRUE, FALSE, NULL)};
  if (!ReadFile(pipe, asked, sizeof asked - 1, NULL, &io) && GetLastError() != ERROR_IO_PENDING) goto over;
  if (wait_io(pipe, &io, ASK_MS) <= 0) goto over;
  if (sscanf(asked, "start %64[0-9a-f] %d %63s %c", token, &is_small, display, &rest) != 3 || strlen(token) != 64 || !is_display(display)) goto over;
  ULONG session;
  if (!GetNamedPipeClientSessionId(pipe, &session)) goto over;
  served = session;
  ResetEvent(unlocked);
  if (!is_locked(session)) { reply(pipe, "no The screen is not locked\n"); goto over; }

  WCHAR file[MAX_PATH];
  path(file, L"run\\token");
  char secret[66];
  _snprintf(secret, sizeof secret, "%s\n", token);
  int port = free_port();
  static struct engine engine;
  memset(&engine, 0, sizeof engine);
  if (!port || !write_secret(file, secret) || !start(&engine, session, port, is_small != 0, display)) {
    reply(pipe, "no The screen cannot be recorded\n");
    goto over;
  }
  engine.ready = CreateEventW(NULL, TRUE, FALSE, NULL);
  HANDLE listener = CreateThread(NULL, 0, hear, &engine, 0, NULL);
  HANDLE first[] = {engine.ready, engine.process, unlocked, stopping};
  if (WaitForMultipleObjects(4, first, FALSE, START_MS) == WAIT_OBJECT_0) {
    char said[32];
    _snprintf(said, sizeof said, "port %d\n", port);
    reply(pipe, said);
    /* Anything more, and the end of the pipe, ends it. */
    char more[1];
    ResetEvent(io.hEvent);
    if (ReadFile(pipe, more, 1, NULL, &io) || GetLastError() == ERROR_IO_PENDING) {
      HANDLE ends[] = {io.hEvent, engine.process, unlocked, stopping};
      while (WaitForMultipleObjects(4, ends, FALSE, LOOK_MS) == WAIT_TIMEOUT && is_locked(session)) {}
      CancelIo(pipe);
      DWORD done;
      GetOverlappedResult(pipe, &io, &done, TRUE);
    }
    TerminateProcess(engine.process, 0);
  } else {
    TerminateProcess(engine.process, 1);
    WaitForSingleObject(listener, 1000);
    char why[700];
    _snprintf(why, sizeof why - 1, "no %s\n", engine.said[0] ? engine.said : "The screen cannot be recorded");
    reply(pipe, why);
  }
  WaitForSingleObject(engine.process, 3000);
  WaitForSingleObject(listener, 3000);
  CloseHandle(listener);
  CloseHandle(engine.ready);
  CloseHandle(engine.process);
  CloseHandle(engine.job);
  CloseHandle(engine.output);
  DeleteFileW(file);
over:
  served = (DWORD)-1;
  /* What it was told is lost if the pipe ends before it read that. */
  char left[1];
  ResetEvent(io.hEvent);
  if (ReadFile(pipe, left, 1, NULL, &io) || GetLastError() == ERROR_IO_PENDING) wait_io(pipe, &io, ASK_MS);
  CloseHandle(io.hEvent);
}

static HANDLE make_pipe(int is_first) {
  WCHAR sddl[300];
  _snwprintf(sddl, 300, L"D:P(A;;GA;;;SY)(A;;%ls;;;%ls)", RIGHTS, owner);
  SECURITY_ATTRIBUTES who = {sizeof who, NULL, FALSE};
  if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl, SDDL_REVISION_1, &who.lpSecurityDescriptor, NULL)) return INVALID_HANDLE_VALUE;
  HANDLE pipe = CreateNamedPipeW(PIPE, PIPE_ACCESS_DUPLEX | FILE_FLAG_OVERLAPPED | (is_first ? FILE_FLAG_FIRST_PIPE_INSTANCE : 0),
                                 PIPE_TYPE_BYTE | PIPE_REJECT_REMOTE_CLIENTS, PIPE_UNLIMITED_INSTANCES, 1024, 1024, 0, &who);
  LocalFree(who.lpSecurityDescriptor);
  return pipe;
}

static void state(DWORD now) {
  SERVICE_STATUS it = {.dwServiceType = SERVICE_WIN32_OWN_PROCESS, .dwCurrentState = now,
                       .dwControlsAccepted = now == SERVICE_RUNNING ? SERVICE_ACCEPT_STOP | SERVICE_ACCEPT_SHUTDOWN | SERVICE_ACCEPT_SESSIONCHANGE : 0};
  SetServiceStatus(status, &it);
}

static DWORD WINAPI control(DWORD what, DWORD kind, void *data, void *context) {
  (void)context;
  if (what == SERVICE_CONTROL_STOP || what == SERVICE_CONTROL_SHUTDOWN) {
    state(SERVICE_STOP_PENDING);
    SetEvent(stopping);
  }
  if (what == SERVICE_CONTROL_SESSIONCHANGE && (kind == WTS_SESSION_UNLOCK || kind == WTS_SESSION_LOGOFF) &&
      ((WTSSESSION_NOTIFICATION *)data)->dwSessionId == served)
    SetEvent(unlocked);
  return NO_ERROR;
}

static void WINAPI service(DWORD count, LPWSTR *given) {
  (void)count; (void)given;
  status = RegisterServiceCtrlHandlerExW(NAME, control, NULL);
  if (!status) return;
  WSADATA sockets;
  stopping = CreateEventW(NULL, TRUE, FALSE, NULL);
  unlocked = CreateEventW(NULL, TRUE, FALSE, NULL);
  HANDLE pipe = WSAStartup(MAKEWORD(2, 2), &sockets) == 0 && find_folder() ? make_pipe(1) : INVALID_HANDLE_VALUE;
  if (pipe != INVALID_HANDLE_VALUE) state(SERVICE_RUNNING);
  while (pipe != INVALID_HANDLE_VALUE && WaitForSingleObject(stopping, 0) != WAIT_OBJECT_0) {
    OVERLAPPED io = {.hEvent = CreateEventW(NULL, TRUE, FALSE, NULL)};
    int is_here = ConnectNamedPipe(pipe, &io) || GetLastError() == ERROR_PIPE_CONNECTED;
    if (!is_here && GetLastError() == ERROR_IO_PENDING) is_here = wait_io(pipe, &io, INFINITE) >= 0;
    CloseHandle(io.hEvent);
    /* The next one before this one is served: the name is never free for another program to take. */
    HANDLE next = make_pipe(0);
    if (is_here) serve(pipe);
    DisconnectNamedPipe(pipe);
    CloseHandle(pipe);
    pipe = next;
  }
  state(SERVICE_STOPPED);
}

static void stop_service(SC_HANDLE one) {
  SERVICE_STATUS now;
  if (!ControlService(one, SERVICE_CONTROL_STOP, &now)) return;
  for (int i = 0; i < 100 && QueryServiceStatus(one, &now) && now.dwCurrentState != SERVICE_STOPPED; i++) Sleep(100);
}

static int fail(const char *what) {
  fprintf(stderr, "%s: Windows says %lu\n", what, GetLastError());
  return 1;
}

/* A program that was stopped a moment ago is still held for another. */
static int copy(const WCHAR *from, const WCHAR *to) {
  for (int tries = 0; tries < 50; tries++) {
    if (CopyFileW(from, to, FALSE)) return 1;
    if (GetLastError() != ERROR_SHARING_VIOLATION && GetLastError() != ERROR_ACCESS_DENIED) return 0;
    Sleep(100);
  }
  return 0;
}

static int install(const WCHAR *sid, const WCHAR *engine) {
  PSID parsed;
  if (!ConvertStringSidToSidW(sid, &parsed) || wcslen(sid) > 190) return fail("No such account");
  LocalFree(parsed);
  SC_HANDLE all = OpenSCManagerW(NULL, NULL, SC_MANAGER_ALL_ACCESS);
  if (!all) return fail("Not as administrator");
  SC_HANDLE one = OpenServiceW(all, NAME, SERVICE_ALL_ACCESS);
  if (one) stop_service(one);

  WCHAR self[MAX_PATH], to[MAX_PATH], line[MAX_PATH + 250];
  CreateDirectoryW(folder, NULL);
  path(to, L"run");
  CreateDirectoryW(to, NULL);
  /* The engine does not start without a page of its own, which nobody opens. */
  path(to, L"run\\index.html");
  CloseHandle(CreateFileW(to, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL));
  path(to, L"run\\viewer.js");
  CloseHandle(CreateFileW(to, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL));
  path(to, L"relay-engine.exe");
  if (!copy(engine, to)) return fail("The engine cannot be copied");
  GetModuleFileNameW(NULL, self, MAX_PATH);
  path(to, L"unlock.exe");
  if (!copy(self, to)) return fail("The service cannot be copied");

  _snwprintf(line, MAX_PATH + 250, L"\"%ls\" service %ls", to, sid);
  if (one) {
    if (!ChangeServiceConfigW(one, SERVICE_NO_CHANGE, SERVICE_AUTO_START, SERVICE_NO_CHANGE, line, NULL, NULL, NULL, NULL, NULL, NULL))
      return fail("The service cannot be changed");
  } else {
    one = CreateServiceW(all, NAME, L"Veynode Unlock", SERVICE_ALL_ACCESS, SERVICE_WIN32_OWN_PROCESS, SERVICE_AUTO_START,
                         SERVICE_ERROR_NORMAL, line, NULL, NULL, NULL, NULL, NULL);
    if (!one) return fail("The service cannot be made");
  }
  SERVICE_DESCRIPTIONW about = {L"Lets Veynode show and type on the lock screen, from the devices of one account."};
  ChangeServiceConfig2W(one, SERVICE_CONFIG_DESCRIPTION, &about);
  if (!StartServiceW(one, 0, NULL)) return fail("The service does not start");
  return 0;
}

static int remove_all(void) {
  SC_HANDLE all = OpenSCManagerW(NULL, NULL, SC_MANAGER_ALL_ACCESS);
  if (!all) return fail("Not as administrator");
  SC_HANDLE one = OpenServiceW(all, NAME, SERVICE_ALL_ACCESS);
  if (one) {
    stop_service(one);
    if (!DeleteService(one)) return fail("The service cannot be removed");
    CloseServiceHandle(one);
  }
  static const WCHAR *names[] = {L"run\\index.html", L"run\\viewer.js", L"run\\token", L"relay-engine.exe", L"unlock.exe"};
  WCHAR file[MAX_PATH];
  for (int i = 0; i < 5; i++) {
    path(file, names[i]);
    /* A file that just ran is let go of a moment later. */
    for (int tries = 0; tries < 20 && !DeleteFileW(file) && GetLastError() == ERROR_ACCESS_DENIED; tries++) Sleep(100);
  }
  path(file, L"run");
  RemoveDirectoryW(file);
  RemoveDirectoryW(folder);
  return 0;
}

static DWORD WINAPI until_closed(void *pipe) {
  char more[64];
  DWORD read;
  while (ReadFile(pipe, more, sizeof more, &read, NULL) && read) {}
  ExitProcess(0);
}

/* For the node, which asks as the person: says the answer, and holds the engine until its input ends. */
static int ask(const WCHAR *token, const WCHAR *is_small, const WCHAR *display) {
  char line[200], answer[800] = {0};
  _snprintf(line, sizeof line - 1, "start %ls %ls %ls", token, is_small, display);
  HANDLE pipe = INVALID_HANDLE_VALUE;
  /* While the one before is ended, the next has to wait. */
  for (int tries = 0; tries < 50 && pipe == INVALID_HANDLE_VALUE; tries++) {
    pipe = CreateFileW(PIPE, 0x120183, 0, NULL, OPEN_EXISTING, SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION, NULL);
    if (pipe == INVALID_HANDLE_VALUE) Sleep(100);
  }
  if (pipe == INVALID_HANDLE_VALUE) return fail("The service is not there");
  DWORD done, length = 0;
  if (!WriteFile(pipe, line, (DWORD)strlen(line), &done, NULL)) return fail("The service does not hear");
  while (length < sizeof answer - 1 && !memchr(answer, '\n', length) && ReadFile(pipe, answer + length, sizeof answer - 1 - length, &done, NULL) && done)
    length += done;
  fputs(answer, stdout);
  fflush(stdout);
  if (strncmp(answer, "port ", 5) != 0) return 1;
  CreateThread(NULL, 0, until_closed, pipe, 0, NULL);
  while (getchar() != EOF) {}
  return 0;
}

int wmain(int count, WCHAR **given) {
  if (count == 3 && wcscmp(given[1], L"service") == 0) {
    lstrcpynW(owner, given[2], 200);
    SERVICE_TABLE_ENTRYW table[] = {{NAME, service}, {NULL, NULL}};
    return StartServiceCtrlDispatcherW(table) ? 0 : 1;
  }
  if (count == 5 && wcscmp(given[1], L"ask") == 0) return ask(given[2], given[3], given[4]);
  if (!find_folder()) return fail("No Program Files");
  if (count == 4 && wcscmp(given[1], L"install") == 0) return install(given[2], given[3]);
  if (count == 2 && wcscmp(given[1], L"remove") == 0) return remove_all();
  return 2;
}
`;

export async function buildUnlock(program: string, kind: string): Promise<void> {
  const source = `${program}.c`;
  mkdirSync(dirname(program), { recursive: true });
  writeFileSync(source, SOURCE);
  const target = targetOf(kind === "win32-x64" ? "x64" : "arm64");
  const how = ["-Os", "-s", "-municode", "-Wall", "-Werror"];
  const libraries = ["-ladvapi32", "-lshell32", "-lwtsapi32", "-lws2_32"];
  await Bun.$`${zig()} cc -target ${target} ${how} -o ${program} ${source} ${libraries}`;
  rmSync(source);
  rmSync(program.replace(/\.exe$/, ".pdb"), { force: true });
}

if (import.meta.main) await buildUnlock(process.argv[2]!, process.argv[3]!);
