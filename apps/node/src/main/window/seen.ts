import type {
  CarriedTab,
  Notice,
  ScreenBox,
  TabTaken,
  TaskbarChats,
  WebAllow,
  WebLoginAnswer,
  WindowSaid,
} from "@veynode/protocol";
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
import { seenAt, stacking, type Stacked } from "./stacking";
import { giveDetails, mark, setChats } from "./taskbar";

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

/** The windows with the app, the one that was used last first: what is not for a certain one goes to that. */
let windows: BrowserWindow[] = [];
/** The address of the app in them, with the key in it. */
let start = "";
/** The app that is in them: anything else opens in the person's browser. */
let origin = "";
/** What the node is to hear. */
let tell: Tell = () => {};
type Tell = (method: string, params: object) => void;

/** What the person chose in the menu goes to the app too. */
const say = (said: WindowSaid, to = windows[0]) => to?.webContents.send("said", said);
export const isOpen = () => windows.length > 0;
export const closeWindows = () => windows.forEach((one) => one.close());
/** For the next time, when all ends and no window is closed first. */
export const keepPlace = () => windows[0] && writePlace(windows[0]);

/** The one with this page of a tab in it. */
const windowOf = (guest: WebContents) => windows.find(({ webContents }) => webContents === guest.hostWebContents);
/** The one whose app asks for something, if it is one: a frame in it has nothing to ask for. */
const windowAsking = ({ senderFrame }: IpcMainEvent | IpcMainInvokeEvent) =>
  windows.find(({ webContents }) => webContents.mainFrame === senderFrame);
/** The one that shows this chat: `sessionPages` of the web app has it in the address. */
const windowWith = (sessionId: string) =>
  windows.find(({ webContents }) => {
    const [, kind, id] = new URL(webContents.getURL() || start).pathname.split("/");
    return kind === "s" && id !== undefined && decodeURIComponent(id) === sessionId;
  });

function putFirst(used: BrowserWindow): void {
  windows = [used, ...windows.filter((one) => one !== used)];
}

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

/** What was pressed outside of the windows, and the app has not opened yet. */
let pressed: Notice | undefined;

/**
 * Has the app open what was pressed, such as the chat of a notification, now or once there is a window. One that shows
 * the chat already comes to the front for it.
 */
export function openNotice(notice: Notice): void {
  pressed = notice;
  const there = notice.sessionId === "" ? undefined : windowWith(notice.sessionId);
  if (there) putFirst(there);
  windows[0]?.webContents.send("notice");
}

/** The picture that is on its way into a window. */
let flight: Flight | undefined;
/** That window: the words of the picture come later, and the person may have gone to another one meanwhile. */
let shotIn: BrowserWindow | undefined;

/** The node has something for the web app. With `front` the person is to see it at once. */
export async function sayInWindow({ said, front }: { said: WindowSaid; front: boolean }): Promise<void> {
  if ("command" in said && said.command === "shot-pressed") return Flight.prepare();
  if ("command" in said && said.command === "shot-begins") {
    flight?.end();
    flight = isOpen() ? Flight.begin(said.shot, said.at) : undefined;
    return;
  }
  const isShot = "command" in said && said.command === "shot";
  if (isShot) {
    const { picture } = said;
    if (picture) await flight?.show(`data:${picture.mimeType};base64,${picture.data}`);
    else flight?.end();
    Flight.forget();
    [shotIn] = windows;
  }
  const isText = "command" in said && said.command === "shot-text";
  const to = isText && shotIn && windows.includes(shotIn) ? shotIn : windows[0];
  if (front && to) (isShot ? showAfterShot : showWindow)(to);
  say(said, to);
}

/** So long a window goes on after an agent has done something in it: what it did there may still move. */
const REST_MS = 5000;
/** How much is being done in each, and when it rests again. */
const acting = new WeakMap<BrowserWindow, { count: number; resting?: NodeJS.Timeout }>();
/** When an agent last did something in a page. */
const actedOn = new WeakMap<WebContents, number>();
/** Those in which the person has done something themselves. */
const used = new WeakSet<WebContents>();

/**
 * Has the window of a page go on while this is done, and for a moment after. One that is covered or minimised draws nothing and
 * hardly runs, as in any browser. An agent uses the pages in it all the same, and what it presses gets to a page only by
 * way of the app around it.
 */
export async function goOnFor<T>(does: () => Promise<T>, page: WebContents): Promise<T> {
  actedOn.set(page, Date.now());
  const window = windowOf(page);
  return window ? await goOnIn(window, does) : await does();
}

