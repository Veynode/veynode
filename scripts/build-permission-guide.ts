/**
 * Builds the small window that shows the person how to give a permission of macOS: it stands beside System Settings and
 * says one thing to do at a time. It sees from the windows of System Settings what was done, leads from one permission to
 * the next, and goes when all are given. `build-holder.ts` puts it beside that program. It holds no permission itself, so it
 * can change with every version.
 */
import { rmSync, writeFileSync } from "node:fs";

const SOURCE = String.raw`
/* permission-guide <the program in its app> (accessibility | screen_recording | full_disk)... */
#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>

/* GAP: where one chooses a file there, that goes out over System Settings by almost as much. */
static const CGFloat WIDTH = 240, GAP = 76, ICON = 80, NOTICE = 110;
static const NSTimeInterval LOOK = 0.25, LIFE = 600;

/* What is in front of the person there. */
typedef NS_ENUM(int, Place) {
  PlaceGone,
  /* The page with the list, and nothing over it. */
  PlacePage,
  /* The small window in which macOS asks first. */
  PlaceAsked,
  /* Since macOS 27: what the + opens, the question how much to give, what follows for all of it, and the chosen apps. */
  PlaceMenu,
  PlaceHowMuch,
  PlaceConfirm,
  PlaceChosen,
  /* Where one chooses a file, and for a list of chosen apps. */
  PlaceFile,
  PlaceFileForChosen,
  PlacePassword,
};

/* Only frames, owners and layers: macOS tells those of any window without a permission. In the coordinates of AppKit. */
static Place placeNow(NSRect *page, NSRect *file) {
  *page = *file = NSZeroRect;
  pid_t pid = [NSRunningApplication runningApplicationsWithBundleIdentifier:@"com.apple.systempreferences"]
                  .firstObject.processIdentifier;
  NSArray *windows = CFBridgingRelease(CGWindowListCopyWindowInfo(
      kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, kCGNullWindowID));
  CGFloat top = NSMaxY(NSScreen.screens.firstObject.frame);
  /* From front to back: the last one of System Settings is its page, those before are the dialogs on it. */
  NSMutableArray<NSValue *> *own = [NSMutableArray new], *menus = [NSMutableArray new];
  BOOL asked = NO, password = NO;
  for (NSDictionary *window in windows) {
    CGRect at;
    if (!CGRectMakeWithDictionaryRepresentation((CFDictionaryRef)window[(id)kCGWindowBounds], &at)) continue;
    NSRect frame = NSMakeRect(at.origin.x, top - CGRectGetMaxY(at), at.size.width, at.size.height);
    int layer = [window[(id)kCGWindowLayer] intValue];
    NSString *owner = window[(id)kCGWindowOwnerName];
    /* Often it is behind System Settings, where nobody sees it, and can be left there. */
    if ([owner isEqualToString:@"universalAccessAuthWarn"]) asked = asked || own.count == 0;
    else if ([owner isEqualToString:@"SecurityAgent"]) password = YES;
    else if (layer == NSPopUpMenuWindowLevel) [menus addObject:@(frame)];
    else if (pid && [window[(id)kCGWindowOwnerPID] intValue] == pid) {
      if (layer == NSModalPanelWindowLevel) *file = frame;
      else if (layer == 0) [own addObject:@(frame)];
    }
  }
  if (own.count) *page = own.lastObject.rectValue;
  if (password) return PlacePassword;
  if (asked) return PlaceAsked;
  if (!own.count) return PlaceGone;
  NSRect front = own.firstObject.rectValue;
  if (own.count > 1 && NSIsEmptyRect(*file) && front.size.width > 700) *file = front;
  if (!NSIsEmptyRect(*file)) {
    for (NSValue *one in own)
      if (one != own.lastObject && one.rectValue.size.width < 500) return PlaceFileForChosen;
    return PlaceFile;
  }
  if (own.count > 1)
    return front.size.width < 300 ? PlacePassword
           : front.size.width < 500 ? PlaceChosen : front.size.height > 450 ? PlaceConfirm : PlaceHowMuch;
  for (NSValue *menu in menus)
    if (NSIntersectsRect(menu.rectValue, *page)) return PlaceMenu;
  return PlacePage;
}

@interface Icon : NSImageView <NSDraggingSource>
@property(nonatomic, copy) NSString *path;
@property(nonatomic, copy) void (^onDrag)(void);
@property(nonatomic, copy) void (^onDrop)(void);
@property(nonatomic, strong) NSEvent *pressed;
@end

@implementation Icon
- (BOOL)mouseDownCanMoveWindow { return self.path == nil; }
- (BOOL)acceptsFirstMouse:(NSEvent *)event { return YES; }
- (void)resetCursorRects { if (self.path) [self addCursorRect:self.bounds cursor:NSCursor.openHandCursor]; }
- (void)mouseDown:(NSEvent *)event { self.pressed = event; }
- (void)mouseDragged:(NSEvent *)event {
  if (!self.pressed || !self.path) return;
  /* As Finder does it: with the older kinds too, which System Settings may read. */
  NSURL *file = [NSURL fileURLWithPath:self.path];
  NSDraggingItem *item = [[NSDraggingItem alloc] initWithPasteboardWriter:file];
  [item setDraggingFrame:self.bounds contents:self.image];
  [self beginDraggingSessionWithItems:@[ item ] event:self.pressed source:self];
  self.pressed = nil;
  self.onDrag();
}
- (NSDragOperation)draggingSession:(NSDraggingSession *)session
    sourceOperationMaskForDraggingContext:(NSDraggingContext)context {
  return NSDragOperationCopy | NSDragOperationLink | NSDragOperationGeneric;
}
- (BOOL)ignoreModifierKeysForDraggingSession:(NSDraggingSession *)session { return YES; }
- (void)draggingSession:(NSDraggingSession *)session endedAtPoint:(NSPoint)point operation:(NSDragOperation)operation {
  if (operation != NSDragOperationNone) self.onDrop();
}
@end

/* Never takes the keyboard: macOS asks for a password meanwhile, and what the person types belongs there. */
@interface Panel : NSPanel
@end

@implementation Panel
- (BOOL)canBecomeKeyWindow { return NO; }
@end

@interface Guide : NSObject <NSWindowDelegate>
@property(nonatomic, copy) NSString *program, *app, *name;
@property(nonatomic, copy) NSArray<NSString *> *permissions;
@property(nonatomic) NSUInteger step, dragged;
/* How far the person is, where there is more than one. */
@property(nonatomic, strong) NSStackView *dots;
@property(nonatomic, strong) NSPanel *panel;
@property(nonatomic, strong) NSStackView *stack;
@property(nonatomic, strong) Icon *icon;
@property(nonatomic, strong) NSTextField *title, *text;
@property(nonatomic, strong) NSButton *helpButton;
/* Shows the way the icon goes, over everything and out of the mouse's way. */
@property(nonatomic, strong) NSWindow *stage;
@property(nonatomic, strong) CALayer *ghost;
@property(nonatomic) NSRect page, file;
/* Where the person is, and for how many looks they have seemed to be back. */
@property(nonatomic) Place place;
@property(nonatomic) int back, gone, looks;
/* 'given': the permission of this step, though the person may still be choosing apps. 'moved': they put this window elsewhere. */
@property(nonatomic) BOOL looking, done, seen, given, moved;
/* What the person did that no window tells: opened the page of Full Disk Access, dropped the icon, asked for another way,
 * chose folders. */
@property(nonatomic) BOOL opened, dropped, helped, chose;
@property(nonatomic, strong) id clicks;
@end

@implementation Guide
- (NSTextField *)label:(NSFont *)font color:(NSColor *)color {
  NSTextField *label = [NSTextField wrappingLabelWithString:@""];
  label.font = font;
  label.textColor = color;
  label.alignment = NSTextAlignmentCenter;
  label.selectable = NO;
  label.preferredMaxLayoutWidth = WIDTH - 32;
  return label;
}

- (void)build {
  self.panel = [[Panel alloc] initWithContentRect:NSMakeRect(0, 0, WIDTH, 200)
                                          styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskClosable |
                                                    NSWindowStyleMaskFullSizeContentView |
                                                    NSWindowStyleMaskNonactivatingPanel
                                            backing:NSBackingStoreBuffered
                                              defer:NO];
  self.panel.title = @"Allow Veynode";
  self.panel.titleVisibility = NSWindowTitleHidden;
  self.panel.titlebarAppearsTransparent = YES;
  self.panel.movableByWindowBackground = YES;
  /* Over the window in which one chooses a file, too. */
  self.panel.level = NSModalPanelWindowLevel + 1;
  self.panel.hidesOnDeactivate = NO;
  self.panel.delegate = self;
  self.panel.collectionBehavior =
      NSWindowCollectionBehaviorCanJoinAllSpaces | NSWindowCollectionBehaviorFullScreenAuxiliary;

  self.icon = [Icon new];
  self.icon.image = [NSWorkspace.sharedWorkspace iconForFile:self.app];
  self.icon.image.size = NSMakeSize(ICON, ICON);
  self.icon.accessibilityLabel = self.name;
  [self.icon.widthAnchor constraintEqualToConstant:ICON].active = YES;
  [self.icon.heightAnchor constraintEqualToConstant:ICON].active = YES;
  __weak Guide *guide = self;
  self.icon.path = self.app;
  self.icon.onDrag = ^{
    guide.dragged = guide.step;
    [guide.stage orderOut:nil];
  };
  self.icon.onDrop = ^{
    /* It can be allowed before macOS says that the drag is over. */
    if (guide.done || guide.dragged != guide.step) return;
    guide.dropped = YES;
    [guide tell];
  };
  self.title = [self label:[NSFont systemFontOfSize:15 weight:NSFontWeightSemibold] color:NSColor.labelColor];
  self.text = [self label:[NSFont systemFontOfSize:12] color:NSColor.secondaryLabelColor];
  self.helpButton = [NSButton buttonWithTitle:@"" target:self action:@selector(help)];
  self.helpButton.bordered = NO;
  self.helpButton.font = [NSFont systemFontOfSize:12];
  self.helpButton.contentTintColor = NSColor.linkColor;
  self.dots = [NSStackView new];
  self.dots.spacing = 6;
  [self.dots setHuggingPriority:NSLayoutPriorityRequired forOrientation:NSLayoutConstraintOrientationHorizontal];
  self.dots.hidden = self.permissions.count < 2;

  self.stack = [NSStackView stackViewWithViews:@[ self.icon, self.dots, self.title, self.text, self.helpButton ]];
  self.stack.orientation = NSUserInterfaceLayoutOrientationVertical;
  self.stack.spacing = 8;
  [self.stack setCustomSpacing:4 afterView:self.title];
  self.stack.edgeInsets = NSEdgeInsetsMake(32, 16, 20, 16);
  self.stack.translatesAutoresizingMaskIntoConstraints = NO;
  NSView *content = self.panel.contentView;
  [content addSubview:self.stack];
  [NSLayoutConstraint activateConstraints:@[
    [self.stack.leadingAnchor constraintEqualToAnchor:content.leadingAnchor],
    [self.stack.trailingAnchor constraintEqualToAnchor:content.trailingAnchor],
    [self.stack.topAnchor constraintEqualToAnchor:content.topAnchor],
    [self.stack.widthAnchor constraintEqualToConstant:WIDTH],
  ]];

  self.stage = [[NSWindow alloc] initWithContentRect:NSZeroRect
                                           styleMask:NSWindowStyleMaskBorderless
                                             backing:NSBackingStoreBuffered
                                               defer:NO];
  self.stage.opaque = NO;
  self.stage.backgroundColor = NSColor.clearColor;
  self.stage.ignoresMouseEvents = YES;
  self.stage.level = NSStatusWindowLevel;
  self.stage.collectionBehavior = self.panel.collectionBehavior;
  self.stage.contentView.wantsLayer = YES;
  self.ghost = [CALayer layer];
  self.ghost.bounds = CGRectMake(0, 0, ICON * 0.7, ICON * 0.7);
  self.ghost.contents = self.icon.image;
  self.ghost.opacity = 0;
  [self.stage.contentView.layer addSublayer:self.ghost];
}

/* One thing to do, in a few words, and at most a line about it. */
- (void)say:(NSString *)title text:(NSString *)text help:(NSString *)help {
  if ([title isEqualToString:self.title.stringValue] && [text isEqualToString:self.text.stringValue] &&
      [help isEqualToString:self.helpButton.title])
    return;
  if (!NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion) {
    CATransition *fade = [CATransition animation];
    fade.duration = 0.2;
    self.stack.wantsLayer = YES;
    [self.stack.layer addAnimation:fade forKey:kCATransition];
  }
  self.title.stringValue = title;
  self.text.stringValue = text;
  self.text.hidden = text.length == 0;
  self.helpButton.title = help;
  self.helpButton.hidden = help.length == 0;
  NSRect frame = self.panel.frame;
  CGFloat height = self.stack.fittingSize.height;
  frame.origin.y += frame.size.height - height;
  frame.size = NSMakeSize(WIDTH, height);
  [self.panel setFrame:frame display:YES];
  NSAccessibilityPostNotificationWithUserInfo(NSApp, NSAccessibilityAnnouncementRequestedNotification,
                                              @{NSAccessibilityAnnouncementKey : title});
}

- (void)drawDots {
  for (NSView *old in self.dots.arrangedSubviews.copy) [old removeFromSuperview];
  for (NSUInteger i = 0; i < self.permissions.count; i++) {
    NSView *dot = [NSView new];
    dot.wantsLayer = YES;
    NSColor *color = i < self.step ? NSColor.systemGreenColor
                     : i == self.step ? NSColor.controlAccentColor : NSColor.tertiaryLabelColor;
    dot.layer.backgroundColor = color.CGColor;
    dot.layer.cornerRadius = 3;
    [dot.widthAnchor constraintEqualToConstant:i == self.step ? 20 : 6].active = YES;
    [dot.heightAnchor constraintEqualToConstant:6].active = YES;
    [self.dots addArrangedSubview:dot];
  }
}

- (NSString *)permission { return self.permissions[MIN(self.step, self.permissions.count - 1)]; }
- (BOOL)isDisk { return [self.permission isEqualToString:@"full_disk"]; }

/* Has macOS ask for this one, which puts it into the list there or offers it behind the +, and opens its page. */
- (void)ask {
  NSString *permission = self.permission;
  self.given = self.opened = self.dropped = self.helped = self.chose = NO;
  self.place = PlacePage;
  [self drawDots];
  [self tell];
  NSTask *ask = [NSTask new];
  ask.executableURL = [NSURL fileURLWithPath:self.program];
  ask.arguments = @[ @"--ask", permission ];
  [ask launchAndReturnError:nil];
  NSDictionary *pages = @{
    @"accessibility" : @"Privacy_Accessibility",
    @"screen_recording" : @"Privacy_ScreenCapture",
    @"full_disk" : @"Privacy_AllFiles",
  };
  NSString *page = [@"x-apple.systempreferences:com.apple.preference.security?" stringByAppendingString:pages[permission]];
  /* 'openURL:' alone waits until System Settings has started, which takes seconds. */
  [NSWorkspace.sharedWorkspace openURL:[NSURL URLWithString:page]
                         configuration:[NSWorkspaceOpenConfiguration configuration]
                     completionHandler:nil];
}

- (void)tell {
  BOOL disk = self.isDisk, needsDrag = NO;
  NSString *title = @"", *text = @"", *help = @"";
  /* macOS 27 has a + for those two, and what one gives with it can be less than all. No list there takes what is dragged
   * into it, as those before do, but the window in which one chooses a file does. */
  BOOL isNew = NO;
  if (@available(macOS 27.0, *)) isNew = YES;
  BOOL adds = isNew && (disk || [self.permission isEqualToString:@"accessibility"] || self.helped);
  switch (self.place) {
    case PlaceGone:
    case PlacePage:
      if (adds && disk && !self.opened) title = @"Open Full Disk Access";
      else if (adds) {
        title = @"Press +";
        text = @"under the list";
      } else if (!isNew && !self.dropped) {
        /* That turns it on there, whether it was in the list or not. */
        title = @"Drag me into the list";
        text = @"or turn me on, if I'm there";
        needsDrag = YES;
      } else {
        title = [NSString stringWithFormat:@"Turn on %@", self.name];
        if (isNew) help = @"Not in the list?";
      }
      break;
    case PlaceAsked:
      title = @"Press Open System Settings";
      break;
    case PlaceMenu:
      title = [NSString stringWithFormat:@"Choose %@", self.name];
      break;
    case PlaceHowMuch:
      title = disk ? @"Press Bypass" : @"Press Choose Apps";
      text = disk ? @"or Choose Folders, for only some" : @"or Override, for every app";
      break;
    case PlaceConfirm:
      title = @"Press each OK";
      text = @"then the button below";
      break;
    case PlaceChosen:
      if (self.given) {
        title = @"Add more, or press Done";
        text = @"Always: macOS stops asking each day.";
      } else {
        title = @"Press +";
        text = disk ? @"and pick a folder, or press Done" : @"and pick an app";
      }
      break;
    case PlaceFileForChosen:
      title = disk ? @"Pick a folder" : @"Pick an app";
      text = @"then press Add";
      break;
    case PlaceFile:
      if (self.dropped) title = @"Press Add";
      else if (self.helped) {
        title = @"Press ⌘⇧G, ⌘V, Return";
        text = @"then press Add";
      } else {
        title = @"Drag me into that window";
        help = @"Not working?";
        needsDrag = YES;
      }
      break;
    case PlacePassword:
      title = @"Enter your Mac password";
      break;
  }
  [self say:title text:text help:help];
  [self show:needsDrag];
}

/* Another way: to the list by hand, or to the file by its path. */
- (void)help {
  self.helped = YES;
  if (self.place == PlaceFile) {
    [NSPasteboard.generalPasteboard clearContents];
    [NSPasteboard.generalPasteboard setString:self.app forType:NSPasteboardTypeString];
  }
  [self tell];
}

- (void)start {
  [self build];
  [self ask];
  [self.panel center];
  /* It comes with System Settings, and by itself where that does not come. */
  [self.panel performSelector:@selector(orderFrontRegardless) withObject:nil afterDelay:4];
  /* macOS tells of clicks elsewhere without a permission, but not of keys. */
  self.clicks = [NSEvent addGlobalMonitorForEventsMatchingMask:NSEventMaskLeftMouseDown
                                                       handler:^(NSEvent *event) {
                                                         [self clicked];
                                                       }];
  [NSTimer scheduledTimerWithTimeInterval:LOOK repeats:YES block:^(NSTimer *timer) {
    [self follow];
    if (self.looks++ % 2 == 0) [self look];
  }];
  [self performSelector:@selector(finish) withObject:nil afterDelay:LIFE];
}

/* In the list of permissions, on the right of the sidebar. */
- (void)clicked {
  NSRect list = self.page;
  list.origin.x += 232;
  list.size.width -= 232;
  if (self.place != PlacePage || !NSPointInRect(NSEvent.mouseLocation, list)) return;
  self.opened = YES;
}

/* Stays beside System Settings, says what comes next there, and goes with it. */
- (void)follow {
  if (self.done) return;
  NSRect page, file;
  Place place = placeNow(&page, &file);
  if (place == PlaceGone) {
    self.gone++;
    [self.stage orderOut:nil];
    self.page = NSZeroRect;
    if (self.seen && self.gone * LOOK > 5) [self finish];
    return;
  }
  self.gone = 0;
  if (self.given && place == PlacePage) return [self next];
  /* A dialog that closes shows for a moment what is behind it, after a password for longer. */
  BOOL signedIn = self.place == PlacePassword && (place == PlacePage || place == PlaceConfirm);
  if (place != self.place && (signedIn || place == PlacePage)) {
    if (++self.back * LOOK < (signedIn ? 3 : 1)) return;
    if (self.isDisk && self.chose) return [self finish];
    self.dropped = NO;
  }
  self.back = 0;
  if (place == PlaceChosen) self.chose = YES;
  BOOL moved = !NSEqualRects(page, self.page) && !NSIsEmptyRect(page);
  if (moved) self.page = page;
  if (moved || !self.seen) [self stand];
  if (!NSEqualRects(file, self.file)) moved = YES;
  self.file = file;
  if (place != self.place || moved) [self.stage orderOut:nil];
  self.place = place;
  [self tell];
}

- (void)stand {
  if (NSIsEmptyRect(self.page)) return;
  NSScreen *screen = self.screen;
  NSRect area = screen.visibleFrame, frame = self.panel.frame;
  frame.origin.x = NSMaxX(self.page) + GAP;
  if (NSMaxX(frame) > NSMaxX(area)) {
    CGFloat left = NSMinX(self.page) - GAP - WIDTH;
    frame.origin.x = left >= NSMinX(area) ? left : NSMaxX(area) - WIDTH;
  }
  /* Notifications come into the corner at the top, and would lie over it. */
  CGFloat top = MIN(NSMaxY(self.page), NSMaxY(area) - NOTICE);
  frame.origin.y = MAX(NSMinY(area), top - frame.size.height);
  if (!self.moved) [self.panel setFrame:frame display:YES];
  self.seen = YES;
  [self.panel orderFrontRegardless];
}

- (NSScreen *)screen {
  for (NSScreen *one in NSScreen.screens)
    if (NSPointInRect(NSMakePoint(NSMidX(self.page), NSMidY(self.page)), one.frame)) return one;
  return NSScreen.mainScreen;
}

/* By the person: it stays where they put it. */
- (void)windowWillMove:(NSNotification *)note { self.moved = YES; }
- (void)windowDidMove:(NSNotification *)note { if (self.moved) [self.stage orderOut:nil]; }

- (void)show:(BOOL)isNeeded {
  if (!isNeeded || NSIsEmptyRect(self.page) || NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion)
    return [self.stage orderOut:nil];
  if (self.stage.visible || NSEvent.pressedMouseButtons) return;
  [self.ghost removeAllAnimations];
  NSRect screen = self.screen.frame, goal = NSIsEmptyRect(self.file) ? self.page : self.file;
  [self.panel layoutIfNeeded];
  [self.stage setFrame:screen display:NO];
  NSRect icon = [self.panel convertRectToScreen:[self.icon convertRect:self.icon.bounds toView:nil]];
  NSPoint from = NSMakePoint(NSMidX(icon) - screen.origin.x, NSMidY(icon) - screen.origin.y);
  NSPoint to = NSMakePoint(NSMinX(goal) + goal.size.width * 0.65 - screen.origin.x,
                           NSMinY(goal) + goal.size.height * 0.5 - screen.origin.y);
  CAKeyframeAnimation *move = [CAKeyframeAnimation animationWithKeyPath:@"position"];
  move.values = @[ @(from), @(from), @(to), @(to) ];
  move.keyTimes = @[ @0, @0.15, @0.6, @1 ];
  CAMediaTimingFunction *ease = [CAMediaTimingFunction functionWithName:kCAMediaTimingFunctionEaseInEaseOut];
  move.timingFunctions = @[ ease, ease, ease ];
  CAKeyframeAnimation *fade = [CAKeyframeAnimation animationWithKeyPath:@"opacity"];
  fade.values = @[ @0, @0.8, @0.8, @0, @0 ];
  fade.keyTimes = @[ @0, @0.1, @0.6, @0.75, @1 ];
  CAAnimationGroup *way = [CAAnimationGroup animation];
  way.animations = @[ move, fade ];
  way.duration = 3;
  way.repeatCount = HUGE_VALF;
  [self.ghost addAnimation:way forKey:nil];
  [self.stage orderFrontRegardless];
}

- (void)look {
  if (self.looking || self.done || self.given) return;
  self.looking = YES;
  NSTask *check = [NSTask new];
  check.executableURL = [NSURL fileURLWithPath:self.program];
  NSUInteger step = self.step;
  check.arguments = @[ @"--check", self.permission ];
  check.terminationHandler = ^(NSTask *ended) {
    BOOL allowed = ended.terminationReason == NSTaskTerminationReasonExit && ended.terminationStatus == 0;
    dispatch_async(dispatch_get_main_queue(), ^{
      self.looking = NO;
      if (!allowed || step != self.step) return;
      /* System Settings leaves no page with a dialog on it: 'follow' goes on once that is closed. */
      self.given = YES;
      NSRect page, file;
      Place place = placeNow(&page, &file);
      if (place == PlacePage || place == PlaceGone) [self next];
    });
  };
  if (![check launchAndReturnError:nil]) self.looking = NO;
}

- (void)next {
  self.step++;
  if (self.step < self.permissions.count) return [self ask];
  self.done = YES;
  self.icon.path = nil;
  [self.stage orderOut:nil];
  [self drawDots];
  self.icon.image = [[NSImage imageWithSystemSymbolName:@"checkmark.circle.fill" accessibilityDescription:@"Allowed"]
      imageWithSymbolConfiguration:[NSImageSymbolConfiguration configurationWithPointSize:52
                                                                                    weight:NSFontWeightRegular]];
  self.icon.contentTintColor = NSColor.systemGreenColor;
  [self say:@"All set" text:@"" help:@""];
  [self performSelector:@selector(finish) withObject:nil afterDelay:2.5];
}

- (void)finish { [NSApp terminate:nil]; }
- (void)windowWillClose:(NSNotification *)note { [self finish]; }
@end

int main(int argc, const char **argv) {
  if (argc < 3) return 2;
  @autoreleasepool {
    Guide *guide = [Guide new];
    guide.program = @(argv[1]);
    NSMutableArray *permissions = [NSMutableArray new];
    for (int i = 2; i < argc; i++) [permissions addObject:@(argv[i])];
    guide.permissions = permissions;
    /* Name.app/Contents/MacOS/Name */
    guide.app = guide.program.stringByDeletingLastPathComponent.stringByDeletingLastPathComponent
                    .stringByDeletingLastPathComponent;
    guide.name = guide.app.lastPathComponent.stringByDeletingPathExtension;
    [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyAccessory];
    [guide start];
    [NSApp run];
  }
  return 0;
}
`;

export async function buildPermissionGuide(program: string, identity: string): Promise<void> {
  const source = `${program}.m`;
  writeFileSync(source, SOURCE);
  await Bun.$`xcrun clang -Os -Wall -Werror -fobjc-arc -arch arm64 -arch x86_64 -mmacosx-version-min=13.0 -framework AppKit -framework QuartzCore -o ${program} ${source}`;
  rmSync(source);
  const time = identity === "-" ? "--timestamp=none" : "--timestamp";
  await Bun.$`codesign --force --options runtime ${time} --sign ${identity} ${program}`.quiet();
}
