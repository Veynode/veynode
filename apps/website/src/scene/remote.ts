import { startCopying } from "./copy";
import { startDesktop } from "./desktop";
import { moves, touch } from "./dom";
import { startFinger } from "./finger";
import { dress, lives, startFrames, want } from "./frames";
import { startTheme } from "./theme";

/* The page about remote desktop: live phone trackpad and synced computer monitor, plus the guide under it. */
startFrames();
startTheme(dress);
startCopying();
startDesktop();
if (!touch && lives.desk) want(lives.desk);
if (moves) void startFinger();