async function goOnIn<T>(window: BrowserWindow, does: () => Promise<T>): Promise<T> {
  const now = acting.get(window) ?? { count: 0 };
  acting.set(window, now);
  now.count++;
  clearTimeout(now.resting);
  const throttle = (isOn: boolean) => window.isDestroyed() || window.webContents.setBackgroundThrottling(isOn);
  throttle(false);
  try {
    return await does();
  } finally {
    if (--now.count === 0) now.resting = setTimeout(throttle, REST_MS, true);
  }
}

/** Opens a window with the web app, or brings the one that was used last to the front. */
export async function openWindow(url: string, onTell: Tell): Promise<void> {
  if (windows[0]) return showWindow(windows[0]);
  browsing();
  tell = onTell;
  start = url;
  origin = new URL(url).origin;
  if (IS_MAC) app.setActivationPolicy("regular");
  await addWindow(url, lastPlace());
}

/** Opens one more, at this address of the app. */
function openAnother(path = "/", place?: Partial<WindowPlace>): void {
  const url = new URL(path, start);
  if (!isOpen() || url.origin !== origin) return;
  url.hash = new URL(start).hash;
  addWindow(url.href, place ?? placeBeside(windows[0]!)).catch(console.error);
}

async function addWindow(url: string, { isMaximized, ...place }: Partial<WindowPlace>): Promise<void> {
  const opened = new BrowserWindow({
    ...place,
    ...{ minWidth: 380, minHeight: 480, title: "Veynode", show: false },
    autoHideMenuBar: true,
    // The page goes up to the edge there, and leaves room for the buttons. Their line is in app.css of the web app too.
    // From the left, the middle of the first is over the middle of the icons of the list (34px), and it is 14px wide.
    ...(IS_MAC && {
      ...{ titleBarStyle: "hiddenInset", trafficLightPosition: { x: 27, y: 14 } },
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
    webPreferences: {
      ...{ preload: join(HERE, "preload.js"), webviewTag: true },
      // For preload.ts.
      additionalArguments: isOpen() ? ["--another"] : [],
    },
  });
  putFirst(opened);
  opened.on("focus", () => putFirst(opened));
  const { webContents: page } = opened;
  // All windows have the same session.
  page.session.setPermissionRequestHandler((asking, permission, answer, about) => {
    const isApp =
      windows.some(({ webContents }) => webContents === asking) && new URL(asking.getURL()).origin === origin;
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
  // Of the webview that is being attached: the next event is that it is there.
  let restores: Electron.RestoreOptions | undefined;
  page.on("will-attach-webview", (event, preferences, params) => {
    if (params.partition !== PARTITION || params.src !== "about:blank") return event.preventDefault();
    restores = takePage(params.httpreferrer);
    delete params.httpreferrer;
    // A history can only be put into a page that has loaded nothing, not even the empty one.
    if (restores) params.src = "";
    delete preferences.preload;
    Object.assign(preferences, { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true });
    // A page without a colour of its own is white, as in any browser, and not what is behind it here.
    Object.assign(preferences, { transparent: false });
    // As in any other browser: with a sound only once the person has pressed something in it.
    preferences.autoplayPolicy = "document-user-activation-required";
  });
  page.on("did-attach-webview", (_event, guest) => {
    keepTab(guest);
    if (restores) guest.navigationHistory.restore(restores).catch(console.error);
    restores = undefined;
  });
  page.on("render-process-gone", () => setTimeout(() => opened.isDestroyed() || page.reload(), 1000));
  page.on("did-navigate", () => leaveFor(undefined));
  page.on("context-menu", (_event, about) => openContextMenu(opened, page, about));
  page.on("input-event", (_event, { type }) => {
    if (type === "rawKeyDown") wrote();
  });
  if (IS_MAC) {
    // In full screen there is nothing but the wallpaper behind, and Electron holds a picture as large as the display
    // for as long as there is glass: 225 MB on a 5K one (electron/electron#56491).
    const setGlass = (isThere: boolean) => {
      opened.setVibrancy(isThere ? "hud" : null);
      const solid = nativeTheme.shouldUseDarkColors ? PAPER.dark : PAPER.light;
      opened.setBackgroundColor(isThere ? "#00000000" : solid);
      page.send("glass", isThere);
    };
    const rest = () => void (opened.isFullScreen() && setGlass(false));
    opened.on("enter-full-screen", rest);
    opened.on("leave-full-screen", () => setGlass(true));
    // A page that is loaded anew knows nothing of it.
    page.on("dom-ready", rest);
    nativeTheme.on("updated", rest);
    opened.on("closed", () => nativeTheme.off("updated", rest));
  }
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
    mark(opened);
    opened.on("focus", () => opened.flashFrame(false));
  }
  // Also when nothing covers it any more.
  opened.on("show", () => void goOnIn(opened, async () => {}));
  opened.on("close", () => writePlace(opened));
  opened.on("closed", () => {
    windows = windows.filter((one) => one !== opened);
    chatsOf.delete(opened);
    // It may have been dragging a tab over another one.
    leaveFor(undefined);
    forgetLie();
    if (isOpen()) return showChats();
    if (IS_MAC) app.setActivationPolicy("accessory");
    tell("Veynode.windowClosed", {});
  });
  if (IS_MAC) await app.dock?.show();
  await page.loadURL(url).catch(({ code }: { code?: string }) => {
    // Without its page it is an empty window, which whoever asks for one next would be brought to: that one is made anew.
    // Another page that was asked for meanwhile ends a load too.
    if (code !== "ERR_ABORTED" && !opened.isDestroyed()) opened.destroy();
    // What Electron says has the whole address, with the key in it, and this may end up in the log.
    throw new Error(`The page of the window did not load (${code})`);
  });
}

/** More than a mouse that moves over it. */
const USES = /^(mouseDown|mouseUp|mouseWheel|rawKeyDown|char|touchStart|gestureScrollBegin|gestureTap)$/;

/** A page of a tab, in a window of the app's own. */
function keepTab(guest: WebContents): void {
  const over = () => windowOf(guest);
  const say = (said: WindowSaid) => over()?.webContents.send("said", said);
  keep(guest, over);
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

showsLogins((page, login) => {
  const over = windowOf(page);
  if (over) say({ page: page.id, method: "Veynode.login", params: login }, over);
  return over !== undefined;
});

showsWants((page, wants) => {
  const over = windowOf(page);
  if (over) say({ page: page.id, method: "Veynode.wants", params: wants }, over);
  return over !== undefined;
});

/** The page of a tab in a window. */
export function guestWith(id: number): WebContents {
  const guest = webContents.fromId(id);
  if (!guest || !windowOf(guest)) throw new Error("There is no such page");
  return guest;
}

/** The page of a tab that the app asks about, if it is the app that asks, and in its own window. */
function guestOf(event: IpcMainEvent | IpcMainInvokeEvent, id: number): WebContents {
  const guest = guestWith(id);
  if (windowOf(guest) !== windowAsking(event)) throw new Error("There is no such page");
  return guest;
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
ipcMain.handle("land", async (event, shot: string, to: ScreenBox | undefined) => {
  const window = windowAsking(event);
  if (!window || flight?.shot !== shot) return;
  const landing = flight;
  flight = undefined;
  if (!to) return landing.end();
  const { x, y, width, height } = to;
  const at = window.getContentBounds();
  const zoom = window.webContents.getZoomFactor();
  await landing.land({ x: at.x + x * zoom, y: at.y + y * zoom, width: width * zoom, height: height * zoom });
});
ipcMain.handle("notice-pressed", (event) => {
  const asking = windowAsking(event);
  if (!asking || asking !== windows[0]) return undefined;
  const notice = pressed;
  pressed = undefined;
  return notice;
});
/** What each window says of the chats. */
const chatsOf = new Map<BrowserWindow, TaskbarChats>();
/** A chat that is open in one of them is seen, though the others do not know that. */
function showChats(): void {
  const all = [...chatsOf.values()];
  const last = all.at(-1);
  if (!last) return;
  const least = (of: "waiting" | "done") => Math.min(...all.map((one) => one[of]));
  const chats = { ...last, waiting: least("waiting"), done: least("done") };
  if (IS_MAC) setDock(chats);
  else setChats(windows, chats);
}
ipcMain.on("chats", (event, chats: TaskbarChats) => {
  const window = windowAsking(event);
  if (!window) return;
  chatsOf.delete(window);
  chatsOf.set(window, chats);
  showChats();
});
ipcMain.on("theme", (event, theme: "system" | "light" | "dark") => {
  if (windowAsking(event)) nativeTheme.themeSource = theme;
});
ipcMain.on("open-window", (event, path: string, sessionId: string, atPointer?: boolean) => {
  const asking = windowAsking(event);
  if (!asking) return;
  const there = windowWith(sessionId);
  if (there && there !== asking) showWindow(there);
  else openAnother(path, atPointer ? placeAtPointer(asking) : undefined);
});
/** The window that a tab of another one is held over. */
let tabOver: BrowserWindow | undefined;
/** Who waits to hear what a window made of a tab. */
const takes = new Map<number, { from: BrowserWindow; answer: (taken: TabTaken) => void }>();
let lastTake = 0;

/** Where the pointer was when a window let a tab go beside all of them. */
const letGoAt = new WeakMap<BrowserWindow, { x: number; y: number }>();
/** So long a window has to say what it made of a tab. */
const TAKE_MS = 2000;

type Point = { x: number; y: number };
/** Whether the point is on this window. */
function isOn(window: BrowserWindow, { x, y }: Point): boolean {
  const box = window.getBounds();
  return x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;
}
const isSeen = (window: BrowserWindow) => window.isVisible() && !window.isMinimized();

/** So far into a new window the pointer is, where a tab was let go: on its strip of tabs, roughly. */
const HELD_AT = { x: 320, y: 20 };

/** A window as large as this one, where the pointer is, and all of it on that display. */
function placeAtPointer(like: BrowserWindow): Partial<WindowPlace> {
  const cursor = letGoAt.get(like) ?? screen.getCursorScreenPoint();
  letGoAt.delete(like);
  const { workArea } = screen.getDisplayNearestPoint(cursor);
  const size = like.getNormalBounds();
  const width = Math.min(size.width, workArea.width);
  const height = Math.min(size.height, workArea.height);
  const within = (at: number, from: number, room: number) => Math.min(Math.max(at, from), from + room);
  return {
    x: within(cursor.x - HELD_AT.x, workArea.x, workArea.width - width),
    y: within(cursor.y - HELD_AT.y, workArea.y, workArea.height - height),
    width,
    height,
  };
}

/** How the windows of all apps lie, asked once for a drag. */
let lie: Promise<Stacked[] | undefined> | undefined;
let lying: Stacked[] | undefined;
function askLie(): Promise<Stacked[] | undefined> {
  // With one window there is no other that a tab could go to.
  if (windows.length < 2) return Promise.resolve(undefined);
  if (lie) return lie;
  const asked = (lie = stacking());
  // One that answers after its drag has ended says nothing of how they lie in the next.
  void asked.then((list) => {
    if (lie === asked) lying = list;
  });
  return asked;
}
function forgetLie(): void {
  lie = lying = undefined;
}
const numberOf = (window: BrowserWindow) => Number(window.getMediaSourceId().split(":")[1]);

/** The window of the app that is seen at this point, the one that drags among them. */
function windowAt(at: Point, asking: BrowserWindow, list: Stacked[] | undefined): BrowserWindow | undefined {
  if (list) {
    const top = seenAt(list, at, process.pid, windows.map(numberOf));
    return windows.find((one) => numberOf(one) === top);
  }
  // Without that: the one that drags has the focus and so lies over the others, which are in the order of their use.
  return isOn(asking, at) ? asking : windows.find((one) => isSeen(one) && isOn(one, at));
}

/** A window, and the point of its page that is at this point of the screen. */
function pageAt(window: BrowserWindow, { x, y }: Point): { window: BrowserWindow; at: Point } {
  const page = window.getContentBounds();
  const zoom = window.webContents.getZoomFactor();
  return { window, at: { x: (x - page.x) / zoom, y: (y - page.y) / zoom } };
}

/** Tells the window a tab was over that it has gone, unless it is over that one still. */
function leaveFor(window: BrowserWindow | undefined): void {
  if (tabOver && tabOver !== window && !tabOver.isDestroyed()) tabOver.webContents.send("tab", { at: { x: 0, y: 0 } });
  tabOver = window;
}

/** The history of the page of a tab that was let go, with what was written in it, for the webview that gets it. */
const carriedPages = new Map<string, Electron.RestoreOptions>();
/** So long another window has to make one. */
const CARRIED_MS = 30_000;

function keepPage(asking: BrowserWindow, { tab, page }: CarriedTab): void {
  const guest = page === undefined ? undefined : webContents.fromId(page);
  if (!guest || windowOf(guest) !== asking) return;
  const history = guest.navigationHistory;
  const kept = { entries: history.getAllEntries(), index: history.getActiveIndex() };
  carriedPages.set(tab.id, kept);
  setTimeout(() => carriedPages.get(tab.id) === kept && carriedPages.delete(tab.id), CARRIED_MS);
}

/** What a webview that is about to be attached has had in another window: see WebViews.tsx of the web app. */
function takePage(referrer = ""): Electron.RestoreOptions | undefined {
  const tabId = referrer.split("https://tab.invalid/")[1];
  const kept = tabId === undefined ? undefined : carriedPages.get(tabId);
  if (kept) carriedPages.delete(tabId!);
  return kept;
}

ipcMain.on("carry-tab", (event, held: CarriedTab | undefined) => {
  const asking = windowAsking(event);
  if (!asking) return;
  if (held) void askLie();
  else forgetLie();
  const point = screen.getCursorScreenPoint();
  const window = held && windowAt(point, asking, lying);
  const under = window && window !== asking ? pageAt(window, point) : undefined;
  leaveFor(under?.window);
  under?.window.webContents.send("tab", { held, at: under.at });
});
ipcMain.handle("drop-tab", async (event, held: CarriedTab): Promise<TabTaken> => {
  const asking = windowAsking(event);
  if (!asking) return { leaves: false };
  // Now, not after the wait: the pointer goes on, and the window that drags says that it holds nothing any more.
  const point = screen.getCursorScreenPoint();
  keepPage(asking, held);
  const window = windowAt(point, asking, await askLie());
  forgetLie();
  const under = window && window !== asking ? pageAt(window, point) : undefined;
  leaveFor(under?.window);
  tabOver = undefined;
  if (!under) {
    if (window === asking) return { leaves: false };
    letGoAt.set(asking, point);
    return { leaves: false, isOut: true };
  }
  const ask = ++lastTake;
  const taken = new Promise<TabTaken>((answer) => {
    takes.set(ask, { from: under.window, answer });
    setTimeout(answer, TAKE_MS, { leaves: false });
  });
  under.window.webContents.send("tab", { held, at: under.at, ask });
  // The person goes on there.
  showWindow(under.window);
  try {
    return await taken;
  } finally {
    takes.delete(ask);
  }
});
ipcMain.on("tab-taken", (event, ask: number, taken: TabTaken) => {
  const take = takes.get(ask);
  if (take && take.from === windowAsking(event)) take.answer(taken);
});
// Also when the system changes.
if (IS_WINDOWS_GLASS) nativeTheme.on("updated", () => windows.forEach((one) => one.setTitleBarOverlay(windowsBar())));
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

/** So far to the right and down of the last one, as on a Mac. */
const STEP = 28;
/**
 * Where one more window goes: beside the corner of this one, and as large, but for what would be off the display. Where
 * too little is left, the next ones begin again at the corner of the display.
 */
function placeBeside(last: BrowserWindow): Partial<WindowPlace> {
  const { width, height, ...at } = last.getNormalBounds();
  const { workArea } = screen.getDisplayMatching(last.getBounds());
  const [right, bottom] = [workArea.x + workArea.width, workArea.y + workArea.height];
  const isRoom = right - at.x - STEP >= LEAST.width && bottom - at.y - STEP >= LEAST.height;
  const { x, y } = isRoom ? { x: at.x + STEP, y: at.y + STEP } : workArea;
  const most = isRoom ? { width, height } : USUAL;
  return { x, y, width: Math.min(most.width, right - x), height: Math.min(most.height, bottom - y) };
}
/** In less than that a chat has no room for anything beside it. */
const LEAST = { width: 800, height: 560 };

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
        // The app has the keys first: in a tab with files they make a folder.
        { label: "New Window", accelerator: "Shift+CmdOrCtrl+N", click: () => openAnother() },
        { label: "New Tab", accelerator: "CmdOrCtrl+T", click: () => say({ command: "new-tab" }) },
        line,
        {
          label: "Close Tab",
          accelerator: "CmdOrCtrl+W",
          // The page closes the window where no tab is open. A small one of a web page has none.
          click: (_item, used) => {
            if (used && !windows.some((one) => one === used)) used.close();
            else say({ command: "close-tab" });
          },
        },
        { role: "close", label: "Close Window", accelerator: "Shift+CmdOrCtrl+W" },
        ...(IS_MAC ? [] : [line, settings, line, { role: "quit" as const }]),
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { label: "Reload Page", accelerator: "CmdOrCtrl+R", click: () => say({ command: "reload" }) },
        { label: "Open Address…", accelerator: "CmdOrCtrl+L", click: () => say({ command: "address" }) },
        // The app and the page have the keys first: this is for a page that leaves them.
        { label: "Find in Page…", accelerator: "CmdOrCtrl+F", click: () => say({ command: "find" }) },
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
    // The usual one closes the window with Ctrl+W elsewhere.
    IS_MAC ? { role: "windowMenu" } : { label: "Window", submenu: [{ role: "minimize" }, { role: "zoom" }] },
    {
      role: "help",
      submenu: [
        { label: "Keyboard Shortcuts", accelerator: "CmdOrCtrl+/", click: () => say({ command: "shortcuts" }) },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);
}
