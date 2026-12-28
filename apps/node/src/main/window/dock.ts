import type { Notice, TaskbarChats } from "@veynode/protocol";
import { app, Menu } from "electron";

/** What the Dock of a Mac shows of the chats: how many wait for the person, and the last ones in the menu of the icon. */
let isWanted = false;
let chats: TaskbarChats = { waiting: 0, done: 0, recent: [] };
let onPressed: (notice: Notice) => void = () => {};

/** `pressed`: hears what was chosen in the menu. */
export function wantDock(wanted: boolean, pressed: (notice: Notice) => void): void {
  isWanted = wanted;
  onPressed = pressed;
  show();
}

export function setDock(now: TaskbarChats): void {
  // Once, and not until the person comes.
  if (isWanted && now.waiting > chats.waiting) app.dock?.bounce("informational");
  chats = now;
  show();
}

function show(): void {
  const { waiting, recent } = isWanted ? chats : { waiting: 0, recent: [] };
  app.dock?.setBadge(waiting > 0 ? String(waiting) : "");
  const none = { sessionId: "", title: "", body: "" };
  const last = recent.map(({ id, title }) => ({ label: title, click: () => onPressed({ ...none, sessionId: id }) }));
  const items = [
    ...(last.length > 0 ? [{ label: "Recent Chats", enabled: false }, ...last, { type: "separator" as const }] : []),
    { label: "New Chat", click: () => onPressed({ ...none, start: {} }) },
  ];
  app.dock?.setMenu(Menu.buildFromTemplate(isWanted ? items : []));
}
