/**
 * Builds the engine of screen-relay so that it needs nothing but the system: `bun scripts/build-screen-relay.ts
 * <folder> [win32-arm64 | win32-x64 | linux-arm64 | linux-x64]`, on a Mac, or for Windows and Linux also on Linux. As its
 * own installer builds it, it needs libraries of Homebrew's, MSYS2's or a distribution's, by their version there. Here x264 and libwebsockets are built from their sources into it, and Opus for the
 * sound. OpenSSL is left out, as Veynode only listens on the loopback address, without TLS, and so is ffmpeg: on a Mac
 * the engine speaks to VideoToolbox itself, and elsewhere x264 encodes. Only for Windows the part of ffmpeg is in it that
 * changes the rate of a sound. On Linux it takes the libraries of X11 and PulseAudio from the system, which have kept
 * their names for decades and which every desktop has.
 *
 * For these two it is compiled by Zig, which brings what a program there is linked with: `brew install zig@0.15 nasm ninja`.
 *
 * It takes a minute, or a few with Zig, and is kept in `node_modules/.cache` for the next time.
 */
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, delimiter, join, resolve } from "node:path";

import { download } from "./download";

/** A change to any of these, to `BUILD` or to `MACOS` builds it anew. */
const SOURCES = {
  "screen-relay": {
    version: "0.2.0",
    url: "https://registry.npmjs.org/screen-relay/-/screen-relay-0.2.0.tgz",
    sha256: "787c0d65a21982b2cdd94926c4cd8ba168807973d960ce70ca2b99d7d69144c3",
  },
  libwebsockets: {
    version: "5.1.0",
    url: "https://github.com/warmcat/libwebsockets/archive/refs/tags/v5.1.0.tar.gz",
    sha256: "9acbba00aaa9e6178ae09c6f920d95449b527c1417e81d2cdd4103bc6d64d13f",
  },
  opus: {
    version: "1.6",
    url: "https://downloads.xiph.org/releases/opus/opus-1.6.tar.gz",
    sha256: "b7637334527201fdfd6dd6a02e67aceffb0e5e60155bbd89175647a80301c92c",
  },
};
/** Only for Windows, but zlib, which Linux gets too. */
const MORE = {
  zlib: {
    version: "1.3.1",
    url: "https://github.com/madler/zlib/releases/download/v1.3.1/zlib-1.3.1.tar.gz",
    sha256: "9a93b2b7dfdac77ceba5a558a580e74667dd6fede4585b91eefb60f03b72df23",
  },
  ffmpeg: {
    version: "8.0.1",
    url: "https://ffmpeg.org/releases/ffmpeg-8.0.1.tar.xz",
    sha256: "05ee0b03119b45c0bdb4df654b96802e909e0a752f72e4fe3794f487229e5a41",
  },
};
/** Debian 11, whose packages have what the engine is compiled against on Linux. Nothing of them is in it. */
const DEBIAN = "https://snapshot.debian.org/archive/debian/20240701T000000Z/pool/main/";
const HEADERS = {
  "libx/libx11/libx11-dev_1.7.2-1+deb11u2_amd64": "9fbcda6af06d8db9cd8a48b581570aa8fee862bfc43b6f569a66503ae7d83211",
  "x/xorgproto/x11proto-dev_2020.1-1_all": "d5568d587d9ad2664c34c14b0ac538ccb3c567e126ee5291085a8de704a565f5",
  "libx/libxext/libxext-dev_1.3.3-1.1_amd64": "0aa17565287ca8a37914e043789ee33c6e1f987acf346dac7175165009c5db7c",
  "libx/libxdamage/libxdamage-dev_1.1.5-2_amd64": "34a580b62466411b34a0be2bb0d00c3ec268da96e80d0adc40b379c97e9bac37",
  "libx/libxfixes/libxfixes-dev_5.0.3-2_amd64": "bacfcd67ca931839a2e2ae87922ecb40e2870470afa86d0c7245288825da2340",
  "libx/libxtst/libxtst-dev_1.2.3-1_amd64": "9ed56e0fd5807afe20cfee8fad16c657c6d7410d7934d8726584794bd77ea989",
  "libx/libxi/libxi-dev_1.7.10-1_amd64": "736309ff476f0e1594f855cf44e2fb20bf1e594518ce2259eb9b2dd93917f2db",
  "p/pulseaudio/libpulse-dev_14.2-2_amd64": "371d2218a1f30b77f22d3781c2956b876a75d11e5ef7c3e2e7485fe5f52b9862",
};
const LIBRARIES = {
  x64: {
    "libx/libx11/libx11-6_1.7.2-1+deb11u2_amd64": "2b3b959cb10c07be065eb638a8577fe20f282045aaef76425dbd7310d1244b8c",
    "libx/libxext/libxext6_1.3.3-1.1_amd64": "dc1ff8a2b60c7dd3c8917ffb9aa65ee6cda52648d9150608683c47319d1c0c8c",
    "libx/libxdamage/libxdamage1_1.1.5-2_amd64": "1acf6d6117929a7df346d355caeb579798d75feb7e3b3aae58a2d1af735b444f",
    "libx/libxfixes/libxfixes3_5.0.3-2_amd64": "58622d0d65c3535bd724c4da62ae7acb71e0e8f527bcbd65daf8c97e6f0ef843",
    "libx/libxtst/libxtst6_1.2.3-1_amd64": "7072f9be17abdb9c5af7d052b19c84d1a6c1c13c30c120a98d284ba73d2da73f",
    "p/pulseaudio/libpulse0_14.2-2_amd64": "f2d2ed93c03cff7cf081d401d855d67e1f73b65dec02687d309e0d72e7d1159d",
  },
  arm64: {
    "libx/libx11/libx11-6_1.7.2-1+deb11u2_arm64": "1ddb1a4d3dbdaeac8fd8d0009a27e6453b15d97362fdd1d3efb1d5f577364f30",
    "libx/libxext/libxext6_1.3.3-1.1_arm64": "57237ecf54662372e206b154c0ab6096e05955e048552575b45d3ad14a6ff6e5",
    "libx/libxdamage/libxdamage1_1.1.5-2_arm64": "696cb56f414e7c0ea9a3bcbcb63b07f6ed8e980023c1b35006d5c1dc0d0213ed",
    "libx/libxfixes/libxfixes3_5.0.3-2_arm64": "eb70f12af1d13e1632ee29ddf103617af00a078faf6c3a2531ab3d01b395606b",
    "libx/libxtst/libxtst6_1.2.3-1_arm64": "1124ac3c680f1d454a676366d96564ffb8c8924214c776b514965f9c4fbd49ca",
    "p/pulseaudio/libpulse0_14.2-2_arm64": "bb6533d2f67cd7fb94bf2ae1d7f13ae6b3c5b70c098038f21bc47fce30c88621",
  },
};
/** It has no releases, only commits. */
const X264 = { url: "https://code.videolan.org/videolan/x264.git", commit: "b35605ace3ddf7c1a5d67a2eb553f034aef41d55" };
/** Raise it when what is done with them changes. */
const BUILD = 4;
const WINDOWS_BUILD = 2;
const LINUX_BUILD = 1;
/** The oldest macOS it runs on. */
const MACOS = "13.0";

