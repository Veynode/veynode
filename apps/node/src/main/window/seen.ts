import type { Notice, ScreenBox, TaskbarChats, WebAllow, WebLoginAnswer, WindowSaid } from "@veynode/protocol";
import {
  app,
  BrowserWindow,
  type BrowserWindowConstructorOptions,
  dialog,
  type HandlerDetails,
  ipcMain,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type MediaAccessPermissionRequest,
  Menu,
  type MenuItemConstructorOptions,
  nativeTheme,
  type Rectangle,
  screen,
  shell,
  type WebContents,
  webContents,
  type WindowOpenHandlerResponse,
} from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { askInApp, browsing, HERE, PARTITION } from "./browsing";
import { ask } from "./ask";
import { answerWants, showsWants, systemLets } from "./devices";
import { setDock } from "./dock";
import { Flight } from "./flight";
import { isActedOn, letGo, wrote } from "./hand";
import { answerLogin, showsLogins } from "./logins";
import { openContextMenu } from "./menus";
import { giveDetails, setChats } from "./taskbar";

const IS_MAC = process.platform === "darwin";
/** Windows 11 22H2, the first that draws glass behind a window by itself. preload.ts asks the same. */
const IS_WINDOWS_GLASS = process.platform === "win32" && Number(process.getSystemVersion().split(".")[2] ?? 0) >= 22621;
/** The bar with the buttons of Windows. The page shows through it, and they stand out from that. */
const windowsBar = () => ({
  height: 36,
  color: "#00000000",
  symbolColor: nativeTheme.shouldUseDarkColors ? "#ffffff" : "#1b1b1f",
});
const USUAL = { width: 1280, height: 860 };
/** The colours of the app's paper, until it is drawn (`theme.css` of packages/ui). */
const PAPER = { light: "#f2f2f3", dark: "#0c0c0e" };

let window: BrowserWindow | undefined;
/** The app that is in it: anything else opens in the person's browser. */
let origin = "";
/** What the node is to hear. */
let tell: Tell = () => {};
type Tell = (method: string, params: object) => void;

/** What the person chose in the menu goes to the app too. */
const say = (said: WindowSaid) => window?.webContents.send("said", said);
export const isOpen = () => window !== undefined;
export const closeWindow = () => window?.close();
/** For the next time, when all ends and the window is not closed first. */
export const keepPlace = () => window && writePlace(window);

function showWindow(opened: BrowserWindow): void {
  if (opened.isMinimized()) opened.restore();
  opened.show();
  app.focus({ steal: true });
}

/** After a shot the person is in another app, and Windows would only let it blink below: `window-keys` does it there. */
function showAfterShot(opened: BrowserWindow): void {
  if (process.platform !== "win32") return showWindow(opened);
  if (!opened.isVisible()) opened.showInactive();
}

/** What was pressed outside of the window, and the app has not opened yet. */
let pressed: Notice | undefined;

/** Has the app open what was pressed, such as the chat of a notification, now or once there is a window. */
export function openNotice(notice: Notice): void {
  pressed = notice;
  window?.webContents.send("notice");
}

/** The picture that is on its way into the window. */
let flight: Flight | undefined;

/** The node has something for the web app. With `front` the person is to see it at once. */
export async function sayInWindow({ said, front }: { said: WindowSaid; front: boolean }): Promise<void> {
  if ("command" in said && said.command === "shot-pressed") return Flight.prepare();
  if ("command" in said && said.command === "shot-begins") {
    flight?.end();
    flight = window && Flight.begin(said.shot, said.at);
    return;
  }
  const isShot = "command" in said && said.command === "shot";
  if (isShot) {
    const { picture } = said;
    if (picture) await flight?.show(`data:${picture.mimeType};base64,${picture.data}`);
    else flight?.end();
    Flight.forget();
  }
  if (front && window) (isShot ? showAfterShot : showWindow)(window);
  say(said);
}

