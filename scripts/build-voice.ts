/**
 * Builds the program through which a page speaks into a Mac or into Windows, for Windows by Zig. `bring-programs.ts`
 * puts it beside the node, whose `src/bench/microphone.ts` starts it. It only plays, and needs no permission of macOS.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { targetOf, zig } from "./build-store-starter";

const MAC = String.raw`
/* voice <device>: plays what it reads, PCM of 48 kHz, mono, 16 bit, on the device with this UID, until there is no more. */
#import <AudioToolbox/AudioToolbox.h>
#import <Foundation/Foundation.h>
#include <stdatomic.h>
#include <unistd.h>

enum { BLOCK = 1920, BLOCKS = 10, AHEAD = 3 }; /* 20 ms each */

static AudioQueueBufferRef blocks[BLOCKS];
static atomic_bool taken[BLOCKS];
static atomic_int waiting;

static void played(void *of, AudioQueueRef queue, AudioQueueBufferRef block) {
  for (int i = 0; i < BLOCKS; i++)
    if (blocks[i] == block) atomic_store(&taken[i], false);
  atomic_fetch_sub(&waiting, 1);
}

/* Without a free one it is left out: it would be heard too late. */
static OSStatus play(AudioQueueRef queue, const char *pcm) {
  for (int i = 0; i < BLOCKS; i++) {
    if (atomic_exchange(&taken[i], true)) continue;
    memcpy(blocks[i]->mAudioData, pcm, BLOCK);
    blocks[i]->mAudioDataByteSize = BLOCK;
    atomic_fetch_add(&waiting, 1);
    return AudioQueueEnqueueBuffer(queue, blocks[i], 0, NULL);
  }
  return noErr;
}

int main(int argc, char **argv) {
  if (argc != 2) return 2;
  @autoreleasepool {
    AudioStreamBasicDescription pcm = {48000, kAudioFormatLinearPCM,
                                       kLinearPCMFormatFlagIsSignedInteger | kLinearPCMFormatFlagIsPacked, 2, 1, 2, 1, 16, 0};
    AudioQueueRef queue;
    if (AudioQueueNewOutput(&pcm, played, NULL, NULL, NULL, 0, &queue)) return 1;
    CFStringRef device = (__bridge CFStringRef)@(argv[1]);
    /* Never on the speakers, where everybody would hear it. */
    if (AudioQueueSetProperty(queue, kAudioQueueProperty_CurrentDevice, &device, sizeof device)) return 1;
    for (int i = 0; i < BLOCKS; i++)
      if (AudioQueueAllocateBuffer(queue, BLOCK, &blocks[i])) return 1;
    if (AudioQueueStart(queue, NULL)) return 1;
    static const char silence[BLOCK];
    char block[BLOCK];
    size_t have = 0;
    for (ssize_t got; (got = read(STDIN_FILENO, block + have, BLOCK - have)) > 0;) {
      have += (size_t)got;
      if (have < BLOCK) continue;
      have = 0;
      /* Some silence first, so that one that comes a little late leaves no gap. */
      if (atomic_load(&waiting) == 0)
        for (int i = 0; i < AHEAD; i++)
          if (play(queue, silence)) return 1;
      if (play(queue, block)) return 1;
    }
    AudioQueueStop(queue, false);
    for (int i = 0; i < BLOCKS && atomic_load(&waiting) > 0; i++) usleep(20000);
  }
  return 0;
}
`;

const WINDOWS = String.raw`
/*
 * voice: prints "ready" when a page can speak into the cable, "speaker" when Windows plays its own sound on it though it
 * has other speakers, and "none". voice play: plays what it reads on the cable, PCM of 48 kHz, mono, 16 bit.
 */
#include <windows.h>
#include <mmsystem.h>
#include <stdio.h>
#include <string.h>
#include <wchar.h>

#define PREFERRED_GET 0x2015 /* DRVM_MAPPER_PREFERRED_GET, of mmddk.h */
enum { BLOCK = 1920, BLOCKS = 10, AHEAD = 3 }; /* 20 ms each */

static WAVEHDR heads[BLOCKS];
static char blocks[BLOCKS][BLOCK];