const ROOT = resolve(import.meta.dir, "..");

/** `kind`: of the computer it is for. This one, if it is a Mac, or one with Windows or Linux. */
export async function buildScreenRelay(to: string, kind = `darwin-${process.arch}`): Promise<void> {
  const isMac = kind.startsWith("darwin-");
  const from = isMac
    ? [SOURCES, X264, MACOS, process.arch, BUILD]
    : kind.startsWith("win32-")
      ? [SOURCES, MORE, X264, kind, WINDOWS_BUILD]
      : [SOURCES, MORE.zlib, X264, DEBIAN, HEADERS, LIBRARIES, kind, LINUX_BUILD];
  const key = new Bun.CryptoHasher("sha256").update(JSON.stringify(from)).digest("hex");
  const cache = join(ROOT, "node_modules", ".cache", "screen-relay", key.slice(0, 16));
  if (!existsSync(join(cache, "licenses"))) await (isMac ? build(cache) : buildWithZig(cache, kind));
  rmSync(to, { recursive: true, force: true });
  cpSync(cache, to, { recursive: true });
}

async function build(into: string): Promise<void> {
  const work = `${into}.work`;
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  const env = {
    ...process.env,
    MACOSX_DEPLOYMENT_TARGET: MACOS,
    SDKROOT: (await Bun.$`xcrun --sdk macosx --show-sdk-path`.text()).trim(),
    // Only what is built here, never what Homebrew has.
    PKG_CONFIG_LIBDIR: join(work, "out/lib/pkgconfig"),
    // libwebsockets asks macOS for its DNS servers, which the engine's Makefile does not know.
    LDLIBS: "-framework SystemConfiguration",
  };
  const run = runner(work, env);
  const out = join(work, "out");
  const jobs = `-j${navigator.hardwareConcurrency}`;

  await Promise.all(Object.entries(SOURCES).map(([name, source]) => unpack(source, join(work, name))));
  await getX264(run);

  await run(
    "x264",
    ...["./configure", `--prefix=${out}`, "--enable-static", "--enable-pic", "--disable-cli", "--disable-opencl"],
    `--extra-cflags=-mmacosx-version-min=${MACOS}`,
  );
  await run("x264", "make", jobs, "install-lib-static");
  await run(
    "libwebsockets",
    ...["cmake", "-S", ".", "-B", "build", "-DCMAKE_BUILD_TYPE=Release", `-DCMAKE_INSTALL_PREFIX=${out}`],
    ...["-DLWS_WITH_SSL=OFF", "-DLWS_WITH_SHARED=OFF", "-DLWS_WITHOUT_TESTAPPS=ON", "-DLWS_WITHOUT_CLIENT=ON"],
  );
  await run("libwebsockets", "cmake", "--build", "build", jobs);
  await run("libwebsockets", "cmake", "--install", "build");
  await run(
    "opus",
    ...["cmake", "-S", ".", "-B", "build", "-DCMAKE_BUILD_TYPE=Release", `-DCMAKE_INSTALL_PREFIX=${out}`],
    ...["-DBUILD_SHARED_LIBS=OFF", "-DOPUS_BUILD_TESTING=OFF", "-DOPUS_BUILD_PROGRAMS=OFF"],
    // It puts the paths of its sources into what it says of an error: whose folder they were in is nobody's business.
    `-DCMAKE_C_FLAGS=-ffile-prefix-map=${work}=.`,
  );
  await run("opus", "cmake", "--build", "build", jobs);
  await run("opus", "cmake", "--install", "build");
  // The system's own, which brings no such file.
  writeFileSync(join(out, "lib/pkgconfig/zlib.pc"), "Name: zlib\nDescription: zlib\nVersion: 1\nLibs: -lz\n");

  withoutTls(work);
  withCursor(work);
  await run(
    "screen-relay",
    ...["make", "CXX=clang++", "HWENC=0", "PLATFORM_PKGS=", "relay-engine"],
    `BACKEND_FLAGS_macos=-mmacosx-version-min=${MACOS} -Werror=unguarded-availability-new`,
  );
  await run("screen-relay", "strip", "relay-engine");
  const needs = await Bun.$`otool -L ${join(work, "screen-relay/relay-engine")}`.text();
  const foreign = needs
    .split("\n")
    .slice(1)
    .filter((line) => line.trim() && !/^\s+\/(System|usr\/lib)\//.test(line));
  if (foreign.length > 0) throw new Error(`The engine needs more than macOS:\n${foreign.join("\n")}`);
  finish(work, into, "relay-engine");
}

type Run = (folder: string, ...command: string[]) => Promise<void>;

const runner =
  (work: string, env: Record<string, string | undefined>): Run =>
  async (folder, ...command) => {
    const child = Bun.spawn(command, { cwd: join(work, folder), env, stdout: "pipe", stderr: "pipe" });
    const [out, err] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
    if ((await child.exited) !== 0) throw new Error(`${command.join(" ")} failed:\n${(out + err).slice(-4000)}`);
  };

async function getX264(run: Run): Promise<void> {
  await run(".", "git", "clone", "--quiet", X264.url, "x264");
  await run("x264", "git", "checkout", "--quiet", X264.commit);
}

/** What the engine takes of OpenSSL's is left out of its source. */
const withoutTls = (work: string): void =>
  change(work, "server/main.cpp", [
    ['  info.alpn = "http/1.1";\n', ""],
    [
      "info.ssl_cert_filepath = config.cert.c_str(); info.ssl_private_key_filepath = config.key.c_str();",
      'std::cerr << "This build has no TLS\\n"; return 1;',
    ],
  ]);

/**
 * The look of the pointer, which the engine tells on Windows and Linux only, comes from a Mac too. It is asked for while
 * somebody sees the screen: often while the pointer moves, else now and then, as it takes the system a millisecond. A
 * macOS that does not tell it any more leaves the page with its arrow.
 */
const withCursor = (work: string): void =>
  change(work, "backends/macos/capture.mm", [
    ["#import <CoreVideo/CoreVideo.h>\n", "#import <CoreVideo/CoreVideo.h>\n#import <AppKit/AppKit.h>\n"],
    [
      "  bool haveFrame = false;\n",
      "  bool haveFrame = false;\n  CursorImage pointer;\n  uint64_t pointerChange = 0;\n",
    ],
    ["  void checkDisplay();\n", "  void checkDisplay();\n  void lookAtPointer();\n"],
    [
      "/** Shares one ScreenCaptureKit display stream across capture consumers. */\n",
      `/** The pointer in pixels of the display, with straight alpha. Empty: the system does not tell. */
CursorImage systemPointer(const CaptureState& state) {
  CursorImage out;
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
  NSCursor* cursor = [NSCursor currentSystemCursor];
#pragma clang diagnostic pop
  NSImage* image = cursor.image;
  const NSSize size = image.size;
  const double points = CGDisplayBounds(state.display.id).size.width;
  if (!image || !(size.width >= 1) || !(size.height >= 1) || !(points >= 1)) return out;
  const double most = CursorImage::max_extent;
  const double scale = std::min({state.display.width / points, most / size.width, most / size.height});
  const int width = std::max(1, int(std::floor(size.width * scale + 0.001)));
  const int height = std::max(1, int(std::floor(size.height * scale + 0.001)));
  NSRect box = NSMakeRect(0, 0, width, height);
  CGImageRef drawn = [image CGImageForProposedRect:&box context:nil hints:nil];
  if (!drawn) return out;
  std::vector<uint8_t> rgba(size_t(width) * size_t(height) * 4);
  CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  CGContextRef context = CGBitmapContextCreate(rgba.data(), size_t(width), size_t(height), 8, size_t(width) * 4, space,
                                               uint32_t(kCGImageAlphaPremultipliedLast));
  CGColorSpaceRelease(space);
  if (!context) return out;
  CGContextDrawImage(context, CGRectMake(0, 0, width, height), drawn);
  CGContextRelease(context);
  for (size_t i = 0; i < rgba.size(); i += 4) {
    const unsigned alpha = rgba[i + 3];
    if (alpha > 0 && alpha < 255)
      for (size_t c = i; c < i + 3; ++c) rgba[c] = uint8_t(std::min(255u, (rgba[c] * 255u + alpha / 2) / alpha));
  }
  const NSPoint hot = cursor.hotSpot;
  out.width = uint16_t(width);
  out.height = uint16_t(height);
  out.xhot = uint16_t(std::clamp(int(std::lround(hot.x * scale)), 0, width - 1));
  out.yhot = uint16_t(std::clamp(int(std::lround(hot.y * scale)), 0, height - 1));
  out.rgba = std::move(rgba);
  return out;
}

/** Shares one ScreenCaptureKit display stream across capture consumers. */
`,
    ],
    [
      "      dispatch_resume(timer);\n",
      `      dispatch_resume(timer);
      pointer_timer = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0,
                                             dispatch_queue_create("relay.macos.pointer", DISPATCH_QUEUE_SERIAL));
      dispatch_source_set_timer(pointer_timer, DISPATCH_TIME_NOW, NSEC_PER_SEC / 20, NSEC_PER_SEC / 100);
      __block CGPoint at = CGPointMake(-1, -1);
      __block int still = 0;
      dispatch_source_set_event_handler(pointer_timer, ^{
        CGEventRef event = CGEventCreate(nullptr);
        const CGPoint now = event ? CGEventGetLocation(event) : at;
        if (event) CFRelease(event);
        // What is under it is known a moment after it came to rest.
        still = CGPointEqualToPoint(now, at) ? still + 1 : 0;
        at = now;
        if (still > 2 && still % 5 != 0) return;
        @autoreleasepool {
          if (auto current = weak.lock()) current->lookAtPointer();
        }
      });
      dispatch_resume(pointer_timer);
`,
    ],
    [
      "      if (timer) { dispatch_source_cancel(timer); timer = nil; }\n",
      `      if (timer) { dispatch_source_cancel(timer); timer = nil; }
      if (pointer_timer) { dispatch_source_cancel(pointer_timer); pointer_timer = nil; }
`,
    ],
    [
      "  dispatch_source_t timer = nil;\n",
      "  dispatch_source_t timer = nil;\n  dispatch_source_t pointer_timer = nil;\n",
    ],
    [
      "  FrameView capture() override { return captureChanged(true); }\n",
      `  bool cursorSupported() const override { return true; }
  std::optional<CursorImage> cursor(bool force) override {
    std::lock_guard<std::mutex> lock(state->mutex);
    if (state->pointerChange == 0 || (!force && pointerSeen == state->pointerChange)) return std::nullopt;
    pointerSeen = state->pointerChange;
    return state->pointer;
  }
  void pointerChanged() { ready.signal(); }
  FrameView capture() override { return captureChanged(true); }
`,
    ],
    ["  int width, height;\n  Wake ready;\n", "  int width, height;\n  uint64_t pointerSeen = 0;\n  Wake ready;\n"],
    [
      "/** Captures desktop audio from the shared ScreenCaptureKit stream on macOS 13 and later. */\n",
      `void CaptureState::lookAtPointer() {
  CursorImage now = systemPointer(*this);
  std::lock_guard<std::mutex> lock(mutex);
  if (pointerChange != 0 && now.width == pointer.width && now.height == pointer.height && now.xhot == pointer.xhot &&
      now.yhot == pointer.yhot && now.rgba == pointer.rgba) return;
  pointer = std::move(now);
  ++pointerChange;
  for (auto* source : sources) source->pointerChanged();
}

/** Captures desktop audio from the shared ScreenCaptureKit stream on macOS 13 and later. */
`,
    ],
  ]);

/**
 * Windows shows the lock screen on a desktop of its own. The engine sends keys to the one that has the input, but goes on
 * recording the one it began on. Only an engine with the rights of the system may open that of the lock screen.
 */
const withInputDesktop = (work: string): void =>
  change(work, "backends/windows/capture.cpp", [
    [
      "  void duplicate() {\n    duplication.Reset();\n",
      `  void duplicate() {
    duplication.Reset();
    if (HDESK desktop = OpenInputDesktop(0, FALSE, GENERIC_ALL)) {
      SetThreadDesktop(desktop);
      CloseDesktop(desktop);
    }
`,
    ],
  ]);

/** In a file of the engine's source. Another version of it may not have what is changed: then nothing is built. */
function change(work: string, file: string, changes: [is: string, instead: string][]): void {
  const path = join(work, "screen-relay/src/engine", file);
  let code = readFileSync(path, "utf8");
  for (const [is, instead] of changes) {
    if (code.split(is).length !== 2)
      throw new Error(`screen-relay is another than this was written for: ${file} has not once ${is.trim()}`);
    code = code.replace(is, () => instead);
  }
  writeFileSync(path, code);
}

/** Puts the engine and what goes with it where it is kept. */
function finish(
  work: string,
  into: string,
  engine: string,
  more: (readonly [string, string])[] = [],
  parts: (keyof typeof MORE)[] = [],
): void {
  const done = join(work, "done");
  mkdirSync(join(done, "licenses"), { recursive: true });
  for (const [from, name] of [
    ["screen-relay/relay-engine", engine],
    ["screen-relay/LICENSE", "licenses/screen-relay"],
    ["screen-relay/THIRD-PARTY-NOTICES.md", "licenses/screen-relay-notices.md"],
    ["libwebsockets/LICENSE", "licenses/libwebsockets"],
    ["opus/COPYING", "licenses/opus"],
    ["x264/COPYING", "licenses/x264"],
    ...more,
  ] as const)
    cpSync(join(work, from), join(done, name));
  writeFileSync(join(done, "licenses/SOURCES"), sourcesText(parts));
  cpSync(import.meta.path, join(done, "licenses/build-screen-relay.ts"));
  rmSync(into, { recursive: true, force: true });
  renameSync(done, into);
  rmSync(work, { recursive: true, force: true });
}

async function buildWithZig(into: string, kind: string): Promise<void> {
  const zig = Bun.which("zig@0.15") ?? Bun.which("zig");
  const isWindows = kind.startsWith("win32-");
  const isX64 = kind.endsWith("-x64");
  const missing = [!zig && "zig@0.15", isX64 && !Bun.which("nasm") && "nasm", !Bun.which("ninja") && "ninja"];
  if (!zig || missing.some(Boolean))
    throw new Error(`The engine for ${kind} needs: brew install ${missing.filter(Boolean).join(" ")}`);
  const work = `${into}.work`;
  rmSync(work, { recursive: true, force: true });
  const bin = join(work, "bin");
  mkdirSync(bin, { recursive: true });
  const cpu = isX64 ? "x86_64" : "aarch64";
  /** What the parts look for, by the names that GCC's have. */
  const host = `${cpu}-${isWindows ? "w64-mingw32" : "linux-gnu"}`;
  const tool = `${host}-`;
  const out = join(work, "out");
  const jobs = `-j${navigator.hardwareConcurrency}`;
  const program = (name: string, text: string) => {
    writeFileSync(join(bin, `${tool}${name}`), `#!/bin/sh\n${text}\n`);
    chmodSync(join(bin, `${tool}${name}`), 0o755);
  };
  // As old a processor as Bun's own `baseline` takes, and the first glibc with all that the engine asks of it, of 2017.
  // Whose folder the sources were in is nobody's business.
  const flags = `-target ${cpu}-${isWindows ? "windows-gnu" : "linux-gnu.2.25"}${isX64 ? " -mcpu=x86_64_v2" : ""} -ffile-prefix-map=${work}=.`;
  // ffmpeg asks for this, and Zig, which does it anyway, does not know the word.
  const known = 'for a; do shift; case $a in -Wl,--pic-executable*) ;; *) set -- "$@" "$a" ;; esac; done';
  for (const [names, it] of [
    [["cc", "gcc"], "cc"],
    [["c++", "g++"], "c++"],
  ] as const)
    for (const name of names) program(name, `${known}\nexec "${zig}" ${it} ${flags} "$@"`);
  for (const name of ["ar", "ranlib"]) program(name, `exec "${zig}" ${name} "$@"`);
  program("windres", `exec "${zig}" rc "$@"`);
  program("strip", "exit 0");
  program("nm", "exit 1");
  // That of a Mac does not read a file of Windows.
  program("strings", `for f; do :; done\nLC_ALL=C tr -cs '[:print:]' '\\n' < "$f"`);

  const run = runner(work, {
    ...process.env,
    PATH: [bin, process.env.PATH].join(delimiter),
    PKG_CONFIG_LIBDIR: join(out, "lib/pkgconfig"),
    PKG_CONFIG_PATH: "",
  });
  const cmake = async (name: string, ...options: string[]) => {
    const programs = Object.entries({ C_COMPILER: "cc", CXX_COMPILER: "c++", AR: "ar", RANLIB: "ranlib" });
    await run(
      name,
      ...["cmake", "-S", ".", "-B", "build", "-G", "Ninja", "-DCMAKE_BUILD_TYPE=Release"],
      ...[
        `-DCMAKE_SYSTEM_NAME=${isWindows ? "Windows" : "Linux"}`,
        `-DCMAKE_SYSTEM_PROCESSOR=${cpu}`,
        `-DCMAKE_INSTALL_PREFIX=${out}`,
      ],
      ...programs.map(([is, its]) => `-DCMAKE_${is}=${join(bin, tool + its)}`),
      ...(isWindows ? [`-DCMAKE_RC_COMPILER=${join(bin, `${tool}windres`)}`] : []),
      ...options,
    );
    await run(name, "ninja", "-C", "build", "install");
  };

  /** The part of ffmpeg. */
  const resample = async () => {
    const without = ["everything", "programs", "doc", "avcodec", "avformat", "avfilter", "avdevice", "swscale"];
    const nor = ["network", "autodetect", "pthreads", "w32threads", "asm", "shared", "debug"];
    await run(
      "ffmpeg",
      ...["./configure", `--prefix=${out}`, "--enable-cross-compile", `--cross-prefix=${tool}`, "--enable-static"],
      ...[`--cc=${tool}cc`, `--cxx=${tool}c++`, "--target-os=mingw32", `--arch=${cpu}`],
      ...[...without, ...nor].map((name) => `--disable-${name}`),
    );
    await run("ffmpeg", "make", jobs, "install-libs", "install-headers");
  };

  const { zlib, ffmpeg } = MORE;
  const sources = { ...SOURCES, zlib, ...(isWindows && { ffmpeg }) };
  await Promise.all(Object.entries(sources).map(([name, source]) => unpack(source, join(work, name))));
  await getX264(run);
  mkdirSync(join(out, "lib/pkgconfig"), { recursive: true });
  mkdirSync(join(out, "include"), { recursive: true });
  await Promise.all([
    cmake(
      "opus",
      ...["-DBUILD_SHARED_LIBS=OFF", "-DOPUS_BUILD_TESTING=OFF", "-DOPUS_BUILD_PROGRAMS=OFF"],
      // It does not know how to ask an ARM processor under this compiler what it can do.
      ...(isWindows && !isX64 ? ["-DOPUS_DISABLE_INTRINSICS=ON"] : []),
    ),
    cmake(
      "libwebsockets",
      ...["-DLWS_WITH_SSL=OFF", "-DLWS_WITH_SCHANNEL=OFF", "-DLWS_WITH_SHARED=OFF", "-DLWS_WITHOUT_TESTAPPS=ON"],
      ...["-DLWS_WITHOUT_CLIENT=ON", "-DLWS_WITHOUT_EXTENSIONS=ON", "-DLWS_WITH_ZLIB=OFF"],
      ...["-DLWS_WITH_SYS_ASYNC_DNS=OFF", ...(isWindows ? ["-DLWS_HAVE_PTHREAD_H=0"] : []), "-DDISABLE_WERROR=ON"],
      // In the part that starts programs, which the engine does not use.
      "-DCMAKE_C_FLAGS=-Wno-int-conversion",
    ),
    (async () => {
      const parts = "adler32 compress crc32 deflate infback inffast inflate inftrees trees uncompr zutil".split(" ");
      await Promise.all(parts.map((part) => run("zlib", `${tool}cc`, "-O2", "-c", `${part}.c`, "-o", `${part}.o`)));
      await run("zlib", `${tool}ar`, "rcs", join(out, "lib/libz.a"), ...parts.map((part) => `${part}.o`));
      for (const header of ["zlib.h", "zconf.h"]) cpSync(join(work, "zlib", header), join(out, "include", header));
    })(),
    (async () => {
      await run(
        "x264",
        ...["./configure", `--host=${host}`, `--cross-prefix=${tool}`, `--prefix=${out}`],
        ...["--enable-static", "--enable-pic", "--disable-cli", "--disable-opencl"],
      );
      await run("x264", "make", jobs, "install-lib-static");
    })(),
    isWindows ? resample() : getLibraries(join(work, "debian"), out, isX64 ? "x64" : "arm64"),
  ]);
  const about = (name: string, libs: string) =>
    writeFileSync(
      join(out, "lib/pkgconfig", `${name}.pc`),
      `Name: ${name}\nDescription: ${name}\nVersion: 1\nCflags: -I${out}/include\nLibs: -L${out}/lib ${libs}\n`,
    );
  about("zlib", "-lz");
  // Its own does not say what it needs of Windows.
  if (isWindows) about("libwebsockets", "-lwebsockets_static -lws2_32 -liphlpapi -ldbghelp");
  else {
    about("libwebsockets", "-lwebsockets -ldl");
    for (const [name, library] of Object.entries(SYSTEMS)) about(name, `-l${library}`);
  }

  withoutTls(work);
  if (isWindows) withInputDesktop(work);
  await run(
    "screen-relay",
    // Not behind `make`: then it would take none of its own.
    // The libraries of a system are not asked for what they need themselves.
    ...["env", "CXXFLAGS=-O2 -s", ...(isWindows ? [] : ["LDLIBS=-Wl,--allow-shlib-undefined"])],
    ...["make", `CXX=${tool}c++`, `BACKENDS=${isWindows ? "windows" : "x11"}`, "HWENC=0", "PLATFORM_PKGS="],
    "relay-engine",
  );
  const licence = ["zlib/LICENSE", "licenses/zlib"] as const;
  if (isWindows)
    finish(
      work,
      into,
      "relay-engine.exe",
      [licence, ["ffmpeg/COPYING.LGPLv2.1", "licenses/ffmpeg"]],
      ["zlib", "ffmpeg"],
    );
  else finish(work, into, "relay-engine", [licence], ["zlib"]);
}

/** What the engine takes from a system with Linux, by the name its Makefile asks for. */
const SYSTEMS = { x11: "X11", xext: "Xext", xdamage: "Xdamage", xfixes: "Xfixes", xtst: "Xtst", libpulse: "pulse" };

/** Puts these libraries, and their headers, where the compiler looks. */
async function getLibraries(work: string, out: string, cpu: keyof typeof LIBRARIES): Promise<void> {
  mkdirSync(work);
  await Promise.all(
    Object.entries({ ...HEADERS, ...LIBRARIES[cpu] }).map(async ([name, sha256]) => {
      const file = join(work, `${basename(name)}.deb`);
      await Bun.write(file, await fetched(`${DEBIAN}${name}.deb`, sha256));
      await Bun.$`ar p ${file} data.tar.xz | tar xJ -C ${work}`.quiet();
    }),
  );
  cpSync(join(work, "usr/include"), join(out, "include"), { recursive: true });
  const folder = join(work, "usr/lib", `${cpu === "x64" ? "x86_64" : "aarch64"}-linux-gnu`);
  for (const library of Object.values(SYSTEMS)) {
    const file = readdirSync(folder).find((name) => new RegExp(`^lib${library}\\.so\\.\\d+$`).test(name));
    if (!file) throw new Error(`Debian has no lib${library}`);
    cpSync(realpathSync(join(folder, file)), join(out, "lib", `lib${library}.so`));
  }
}

/** x264 is under the GPL, so whoever gets the engine has to be able to get its sources. */
function sourcesText(more: (keyof typeof MORE)[]): string {
  const { "screen-relay": relay, libwebsockets, opus } = SOURCES;
  return [
    "relay-engine is built from these. How, and what is changed in them, says build-screen-relay.ts beside this:",
    `screen-relay ${relay.version} (Apache-2.0): ${relay.url}`,
    `libwebsockets ${libwebsockets.version} (MIT): ${libwebsockets.url}`,
    `Opus ${opus.version} (BSD-3-Clause): ${opus.url}`,
    `x264 (GPL-2.0-or-later): ${X264.url} at ${X264.commit}`,
    ...more.map((name) =>
      name === "zlib"
        ? `zlib ${MORE.zlib.version} (Zlib): ${MORE.zlib.url}`
        : `libswresample and libavutil of FFmpeg ${MORE.ffmpeg.version} (LGPL-2.1-or-later): ${MORE.ffmpeg.url}`,
    ),
    "As a whole it is under the GNU General Public License, version 3: LICENSE-GPL.",
    "",
  ].join("\n");
}

async function fetched(url: string, sha256: string): Promise<Uint8Array> {
  const bytes = await (await download(url)).bytes();
  const got = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
  if (got !== sha256) throw new Error(`${url} is not what it was: ${got}`);
  return bytes;
}

async function unpack({ url, sha256 }: { url: string; sha256: string }, folder: string): Promise<void> {
  const archive = await fetched(url, sha256);
  mkdirSync(folder);
  await Bun.$`tar x${url.endsWith(".xz") ? "J" : "z"} --strip-components 1 -C ${folder} < ${archive}`.quiet();
}

const [to, kind] = process.argv.slice(2);
if (import.meta.main && to) await buildScreenRelay(resolve(to), kind);
