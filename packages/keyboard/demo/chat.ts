/** Demo: a chat with nothing but this package. */
import { installKeyboard } from "../src/index";

installKeyboard();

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

// Else iOS takes the focus from the field, and the keyboard goes.
document.querySelector("button")?.addEventListener("mousedown", (event) => event.preventDefault());
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (field.value.trim()) say(field.value, true);
  field.value = "";
});
