import { startCopying } from "./copy";
import { touch } from "./dom";
import { dress, lives, startFrames, want } from "./frames";
import { startTheme } from "./theme";

/* The page about files: two computers beside each other, whose files can be dragged. */
startFrames();
startTheme(dress);
startCopying();
if (!touch && lives.files) want(lives.files);
// A file that is dropped beside the app would be opened in place of the page.
for (const type of ["dragover", "drop"] as const)
  addEventListener(type, (event: DragEvent) => {
    if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
  });
