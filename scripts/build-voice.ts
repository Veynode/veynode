/**
 * Builds the program through which a page speaks into a Mac. `bring-for-mac.ts` puts it beside the node, whose
 * `src/bench/microphone.ts` starts it. It only plays, and needs no permission of macOS. Windows has
 * `build-voice-windows.ts`.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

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

export async function buildVoice(program: string, identity = "-"): Promise<void> {
  const source = `${program}.m`;
  mkdirSync(dirname(program), { recursive: true });
  writeFileSync(source, MAC);
  await Bun.$`xcrun clang -Os -Wall -Werror -fobjc-arc -arch arm64 -arch x86_64 -mmacosx-version-min=13.0 -framework AudioToolbox -framework Foundation -o ${program} ${source}`;
  rmSync(source);
  const time = identity === "-" ? "--timestamp=none" : "--timestamp";
  await Bun.$`codesign --force --options runtime ${time} --sign ${identity} ${program}`.quiet();
}
