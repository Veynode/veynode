import type { CarriedTab, Notice, WindowBridge, WindowSaid } from "@veynode/protocol";
import { contextBridge, ipcRenderer } from "electron";

const isWindowsGlass = process.platform === "win32" && Number(process.getSystemVersion().split(".")[2] ?? 0) >= 22621;

// Whether there is glass right now: without it the page has a ground of its own (app.css of the web app).
ipcRenderer.on("glass", (_event, isThere: boolean) =>
  document.documentElement.toggleAttribute("data-glass-rests", !isThere),
);

const bridge: WindowBridge = {
  // `addWindow` of seen.ts.
  isAnother: process.argv.includes("--another"),
  isGlass: process.platform === "darwin" || isWindowsGlass,
  // Under Wayland nobody hears them, nor gets a picture of a single window.
  shotKeys: process.platform === "darwin" ? "⌘" : process.env.WAYLAND_DISPLAY ? undefined : "Ctrl",
  setTheme: (theme) => ipcRenderer.send("theme", theme),
  // `PARTITION` of browsing.ts, which only the program itself can load.
  partition: "persist:browser",
  send: (page, method, params) => ipcRenderer.invoke("send", page, method, params),
  openDevTools: (page) => ipcRenderer.send("devtools", page),
  onNoticePressed: (open) => {
    const take = () =>
      void ipcRenderer.invoke("notice-pressed").then((notice: Notice | undefined) => notice && open(notice));
    ipcRenderer.on("notice", take);
    // One that has opened this window.
    take();
    return () => void ipcRenderer.off("notice", take);
  },
  openWindow: (path, sessionId, atPointer) => ipcRenderer.send("open-window", path, sessionId, atPointer),
  land: (shot, to) => ipcRenderer.invoke("land", shot, to),
  carryTab: (held) => ipcRenderer.send("carry-tab", held),
  dropTab: (held) => ipcRenderer.invoke("drop-tab", held),
  onTab: (hear) => {
    const listener = (
      _event: unknown,
      { held, at, ask }: { held?: CarriedTab; at: { x: number; y: number }; ask?: number },
    ) => {
      const taken = hear(held, at, ask !== undefined);
      if (ask !== undefined) ipcRenderer.send("tab-taken", ask, taken);
    };
    ipcRenderer.on("tab", listener);
    return () => void ipcRenderer.off("tab", listener);
  },
  setChats:
    process.platform === "win32" || process.platform === "darwin"
      ? (chats) => ipcRenderer.send("chats", chats)
      : undefined,
  listen: (hear) => {
    const listener = (_event: unknown, said: WindowSaid) => hear(said);
    ipcRenderer.on("said", listener);
    return () => void ipcRenderer.off("said", listener);
  },
};
contextBridge.exposeInMainWorld("veynode", bridge);
