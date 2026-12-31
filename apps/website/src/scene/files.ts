import { startCopying } from "./copy";
import { $, touch } from "./dom";
import { startShow } from "./files-show";
import { dress, lives, startFrames, want } from "./frames";
import { startTheme } from "./theme";

/* The page about files: a desktop with the app on it, which has two more computers. Files are dragged between all three. */
startFrames();
startTheme(dress);
startCopying();
if (lives.files) {
  startShow($(".around"), lives.files);
  if (!touch) want(lives.files);
}
