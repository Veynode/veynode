import { NPM_LINE, POWERSHELL_LINE, SHELL_LINE } from "../parts/Command";
import { $$, isChinese, root } from "./dom";

const NAMES: Record<string, string> = { [NPM_LINE]: "npm", [SHELL_LINE]: "shell", [POWERSHELL_LINE]: "powershell" };
const counted = new Set<string>();
const SAYS = isChinese
  ? { copy: "复制", copied: "已复制", press: "请按" }
  : { copy: "Copy", copied: "Copied", press: "Press" };

/** That it was copied, once for each time the page is open, and from which post the visitor came. Totals only: see Privacy.tsx. */
function count(line: string) {
  const command = NAMES[line];
  if (!command || counted.has(command)) return;
  counted.add(command);
  const from = new URLSearchParams(location.search).get("utm_source") ?? "";
  navigator.sendBeacon(`/count?${new URLSearchParams({ command, page: location.pathname, from }).toString()}`);
}

/** The buttons beside commands. */
export function startCopying() {
  for (const button of $$("[data-copy]"))
    button.addEventListener("click", async () => {
      count(button.dataset.copy!);
      try {
        await navigator.clipboard.writeText(button.dataset.copy!);
        button.textContent = SAYS.copied;
      } catch {
        button.textContent = root.dataset.os === "mac" ? `${SAYS.press} ⌘C` : `${SAYS.press} Ctrl+C`;
        getSelection()?.selectAllChildren(button.previousElementSibling!);
      }
      setTimeout(() => (button.textContent = SAYS.copy), 1600);
    });
}
