/**
 * Builds the program through which a page drags files into the apps of a Mac, and out of them. `bring-for-mac.ts` puts it
 * beside the node, whose `src/bench/file-drag.ts` starts it. It needs no permission of macOS: screen-relay's engine moves
 * the mouse, and this only has the files.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const SOURCE = String.raw`
/*
 * file-drag held: prints as JSON the files that are being dragged now, by whatever app.
 * file-drag give: has files under the pointer for the next press of the mouse. The first line it reads is JSON: "paths", and
 * "copies" if they are not to be moved, or "names", each with its "name" and whether it is a "folder", for files that are
 * not here yet, which may have a "picture" of theirs in base64. It prints "ready", then "lifted" once they are dragged, and "took" or "refused" when they were let go, or
 * cannot be had. Where those that are not here yet are to come it prints as "to" and JSON, one line for each; then it waits
 * for "done" or "failed". After "give up" nothing gets them any more. It ends with its input.
 *
 * file-drag take: the same for files that somebody at this computer drags already with the button down, out of a window that
 * is not to have them any more: it says "lifted" without "ready". After "back" the pointer is over that window again, which
 * knows them itself: let go of there they are "refused". "away" ends that.
 */
#import <AppKit/AppKit.h>
#import <QuickLookThumbnailing/QuickLookThumbnailing.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

/* Nobody pressed the mouse. */
static const NSTimeInterval PATIENCE = 10;
static const CGFloat SIDE = 40;
static const NSTimeInterval SHOWN = 0.05;
/* The window is on the screen a moment after it was asked for. */
static const NSTimeInterval LOOK = 0.02;
static const int MOST_LOOKS = 50;
/* What is dragged looks as in the Finder: the picture, and the name under it. */
static const CGFloat ICON = 64, WIDE = 140, NAMED = 18, GAP = 4;
/* Of a large pile only the first are seen. */
static const NSUInteger MOST_PICTURED = 5;
/* So long what nothing took slides back before it is gone. */
static const NSTimeInterval BACK = 0.6;

static void say(NSString *word) {
  printf("%s\n", word.UTF8String);
  fflush(stdout);
}
static NSString *json(id value) {
  NSData *line = [NSJSONSerialization dataWithJSONObject:value options:0 error:nil];
  return [[NSString alloc] initWithData:line encoding:NSUTF8StringEncoding];
}

/* The picture that follows the pointer is a window of a level of its own. What was dragged last stays on the pasteboard. */
static BOOL isDragging(void) {
  int level = CGWindowLevelForKey(kCGDraggingWindowLevelKey);
  NSArray *windows = CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionOnScreenOnly, kCGNullWindowID));
  for (NSDictionary *window in windows)
    if ([window[(id)kCGWindowLayer] intValue] == level) return YES;
  return NO;
}

static int held(void) {
  NSMutableArray *paths = [NSMutableArray array], *folders = [NSMutableArray array];
  if (isDragging()) {
    NSPasteboard *board = [NSPasteboard pasteboardWithName:NSPasteboardNameDrag];
    NSArray *urls = [board readObjectsForClasses:@[ NSURL.class ] options:@{NSPasteboardURLReadingFileURLsOnlyKey : @YES}];
    for (NSURL *url in urls) {
      /* The Finder names files by number. */
      NSURL *file = url.filePathURL;
      NSNumber *folder;
      if (!file.path) continue;
      [paths addObject:file.path];
      if ([file getResourceValue:&folder forKey:NSURLIsDirectoryKey error:nil] && folder.boolValue) [folders addObject:file.path];
    }
  }
  say(json(@{@"paths" : paths, @"folders" : folders}));
  return 0;
}

typedef void (^Settle)(NSError *);

static NSImage *labelled(NSImage *icon, NSString *name) {
  NSMutableParagraphStyle *middle = [NSMutableParagraphStyle new];
  middle.alignment = NSTextAlignmentCenter;
  middle.lineBreakMode = NSLineBreakByTruncatingMiddle;
  NSDictionary *look = @{
    NSFontAttributeName : [NSFont systemFontOfSize:12],
    NSForegroundColorAttributeName : NSColor.whiteColor,
    NSParagraphStyleAttributeName : middle,
  };
  return [NSImage imageWithSize:NSMakeSize(WIDE, ICON + GAP + NAMED) flipped:NO drawingHandler:^BOOL(NSRect all) {
    CGFloat scale = MIN(ICON / icon.size.width, ICON / icon.size.height);
    NSSize size = NSMakeSize(icon.size.width * scale, icon.size.height * scale);
    [icon drawInRect:NSMakeRect((WIDE - size.width) / 2, NAMED + GAP + (ICON - size.height) / 2, size.width, size.height)];
    CGFloat width = MIN(ceil([name sizeWithAttributes:look].width) + 10, WIDE);
    NSRect pill = NSMakeRect((WIDE - width) / 2, 0, width, NAMED);
    [NSColor.selectedContentBackgroundColor setFill];
    [[NSBezierPath bezierPathWithRoundedRect:pill xRadius:5 yRadius:5] fill];
    [name drawInRect:NSInsetRect(pill, 4, 1.5) withAttributes:look];
    return YES;
  }];
}

