import { demo } from "../node/node";
import { startCopying } from "./copy";
import { $, $$, touch } from "./dom";
import { clearField, dress, lives, startFrames, want } from "./frames";
import { startTheme } from "./theme";

/* The page about coding agents and remote desktop / cross-computer app control. */
startFrames();
startTheme(dress);
startCopying();
// Where it is further down it starts under the mouse, as on the home page.
if (!touch && lives.across && $("#across.solo")) want(lives.across);
for (const button of $$("[data-across]"))
  button.addEventListener("click", () => {
    want(lives.across!);
    clearField(lives.across!);
    demo.askAcross(button.dataset.across!);
  });