/** So long the window goes on after an agent has done something in it: what it did there may still move. */
const REST_MS = 5000;
let acting = 0;
/** When an agent last did something in a page. */
const actedOn = new WeakMap<WebContents, number>();
/** Those in which the person has done something themselves. */
const used = new WeakSet<WebContents>();
let resting: NodeJS.Timeout | undefined;

/**
 * Has the window go on while this is done, and for a moment after. One that is covered or minimised draws nothing and
 * hardly runs, as in any browser. An agent uses the pages in it all the same, and what it presses gets to a page only by
 * way of the app around it.
 */
export async function goOnFor<T>(does: () => Promise<T>, page?: WebContents): Promise<T> {
  acting++;
  if (page) actedOn.set(page, Date.now());
  clearTimeout(resting);
  window?.webContents.setBackgroundThrottling(false);
  try {
    return await does();
  } finally {
    if (--acting === 0) resting = setTimeout(() => window?.webContents.setBackgroundThrottling(true), REST_MS);
  }
}

/** Opens the window with the web app, or brings it to the front. */
export async function openWindow(url: string, onTell: Tell): Promise<void> {
  if (window) return showWindow(window);
  browsing();
  tell = onTell;
  origin = new URL(url).origin;
  if (IS_MAC) app.setActivationPolicy("regular");
  const { isMaximized, ...place } = lastPlace();
  const opened = new BrowserWindow({
    ...place,
    ...{ minWidth: 380, minHeight: 480, title: "Veynode", show: false },
    autoHideMenuBar: true,
    // The page goes up to the edge there, and leaves room for the buttons. Their line is in app.css of the web app too.
    ...(IS_MAC && {
      ...{ titleBarStyle: "hiddenInset", trafficLightPosition: { x: 18, y: 14 } },
      // Tells the page how high that is: `titlebar-area-height`.
      titleBarOverlay: { height: 36 },
      // The app has its paper clear in it (`data-glass`), and its sheet opaque.
      ...{ vibrancy: "hud", visualEffectState: "active", backgroundColor: "#00000000" },
    }),
    ...(!IS_MAC && { icon: join(HERE, "icon.png") }),
    ...(IS_WINDOWS_GLASS
      ? {
          titleBarStyle: "hidden" as const,
          titleBarOverlay: windowsBar(),
          // Not Mica, which only has the colour of the wallpaper: through this one the windows behind are seen.
          backgroundMaterial: "acrylic" as const,
          backgroundColor: "#00000000",
        }
      : !IS_MAC && { backgroundColor: nativeTheme.shouldUseDarkColors ? PAPER.dark : PAPER.light }),
    webPreferences: { preload: join(HERE, "preload.js"), webviewTag: true },
  });
  window = opened;
  const { webContents: page } = opened;
  page.session.setPermissionRequestHandler((asking, permission, answer, about) => {
    const isApp = asking === page && new URL(page.getURL()).origin === origin;
    // For the desktop or a page of another computer it hears the person too.
    const kinds = isApp && permission === "media" ? ((about as MediaAccessPermissionRequest).mediaTypes ?? []) : [];
    void Promise.all(kinds.map(systemLets)).then((lets) => answer(isApp && lets.every(Boolean)));
  });
  page.on("will-navigate", (event) => {
    if (new URL(event.url).origin === origin) return;
    event.preventDefault();
    openElsewhere(event.url);
  });
  page.setWindowOpenHandler(({ url: wanted }) => {
    openElsewhere(wanted);
    return { action: "deny" };
  });
  page.on("will-attach-webview", (event, preferences, { partition, src }) => {
    if (partition !== PARTITION || src !== "about:blank") return event.preventDefault();
    delete preferences.preload;
    Object.assign(preferences, { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true });
    // A page without a colour of its own is white, as in any browser, and not what is behind it here.
    Object.assign(preferences, { transparent: false });
    // As in any other browser: with a sound only once the person has pressed something in it.
    preferences.autoplayPolicy = "document-user-activation-required";
  });
  page.on("did-attach-webview", (_event, guest) => keepTab(guest));
  page.on("render-process-gone", () => setTimeout(() => window === opened && page.reload(), 1000));
  page.on("context-menu", (_event, about) => openContextMenu(opened, page, about));
  page.on("input-event", (_event, { type }) => {
    if (type === "rawKeyDown") wrote();
  });
  if (IS_WINDOWS_GLASS) {
    // Windows draws a flat grey instead behind a window that is not in front, and wherever no graphics card draws.
    const tellGlass = () => {
      const isDrawn = app.getGPUFeatureStatus().gpu_compositing.startsWith("enabled");
      if (!opened.isDestroyed()) page.send("glass", isDrawn && opened.isFocused());
    };
    page.on("dom-ready", tellGlass);
    opened.on("focus", tellGlass);
    opened.on("blur", tellGlass);
  }
  opened.once("ready-to-show", () => (isMaximized ? opened.maximize() : opened.show()));
  if (process.platform === "win32") {
    giveDetails(opened);
    opened.on("focus", () => opened.flashFrame(false));
  }
  // Also when nothing covers it any more.
  opened.on("show", () => void goOnFor(async () => {}));
  opened.on("close", () => writePlace(opened));
  opened.on("closed", () => {
    window = undefined;
    if (IS_MAC) app.setActivationPolicy("accessory");
    tell("Veynode.windowClosed", {});
  });
  if (IS_MAC) await app.dock?.show();
  await page.loadURL(url).catch(({ code }: { code?: string }) => {
    // What Electron says has the whole address, with the key in it, and this may end up in the log.
    throw new Error(`The page of the window did not load (${code})`);
  });
}

