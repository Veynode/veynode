import type { TaskbarChats } from "@veynode/protocol";
import { app, type BrowserWindow, type JumpListCategory, type JumpListItem, nativeImage, shell } from "electron";
import { existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import type { AroundWindows } from "../../bench/web/pages";
import { HERE } from "./browsing";

/**
 * What Windows shows of Veynode outside of its windows: a dot on its icon in the taskbar, and the menu of that. The menu
 * stays while nothing of Veynode runs, so what is pressed in it starts a command (`vn show`).
 */
let outside: (AroundWindows & { taskbar: boolean }) | undefined;
let chats: TaskbarChats = { waiting: 0, done: 0, recent: [] };
let marked: BrowserWindow[] = [];

/** By the id Windows knows all of this for one app: its windows, its entry in the Start menu, its notifications. */
export function identify(its: AroundWindows & { taskbar: boolean }): void {
  outside = its;
  const { own } = its;
  if (own) {
    app.setAppUserModelId(own.id);
    app.setToastActivatorCLSID(own.activator);
    takeStray();
    // Without it a second icon would be there beside the one that the person has pinned from the Start menu.
    if (existsSync(own.entry)) {
      const entry = shell.readShortcutLink(own.entry);
      if (entry.appUserModelId !== own.id)
        shell.writeShortcutLink(own.entry, "update", { ...entry, appUserModelId: own.id });
    }
  }
  markAll();
  setMenuOfIcon();
}

/** From the first notification on until it is there. */
const STRAY_MS = 10_000;
const LOOK_MS = 200;

/**
 * With the first notification of each run Electron puts itself into the Start menu, by its own name and with our id: the
 * taskbar then calls Veynode's window that too. What Windows needs for a notification it has from the registry
 * (`nameApp`). True: it was there, and is gone.
 */
function takeStray(): boolean {
  if (!outside?.own) return false;
  const at = join(dirname(outside.own.entry), "Electron.lnk");
  // Of another version of it too. One that somebody made for a program of theirs stays.
  const ours = dirname(dirname(process.execPath)).toLowerCase();
  if (!existsSync(at) || !shell.readShortcutLink(at).target.toLowerCase().startsWith(ours)) return false;
  rmSync(at);
  return true;
}

let isStrayGone = false;
/** After a notification was shown. Electron writes it at some moment of its own. */
export async function awaitStray(): Promise<void> {
  if (isStrayGone || !outside?.own) return;
  isStrayGone = true;
  for (let waited = 0; waited < STRAY_MS && !takeStray(); waited += LOOK_MS) await sleep(LOOK_MS);
}

/** What the taskbar runs once the person has pinned this window: else that is Electron, in a folder of one version. */
export function giveDetails(window: BrowserWindow): void {
  if (!outside?.own) return;
  const { program, words, own } = outside;
  window.setAppDetails({
    ...{ appId: own.id, appIconPath: own.icon, appIconIndex: 0 },
    ...{ relaunchCommand: `"${program}" ${words} desktop`, relaunchDisplayName: "Veynode" },
  });
}

/** `windows`: the one that was used last first. */
export function setChats(windows: BrowserWindow[], now: TaskbarChats): void {
  marked = windows;
  if (outside?.taskbar && now.waiting > chats.waiting && !windows.some((one) => one.isFocused()))
    windows[0]?.flashFrame(true);
  const isSame = JSON.stringify(now.recent) === JSON.stringify(chats.recent);
  chats = now;
  markAll();
  if (!isSame) setMenuOfIcon();
}

const markAll = () => marked.forEach(mark);

/** Each window has a mark of its own, though Windows shows one icon for all. */
export function mark(window: BrowserWindow): void {
  if (window.isDestroyed()) return;
  const { waiting, done } = chats;
  const waits = `${waiting} ${waiting === 1 ? "chat waits" : "chats wait"} for you`;
  if (!outside?.taskbar) window.setOverlayIcon(null, "");
  else if (waiting > 0) window.setOverlayIcon(dot(WAITING), waits);
  else if (done > 0) window.setOverlayIcon(dot(DONE), `${done} done`);
  else window.setOverlayIcon(null, "");
}

function setMenuOfIcon(): void {
  if (!outside) return;
  // Windows then has only its own.
  if (!outside.taskbar) return void app.setJumpList(null);
  const { program, words, own } = outside;
  const item = (title: string, what: string): JumpListItem => ({
    ...{ type: "task", title, program, args: `${words} show ${what}`, description: title },
    ...{ iconPath: own?.icon ?? join(HERE, "icon.ico"), iconIndex: 0 },
  });
  const tasks: JumpListCategory = { type: "tasks", items: [item("New chat", "new")] };
  const recent = chats.recent.map(({ id, title }) => item(title, `chat ${id}`));
  const all: JumpListCategory[] = recent.length > 0 ? [{ type: "custom", name: "Recent chats", items: recent }] : [];
  // The person may have told Windows to show nothing recent. It then takes none of the list.
  if (app.setJumpList([...all, tasks]) !== "ok") app.setJumpList([tasks]);
}

/** As the dots in the list of the chats: `data-state-dot` of packages/ui. */
const WAITING = [0xff, 0x9f, 0x1a] as const;
const DONE = [0x10, 0x73, 0xe4] as const;
/** Windows draws it in 16 points, and in more pixels on a sharper screen. */
const SIZE = 32;
const RADIUS = 13;

function dot([red, green, blue]: readonly [number, number, number]) {
  const pixels = Buffer.alloc(SIZE * SIZE * 4);
  for (let at = 0; at < SIZE * SIZE; at++) {
    const far = Math.hypot((at % SIZE) + 0.5 - SIZE / 2, Math.floor(at / SIZE) + 0.5 - SIZE / 2);
    const cover = Math.min(1, Math.max(0, RADIUS + 0.5 - far));
    pixels.set(
      [blue, green, red, 255].map((part) => Math.round(part * cover)),
      at * 4,
    );
  }
  return nativeImage.createFromBitmap(pixels, { width: SIZE, height: SIZE, scaleFactor: 2 });
}
