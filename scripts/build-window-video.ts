/**
 * Builds the program that records one window of a Mac, also where others cover it. `bring-for-mac.ts` puts it beside the
 * node, whose `src/bench/window-watch.ts` starts it. It needs the permission to record the screen.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const MAC = String.raw`
/*
 * window-video <window number>: writes the window as screen-relay writes a screen, frames of H.264 (its PROTOCOL.md), and
 * reads which of them were drawn. It ends when its input does, and when the window is gone or has another size.
 */
#import <Cocoa/Cocoa.h>
#import <ScreenCaptureKit/ScreenCaptureKit.h>
#import <VideoToolbox/VideoToolbox.h>
#include <arpa/inet.h>
#include <unistd.h>

enum { LONGEST = 1280, RATE = 30, BITS = 2500000, AHEAD = 4, HEAD = 20, ACK = 24 };

static dispatch_queue_t queue;
static VTCompressionSessionRef session;
static CVImageBufferRef waits; /* The newest picture that was not sent yet. */
static uint32_t generation, sent, drawn;
static int width, height;

static void put32(uint8_t *at, uint32_t value) {
  value = htonl(value);
  memcpy(at, &value, 4);
}

static void writeAll(const uint8_t *bytes, size_t length) {
  while (length > 0) {
    ssize_t wrote = write(STDOUT_FILENO, bytes, length);
    if (wrote <= 0) exit(0);
    bytes += wrote;
    length -= (size_t)wrote;
  }
}

static void encoded(void *of, void *frame, OSStatus status, VTEncodeInfoFlags flags, CMSampleBufferRef sample) {
  if (status || !sample) return;
  static const uint8_t start[4] = {0, 0, 0, 1};
  NSArray *attachments = (__bridge NSArray *)CMSampleBufferGetSampleAttachmentsArray(sample, false);
  BOOL isKey = ![attachments.firstObject[(id)kCMSampleAttachmentKey_NotSync] boolValue];
  NSMutableData *data = [NSMutableData dataWithLength:HEAD + 12];
  if (isKey) {
    CMFormatDescriptionRef format = CMSampleBufferGetFormatDescription(sample);
    for (size_t i = 0; i < 2; i++) {
      const uint8_t *set;
      size_t length;
      if (CMVideoFormatDescriptionGetH264ParameterSetAtIndex(format, i, &set, &length, NULL, NULL)) return;
      [data appendBytes:start length:4];
      [data appendBytes:set length:length];
    }
  }
  CMBlockBufferRef block = CMSampleBufferGetDataBuffer(sample);
  size_t total = CMBlockBufferGetDataLength(block);
  for (size_t at = 0; at + 4 < total;) {
    uint32_t length;
    CMBlockBufferCopyDataBytes(block, at, 4, &length);
    length = ntohl(length);
    [data appendBytes:start length:4];
    NSUInteger end = data.length;
    [data increaseLengthBy:length];
    CMBlockBufferCopyDataBytes(block, at + 4, length, (uint8_t *)data.mutableBytes + end);
    at += 4 + length;
  }
  uint8_t *head = data.mutableBytes;
  memcpy(head, "NSL1\x01\x01", 6);
  head[7] = isKey;
  put32(head + 8, generation);
  put32(head + 12, (uint32_t)(uintptr_t)frame);
  put32(head + 16, (uint32_t)(data.length - HEAD));
  head[HEAD] = width >> 8, head[HEAD + 1] = width & 255;
  head[HEAD + 2] = height >> 8, head[HEAD + 3] = height & 255;
  uint64_t now = (uint64_t)([NSDate date].timeIntervalSince1970 * 1000000);
  put32(head + HEAD + 4, (uint32_t)(now >> 32));
  put32(head + HEAD + 8, (uint32_t)now);
  writeAll(data.bytes, data.length);
}

/* On the queue. One that is too far ahead of the page waits, and a newer one takes its place. */
static void sendWaiting(void) {
  if (!waits || sent - drawn >= AHEAD) return;
  sent++;
  VTCompressionSessionEncodeFrame(session, waits, CMTimeMake(sent, RATE), kCMTimeInvalid, NULL, (void *)(uintptr_t)sent, NULL);
  CVBufferRelease(waits);
  waits = NULL;
}

@interface Recorder : NSObject <SCStreamOutput, SCStreamDelegate>
@end
@implementation Recorder
- (void)stream:(SCStream *)stream didOutputSampleBuffer:(CMSampleBufferRef)sample ofType:(SCStreamOutputType)type {
  CVImageBufferRef picture = CMSampleBufferGetImageBuffer(sample);
  if (type != SCStreamOutputTypeScreen || !picture) return;
  if (waits) CVBufferRelease(waits);
  waits = CVBufferRetain(picture);
  sendWaiting();
}
- (void)stream:(SCStream *)stream didStopWithError:(NSError *)error {
  fprintf(stderr, "%s\n", error.localizedDescription.UTF8String);
  exit(1);
}
@end

static NSDictionary *boundsOf(CGWindowID window) {
  NSArray *found = CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionIncludingWindow, window));
  return found.firstObject[(id)kCGWindowBounds];
}