/** More than a mouse that moves over it. */
const USES = /^(mouseDown|mouseUp|mouseWheel|rawKeyDown|char|touchStart|gestureScrollBegin|gestureTap)$/;

/** A page of a tab, in the app's own window. */
function keepTab(guest: WebContents): void {
  keep(guest, () => window);
  askInApp(guest);
  guest.debugger.on("message", (_event, method, params: object, sessionId) => {
    // Of an agent that looks at it: see sessions.ts.
    if (sessionId) return;
    say({ page: guest.id, method, params });
    // So that an agent hears why the page does not answer it.
    if (method.startsWith("Page.javascriptDialog")) tell(method, { ...params, targetId: String(guest.id) });
  });
  guest.on("audio-state-changed", ({ audible }) =>
    say({ page: guest.id, method: "Veynode.audible", params: { audible } }),
  );
  guest.on("input-event", (_event, { type }) => {
    if (isActedOn(guest)) return;
    // An agent lets the person go first.
    if (USES.test(type)) {
      used.add(guest);
      tell("Veynode.used", { targetId: String(guest.id) });
      letGo(guest);
    }
    if (type === "mouseUp" || type === "rawKeyDown") say({ page: guest.id, method: "Veynode.pressed", params: {} });
  });
}

/** `over`: the window it is in. */
function keep(page: WebContents, over: () => BrowserWindow | undefined): void {
  page.setWindowOpenHandler((wanted) => popup(page, wanted));
  page.on("will-prevent-unload", (event) => {
    // What an agent alone has written there is nobody's to lose, and the person may not even see this page.
    if (actedOn.has(page) && !used.has(page)) return event.preventDefault();
    const message = "Leave this page? What you changed on it may be lost.";
    const asks = { message, buttons: ["Leave", "Stay"], defaultId: 0, cancelId: 1 };
    const at = over();
    if (at && dialog.showMessageBoxSync(at, asks) === 0) event.preventDefault();
  });
  page.on("context-menu", (_event, about) => {
    const at = over();
    if (at && !isActedOn(page)) openContextMenu(at, page, about);
  });
}

/** The small windows of all pages, with what has opened them. More than a few at once is no sign-in. */
const popups = new Map<BrowserWindow, WebContents>();
export const MOST_POPUPS = 4;

