import { afterAll, afterEach, beforeAll, beforeEach, expect, jest, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

let watchStatusBar: typeof import("./status-bar").watchStatusBar;
let setRoomAbove: typeof import("@veynode/keyboard/window").setRoomAbove;
let y = 0;
let ups = 0;
let area: HTMLElement;
let stop: () => void;

beforeAll(async () => {
  GlobalRegistrator.register({ settings: { enableIframePageLoading: true } });
  ({ watchStatusBar } = await import("./status-bar"));
  ({ setRoomAbove } = await import("@veynode/keyboard/window"));
});
afterAll(async () => void (await GlobalRegistrator.unregister()));

/** iOS moves the window. */
const moved = (to: number): void => {
  y = to;
  window.dispatchEvent(new Event("scroll"));
};
const ended = (): void => void document.dispatchEvent(new Event("scrollend"));
const finger = (type: string, count: number): void =>
  void document.dispatchEvent(Object.assign(new Event(type), { touches: Array.from({ length: count }) }));

beforeEach(() => {
  jest.useFakeTimers();
  ups = 0;
  Object.defineProperty(window, "scrollY", { get: () => y, configurable: true });
  window.scrollTo = ((_x: number, to: number) => void (y = to)) as typeof window.scrollTo;
  document.body.innerHTML = `<div style="overflow-y: auto"><p>row</p></div>`;
  area = document.body.firstElementChild as HTMLElement;
  Object.defineProperty(area, "scrollHeight", { value: 5000 });
  Object.defineProperty(area, "clientHeight", { value: 700 });
  area.scrollTop = 900;
  area.scrollTo = () => void ups++;
  document.elementFromPoint = () => area.firstElementChild;
  stop = watchStatusBar();
  setRoomAbove(72);
  jest.advanceTimersByTime(2000); // the window was not made just now
});
afterEach(() => {
  stop();
  setRoomAbove(0);
  jest.useRealTimers();
});

test("a tap brings the page to its top once, and the window goes back when iOS is done with it", () => {
  for (const to of [62, 30, 0]) moved(to);
  expect([ups, y]).toEqual([1, 0]);
  ended();
  expect(y).toBe(72);

  moved(0); // iOS was not done after all
  ended();
  expect([ups, y]).toEqual([1, 72]);

  jest.advanceTimersByTime(1100);
  moved(0);
  jest.advanceTimersByTime(2000); // and never says that it is
  expect([ups, y]).toEqual([2, 72]);
});

test("a window that iOS moves as an iPad's gets another width is put back, and nothing goes up", () => {
  const root = document.documentElement;
  Object.defineProperty(root, "clientWidth", { value: 618, configurable: true });
  window.dispatchEvent(new Event("resize"));
  jest.advanceTimersByTime(900);
  moved(18);
  expect([ups, y]).toEqual([0, 72]);
  jest.advanceTimersByTime(1000);
  window.dispatchEvent(new Event("resize")); // only a toolbar that comes back with a tap
  moved(18);
  expect(ups).toBe(1);
  Reflect.deleteProperty(root, "clientWidth");
});

test("a window that iOS moves on its way into full screen or out of it is put back, and nothing goes up", () => {
  for (const full of [document.body, null]) {
    Object.defineProperty(document, "fullscreenElement", { value: full, configurable: true });
    moved(0); // before the event that tells of it
    expect([ups, y]).toEqual([0, 72]);
    document.dispatchEvent(new Event("fullscreenchange"));
    jest.advanceTimersByTime(1000);
    moved(0);
    expect([ups, y]).toEqual([0, 72]);
    jest.advanceTimersByTime(2000);
  }
  moved(0);
  expect(ups).toBe(1);
  Reflect.deleteProperty(document, "fullscreenElement");
});

test("a key scrolls what is around the focus, and never the window", () => {
  document.body.insertAdjacentHTML("beforeend", `<main tabindex="-1"><button>Go</button><textarea></textarea></main>`);
  const scrolls = (at: Element, key: string): boolean =>
    at.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  const [main, button, field] = ["main", "button", "textarea"].map((name) => document.querySelector(name)!);
  expect([document.body, main!].map((at) => scrolls(at, " "))).toEqual([false, false]);
  expect([area.firstElementChild!, button!, field!].map((at) => scrolls(at, " "))).toEqual([true, true, true]);
  expect([button!, field!].map((at) => scrolls(at, "ArrowUp"))).toEqual([false, true]);
  expect(scrolls(main!, "a")).toBe(true);
});

test("a window that a finger or the keyboard moves is put back at once", () => {
  finger("touchstart", 1);
  moved(62);
  expect([ups, y]).toEqual([0, 72]);
  finger("touchend", 0);
  document.dispatchEvent(new Event("focusin")); // iOS looks for the field a moment before the keyboard is there
  jest.advanceTimersByTime(400);
  moved(0);
  expect([ups, y]).toEqual([0, 72]);
  jest.advanceTimersByTime(400);
  document.documentElement.setAttribute("data-keyboard", "");
  moved(62);
  expect([ups, y]).toEqual([0, 72]);
  document.documentElement.removeAttribute("data-keyboard");
});

test("a flick that goes on moving the window after the finger has left is no tap, however long it lasts", () => {
  finger("touchstart", 1);
  finger("touchend", 0);
  for (let i = 0; i < 20; i++) {
    jest.advanceTimersByTime(50);
    moved(56);
  }
  expect([ups, y]).toEqual([0, 72]);
  jest.advanceTimersByTime(1100);
  moved(56);
  expect(ups).toBe(1);
});

test("in an app a flick moves the window by its 1px, which is put back only once all is still", () => {
  setRoomAbove(1);
  finger("touchstart", 1);
  moved(0);
  jest.advanceTimersByTime(1000);
  expect([ups, y]).toEqual([0, 0]);
  finger("touchend", 0);
  jest.advanceTimersByTime(1000);
  expect([ups, y]).toEqual([0, 1]);
  jest.advanceTimersByTime(1000);
  moved(0);
  expect(ups).toBe(1);
});

test("beside a frame nothing goes up: a finger in there moves the window too", () => {
  const frame = document.createElement("iframe");
  frame.getBoundingClientRect = () =>
    ({ top: 0, bottom: 300, left: 0, right: 300, width: 300, height: 300 }) as DOMRect;
  frame.checkVisibility = () => true;
  document.body.append(frame);
  moved(62);
  expect(ups).toBe(0);
  ended();
  area.append(frame); // in what scrolls, which keeps the finger to itself
  jest.advanceTimersByTime(1100);
  moved(62);
  expect(ups).toBe(1);
});

test("a window that iOS moves after a step back in the history is put back, and nothing goes up", () => {
  setRoomAbove(1);
  window.dispatchEvent(new Event("popstate"));
  jest.advanceTimersByTime(1100); // the finger that closed the dialog has long gone
  moved(0);
  jest.advanceTimersByTime(2000);
  expect([ups, y]).toEqual([0, 1]);
  moved(0);
  expect(ups).toBe(1);
});

test("iOS may undo what was put back, more than once: that is no tap", () => {
  setRoomAbove(1);
  finger("touchstart", 1);
  moved(0);
  finger("touchend", 0);
  for (const after of [40, 250, 900]) {
    while (y === 0) jest.advanceTimersByTime(10);
    jest.advanceTimersByTime(after);
    moved(0);
  }
  jest.advanceTimersByTime(2000);
  expect([ups, y]).toEqual([0, 1]);
  moved(0);
  expect(ups).toBe(1);
});

test("a window left at the top without a word goes back after the next touch, so that a tap is heard again", () => {
  setRoomAbove(1);
  y = 0;
  finger("touchstart", 1);
  finger("touchend", 0);
  jest.advanceTimersByTime(2000);
  expect([ups, y]).toEqual([0, 1]);
});

test("a window that iOS moves as the app comes back from behind another is put back, and nothing goes up", () => {
  setRoomAbove(1);
  document.dispatchEvent(new Event("visibilitychange"));
  jest.advanceTimersByTime(1000);
  moved(0);
  jest.advanceTimersByTime(2000);
  expect([ups, y]).toEqual([0, 1]);
});

test("iOS is told again where the window rests, as it may have lost that: as the app starts, and after a tap or a touch", () => {
  stop();
  setRoomAbove(1);
  const puts: number[] = [];
  window.scrollTo = ((_x: number, to: number) => void puts.push((y = to))) as typeof window.scrollTo;
  const told = (): number[] => {
    jest.advanceTimersByTime(3000);
    return puts.splice(0);
  };
  stop = watchStatusBar();
  expect(told()).toEqual([0, 1]);
  finger("touchstart", 1);
  finger("touchend", 0);
  expect(told()).toEqual([0, 1]);
  moved(0);
  ended();
  expect(told()).toEqual([1, 0, 1]);
  expect(told()).toEqual([]); // and then it is left alone
  document.documentElement.setAttribute("data-keyboard", "");
  finger("touchend", 0);
  expect(told()).toEqual([]);
  document.documentElement.removeAttribute("data-keyboard");
});