static int is_free(int i) { return !(heads[i].dwFlags & WHDR_INQUEUE); }

/* Without a free one it is left out: it would be heard too late. */
static MMRESULT play(HWAVEOUT out, const char *pcm) {
  for (int i = 0; i < BLOCKS; i++) {
    if (!is_free(i)) continue;
    memcpy(blocks[i], pcm, BLOCK);
    return waveOutWrite(out, &heads[i], sizeof heads[i]);
  }
  return MMSYSERR_NOERROR;
}

static int is_quiet(void) {
  for (int i = 0; i < BLOCKS; i++)
    if (!is_free(i)) return 0;
  return 1;
}

int main(int argc, char **argv) {
  UINT count = waveOutGetNumDevs(), cable = WAVE_MAPPER, others = 0;
  for (UINT i = 0; i < count; i++) {
    WAVEOUTCAPSW caps;
    if (waveOutGetDevCapsW(i, &caps, sizeof caps)) continue;
    if (!wcsncmp(caps.szPname, L"CABLE Input", 11)) cable = i;
    /* The driver has a second one, "CABLE In 16ch". */
    else if (wcsncmp(caps.szPname, L"CABLE In ", 9)) others++;
  }
  if (argc < 2) {
    DWORD preferred = WAVE_MAPPER, flags = 0;
    waveOutMessage((HWAVEOUT)(UINT_PTR)WAVE_MAPPER, PREFERRED_GET, (DWORD_PTR)&preferred, (DWORD_PTR)&flags);
    puts(cable == WAVE_MAPPER ? "none" : preferred == cable && others ? "speaker" : "ready");
    return 0;
  }
  /* Never on the speakers, where everybody would hear it. */
  if (cable == WAVE_MAPPER) return 1;
  WAVEFORMATEX pcm = {WAVE_FORMAT_PCM, 1, 48000, 96000, 2, 16, 0};
  HWAVEOUT out;
  if (waveOutOpen(&out, cable, &pcm, 0, 0, CALLBACK_NULL)) return 1;
  for (int i = 0; i < BLOCKS; i++) {
    heads[i].lpData = blocks[i];
    heads[i].dwBufferLength = BLOCK;
    if (waveOutPrepareHeader(out, &heads[i], sizeof heads[i])) return 1;
  }
  static const char silence[BLOCK];
  char block[BLOCK];
  DWORD have = 0, got;
  HANDLE in = GetStdHandle(STD_INPUT_HANDLE);
  while (ReadFile(in, block + have, BLOCK - have, &got, NULL) && got > 0) {
    have += got;
    if (have < BLOCK) continue;
    have = 0;
    /* Some silence first, so that one that comes a little late leaves no gap. */
    if (is_quiet())
      for (int i = 0; i < AHEAD; i++)
        if (play(out, silence)) return 1;
    if (play(out, block)) return 1;
  }
  for (int i = 0; i < BLOCKS && !is_quiet(); i++) Sleep(20);
  return 0;
}
`;

/** `kind`: win32-x64 or win32-arm64. */
export async function buildVoiceForWindows(program: string, kind: string): Promise<void> {
  const source = `${program}.c`;
  mkdirSync(dirname(program), { recursive: true });
  writeFileSync(source, WINDOWS);
  const target = targetOf(kind === "win32-x64" ? "x64" : "arm64");
  await Bun.$`${zig()} cc -target ${target} -Os -s -Wall -Werror -o ${program} ${source} -lwinmm`;
  rmSync(source);
  rmSync(program.replace(/\.exe$/, ".pdb"), { force: true });
}

export async function buildVoice(program: string, identity = "-"): Promise<void> {
  const source = `${program}.m`;
  mkdirSync(dirname(program), { recursive: true });
  writeFileSync(source, MAC);
  await Bun.$`xcrun clang -Os -Wall -Werror -fobjc-arc -arch arm64 -arch x86_64 -mmacosx-version-min=13.0 -framework AudioToolbox -framework Foundation -o ${program} ${source}`;
  rmSync(source);
  const time = identity === "-" ? "--timestamp=none" : "--timestamp";
  await Bun.$`codesign --force --options runtime ${time} --sign ${identity} ${program}`.quiet();
}