/** A small window of a page's own, as for a sign-in, says something back to it. Any other gets a tab from the app. */
function popup(opener: WebContents, { disposition }: HandlerDetails): WindowOpenHandlerResponse {
  if (disposition !== "new-window" || popups.size >= MOST_POPUPS) return { action: "deny" };
  return { action: "allow", createWindow: (wanted) => createWindow(opener, wanted) };
}

/**
 * A page writes what it wants of its window, and Electron would do all of it: one that hides, or that nobody can close.
 * It has a say in the size and the place, and in nothing else.
 */
function createWindow(opener: WebContents, wanted: BrowserWindowConstructorOptions): WebContents {
  const { width, height, x, y, webPreferences } = wanted;
  // The page that Electron has made for it, which its types leave out.
  const { webContents: made } = wanted as { webContents?: WebContents };
  const child = new BrowserWindow({
    ...{ width: width ?? 520, height: height ?? 640, autoHideMenuBar: true },
    ...(!IS_MAC && { icon: join(HERE, "icon.png") }),
    ...(x !== undefined && y !== undefined && { x, y }),
    ...(webPreferences && { webPreferences }),
    ...(made && { webContents: made }),
  });
  popups.set(child, opener);
  child.on("closed", () => popups.delete(child));
  keep(child.webContents, () => child);
  return child.webContents;
}

const isInTab = (page: WebContents) => window !== undefined && page.hostWebContents === window.webContents;
showsLogins((page, login) => {
  if (!isInTab(page)) return false;
  say({ page: page.id, method: "Veynode.login", params: login });
  return true;
});

showsWants((page, wants) => {
  if (!isInTab(page)) return false;
  say({ page: page.id, method: "Veynode.wants", params: wants });
  return true;
});

/** The page of a tab in the window. */
export function guestWith(id: number): WebContents {
  const guest = webContents.fromId(id);
  if (!guest || !window || guest.hostWebContents !== window.webContents) throw new Error("There is no such page");
  return guest;
}

/** The page of a tab that the app asks about, if it is the app that asks. */
function guestOf({ senderFrame }: IpcMainEvent | IpcMainInvokeEvent, id: number): WebContents {
  if (senderFrame !== window?.webContents.mainFrame) throw new Error("There is no such page");
  return guestWith(id);
}

/** Whether something goes on in the page of a tab that the app does not see. `ms`: an agent did something in it since. */
const isInUse = (guest: WebContents, ms: number): boolean =>
  guest.isDevToolsOpened() ||
  Date.now() - (actedOn.get(guest) ?? -Infinity) < ms ||
  [...popups.values()].includes(guest);

ipcMain.handle("send", async (event, id: number, method: string, params: object) => {
  const guest = guestOf(event, id);
  if (method === "Veynode.login") return void answerLogin(params as WebLoginAnswer);
  if (method === "Veynode.allow") return await answerWants(params as WebAllow);
  if (method === "Veynode.mute") return guest.setAudioMuted((params as { muted: boolean }).muted);
  if (method === "Veynode.inUse") return { is: isInUse(guest, (params as { ms: number }).ms) };
  if (!guest.debugger.isAttached()) guest.debugger.attach("1.3");
  return await ask(guest, method, params);
});
ipcMain.handle("land", async ({ senderFrame }, shot: string, to: ScreenBox | undefined) => {
  if (!window || senderFrame !== window.webContents.mainFrame || flight?.shot !== shot) return;
  const landing = flight;
  flight = undefined;
  if (!to) return landing.end();
  const { x, y, width, height } = to;
  const at = window.getContentBounds();
  const zoom = window.webContents.getZoomFactor();
  await landing.land({ x: at.x + x * zoom, y: at.y + y * zoom, width: width * zoom, height: height * zoom });
});
ipcMain.handle("notice-pressed", ({ senderFrame }) => {
  if (!window || senderFrame !== window.webContents.mainFrame) return undefined;
  const notice = pressed;
  pressed = undefined;
  return notice;
});
ipcMain.on("chats", ({ senderFrame }, chats: TaskbarChats) => {
  if (window === undefined || senderFrame !== window.webContents.mainFrame) return;
  if (IS_MAC) setDock(chats);
  else setChats(window, chats);
});
ipcMain.on("theme", ({ senderFrame }, theme: "system" | "light" | "dark") => {
  if (window !== undefined && senderFrame === window.webContents.mainFrame) nativeTheme.themeSource = theme;
});
// Also when the system changes.
if (IS_WINDOWS_GLASS) nativeTheme.on("updated", () => window?.setTitleBarOverlay(windowsBar()));
ipcMain.on("devtools", (event, id: number) => {
  const guest = guestOf(event, id);
  if (guest.isDevToolsOpened()) guest.devToolsWebContents?.focus();
  else guest.openDevTools({ mode: "detach" });
});