@interface Under : NSView <NSDraggingSource, NSFilePromiseProviderDelegate>
@property NSDictionary *files;
@property NSMutableArray<Settle> *waiting;
@property NSOperationQueue *queue;
@property BOOL isLifted;
@property BOOL isGivenUp;
@property BOOL isHeldHere;
@property BOOL isBack;
@property BOOL isOver;
@property NSPanel *panel;
@property NSRunningApplication *before;
@end

@implementation Under
- (instancetype)initWithFiles:(NSDictionary *)files {
  self = [super initWithFrame:NSZeroRect];
  self.files = files;
  self.waiting = [NSMutableArray array];
  /* All are asked for at once, and not each once the one before is there. */
  self.queue = [NSOperationQueue new];
  return self;
}
- (BOOL)acceptsFirstMouse:(NSEvent *)event { return YES; }
- (void)mouseDown:(NSEvent *)event { [self lift:event]; }
- (void)lift:(NSEvent *)event {
  NSMutableArray *items = [NSMutableArray array];
  NSPoint at = [self convertPoint:event.locationInWindow fromView:nil];
  void (^add)(id<NSPasteboardWriting>, NSImage *, NSString *) = ^(id<NSPasteboardWriting> writer, NSImage *icon, NSString *name) {
    NSDraggingItem *item = [[NSDraggingItem alloc] initWithPasteboardWriter:writer];
    NSImage *image = labelled(icon, name);
    /* The pointer is in the middle of the picture. */
    NSRect frame = NSMakeRect(at.x - WIDE / 2, at.y - NAMED - GAP - ICON / 2, image.size.width, image.size.height);
    [item setDraggingFrame:frame contents:image];
    [items addObject:item];
  };
  for (NSString *path in self.files[@"paths"])
    add([NSURL fileURLWithPath:path], [NSWorkspace.sharedWorkspace iconForFile:path], path.lastPathComponent);
  for (NSDictionary *one in self.files[@"names"]) {
    UTType *type = [one[@"folder"] boolValue] ? UTTypeFolder : [UTType typeWithFilenameExtension:[one[@"name"] pathExtension]];
    if (!type) type = UTTypeData;
    NSFilePromiseProvider *promise = [[NSFilePromiseProvider alloc] initWithFileType:type.identifier delegate:self];
    promise.userInfo = one[@"name"];
    NSData *sent = one[@"picture"] ? [[NSData alloc] initWithBase64EncodedString:one[@"picture"] options:0] : nil;
    NSImage *picture = sent ? [[NSImage alloc] initWithData:sent] : nil;
    add(promise, picture.valid ? picture : [NSWorkspace.sharedWorkspace iconForContentType:type], one[@"name"]);
  }
  NSDraggingSession *session = [self beginDraggingSessionWithItems:items event:event source:self];
  session.animatesToStartingPositionsOnCancelOrFail = self.isHeldHere;
  session.draggingFormation = NSDraggingFormationPile;
  [self picture:session];
  /* What is below it takes them. */
  self.window.ignoresMouseEvents = YES;
  self.isLifted = YES;
  say(@"lifted");
}
/* Thumbnails take a moment, some of them long: the files are dragged with their icons until each is there. */
- (void)picture:(NSDraggingSession *)session {
  NSArray<NSString *> *paths = self.files[@"paths"];
  for (NSUInteger i = 0; i < MIN(paths.count, MOST_PICTURED); i++) {
    QLThumbnailGenerationRequest *request =
        [[QLThumbnailGenerationRequest alloc] initWithFileAtURL:[NSURL fileURLWithPath:paths[i]]
                                                           size:CGSizeMake(ICON, ICON)
                                                          scale:2
                                            representationTypes:QLThumbnailGenerationRequestRepresentationTypeThumbnail];
    [QLThumbnailGenerator.sharedGenerator
        generateBestRepresentationForRequest:request
                           completionHandler:^(QLThumbnailRepresentation *found, NSError *error) {
                             if (!found) return;
                             dispatch_async(dispatch_get_main_queue(), ^{
                               NSImage *image = labelled(found.NSImage, paths[i].lastPathComponent);
                               [session enumerateDraggingItemsWithOptions:0
                                                                  forView:self
                                                                  classes:@[ NSURL.class ]
                                                            searchOptions:@{}
                                                               usingBlock:^(NSDraggingItem *item, NSInteger at, BOOL *stop) {
                                                                 if (at == (NSInteger)i) [item setDraggingFrame:item.draggingFrame contents:image];
                                                               }];
                             });
                           }];
  }
}
- (NSDragOperation)draggingSession:(NSDraggingSession *)session sourceOperationMaskForDraggingContext:(NSDraggingContext)context {
  if (self.isGivenUp) return NSDragOperationNone;
  if (self.files[@"names"] || [self.files[@"copies"] boolValue]) return NSDragOperationCopy;
  return NSDragOperationCopy | NSDragOperationMove | NSDragOperationGeneric | NSDragOperationLink;
}
/* Somebody here copies with Option, as from any window. */
- (BOOL)ignoreModifierKeysForDraggingSession:(NSDraggingSession *)session { return !self.isHeldHere; }
- (void)draggingSession:(NSDraggingSession *)session endedAtPoint:(NSPoint)point operation:(NSDragOperation)operation {
  self.isOver = YES;
  [self.before activateWithOptions:0];
  if (self.isBack) operation = NSDragOperationNone;
  say(operation == NSDragOperationNone ? @"refused" : @"took");
  if (operation == NSDragOperationNone && session.animatesToStartingPositionsOnCancelOrFail && !self.isBack) {
    /* The node ends this program once it hears of the refusal, which would cut the way back short. */
    signal(SIGTERM, SIG_IGN);
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(BACK * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ exit(0); });
  } else if (operation == NSDragOperationNone || !self.files[@"names"]) exit(0);
}
- (NSOperationQueue *)operationQueueForFilePromiseProvider:(NSFilePromiseProvider *)promise { return self.queue; }
- (NSString *)filePromiseProvider:(NSFilePromiseProvider *)promise fileNameForType:(NSString *)type { return promise.userInfo; }
- (void)filePromiseProvider:(NSFilePromiseProvider *)promise writePromiseToURL:(NSURL *)url completionHandler:(Settle)settle {
  if (self.isBack) return settle([NSError errorWithDomain:NSCocoaErrorDomain code:NSUserCancelledError userInfo:nil]);
  @synchronized(self) {
    [self.waiting addObject:[settle copy]];
    say([@"to " stringByAppendingString:json(@{@"name" : promise.userInfo, @"path" : url.path})]);
  }
}
- (void)settle:(BOOL)isDone {
  NSError *error = isDone ? nil : [NSError errorWithDomain:NSCocoaErrorDomain code:NSFileWriteUnknownError userInfo:nil];
  @synchronized(self) {
    for (Settle one in self.waiting) one(error);
    [self.waiting removeAllObjects];
  }
}
@end

