/** Demo: a chat with nothing but this package, and with `?without` the same page without it. */
import { installKeyboard } from "../src/index";

const isWithout = new URLSearchParams(location.search).has("without");
if (!isWithout) installKeyboard();
document.querySelectorAll("header a")[isWithout ? 1 : 0]?.setAttribute("aria-current", "page");

const list = document.querySelector("ol") as HTMLElement;
const form = document.querySelector("form") as HTMLFormElement;
const field = document.querySelector("input") as HTMLInputElement;

const say = (text: string, isMine: boolean): void => {
  const row = document.createElement("li");
  row.textContent = text;
  row.classList.toggle("mine", isMine);
  list.append(row);
  list.scrollTop = list.scrollHeight;
};
for (let i = 1; i <= 30; i++) say(`Message ${i}`, i % 3 === 0);

// Safari may lay a page out as high as the screen first, and only then for its bars: the list is not at its end then.
const toEnd = (): void => void (list.scrollTop = list.scrollHeight);
addEventListener("resize", toEnd);
addEventListener("pointerdown", () => removeEventListener("resize", toEnd), { once: true });

// Else iOS takes the focus from the field, and the keyboard goes.
document.querySelector("button")?.addEventListener("mousedown", (event) => event.preventDefault());
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (field.value.trim()) say(field.value, true);
  field.value = "";
});