int main(int argc, char **argv) {
  if (argc != 2) return 2;
  CGWindowID wanted = (CGWindowID)strtoul(argv[1], NULL, 10);
  @autoreleasepool {
    /* Without a connection to the window server ScreenCaptureKit stops the program. */
    [NSApplication sharedApplication];
    queue = dispatch_queue_create("window-video", DISPATCH_QUEUE_SERIAL);
    generation = arc4random() | 1;
    static Recorder *recorder;
    static SCStream *stream;
    recorder = [Recorder new];
    [SCShareableContent getShareableContentExcludingDesktopWindows:NO
                                               onScreenWindowsOnly:NO
                                                 completionHandler:^(SCShareableContent *content, NSError *error) {
      for (SCWindow *window in content.windows) {
        if (window.windowID != wanted) continue;
        SCContentFilter *filter = [[SCContentFilter alloc] initWithDesktopIndependentWindow:window];
        CGSize size = filter.contentRect.size;
        double scale = MIN(filter.pointPixelScale, LONGEST / MAX(size.width, size.height));
        width = (int)(size.width * scale) & ~1;
        height = (int)(size.height * scale) & ~1;
        SCStreamConfiguration *how = [SCStreamConfiguration new];
        how.width = width;
        how.height = height;
        how.minimumFrameInterval = CMTimeMake(1, RATE);
        how.pixelFormat = kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange;
        how.showsCursor = NO;
        how.ignoreShadowsSingleWindow = YES;
        if (VTCompressionSessionCreate(NULL, width, height, kCMVideoCodecType_H264, NULL, NULL, NULL, encoded, NULL, &session))
          exit(1);
        VTSessionSetProperty(session, kVTCompressionPropertyKey_RealTime, kCFBooleanTrue);
        VTSessionSetProperty(session, kVTCompressionPropertyKey_AllowFrameReordering, kCFBooleanFalse);
        VTSessionSetProperty(session, kVTCompressionPropertyKey_ProfileLevel, kVTProfileLevel_H264_Main_AutoLevel);
        VTSessionSetProperty(session, kVTCompressionPropertyKey_AverageBitRate, (__bridge CFNumberRef)@(BITS));
        VTSessionSetProperty(session, kVTCompressionPropertyKey_MaxKeyFrameInterval, (__bridge CFNumberRef)@(RATE * 60));
        stream = [[SCStream alloc] initWithFilter:filter configuration:how delegate:recorder];
        NSError *added;
        if (![stream addStreamOutput:recorder type:SCStreamOutputTypeScreen sampleHandlerQueue:queue error:&added]) exit(1);
        [stream startCaptureWithCompletionHandler:^(NSError *failed) {
          if (failed) fprintf(stderr, "%s\n", failed.localizedDescription.UTF8String);
          if (failed) exit(1);
        }];
        return;
      }
      fprintf(stderr, "no such window: %s\n", error.localizedDescription.UTF8String ?: "");
      exit(1);
    }];

    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INTERACTIVE, 0), ^{
      uint8_t message[ACK];
      size_t have = 0;
      for (ssize_t got; (got = read(STDIN_FILENO, message + have, ACK - have)) > 0;) {
        have += (size_t)got;
        if (have < ACK) continue;
        have = 0;
        uint32_t of, sequence;
        memcpy(&of, message + 8, 4);
        memcpy(&sequence, message + 12, 4);
        dispatch_async(queue, ^{
          if (ntohl(of) != generation) return;
          drawn = ntohl(sequence);
          sendWaiting();
        });
      }
      exit(0);
    });

    /* The picture has the size the window had at the start. */
    static NSDictionary *first;
    first = boundsOf(wanted);
    dispatch_source_t looks = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0, queue);
    dispatch_source_set_timer(looks, DISPATCH_TIME_NOW, NSEC_PER_SEC, NSEC_PER_SEC / 4);
    dispatch_source_set_event_handler(looks, ^{
      NSDictionary *now = boundsOf(wanted);
      if (!now || ![now[@"Width"] isEqual:first[@"Width"]] || ![now[@"Height"] isEqual:first[@"Height"]]) exit(0);
    });
    dispatch_resume(looks);
    dispatch_main();
  }
}
`;

export async function buildWindowVideo(program: string, identity = "-"): Promise<void> {
  const source = `${program}.m`;
  mkdirSync(dirname(program), { recursive: true });
  writeFileSync(source, MAC);
  const frameworks = ["Cocoa", "ScreenCaptureKit", "VideoToolbox", "CoreMedia", "CoreVideo"].flatMap((name) => [
    "-framework",
    name,
  ]);
  await Bun.$`xcrun clang -Os -Wall -Werror -fobjc-arc -arch arm64 -arch x86_64 -mmacosx-version-min=14.0 ${frameworks} -o ${program} ${source}`;
  rmSync(source);
  const time = identity === "-" ? "--timestamp=none" : "--timestamp";
  await Bun.$`codesign --force --options runtime ${time} --sign ${identity} ${program}`.quiet();
}