static NSString *nextLine(void) {
  char *line = NULL;
  size_t room = 0;
  ssize_t length = getline(&line, &room, stdin);
  NSString *said = length < 0 ? nil : [[NSString alloc] initWithBytes:line length:length encoding:NSUTF8StringEncoding];
  free(line);
  return [said stringByTrimmingCharactersInSet:NSCharacterSet.newlineCharacterSet];
}

/* Clear, under the pointer: a drag has to begin in a window. The app that is in front stays there. */
static Under *show(NSDictionary *files) {
  NSPoint at = NSEvent.mouseLocation;
  NSPanel *panel = [[NSPanel alloc] initWithContentRect:NSMakeRect(at.x - SIDE / 2, at.y - SIDE / 2, SIDE, SIDE)
                                              styleMask:NSWindowStyleMaskBorderless | NSWindowStyleMaskNonactivatingPanel
                                                backing:NSBackingStoreBuffered
                                                  defer:NO];
  Under *under = [[Under alloc] initWithFiles:files];
  panel.contentView = under;
  under.panel = panel;
  panel.level = NSScreenSaverWindowLevel;
  panel.opaque = NO;
  panel.hasShadow = NO;
  /* What is wholly clear gets no clicks. */
  panel.backgroundColor = [NSColor colorWithWhite:0.5 alpha:0.02];
  panel.collectionBehavior = NSWindowCollectionBehaviorCanJoinAllSpaces | NSWindowCollectionBehaviorFullScreenAuxiliary;
  return under;
}

static void refuse(void) {
  say(@"refused");
  exit(0);
}
static void after(NSTimeInterval seconds, dispatch_block_t then) {
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(seconds * NSEC_PER_SEC)), dispatch_get_main_queue(), then);
}

