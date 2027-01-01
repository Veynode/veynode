import type { DesktopPicture } from "./messages";
import type { Notice } from "./notices";
import type { BenchTab } from "./session";

/**
 * What a window of `vn desktop` gives the web app in it, as `window.veynode`. The app shows web pages in it itself, in
 * `<webview>`s; to all else in a window it is in a browser like any other. `page`: the id such a webview has.
 */
export type WindowBridge = {
  /** Another window was open when this one was made: it comes without the logo that the app starts with. */
  isAnother: boolean;
  /** What is behind the window shows through it, blurred, wherever the page has no ground of its own. */
  isGlass: boolean;
  /** Pressed on both sides of the keyboard it sends the window of any app to a chat. Undefined: no key does here. */
  shotKeys: "⌘" | "Ctrl" | undefined;
  /** The glass and the pages in it are to be light or dark as the app is. */
  setTheme: (theme: "system" | "light" | "dark") => void;
  /** Where the webviews keep what they have: each has to name it. */
  partition: string;
  /**
   * Asks this of a page, in the Chrome DevTools Protocol. The first one makes its events come. The window has
   * `Veynode.mute` (`{ muted }`) and `Veynode.allow` (`WebAllow`) besides, whose answer names the device that the system
   * itself refuses (`{ refused }`), and `Veynode.inUse` (`{ ms }`), which says whether an agent has done something in the
   * page in that time, or whether something else goes on in it that the app does not see (`{ is }`). It tells with `Veynode.audible` (`{ audible }`) whether the page plays something.
   */
  send: (page: number, method: string, params: object) => Promise<object>;
  openDevTools: (page: number) => void;
  /** Hears the events of all pages, and what the person chose in the menu. Returns what ends that. */
  listen: (hear: (said: WindowSaid) => void) => () => void;
  /** Hears what was pressed outside of the window, also what has opened it. Returns what ends that. */
  onNoticePressed: (open: (notice: Notice) => void) => () => void;
  /** Shows a chat in a window of its own: in one that has it already, or in a new one at this address of the app. */
  openWindow: (path: string, sessionId: string, atPointer?: boolean) => void;
  /**
   * Where in the page the picture of a `shot` belongs: it flies there. Done when it is there, or if nothing
   * flies. Undefined: it has no place, and fades.
   */
  land: (shot: string, to: ScreenBox | undefined) => Promise<void>;
  /** What the taskbar, or the Dock of a Mac, shows of the chats. Undefined: there is none that would. */
  setChats: ((chats: TaskbarChats) => void) | undefined;
  /**
   * A tab is held, perhaps over another window, which then hears of it. Undefined: it is held no more. These three are
   * missing in a window of an older program.
   */
  carryTab?: (held: CarriedTab | undefined) => void;
  /** It is let go. What the window under the pointer made of it, or that there is none there. */
  dropTab?: (held: CarriedTab) => Promise<TabTaken>;
  /**
   * Hears of a tab that another window holds over this one, at this point of the page: undefined once it has gone.
   * What it answers counts when `isDropped`. Returns what ends that.
   */
  onTab?: (
    hear: (held: CarriedTab | undefined, at: { x: number; y: number }, isDropped: boolean) => TabTaken,
  ) => () => void;
};

/** A tab that is dragged, and the session it is of. */
export type CarriedTab = { sessionId: string; tab: BenchTab; page?: number | undefined };
/** `leaves`: its own session goes on without it. `isOut`: it was let go beside all windows. */
export type TabTaken = { leaves: boolean; isOut?: boolean };

/** `waiting` and `done`: how many wait for the person, or were done unseen. `recent`: the menu of the icon has them. */
export type TaskbarChats = { waiting: number; done: number; recent: { id: string; title: string }[] };

/** A place on the screen, or in the page of the window. */
export type ScreenBox = { x: number; y: number; width: number; height: number };

/** Both Command or Ctrl keys were pressed over the window of an app: its picture, or why there is none. */
export type WindowShot = { shot: string; app: string } & (
  | { picture: DesktopPicture; problem?: undefined }
  | { picture?: undefined; problem: string }
);

export type WindowSaid =
  | { page: number; method: string; params: object }
  /** `address`: they want to write one. */
  | { command: "reload" | "address" | "find" }
  /** Both keys were pressed, and it is not known yet which window that is. Only the window hears it, and not the page. */
  | { command: "shot-pressed"; shot: string }
  /** A picture is being taken of the window there. It flashes: the page has nothing to do yet. */
  | { command: "shot-begins"; shot: string; at: ScreenBox }
  | ({ command: "shot" } & WindowShot)
  /** What is written in that window, which takes longer. Undefined: it could not be read. */
  | { command: "shot-text"; shot: string; text: string | undefined }
  /** A shortcut that works everywhere. */
  | {
      command:
        | "new-chat"
        | "next-waiting"
        | "next-tab"
        | "previous-tab"
        | "new-tab"
        | "close-tab"
        | "shortcuts"
        | "settings";
    };
