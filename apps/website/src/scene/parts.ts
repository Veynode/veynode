import { demo } from "../node/node";
import { startCopying } from "./copy";
import { $, $$, moves, small } from "./dom";
import { startShow } from "./files-show";
import { dress, lives, turn, want } from "./frames";
import { startTheme } from "./theme";

/** Without movement a press does what the scroll does otherwise. */
function startStill() {
  const steps = $$(".steps li");
  steps.forEach((step, n) =>
    $("button", step).addEventListener("click", () => {
      steps.forEach((one, i) => one.classList.toggle("on", i === n));
      turn(lives.hand!, HAND[n]!);
    }),
  );
}
/** What the phone in the hand shows, step by step. */
export const HAND = ["web", "ios", "grid"];

/** The page itself, with the scroll or without. `ask`: brings the tab of the web page, where a change is seen. */
export function startParts(ask: () => void) {
  startTheme(dress);
  startCopying();
  startShow($(".around"), lives.files!);
  if (!moves) startStill();
  for (const button of $$("[data-ask]"))
    button.addEventListener("click", () => {
      ask();
      want(small ? lives["bench-phone"]! : lives.bench!);
      demo.ask(button.dataset.ask!);
    });
  if (small) {
    const says = $(".try span");
    says.textContent = says.dataset.small!;
  }
}