static void waitForPress(Under *under) {
  NSPanel *panel = under.panel;
  [panel orderFrontRegardless];
  __block int looks = 0;
  [NSTimer scheduledTimerWithTimeInterval:LOOK repeats:YES block:^(NSTimer *timer) {
    /* With something else there, or the pointer gone, the press would be for that. */
    if ([NSWindow windowNumberAtPoint:NSEvent.mouseLocation belowWindowWithWindowNumber:0] == panel.windowNumber) {
      [timer invalidate];
      say(@"ready");
    } else if (++looks == MOST_LOOKS) refuse();
  }];
  after(PATIENCE, ^{ if (!under.isLifted) refuse(); });
}

static void takeOver(Under *under) {
  NSPanel *panel = under.panel;
  under.isHeldHere = YES;
  panel.ignoresMouseEvents = YES;
  [panel orderFrontRegardless];
  after(SHOWN, ^{
    if (!(NSEvent.pressedMouseButtons & 1)) refuse();
    /* Only the drag of the app in front hears the mouse move and let go. */
    under.before = NSWorkspace.sharedWorkspace.frontmostApplication;
    [NSApp activateIgnoringOtherApps:YES];
    [panel makeKeyAndOrderFront:nil];
    /* The press was in another program. The system only asks for one, and goes by the button from then on. */
    [under lift:[NSEvent mouseEventWithType:NSEventTypeLeftMouseDown
                                   location:[panel convertPointFromScreen:NSEvent.mouseLocation]
                              modifierFlags:0
                                  timestamp:NSProcessInfo.processInfo.systemUptime
                               windowNumber:panel.windowNumber
                                    context:nil
                                eventNumber:0
                                 clickCount:1
                                   pressure:1]];
    /* Let go just as it began, it would never end. */
    __block int looks = 0;
    NSTimer *still = [NSTimer timerWithTimeInterval:LOOK repeats:YES block:^(NSTimer *timer) {
      looks = NSEvent.pressedMouseButtons & 1 ? 0 : looks + 1;
      if (under.isOver) [timer invalidate];
      else if (looks == MOST_LOOKS) refuse();
    }];
    [NSRunLoop.mainRunLoop addTimer:still forMode:NSRunLoopCommonModes];
  });
}

static int give(BOOL isHeldHere) {
  NSApplication *app = NSApplication.sharedApplication;
  app.activationPolicy = NSApplicationActivationPolicyAccessory;
  /* The app runs meanwhile: files to take over may come only later, and then at once. */
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
    NSData *said = [nextLine() dataUsingEncoding:NSUTF8StringEncoding];
    NSDictionary *files = said ? [NSJSONSerialization JSONObjectWithData:said options:0 error:nil] : nil;
    if (![files isKindOfClass:NSDictionary.class] || [files[@"paths"] count] + [files[@"names"] count] == 0) exit(2);
    __block Under *under;
    dispatch_sync(dispatch_get_main_queue(), ^{
      under = show(files);
      if (isHeldHere) takeOver(under);
      else waitForPress(under);
    });
    for (NSString *word; (word = nextLine());) {
      if ([word isEqual:@"give up"]) under.isGivenUp = YES;
      else if ([word isEqual:@"back"]) under.isBack = YES;
      else if ([word isEqual:@"away"]) under.isBack = NO;
      else [under settle:[word isEqual:@"done"]];
    }
    /* What was said last still has to reach the app that waits for it. */
    after(1, ^{ exit(0); });
  });
  [app run];
  return 0;
}

int main(int count, const char **words) {
  @autoreleasepool {
    NSString *what = count > 1 ? @(words[1]) : @"";
    if ([what isEqual:@"held"]) return held();
    if ([what isEqual:@"give"]) return give(NO);
    if ([what isEqual:@"take"]) return give(YES);
    return 2;
  }
}
`;

export async function buildFileDrag(program: string, identity = "-"): Promise<void> {
  const source = `${program}.m`;
  mkdirSync(dirname(program), { recursive: true });
  writeFileSync(source, SOURCE);
  await Bun.$`xcrun clang -Os -Wall -Werror -fobjc-arc -arch arm64 -arch x86_64 -mmacosx-version-min=13.0 -framework AppKit -framework UniformTypeIdentifiers -framework QuickLookThumbnailing -o ${program} ${source}`;
  rmSync(source);
  const time = identity === "-" ? "--timestamp=none" : "--timestamp";
  await Bun.$`codesign --force --options runtime ${time} --sign ${identity} ${program}`.quiet();
}