function openElsewhere(url: string): void {
  if (/^(https?|mailto):/.test(url)) void shell.openExternal(url);
}

const placeFile = () => join(app.getPath("userData"), "window.json");

/** A Mac has no such state: there it is only as large. */
type WindowPlace = Rectangle & { isMaximized?: boolean };

function writePlace(opened: BrowserWindow): void {
  if (opened.isFullScreen()) return;
  const place: WindowPlace = { ...opened.getNormalBounds(), isMaximized: !IS_MAC && opened.isMaximized() };
  writeFileSync(placeFile(), JSON.stringify(place));
}

/** Where the window was, if that is still on a display. */
function lastPlace(): Partial<WindowPlace> {
  try {
    if (!existsSync(placeFile())) return USUAL;
    const place = JSON.parse(readFileSync(placeFile(), "utf8")) as WindowPlace;
    const { workArea } = screen.getDisplayMatching(place);
    const isThere = place.x < workArea.x + workArea.width && place.x + place.width > workArea.x;
    return isThere && place.y >= workArea.y && place.y < workArea.y + workArea.height ? place : USUAL;
  } catch {
    return USUAL;
  }
}

/** The keys of what is everywhere in the app are also in its list: apps/web/src/shell/shortcuts.ts. */
export function setMenu(): void {
  const settings: MenuItemConstructorOptions = {
    label: "Settings…",
    accelerator: "CmdOrCtrl+,",
    click: () => say({ command: "settings" }),
  };
  const line = { type: "separator" } as const;
  const ofApp: MenuItemConstructorOptions[] = [
    ...[{ role: "about" as const }, line, settings, line, { role: "services" as const }, line],
    ...[{ role: "hide" as const }, { role: "hideOthers" as const }, { role: "unhide" as const }, line],
    { role: "quit" },
  ];
  const menu = Menu.buildFromTemplate([
    ...(IS_MAC ? [{ label: app.name, submenu: ofApp }] : []),
    {
      label: "File",
      submenu: [
        { label: "New Chat", accelerator: "CmdOrCtrl+N", click: () => say({ command: "new-chat" }) },
        line,
        ...(IS_MAC ? [] : [settings, line]),
        { role: IS_MAC ? "close" : "quit" },
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { label: "Reload Page", accelerator: "CmdOrCtrl+R", click: () => say({ command: "reload" }) },
        { label: "Open Address…", accelerator: "CmdOrCtrl+L", click: () => say({ command: "address" }) },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Go",
      submenu: [
        {
          label: "Next Chat That Waits",
          accelerator: "Shift+CmdOrCtrl+K",
          click: () => say({ command: "next-waiting" }),
        },
        { type: "separator" },
        { label: "Next Tab", accelerator: "Ctrl+Tab", click: () => say({ command: "next-tab" }) },
        { label: "Previous Tab", accelerator: "Ctrl+Shift+Tab", click: () => say({ command: "previous-tab" }) },
      ],
    },
    { role: "windowMenu" },
    {
      role: "help",
      submenu: [
        { label: "Keyboard Shortcuts", accelerator: "CmdOrCtrl+/", click: () => say({ command: "shortcuts" }) },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);
}
