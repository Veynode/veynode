/**
 * Builds the program that says which displays a Mac has. `bring-for-mac.ts` puts it beside the node, whose
 * `src/bench/displays.ts` starts it. It needs no permission of macOS.
 */
import { compileForMac } from "./compile";

const SOURCE = String.raw`
/* displays: prints those there are as JSON, the main one first. */
#import <AppKit/AppKit.h>

int main(void) {
  @autoreleasepool {
    NSMutableArray *all = [NSMutableArray array];
    for (NSScreen *screen in NSScreen.screens)
      [all addObject:@{@"id" : [screen.deviceDescription[@"NSScreenNumber"] stringValue], @"name" : screen.localizedName}];
    NSData *line = [NSJSONSerialization dataWithJSONObject:all options:0 error:nil];
    fwrite(line.bytes, 1, line.length, stdout);
    fputc('\n', stdout);
  }
  return 0;
}
`;

export async function buildDisplays(program: string, identity = "-"): Promise<void> {
  await compileForMac(program, SOURCE, { frameworks: ["AppKit"], identity });
}
