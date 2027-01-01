/**
 * The DOM controller against a simulated browser: a fake `visualViewport` that the test moves the
 * way iOS and Android do, a manual clock for timers and animation frames, and layout numbers fed
 * in by hand (happy-dom has no layout). What is checked is the contract: which CSS variables and
 * attributes are written when, what is scrolled, and what gets blurred.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

import { INSET_SPACER_ATTRIBUTE } from "./attributes";

// The controller reads the globals when `installKeyboard` runs, so it is imported after they exist.
let installKeyboard: typeof import("./controller").installKeyboard;
let avoidKeyboard: typeof import("./controller").avoidKeyboard;
let getKeyboardState: typeof import("./controller").getKeyboardState;
let typesOnScreen: typeof import("./controller").typesOnScreen;
let hasScreenKeys: typeof import("./controller").hasScreenKeys;
let typingInFrame: typeof import("./controller").typingInFrame;
let setBleed: typeof import("./window").setBleed;

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/18.7 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36";

// Made after the DOM globals exist, so it is an EventTarget the controller's events can reach.
const makeViewportClass = () =>
  class FakeViewportImpl extends EventTarget {
    width = 402;
    height = 714;
    offsetTop = 0;
    offsetLeft = 0;
    scale = 1;
    /** Move it like the browser does, then tell the page. */
    set(height: number, extra: { offsetTop?: number; pinch?: number } = {}): void {
      const pinch = extra.pinch ?? 1;
      this.height = height;
      this.width = layoutWidth / pinch;
      this.offsetTop = extra.offsetTop ?? 0;
      this.scale = pageZoom * pinch;
      this.dispatchEvent(new Event("resize"));
    }
  };
type FakeViewport = InstanceType<ReturnType<typeof makeViewportClass>>;

// ---- a manual clock -----------------------------------------------------------------------------
interface Timer {
  readonly id: number;
  at: number;
  readonly run: () => void;
}
const clock = {
  now: 0,
  next: 1,
  timers: [] as Timer[],
  frames: [] as { id: number; run: (t: number) => void }[],
};
const real = {
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
  raf: globalThis.requestAnimationFrame,
  caf: globalThis.cancelAnimationFrame,
  perfNow: performance.now.bind(performance),
};
function installClock(): void {
  clock.now = 0;
  clock.timers = [];
  clock.frames = [];
  const g = globalThis as Record<string, unknown>;
  g["setTimeout"] = (run: () => void, ms = 0) => {
    const id = clock.next++;
    clock.timers.push({ id, at: clock.now + ms, run });
    return id;
  };
  g["clearTimeout"] = (id: number) => {
    clock.timers = clock.timers.filter((t) => t.id !== id);
  };
  g["requestAnimationFrame"] = (run: (t: number) => void) => {
    const id = clock.next++;
    clock.frames.push({ id, run });
    return id;
  };
  g["cancelAnimationFrame"] = (id: number) => {
    clock.frames = clock.frames.filter((f) => f.id !== id);
  };
  performance.now = () => clock.now;
}
function restoreClock(): void {
  const g = globalThis as Record<string, unknown>;
  g["setTimeout"] = real.setTimeout;
  g["clearTimeout"] = real.clearTimeout;
  g["requestAnimationFrame"] = real.raf;
  g["cancelAnimationFrame"] = real.caf;
  performance.now = real.perfNow;
}
/** Run timers and animation frames for `ms`, a 16 ms frame at a time. */
function advance(ms: number): void {
  const end = clock.now + ms;
  do {
    const step = Math.min(16, end - clock.now);
    clock.now += step;
    for (const t of clock.timers.filter((t) => t.at <= clock.now).sort((a, b) => a.at - b.at)) {
      clock.timers = clock.timers.filter((x) => x !== t);
      t.run();
    }
    const frames = clock.frames;
    clock.frames = [];
    for (const f of frames) f.run(clock.now);
  } while (clock.now < end);
}

// ---- the page -----------------------------------------------------------------------------------
let viewport: FakeViewport;
let ViewportClass: ReturnType<typeof makeViewportClass>;
/** Its width, and the page zoom of the browser's menu, which makes it wider or narrower. */
let layoutWidth = 402;
let pageZoom = 1;
let layout = 714; // what `100dvh` measures: the layout viewport, which the keyboard does not shrink on iOS
let scrolled: [number, number][] = [];
const rects = new WeakMap<Element, { top: number; bottom: number }>();
const root = (): HTMLElement => document.documentElement;
const cssVar = (name: string): string => root().style.getPropertyValue(name);

function defineNavigator(userAgent: string): void {
  Object.defineProperty(navigator, "userAgent", { value: userAgent, configurable: true });
  Object.defineProperty(navigator, "platform", {
    value: userAgent.includes("Android") ? "Linux armv8l" : "iPhone",
    configurable: true,
  });
  Object.defineProperty(navigator, "maxTouchPoints", { value: 5, configurable: true });
}

function input(id = "a", parent: HTMLElement = document.body): HTMLInputElement {
  const el = document.createElement("input");
  el.id = id;
  el.type = "text";
  parent.append(el);
  return el;
}

/** A scroll area the test can describe: the numbers happy-dom cannot lay out. */
function scroller(
  parent: HTMLElement,
  box: { top: number; bottom: number; scrollTop?: number; clientHeight: number; scrollHeight: number },
): HTMLElement & { scrolledBy: number[] } {
  const el = document.createElement("div") as unknown as HTMLElement & { scrolledBy: number[] };
  el.style.overflowY = "auto";
  el.scrolledBy = [];
  let top = box.scrollTop ?? 0;
  Object.defineProperties(el, {
    scrollTop: { get: () => top, set: (v: number) => void (top = v), configurable: true },
    clientHeight: { value: box.clientHeight, configurable: true },
    scrollHeight: { value: box.scrollHeight, configurable: true },
  });
  el.scrollBy = ((opts: ScrollToOptions) => {
    el.scrolledBy.push(opts.top ?? 0);
  }) as typeof el.scrollBy;
  rects.set(el, { top: box.top, bottom: box.bottom });
  parent.append(el);
  return el;
}

const setAnimate = (value: unknown): void =>
  void Object.defineProperty(HTMLElement.prototype, "animate", { value, configurable: true, writable: true });

beforeAll(async () => {
  GlobalRegistrator.register({
    url: "https://app.test/",
    width: 402,
    height: 714,
    settings: { enableIframePageLoading: true }, // else each frame is reported as one that failed
  });
  Object.defineProperty(document.documentElement, "clientWidth", { get: () => layoutWidth, configurable: true });
  ViewportClass = makeViewportClass();
  const mod = await import("./controller");
  await mod.loadGlide();
  installKeyboard = mod.installKeyboard;
  avoidKeyboard = mod.avoidKeyboard;
  getKeyboardState = mod.getKeyboardState;
  typesOnScreen = mod.typesOnScreen;
  hasScreenKeys = mod.hasScreenKeys;
  typingInFrame = mod.typingInFrame;
  ({ setBleed } = await import("./window"));
  // The move by the frame, which every number here can be read from; `describe("drawn by the browser")` has the other.
  setAnimate(undefined);
  // Layout: the probe measures the layout viewport; anything else answers from `rects`.
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const known = rects.get(this);
    const isProbe = this.getAttribute("aria-hidden") === "true" && this.style.position === "fixed";
    const top = isProbe ? 0 : (known?.top ?? 0);
    const bottom = isProbe ? layout : (known?.bottom ?? 0);
    return {
      top,
      bottom,
      left: 0,
      right: 402,
      width: isProbe ? 0 : 402,
      height: bottom - top,
      x: 0,
      y: top,
      toJSON: () => ({}),
    } as DOMRect;
  };
});

afterAll(async () => {
  Reflect.deleteProperty(HTMLElement.prototype, "animate"); // the browser's own is an `Element`'s
  await GlobalRegistrator.unregister();
});

let stop: () => void = () => {};

beforeEach(() => {
  installClock();
  viewport = new ViewportClass();
  layout = 714;
  layoutWidth = 402;
  pageZoom = 1;
  scrolled = [];
  document.body.innerHTML = "";
  localStorage.clear();
  root().removeAttribute("style");
  Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
  Object.defineProperty(window, "innerWidth", { value: 402, configurable: true });
  Object.defineProperty(window, "outerHeight", { value: 714, configurable: true });
  window.scrollTo = ((x: number, y: number) => void scrolled.push([x, y])) as typeof window.scrollTo;
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  Object.defineProperty(document, "scrollingElement", {
    value: { scrollHeight: 714, clientHeight: 714 },
    configurable: true,
  });
  defineNavigator(IPHONE);
});

afterEach(() => {
  stop();
  stop = () => {};
  restoreClock();
});

const raise = (height = 384, extra?: { offsetTop?: number }): void => {
  viewport.set(height, extra);
  advance(600);
};

describe("on iOS (the layout stays, the visual viewport shrinks)", () => {
  test("a focused field raises the page to the keyboard and a blur puts it back", () => {
    stop = installKeyboard();
    const el = input();
    el.focus();

    raise(384);
    expect(cssVar("--keyboard-inset")).toBe("330px");
    expect(getKeyboardState()).toEqual({ up: true, height: 330, lift: 330 });

    expect(root().dataset["keyboard"]).toBe("");
    el.blur();
    viewport.set(714);
    advance(100);
    expect(root().dataset["keyboard"]).toBe("leaving");
    advance(500);
    expect(cssVar("--keyboard-inset")).toBe("");
    expect(root().hasAttribute("data-keyboard")).toBe(false);
    expect(getKeyboardState().up).toBe(false);
  });

  test.each([0, -33554432])(
    "a viewport of %d px, as of a folded iPhone Duo, is no keyboard, and the one that then comes is",
    (none) => {
      const field = input();
      stop = installKeyboard();
      viewport.set(none);
      field.focus();
      viewport.dispatchEvent(new Event("scroll"));
      advance(400);
      expect(getKeyboardState().up).toBe(false);
      viewport.set(384);
      advance(600);
      expect(cssVar("--keyboard-inset")).toBe("330px");
      // Folded while it is up: the field keeps the focus.
      viewport.set(none);
      advance(600);
      expect(getKeyboardState().up).toBe(false);
      field.blur();
      advance(600);
      expect(getKeyboardState().up).toBe(false);
    },
  );

  test("the bottom inset goes to zero with the keyboard and comes back", () => {
    stop = installKeyboard();
    input().focus();
    raise(384);
    expect(cssVar("--keyboard-safe-bottom")).toBe("0px");
  });

  test("undoes the pan iOS adds, so the lift is not applied twice", () => {
    stop = installKeyboard();
    input().focus();
    raise(384, { offsetTop: 330 });
    expect(scrolled).toContainEqual([0, 0]);
  });

  test("a page that Safari says is lower while the window is off its place is not laid out for a lower keyboard", () => {
    stop = installKeyboard();
    input().focus();
    raise(384);
    expect(cssVar("--keyboard-inset")).toBe("330px");
    layout = 707;
    raise(384, { offsetTop: 14 });
    expect(cssVar("--keyboard-inset")).toBe("330px");
  });

  test("what belongs under a field comes into view with it, where there is room for both", () => {
    const shownBy = (top: number): number[] => {
      stop();
      document.body.innerHTML = "";
      stop = installKeyboard();
      const area = scroller(document.body, { top: 0, bottom: 714, clientHeight: 714, scrollHeight: 2000 });
      const around = document.createElement("div");
      around.dataset["keyboardField"] = "";
      around.style.scrollMarginBottom = "38px";
      area.append(around);
      const el = input("a", around);
      for (const box of [around, el]) rects.set(box, { top, bottom: 360 });
      el.focus();
      raise(384);
      return area.scrolledBy;
    };
    expect(shownBy(300).at(0)).toBe(360 + 38 + 16 - 384);
    expect(shownBy(20).every((by) => by < 38)).toBe(true); // 340 of the 352 that are there
  });

  test("a field is out of the keyboard's way while it takes focus, so iOS plans no pan, and back at once", () => {
    stop = installKeyboard();
    const el = input();
    el.style.transform = "scale(1)";
    rects.set(el, { top: 640, bottom: 680 });
    let during = "";
    document.addEventListener("focusin", () => (during = el.style.transform), { once: true });
    el.focus();
    expect(during).toBe("translateY(-560px)");
    advance(0);
    expect(el.style.transform).toBe("scale(1)");
    expect(cssVar("--keyboard-inset")).toBe(""); // nothing moves until there is a keyboard
  });

  test("the field is back in place in the next frame, also when that comes before the timer", () => {
    stop = installKeyboard();
    const el = input();
    rects.set(el, { top: 640, bottom: 680 });
    let drawn: string | undefined;
    document.addEventListener("focusin", () => requestAnimationFrame(() => (drawn = el.style.transform)), {
      once: true,
    });
    el.focus();
    expect(el.style.transform).toBe("translateY(-560px)");
    const frames = clock.frames;
    clock.frames = [];
    for (const frame of frames) frame.run(clock.now);
    expect(drawn).toBe("");
  });

  test("a keyboard that is told of while the field is held is followed from the field's own place", () => {
    stop = installKeyboard();
    const el = input();
    rects.set(el, { top: 640, bottom: 680 });
    el.focus();
    expect(el.style.transform).toBe("translateY(-560px)");
    viewport.set(384);
    expect(el.style.transform).toBe("");
  });

  test("with the page under Safari's bars the field is shown in the middle of what the keyboard leaves", () => {
    // The window can scroll up there, and iOS would, to bring a field near the top to the middle.
    setBleed({ top: 72, bottom: 160 });
    stop = installKeyboard();
    const [first, second] = [input("first"), input("second")];
    rects.set(first, { top: 640, bottom: 680 });
    rects.set(second, { top: 60, bottom: 100 });
    const heldAt = (el: HTMLElement, top: number): number => {
      let by = 0;
      document.addEventListener("focusin", () => (by = parseFloat(el.style.transform.replace("translateY(", ""))), {
        once: true,
      });
      el.focus();
      return top + by;
    };
    expect(Math.abs(heldAt(first, 640) - (384 - 40) / 2)).toBeLessThan(5); // the keyboard's size is a guess
    raise(384);
    expect(heldAt(second, 60)).toBe((384 - 40) / 2); // now it is known; this one is moved down to it
    second.blur();
    viewport.set(714);
    advance(600);
    stop();
    stop = installKeyboard(); // the page is opened again
    expect(heldAt(first, 640)).toBe((384 - 40) / 2);
    setBleed({ top: 0, bottom: 0 });
  });

  test("the arrows over the keyboard: held until iOS has looked, with a copy in its place that no form sends", () => {
    stop = installKeyboard();
    const form = document.createElement("form");
    document.body.append(form);
    const [first, second] = [input("first", form), input("second", form)];
    second.name = "second";
    second.value = "words";
    second.style.opacity = "0.9";
    rects.set(second, { top: 640, bottom: 680 });
    first.focus();
    raise(384);
    const copies = (): HTMLInputElement[] => [...form.querySelectorAll<HTMLInputElement>("[inert]")];

    second.focus(); // nothing was pressed: it is the arrows
    advance(130);
    expect(second.style.transform).toStartWith("translateY(");
    expect(copies().map(({ id, name, value }) => [id, name, value])).toEqual([["", "", "words"]]);
    expect(copies()[0]!.getAttribute("form")).toBe("");
    advance(100);
    expect([second.style.transform, second.style.opacity, copies().length]).toEqual(["", "0.9", 0]);

    // What is typed, and a keyboard that goes, find the field in its place.
    first.focus();
    second.focus();
    second.dispatchEvent(new Event("input", { bubbles: true }));
    expect([second.style.transform, copies().length]).toEqual(["", 0]);
    first.focus();
    second.focus();
    second.blur();
    advance(20);
    expect([second.style.transform, copies().length]).toEqual(["", 0]);

    document.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    second.focus(); // a finger: iOS looks at once
    expect(copies().length).toBe(0);
    advance(16);
    expect(second.style.transform).toBe("");

    // How many copies there are for a focus this long after a key.
    const after = (key: string, ms: number): number => {
      first.focus();
      advance(400);
      first.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      advance(ms);
      second.focus();
      return copies().length;
    };
    expect(after("a", 150)).toBe(1); // an arrow right after the last letter
    expect(after("a", 0)).toBe(0); // the page itself, which goes on to the next field
    expect(after("Enter", 150)).toBe(0);
  });

  test("a field that is already near the top, or in a page that scrolls the window, is left alone", () => {
    stop = installKeyboard();
    const high = input("high");
    rects.set(high, { top: 60, bottom: 100 });
    high.focus();
    expect(high.style.transform).toBe("");
    stop();
    stop = installKeyboard({ scroll: "document" });
    const low = input("low");
    rects.set(low, { top: 640, bottom: 680 });
    low.focus();
    expect(low.style.transform).toBe("");
  });

  test("two fields focused in the same breath are both put back", () => {
    stop = installKeyboard();
    const [a, b] = [input("a"), input("b")];
    rects.set(a, { top: 600, bottom: 640 });
    rects.set(b, { top: 650, bottom: 690 });
    a.focus();
    b.focus();
    advance(0);
    expect([a.style.transform, b.style.transform]).toEqual(["", ""]);
  });

  test("with a hardware keyboard, where none comes up, nothing moves at all", () => {
    stop = installKeyboard();
    input().focus();
    for (let i = 0; i < 20; i++) {
      advance(100);
      expect(cssVar("--keyboard-inset")).toBe("");
    }
  });

  test("a keyboard put away by its own key lowers the page; tapping the field again is a new focus", () => {
    stop = installKeyboard();
    const el = input();
    el.focus();
    raise(384);
    expect(getKeyboardState().up).toBe(true);
    viewport.set(714); // the iPad's hide-keyboard key, or a keyboard pinched to float
    advance(600);
    expect(document.activeElement === el).toBe(true); // with the floating one the person is still typing
    expect(getKeyboardState().up).toBe(false);
    expect(cssVar("--keyboard-inset")).toBe("");
    let focused = 0;
    el.addEventListener("focus", () => focused++);
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
    el.focus(); // what the tap goes on to do
    expect(focused).toBe(1);
    raise(384);
    expect(getKeyboardState().up).toBe(true);
    expect(cssVar("--keyboard-inset")).toBe("330px");
  });

  test("a field focused by code, for which iOS raises no keyboard, gets the focus anew with the first tap", () => {
    stop = installKeyboard();
    const el = input();
    const tapped = (): number => {
      let focused = 0;
      const count = (): void => void focused++;
      el.addEventListener("focus", count);
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
      el.focus();
      el.removeEventListener("focus", count);
      return focused;
    };
    advance(2000);
    el.focus();
    expect(tapped()).toBe(1);
    // Focused by that tap, or by a key: with a hardware keyboard the next one only moves the caret.
    expect(tapped()).toBe(0);
    el.blur();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    el.focus();
    expect(tapped()).toBe(0);
  });

  test("a page with little left above the keyboard is told so, for as long as it is", () => {
    stop = installKeyboard();
    const el = input();
    const said = (): boolean => root().hasAttribute("data-keyboard-tight");
    el.focus();
    raise(384);
    expect(said()).toBe(false);
    raise(50);
    expect(said()).toBe(true);
    raise(384);
    expect(said()).toBe(false);
    raise(50);
    el.blur();
    viewport.set(714);
    advance(600);
    expect(said()).toBe(false);
  });

  test("a textarea that is lower with the keyboard shows the line of its caret, and is scrolled no further", () => {
    stop = installKeyboard();
    const el = document.createElement("textarea");
    el.value = "one\ntwo\nthree\nfour";
    document.body.append(el);
    const real = HTMLElement.prototype.getBoundingClientRect;
    // Lines of 24px: where the last letter of the copy stands says which one the caret is on.
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      if (this.localName !== "span") return real.call(this);
      return { top: 24 * (this.parentElement!.textContent!.split("\n").length - 1), height: 24, left: 0 } as DOMRect;
    };
    Object.defineProperties(el, {
      scrollHeight: { value: 96 },
      clientHeight: { get: () => (root().hasAttribute("data-keyboard-tight") ? 24 : 96) },
    });
    const shows = (at: number): number => {
      el.scrollTop = 0;
      el.focus();
      el.setSelectionRange(at, at);
      raise(50);
      const top = el.scrollTop;
      el.blur();
      viewport.set(714);
      advance(600);
      return top;
    };
    expect([shows(2), shows(9), shows(el.value.length)]).toEqual([0, 48, 72]);
    HTMLElement.prototype.getBoundingClientRect = real;
  });

  test("moving to another field keeps the keyboard up", () => {
    stop = installKeyboard();
    const a = input("a");
    const b = input("b");
    a.focus();
    raise(384);
    b.focus();
    advance(300);
    expect(getKeyboardState().up).toBe(true);
    expect(cssVar("--keyboard-inset")).toBe("330px");
  });

  test("a field in a frame: room once the keyboard is there, none as soon as the frame says that it lost the focus", () => {
    stop = installKeyboard();
    const frame = document.createElement("iframe");
    document.body.append(frame);
    frame.focus();
    raise(384);
    expect(cssVar("--keyboard-inset")).toBe("330px");

    // The frame still has the focus, and the keyboard is still where it was.
    typingInFrame(frame, false);
    advance(600);
    expect(cssVar("--keyboard-inset")).toBe("");
    raise(500);
    expect(cssVar("--keyboard-inset")).toBe("");

    typingInFrame(frame, true);
    raise(384);
    expect(cssVar("--keyboard-inset")).toBe("330px");
  });

  test("a change of keyboard size while it is up is followed", () => {
    stop = installKeyboard();
    input().focus();
    raise(384);
    raise(330); // a taller keyboard (number pad → full)
    expect(cssVar("--keyboard-inset")).toBe("384px");
  });

  test("a pinch zoom is not a keyboard", () => {
    stop = installKeyboard();
    input().focus();
    viewport.set(300, { offsetTop: 0, pinch: 2 });
    advance(600);
    expect(getKeyboardState().up).toBe(false);
  });

  test("a page made smaller in Safari's menu has a keyboard too, and fields that iOS does not zoom in on", () => {
    // Measured on the iOS 27 simulator at 75%: `scale` is 0.75 without a finger on it.
    [pageZoom, layoutWidth, layout] = [0.75, 536, 952];
    viewport.set(952);
    stop = installKeyboard();
    advance(16);
    expect(cssVar("--keyboard-page-zoom")).toBe("0.750");
    input().focus();
    raise(512);
    expect(cssVar("--keyboard-inset")).toBe("440px");
    [pageZoom, layoutWidth, layout] = [1.25, 322, 571];
    raise(307);
    expect(cssVar("--keyboard-inset")).toBe("264px");
    expect(cssVar("--keyboard-page-zoom")).toBe("");
  });

  test("a small change (a toolbar) is not a keyboard", () => {
    stop = installKeyboard();
    input().focus();
    raise(692);
    expect(getKeyboardState().up).toBe(false);
  });

  test("a focused checkbox or button raises nothing", () => {
    stop = installKeyboard();
    const box = document.createElement("input");
    box.type = "checkbox";
    document.body.append(box);
    box.focus();
    advance(200);
    expect(cssVar("--keyboard-inset")).toBe("");
    const readonly = input("ro");
    readonly.readOnly = true;
    readonly.focus();
    advance(200);
    expect(cssVar("--keyboard-inset")).toBe("");
  });
});

test("typing on the screen is told from a hardware keyboard, whose bar takes a little of the bottom too", () => {
  stop = installKeyboard();
  input().focus();
  expect(typesOnScreen()).toBe(false);
  raise(714 - 57);
  expect([getKeyboardState().up, typesOnScreen()]).toEqual([true, false]);
  expect(root().dataset["keyboard"]).toBe("bar");
  raise(384);
  expect(typesOnScreen()).toBe(true);
  expect(root().dataset["keyboard"]).toBe("");
  (document.activeElement as HTMLElement).blur();
  viewport.set(714);
  advance(600);
  expect(typesOnScreen()).toBe(false);
});

const windowHeight = (value: number): void => {
  Object.defineProperty(window, "outerHeight", { value, configurable: true });
};

test("an iPad tells too much of that bar once a keyboard on the screen has gone", () => {
  defineNavigator(IPHONE.replaceAll("iPhone", "iPad"));
  layout = 702;
  viewport.set(702);
  windowHeight(window.screen.height);
  stop = installKeyboard();
  input().focus();
  // Measured on iPadOS 27.3, on its side, with the keyboard for Pinyin.
  for (const first of [633.5, 699.5]) {
    raise(274);
    expect([root().dataset["keyboard"], cssVar("--keyboard-inset")]).toEqual(["", "428px"]);
    raise(first);
    raise(552.5);
    expect([root().dataset["keyboard"], cssVar("--keyboard-inset")]).toEqual(["bar", "68px"]);
  }
});

test("in a window of an iPad smaller than the screen a keyboard that covers little of it is no bar", () => {
  defineNavigator(IPHONE.replaceAll("iPhone", "iPad"));
  layout = 702;
  viewport.set(702);
  windowHeight(window.screen.height - 200);
  stop = installKeyboard();
  input().focus();
  raise(402);
  raise(552); // the window was moved up
  expect([root().dataset["keyboard"], cssVar("--keyboard-inset")]).toEqual(["", "150px"]);
});

test("an iPad that was turned tells up to half of the screen for that bar, and a keyboard is still one", () => {
  defineNavigator(IPHONE.replaceAll("iPhone", "iPad"));
  windowHeight(window.screen.height);
  layoutWidth = 1210;
  layout = 834;
  viewport.set(834);
  stop = installKeyboard();
  const el = input();
  const is = (): unknown[] => [root().dataset["keyboard"], cssVar("--keyboard-inset")];
  const bar = ["bar", "68px"];
  el.focus();
  raise(766);
  expect(is()).toEqual(bar);
  // Measured on iPadOS 27.3: 23 to 63 ms after the turn.
  window.dispatchEvent(new Event("orientationchange"));
  advance(40);
  raise(364);
  expect(is()).toEqual(bar);
  advance(1000);
  raise(406);
  expect(is()).toEqual(["", "428px"]);
  // It makes way for the bar as the person types, of which iOS tells something else half a second later.
  viewport.set(832);
  for (let i = 0; i < 3; i++) {
    advance(150);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
  }
  raise(442);
  expect(is()).toEqual(bar);
  // With each new focus it tells the same again.
  el.blur();
  viewport.set(834);
  advance(1000);
  input().focus();
  raise(364);
  expect(is()).toEqual(bar);
});

/**
 * A window of an iPad smaller than its screen, with a field that iOS gives the right height for, `told`, some 250 ms
 * after each focus: of the bar for a hardware keyboard only if no other field had it, and else another wrong one.
 */
function ipadWindow(height: number, told: () => number | undefined, isBar = (): boolean => false) {
  defineNavigator(IPHONE.replaceAll("iPhone", "iPad"));
  const size = (next: number): void => {
    windowHeight(next);
    layout = next;
  };
  size(height);
  viewport.set(height);
  stop = installKeyboard();
  const el = input();
  const heard = mock();
  for (const type of ["blur", "focus"]) el.addEventListener(type, heard);
  el.focus();
  heard.mockClear();
  let asked = 0;
  let blurred = 0;
  const focus = el.focus.bind(el);
  el.focus = (options) => {
    const isHanded = document.activeElement !== document.body;
    if (isHanded) asked++;
    else blurred++;
    focus(options);
    if (isHanded && isBar()) return void setTimeout(() => viewport.set(viewport.height - 90), 80);
    setTimeout(() => viewport.set(layout), 50);
    setTimeout(() => {
      const right = told();
      if (right !== undefined) viewport.set(right);
    }, 250);
  };
  return {
    el,
    size,
    is: (): unknown[] => [root().dataset["keyboard"], cssVar("--keyboard-inset")],
    asked: () => asked,
    blurred: () => blurred,
    heard: () => heard.mock.calls.length,
  };
}

test("in a window of an iPad no height counts for long but the one after a new focus, which the page does not hear of", () => {
  let right: number | undefined = 301;
  const { is, asked, blurred, heard, el } = ipadWindow(
    505,
    () => right,
    () => right === 437,
  );
  raise(301);
  advance(3000);
  expect([is(), asked()]).toEqual([["", "204px"], 0]);
  // Measured on iPadOS 27.3: a keyboard makes way for the bar, the window is moved with it, and gets a keyboard again.
  for (const [wrong, next, shown] of [
    [355, 437, ["bar", "68px"]],
    [221, 437, ["bar", "68px"]],
    [330, 338, ["", "167px"]],
  ] as const) {
    right = next;
    raise(wrong);
    advance(2500);
    expect(is()).toEqual([...shown]);
  }
  expect([asked(), blurred(), heard(), document.activeElement === el]).toEqual([0, 3, 0, true]);
});

test("a window of an iPad is picked up: until the field is asked anew the room is enough, and no more than leaves some of the page", () => {
  let right = 211;
  const { is, asked, blurred } = ipadWindow(505, () => right);
  raise(301);
  // Of two heights the first is right.
  advance(3000);
  viewport.set(505);
  advance(700);
  viewport.set(211);
  advance(24);
  raise(16);
  expect(is()).toEqual(["", "294px"]);
  advance(2500);
  expect(is()).toEqual(["", "294px"]);
  // A busy page hears only of the second, which may be less than nothing.
  raise(505);
  right = 240;
  viewport.set(-44);
  advance(600);
  expect(is()).toEqual(["", "385px"]);
  advance(2500);
  expect(is()).toEqual(["", "265px"]);
  // The keyboard has not moved for it.
  expect([asked(), blurred()]).toEqual([2, 0]);
});

test("a window of an iPad gets another size: iOS may tell of no bar with the new focus, which is there all the same", () => {
  const { is, size, blurred } = ipadWindow(
    492,
    () => undefined,
    () => true,
  );
  raise(423.5);
  expect(is()).toEqual(["bar", "69px"]);
  size(599);
  viewport.set(347);
  advance(500);
  // It may be a keyboard for the room, and is none for who gives the focus to a field.
  expect([typesOnScreen(), hasScreenKeys()]).toEqual([true, false]);
  advance(2500);
  expect([is(), blurred()]).toEqual([["bar", "68px"], 1]);
});

test("a window of an iPad is not asked about while the person types or puts a word together, nor once the keyboard is put away", () => {
  const { asked, blurred, el } = ipadWindow(505, () => 301);
  raise(301);
  viewport.set(250);
  for (let i = 0; i < 5; i++) {
    advance(400);
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
  }
  el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  advance(3000);
  expect(asked() + blurred()).toBe(0);
  viewport.set(505);
  el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  advance(3000);
  expect(asked() + blurred()).toBe(0);
});

test("a window of an iPad whose height never settles is asked about three times, and later again", () => {
  const { asked, blurred } = ipadWindow(505, () => 301);
  // The height that was certain is no news.
  raise(301);
  viewport.set(505);
  advance(1200);
  raise(301);
  advance(1500);
  expect(asked()).toBe(0);
  for (const wrong of [250, 240, 230, 220, 210]) {
    raise(wrong);
    advance(1500);
  }
  expect([asked(), blurred()]).toEqual([3, 0]);
  advance(10_000);
  raise(200);
  advance(1500);
  expect(asked()).toBe(4);
});

test("an iPad with a keyboard on the screen keeps the field for a look at another app, and leaves it when turned", () => {
  defineNavigator(IPHONE.replaceAll("iPhone", "iPad"));
  windowHeight(window.screen.height);
  stop = installKeyboard();
  const el = input();
  el.focus();
  raise(384);
  const turn = (): void => void window.dispatchEvent(new Event("orientationchange"));
  turn();
  advance(145);
  turn();
  advance(2000);
  expect(document.activeElement).toBe(el);
  turn();
  advance(400);
  expect(document.activeElement).toBe(document.body);
});

test("an iPhone tells nothing of its bar for a hardware keyboard: room for it after a tap, or a key", () => {
  stop = installKeyboard();
  const el = input();
  const tap = (): void => {
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
    el.focus();
  };
  const bar = (): string => cssVar("--keyboard-inset");
  tap();
  advance(1000);
  expect(bar()).toBe(""); // in a browser it lies on the browser's own bar
  el.blur();
  Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
  tap();
  advance(400); // a keyboard may still be on its way
  expect(bar()).toBe("");
  advance(1000);
  expect([bar(), typesOnScreen()]).toEqual(["68px", false]);
  el.blur();
  advance(1000);
  expect(bar()).toBe("");
  // It is known now, and is there at once; a keyboard that comes all the same takes its place.
  tap();
  advance(400);
  expect(bar()).toBe("68px");
  raise(384);
  expect([bar(), typesOnScreen()]).toEqual(["330px", true]);
  el.blur();
  viewport.set(714);
  advance(2000);
  // Focused by code there is no bar, or none that shows itself before a key is pressed.
  el.focus();
  advance(2000);
  expect(bar()).toBe("");
  el.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
  advance(1000);
  expect(bar()).toBe("68px");
  Reflect.deleteProperty(navigator, "standalone");
});

test("back from another app the page waits for the keyboard where it was, and goes down only if none comes", () => {
  stop = installKeyboard();
  const el = input();
  const turn = (visibility: string): void => {
    Object.defineProperty(document, "visibilityState", { value: visibility, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  const leaveAndReturn = (): void => {
    turn("hidden");
    advance(3000);
    turn("visible");
    viewport.set(714); // iOS first tells of no keyboard
    advance(300);
  };
  el.focus();
  raise(384);
  rects.set(el, { top: 300, bottom: 340 });
  leaveAndReturn();
  expect(cssVar("--keyboard-inset")).toBe("330px");
  expect(el.style.transform).not.toBe(""); // iOS has not looked for the field yet
  raise(384);
  advance(2000);
  expect([cssVar("--keyboard-inset"), getKeyboardState().up]).toEqual(["330px", true]);
  leaveAndReturn();
  raise(484); // a tab does not count the bar over the keys then
  advance(2000);
  expect(cssVar("--keyboard-inset")).toBe("330px");
  leaveAndReturn();
  expect(getKeyboardState().up).toBe(true);
  advance(2000);
  expect([cssVar("--keyboard-inset"), getKeyboardState().up]).toEqual(["", false]);
  // An app on the home screen may have only the bar then, of which iOS does not tell.
  Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
  raise(384);
  leaveAndReturn();
  advance(2000);
  expect([cssVar("--keyboard-inset"), typesOnScreen()]).toEqual(["68px", false]);
  raise(384); // and a keyboard that comes late takes its place
  advance(1000);
  expect([cssVar("--keyboard-inset"), typesOnScreen()]).toEqual(["330px", true]);
  Reflect.deleteProperty(navigator, "standalone");
  Reflect.deleteProperty(document, "visibilityState");
});

describe("scrolling", () => {
  test("a page that scrolls the window keeps the browser's own pan and is not shrunk", () => {
    Object.defineProperty(document, "scrollingElement", {
      value: { scrollHeight: 3000, clientHeight: 714 },
      configurable: true,
    });
    stop = installKeyboard();
    input().focus();
    raise(384, { offsetTop: 330 });
    expect(getKeyboardState()).toEqual({ up: true, height: 330, lift: 330 });
    expect(cssVar("--keyboard-inset")).toBe(""); // not shrunk
    expect(scrolled).toEqual([]); // the pan is left alone
  });

  test("a page as high as the window does not scroll it, also where the document says the window is lower", () => {
    layout = 874;
    Object.defineProperty(document, "scrollingElement", {
      value: { scrollHeight: 874, clientHeight: 812 },
      configurable: true,
    });
    viewport.set(874);
    stop = installKeyboard();
    input().focus();
    raise(478);
    expect(cssVar("--keyboard-inset")).toBe("396px");
  });

  test("`scroll: contained` wins over what the document looks like", () => {
    Object.defineProperty(document, "scrollingElement", {
      value: { scrollHeight: 3000, clientHeight: 714 },
      configurable: true,
    });
    stop = installKeyboard({ scroll: "contained" });
    input().focus();
    raise(384);
    expect(cssVar("--keyboard-inset")).toBe("330px");
  });

  test("a scroll area resting at its end stays at its end as the page shrinks", () => {
    stop = installKeyboard();
    const list = scroller(document.body, {
      top: 0,
      bottom: 600,
      scrollTop: 1000,
      clientHeight: 600,
      scrollHeight: 1600,
    });
    list.setAttribute("data-keyboard-scroll", "");
    const middle = scroller(document.body, {
      top: 0,
      bottom: 600,
      scrollTop: 100,
      clientHeight: 600,
      scrollHeight: 1600,
    });
    middle.setAttribute("data-keyboard-scroll", "");
    input().focus();
    raise(384);
    expect(list.scrollTop).toBe(1600);
    expect(middle.scrollTop).toBe(100);
  });

  test("an area needs no mark: one that has scrolled to its end is known", () => {
    stop = installKeyboard();
    const list = scroller(document.body, {
      top: 0,
      bottom: 600,
      scrollTop: 1000,
      clientHeight: 600,
      scrollHeight: 1600,
    });
    const untouched = scroller(document.body, {
      top: 0,
      bottom: 600,
      scrollTop: 1000,
      clientHeight: 600,
      scrollHeight: 1600,
    });
    list.dispatchEvent(new Event("scroll"));
    input().focus();
    raise(384);
    expect(list.scrollTop).toBe(1600);
    expect(untouched.scrollTop).toBe(1000);
  });

  test("a form at its end does not carry the field being typed in out of view", () => {
    stop = installKeyboard();
    const box = { top: 0, bottom: 714, scrollTop: 300, clientHeight: 714, scrollHeight: 1014 };
    const form = scroller(document.body, box);
    form.setAttribute("data-keyboard-scroll", "");
    const el = input("high", form);
    rects.set(el, { top: 180, bottom: 220 });
    el.focus();
    raise(384);
    expect(form.scrollTop).toBe(300);
    expect(form.scrolledBy).toEqual([]);
    Object.defineProperty(form, "clientHeight", { value: 384, configurable: true });
    el.blur();
    viewport.set(714);
    advance(600);
    expect(form.scrollTop).toBe(300); // where it was, so nothing moves on the way down either
  });

  test("the last field of a form goes up with the keyboard, not in one jump once it is up", () => {
    stop = installKeyboard();
    const box = { top: 0, bottom: 714, scrollTop: 300, clientHeight: 714, scrollHeight: 1014 };
    const form = scroller(document.body, box);
    form.setAttribute("data-keyboard-scroll", "");
    const el = input("low", form);
    rects.set(el, { top: 640, bottom: 680 });
    form.scrollBy = ((o: ScrollToOptions) => {
      const by = o.top ?? 0;
      form.scrolledBy.push(by);
      const at = rects.get(el) ?? { top: 0, bottom: 0 };
      rects.set(el, { top: at.top - by, bottom: at.bottom - by });
    }) as typeof form.scrollBy;
    el.focus();
    raise(384);
    expect(rects.get(el)?.bottom).toBeCloseTo(384 - 16, 0);
    expect(form.scrolledBy.length).toBeGreaterThan(5);
    expect(Math.max(...form.scrolledBy)).toBeLessThan(120);
  });

  test("`stickToEnd: false` leaves scroll areas alone", () => {
    stop = installKeyboard({ stickToEnd: false });
    const list = scroller(document.body, {
      top: 0,
      bottom: 600,
      scrollTop: 1000,
      clientHeight: 600,
      scrollHeight: 1600,
    });
    list.setAttribute("data-keyboard-scroll", "");
    input().focus();
    raise(384);
    expect(list.scrollTop).toBe(1000);
  });

  test("a field under the keyboard is scrolled into view, through every scroll area around it", () => {
    stop = installKeyboard();
    const outer = scroller(document.body, { top: 0, bottom: 700, clientHeight: 700, scrollHeight: 2000 });
    const inner = scroller(outer, { top: 100, bottom: 700, clientHeight: 600, scrollHeight: 1500 });
    const el = input("low", inner);
    rects.set(el, { top: 600, bottom: 640 });
    el.focus();
    raise(384);
    expect(inner.scrolledBy.length).toBeGreaterThan(0);
    expect(inner.scrolledBy[0]).toBeGreaterThan(0);
  });

  test("`reveal: false` does not scroll", () => {
    stop = installKeyboard({ reveal: false });
    const area = scroller(document.body, { top: 0, bottom: 700, clientHeight: 700, scrollHeight: 2000 });
    const el = input("low", area);
    rects.set(el, { top: 600, bottom: 640 });
    el.focus();
    raise(384);
    expect(area.scrolledBy).toEqual([]);
  });

  test("a bar that lies over the end of an area, which says so by its scroll padding, does not cover the field", () => {
    const area = scroller(document.body, { top: 0, bottom: 714, clientHeight: 714, scrollHeight: 2000 });
    area.style.scrollPaddingBottom = "100px";
    const el = input("a", area);
    rects.set(el, { top: 300, bottom: 340 }); // the keyboard leaves 384, the bar 284
    stop = installKeyboard();
    el.focus();
    raise(384);
    expect(area.scrolledBy.reduce((sum, by) => sum + by, 0)).toBeGreaterThanOrEqual(340 + 16 - 284);
  });

  test("an area marked `data-keyboard-stay` is not scrolled to the field in it, as the keyboard comes or on a new focus", () => {
    stop = installKeyboard();
    const area = scroller(document.body, { top: 0, bottom: 700, clientHeight: 700, scrollHeight: 2000 });
    area.setAttribute("data-keyboard-stay", "");
    const el = input("low", area);
    rects.set(el, { top: 1900, bottom: 1920 });
    el.focus();
    raise(384);
    el.blur();
    el.focus();
    advance(600);
    expect(area.scrolledBy).toEqual([]);
    area.removeAttribute("data-keyboard-stay");
    el.blur();
    el.focus();
    advance(600);
    expect(area.scrolledBy.length).toBeGreaterThan(0);
  });

  test("a chat that fitted the screen shows its last row once the keyboard leaves less of it", () => {
    stop = installKeyboard();
    const make = (value: string) => {
      const el = scroller(document.body, { top: 0, bottom: 600, clientHeight: 600, scrollHeight: 600 });
      el.setAttribute("data-keyboard-scroll", value);
      return el;
    };
    const [chat, form] = [make("end"), make("")];
    input().focus();
    viewport.set(384);
    for (const el of [chat, form]) Object.defineProperty(el, "clientHeight", { value: 270, configurable: true });
    advance(600);
    expect(chat.scrollTop).toBe(600);
    expect(form.scrollTop).toBe(0);
  });
});

describe("avoidKeyboard", () => {
  const overlap = (el: HTMLElement): string => el.style.getPropertyValue("--keyboard-overlap");
  const boxTo = (bottom: number, parent: HTMLElement = document.body): HTMLElement => {
    const el = document.createElement("div");
    rects.set(el, { top: 0, bottom });
    parent.append(el);
    return el;
  };

  test("a box gives up only the part of it that is covered", () => {
    const full = boxTo(714);
    const short = boxTo(500); // ends 214 above the bottom: covered by 116 of the 330
    const clear = boxTo(300);
    const stops = [full, short, clear].map((el) => avoidKeyboard(el));
    stop = installKeyboard();
    input().focus();
    raise(384);
    expect([full, short, clear].map(overlap)).toEqual(["330px", "116px", "0px"]);
    for (const s of stops) s();
    expect(overlap(full)).toBe("");
  });

  test("a page iOS has panned for the moment keeps all of its room", () => {
    const el = boxTo(714);
    const off = avoidKeyboard(el);
    stop = installKeyboard();
    input().focus();
    advance(5);
    // Mid-rise iOS scrolls the window by 215: everything measures that much higher.
    Object.defineProperty(window, "scrollY", { value: 215, configurable: true });
    rects.set(el, { top: -215, bottom: 714 - 215 });
    raise(384, { offsetTop: 0 });
    expect(overlap(el)).toBe("330px");
    off();
  });

  test("an app that shrinks its root itself is not made to shrink twice", () => {
    const el = boxTo(714);
    // The root has `height: calc(100dvh - var(--keyboard-inset))`, so the box ends higher already.
    el.getBoundingClientRect = () => ({ bottom: layout - (parseFloat(cssVar("--keyboard-inset")) || 0) }) as DOMRect;
    const off = avoidKeyboard(el);
    stop = installKeyboard();
    input().focus();
    raise(384);
    expect(cssVar("--keyboard-inset")).toBe("330px");
    expect(overlap(el)).toBe("0px");
    off();
  });

  test("a box inside another is measured after the outer one has made room, whichever came first", () => {
    const outer = boxTo(714);
    const inner = boxTo(714, outer);
    inner.getBoundingClientRect = () => ({ bottom: 714 - (parseFloat(overlap(outer)) || 0) }) as DOMRect;
    const offs = [avoidKeyboard(inner), avoidKeyboard(outer)];
    stop = installKeyboard();
    input().focus();
    raise(384);
    expect([overlap(outer), overlap(inner)]).toEqual(["330px", "0px"]);
    for (const off of offs) off();
  });

  test("with a function, that gets the number and no variable is written", () => {
    const el = boxTo(714);
    const given: number[] = [];
    const off = avoidKeyboard(el, (px) => given.push(px));
    stop = installKeyboard();
    input().focus();
    raise(384);
    expect(given.at(-1)).toBe(330);
    expect(el.style.getPropertyValue("--keyboard-inset")).toBe("330px");
    expect(given).toEqual([...new Set(given)]); // only when it changes
    expect(overlap(el)).toBe("");
    off();
    expect(given.at(-1)).toBe(0);
  });

  test("inside such an element `--keyboard-inset` takes one step, so its content is not restyled by the frame", () => {
    const el = boxTo(714);
    const off = avoidKeyboard(el, () => {});
    stop = installKeyboard();
    const field = input();
    field.focus();
    viewport.set(384);
    const inside = new Set<string>();
    const outside = new Set<string>();
    for (let t = 0; t < 600; t += 16) {
      advance(16);
      inside.add(el.style.getPropertyValue("--keyboard-inset"));
      outside.add(cssVar("--keyboard-inset"));
    }
    expect([...inside].filter(Boolean)).toEqual(["330px"]);
    expect(outside.size).toBeGreaterThan(10);
    field.blur();
    viewport.set(714);
    advance(600);
    expect(el.style.getPropertyValue("--keyboard-inset")).toBe("");
    off();
  });

  test("a page behind a sheet stays as it is while the keyboard is up for the sheet, and as it goes", () => {
    const page = boxTo(714);
    const given: number[] = [];
    const off = avoidKeyboard(page, (px) => given.push(px));
    page.toggleAttribute("inert", true);
    stop = installKeyboard();
    const inSheet = input();
    inSheet.focus();
    raise(384);
    page.toggleAttribute("inert", false); // the sheet closes, taking its field along
    inSheet.remove();
    viewport.set(714);
    advance(32);
    expect(page.hasAttribute("data-keyboard-behind")).toBe(true); // for as long as the keyboard is there
    advance(600);
    expect(page.hasAttribute("data-keyboard-behind")).toBe(false);
    expect(given).toEqual([]);

    // The next time the keyboard is for the page itself.
    input("own", page).focus();
    raise(384);
    expect(given.at(-1)).toBe(330);
    off();
  });

  for (const uses of [true, false]) {
    test(`a bar at the foot of a page only goes up, then only down, ${uses ? "standing on the inset" : "ignoring the inset"}`, () => {
      // A phone with a 34px home indicator.
      const measured = globalThis.getComputedStyle;
      const read = window.getComputedStyle.bind(window);
      globalThis.getComputedStyle = ((el: Element) =>
        (el as HTMLElement).style.position === "fixed"
          ? { paddingBottom: "34px" }
          : read(el)) as typeof getComputedStyle;
      const el = boxTo(714);
      let room = 0;
      const off = avoidKeyboard(el, (px) => (room = px));
      try {
        stop = installKeyboard();
        const insets = new Set<number>();
        const foot = (): number => {
          const inset = parseFloat(el.style.getPropertyValue("--keyboard-safe-bottom") || "34");
          insets.add(inset);
          return room + (uses ? inset : 0);
        };
        const follow = (): number[] => {
          const seen = [foot()];
          for (let t = 0; t < 600; t += 16) {
            advance(16);
            seen.push(foot());
          }
          return seen;
        };
        const field = input();
        field.focus();
        viewport.set(384);
        const up = follow();
        expect(up).toEqual([...up].sort((a, b) => a - b));
        expect(up.at(-1)).toBe(330);
        field.blur();
        viewport.set(714);
        const down = follow();
        expect(down).toEqual([...down].sort((a, b) => b - a));
        expect(down.at(-1)).toBe(uses ? 34 : 0);
        expect([...insets].sort((a, b) => a - b)).toEqual([0, 11.33, 22.67, 34]); // each change restyles the page
      } finally {
        off();
        globalThis.getComputedStyle = measured;
      }
    });
  }

  test("a box that appears while the keyboard is up makes room at once, and all of it goes back", () => {
    stop = installKeyboard();
    const el = input();
    el.focus();
    raise(384);
    const late = boxTo(714);
    const off = avoidKeyboard(late);
    expect(overlap(late)).toBe("330px");
    el.blur();
    viewport.set(714);
    advance(600);
    expect(overlap(late)).toBe("");
    off();
  });

  test("a page that scrolls the window makes no room", () => {
    const el = boxTo(3000);
    const off = avoidKeyboard(el);
    stop = installKeyboard({ scroll: "document" });
    input().focus();
    raise(384);
    expect(overlap(el)).toBe("");
    off();
  });
});

describe("a layout that makes no room", () => {
  // The window really moves here, as Safari's does, and what is on the page moves with it.
  const movable = (
    el: HTMLElement,
    box: { top: number; bottom: number },
    clear: () => number = () => 0,
  ): (() => number) => {
    let y = 0;
    window.scrollTo = ((_x: number, to: number) => {
      y = to;
      Object.defineProperty(window, "scrollY", { value: y, configurable: true });
      window.dispatchEvent(new Event("scroll"));
    }) as typeof window.scrollTo;
    el.getBoundingClientRect = () => ({ top: box.top - clear() - y, bottom: box.bottom - clear() - y }) as DOMRect;
    return () => y;
  };

  test("the window moves up with the keyboard until the field shows, and back down with it", () => {
    stop = installKeyboard();
    const el = input();
    const y = movable(el, { top: 640, bottom: 690 });
    el.focus();
    viewport.set(384);
    const seen: number[] = [];
    for (let t = 0; t < 600; t += 16) {
      advance(16);
      seen.push(y());
    }
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(y()).toBe(690 - 384 + 8);

    el.blur();
    viewport.set(714);
    advance(80);
    expect(y()).toBeGreaterThan(0);
    expect(y()).toBeLessThan(314);
    advance(600);
    expect(y()).toBe(0);
  });

  test("a page that does make room is never moved", () => {
    stop = installKeyboard();
    const el = input();
    const y = movable(el, { top: 640, bottom: 690 }, () => parseFloat(cssVar("--keyboard-inset")) || 0);
    el.focus();
    viewport.set(384);
    for (let t = 0; t < 600; t += 16) {
      advance(16);
      expect(y()).toBe(0);
    }
  });

  test("a field that grew and glides to its new place is measured by its `data-keyboard-field`, which stands there already", () => {
    stop = installKeyboard();
    const composer = document.createElement("div");
    composer.setAttribute("data-keyboard-field", "");
    document.body.append(composer);
    const room = () => parseFloat(cssVar("--keyboard-inset")) || 0;
    movable(composer, { top: 640, bottom: 690 }, room);
    const el = input("a", composer);
    movable(el, { top: 640, bottom: 690 }, room);
    el.focus();
    raise(384);
    const y = movable(el, { top: 640, bottom: 720 }, room);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    expect(y()).toBe(0);
  });

  test("a field its scroll area can bring up is left to the scroll area", () => {
    stop = installKeyboard();
    const list = scroller(document.body, { top: 0, bottom: 714, clientHeight: 714, scrollHeight: 1600 });
    const el = input("a", list);
    const y = movable(el, { top: 640, bottom: 690 });
    el.focus();
    raise(384);
    expect(y()).toBe(0);
  });

  test("not with `reveal: false`, nor when the window is the one that scrolls", () => {
    for (const options of [{ reveal: false }, { scroll: "document" }] as const) {
      const off = installKeyboard(options);
      const el = input();
      const y = movable(el, { top: 640, bottom: 690 });
      el.focus();
      raise(384);
      expect(y()).toBe(0);
      off();
      el.remove();
      viewport.set(714);
    }
  });
});

describe("keeping up with the keyboard", () => {
  test("the rise starts as far along as the keyboard is when the first frame is drawn", () => {
    stop = installKeyboard({ motion: { rise: { duration: 100, curve: [0, 0, 1, 1], lead: 30 } } });
    input().focus();
    advance(16);
    viewport.set(384);
    advance(16);
    expect(parseFloat(cssVar("--keyboard-inset"))).toBeGreaterThan(330 * 0.3);
  });

  test("the iPad's hide-keyboard key is followed at once", () => {
    stop = installKeyboard();
    input().focus();
    raise(384);
    viewport.set(714);
    expect(getKeyboardState().up).toBe(false);
    advance(48);
    expect(parseFloat(cssVar("--keyboard-inset"))).toBeLessThan(330);
  });

  test("a pinch while the keyboard is up is not the keyboard leaving", () => {
    stop = installKeyboard();
    input().focus();
    raise(384);
    viewport.set(192, { pinch: 2 });
    advance(600);
    expect(getKeyboardState()).toEqual({ up: true, height: 330, lift: 330 });
    expect(cssVar("--keyboard-inset")).toBe("330px");
  });
});

describe("putting the keyboard away", () => {
  const touch = (type: string, x: number, y: number, target: Element): void => {
    const e = new Event(type, { bubbles: true });
    Object.defineProperties(e, {
      touches: { value: type === "touchend" ? [] : [{ clientX: x, clientY: y }] },
      pointerType: { value: "touch" },
      pointerId: { value: 1 },
      clientX: { value: x },
      clientY: { value: y },
    });
    target.dispatchEvent(e);
  };

  /** Whether the field has the focus still, once one it is to lose is gone. */
  const keepsFocus = (el: Element): boolean => {
    advance(40);
    return document.activeElement === el;
  };

  test("a tap on empty page blurs the field; a tap on a button or another field does not", () => {
    stop = installKeyboard();
    const el = input();
    const button = document.createElement("button");
    const blank = document.createElement("div");
    document.body.append(button, blank);
    el.focus();
    raise(384);
    touch("pointerdown", 10, 10, button);
    touch("pointerup", 10, 10, button);
    expect(keepsFocus(el)).toBe(true);
    touch("pointerdown", 10, 10, blank);
    touch("pointerup", 11, 11, blank);
    expect(keepsFocus(el)).toBe(false);
  });

  test("a tap that moved is a scroll, not a dismissal", () => {
    stop = installKeyboard();
    const el = input();
    const blank = document.createElement("div");
    document.body.append(blank);
    el.focus();
    raise(384);
    touch("pointerdown", 10, 10, blank);
    touch("pointerup", 10, 80, blank);
    expect(keepsFocus(el)).toBe(true);
  });

  test("`dismissOnTap: false` keeps the keyboard", () => {
    stop = installKeyboard({ dismissOnTap: false });
    const el = input();
    const blank = document.createElement("div");
    document.body.append(blank);
    el.focus();
    raise(384);
    touch("pointerdown", 10, 10, blank);
    touch("pointerup", 10, 10, blank);
    expect(keepsFocus(el)).toBe(true);
  });

  test("a drag down on the page lowers it; a drag sideways does not", () => {
    stop = installKeyboard();
    const el = input();
    const blank = document.createElement("div");
    document.body.append(blank);
    el.focus();
    raise(384);
    touch("touchstart", 100, 100, blank);
    touch("touchmove", 160, 104, blank);
    expect(keepsFocus(el)).toBe(true);
    touch("touchstart", 100, 100, blank);
    touch("touchmove", 104, 160, blank);
    expect(keepsFocus(el)).toBe(false);
  });

  test("a drag down that takes a sheet along leaves the keyboard to it, one that scrolls in the sheet lowers it", () => {
    stop = installKeyboard();
    const el = input();
    const [sheet, list] = [document.createElement("div"), document.createElement("div")];
    sheet.setAttribute("data-keyboard-sheet", "");
    sheet.append(list);
    document.body.append(sheet);
    el.focus();
    raise(384);
    touch("touchstart", 100, 100, list);
    touch("touchmove", 104, 160, list);
    expect(keepsFocus(el)).toBe(true);
    list.scrollTop = 40;
    touch("touchstart", 100, 100, list);
    touch("touchmove", 104, 160, list);
    expect(keepsFocus(el)).toBe(false);
  });

  test("the page sets off before the field loses the focus, and another field that takes it meanwhile keeps it", () => {
    stop = installKeyboard();
    const [el, other] = [input(), input()];
    const blank = document.createElement("div");
    document.body.append(blank);
    const drag = (): void => {
      touch("touchstart", 100, 100, blank);
      touch("touchmove", 104, 160, blank);
    };
    el.focus();
    raise(384);
    drag();
    expect(getKeyboardState().up).toBe(false);
    expect(document.activeElement === el).toBe(true);
    expect(keepsFocus(el)).toBe(false);
    viewport.set(714);
    advance(600);
    expect(cssVar("--keyboard-inset")).toBe("");
    el.focus();
    raise(384);
    drag();
    other.focus();
    expect(keepsFocus(other)).toBe(true);
    advance(600);
    expect(cssVar("--keyboard-inset")).toBe("330px");
  });

  test("the list whose drag lowers the keyboard follows the finger, not its end", () => {
    stop = installKeyboard();
    const list = scroller(document.body, {
      top: 0,
      bottom: 600,
      scrollTop: 1000,
      clientHeight: 600,
      scrollHeight: 1600,
    });
    const other = scroller(document.body, {
      top: 0,
      bottom: 600,
      scrollTop: 1000,
      clientHeight: 600,
      scrollHeight: 1600,
    });
    for (const el of [list, other]) el.setAttribute("data-keyboard-scroll", "");
    const row = document.createElement("p");
    list.append(row);
    input().focus();
    raise(384);
    for (const el of [list, other]) el.scrollTop = 1000;
    touch("touchstart", 100, 100, row);
    touch("touchmove", 104, 160, row);
    list.scrollTop = 940; // what the browser does with the drag
    viewport.set(714);
    advance(600);
    expect(list.scrollTop).toBe(940);
    expect(other.scrollTop).toBe(1600);
  });

  /** A chat's field with words in it, the caret at `at` (or that much selected), and the keyboard up. */
  const typed = (value: string, from: number, to = from): HTMLTextAreaElement => {
    stop = installKeyboard();
    const el = document.createElement("textarea");
    document.body.append(el);
    rects.set(el, { top: 330, bottom: 370 });
    el.focus();
    el.value = value;
    el.setSelectionRange(from, to);
    raise(384);
    return el;
  };

  test("a drag down that starts on the field, or on a button beside it, lowers it as well", () => {
    const el = typed("some words", 10);
    touch("touchstart", 100, 350, el);
    touch("touchmove", 100, 330, el);
    expect(keepsFocus(el)).toBe(true);
    touch("touchmove", 102, 380, el);
    expect(keepsFocus(el)).toBe(false);
    const button = document.createElement("button");
    document.body.append(button);
    el.focus();
    raise(384);
    touch("touchstart", 300, 350, button);
    touch("touchmove", 300, 380, button);
    expect(keepsFocus(el)).toBe(false);
  });

  test("a drag in the field that is after its text does not", () => {
    const down = (el: Element, x: number, wait = 0): void => {
      touch("touchstart", x, 350, el);
      advance(wait);
      touch("touchmove", x, 390, el);
      touch("touchend", x, 390, el);
    };
    // Its text is selected: a handle is dragged.
    let el = typed("some words", 0, 4);
    down(el, 200);
    expect(keepsFocus(el)).toBe(true);
    stop?.();
    // Scrolled down: the drag scrolls it back up.
    el = typed("some words", 10);
    el.scrollTop = 40;
    down(el, 200);
    expect(keepsFocus(el)).toBe(true);
    // Or what scrolls its text, as in an editor.
    el.scrollTop = 0;
    const lines = document.createElement("div");
    lines.setAttribute("data-keyboard-text", "");
    el.replaceWith(lines);
    lines.append(el);
    el.focus();
    lines.scrollTop = 40;
    down(el, 200);
    expect(keepsFocus(el)).toBe(true);
    lines.scrollTop = 0;
    // The finger rested on it first.
    down(el, 200, 600);
    expect(keepsFocus(el)).toBe(true);
    // It selected something on the way.
    touch("touchstart", 200, 350, el);
    document.dispatchEvent(new Event("selectionchange"));
    touch("touchmove", 200, 390, el);
    touch("touchend", 200, 390, el);
    expect(keepsFocus(el)).toBe(true);
    // It took hold of the caret, which has lines to go down to; further along the same drag lowers it.
    el.setSelectionRange(0, 0);
    down(el, 10);
    expect(keepsFocus(el)).toBe(true);
    down(el, 200);
    expect(keepsFocus(el)).toBe(false);
  });

  test("`data-keyboard-keep` keeps it", () => {
    stop = installKeyboard();
    const el = input();
    const keep = document.createElement("div");
    keep.setAttribute("data-keyboard-keep", "");
    document.body.append(keep);
    el.focus();
    raise(384);
    touch("pointerdown", 10, 10, keep);
    touch("pointerup", 10, 10, keep);
    expect(keepsFocus(el)).toBe(true);
    touch("touchstart", 10, 10, keep);
    touch("touchmove", 10, 60, keep);
    expect(keepsFocus(el)).toBe(true);
  });

  test("a field in a page that goes inert is blurred", async () => {
    stop = installKeyboard();
    const page = document.createElement("section");
    document.body.append(page);
    const el = input("a", page);
    el.focus();
    raise(384);
    page.setAttribute("inert", "");
    await Promise.resolve();
    await new Promise((r) => queueMicrotask(() => r(undefined)));
    advance(50);
    expect(keepsFocus(el)).toBe(false);
  });
});

describe("on Android", () => {
  const tag = (content: string): HTMLMetaElement => {
    const el = document.createElement("meta");
    el.name = "viewport";
    el.content = content;
    document.head.append(el);
    return el;
  };
  afterEach(() => document.querySelector("meta[name=viewport]")?.remove());

  test("asks the browser to shrink the page, and takes that back", () => {
    defineNavigator(ANDROID);
    const viewportTag = tag("width=device-width");
    stop = installKeyboard();
    expect(viewportTag.content).toBe("width=device-width, interactive-widget=resizes-content");
    stop();
    expect(viewportTag.content).toBe("width=device-width");
  });

  test("a page that says itself what it wants keeps it, and iOS is never asked", () => {
    defineNavigator(ANDROID);
    const viewportTag = tag("width=device-width, interactive-widget=resizes-visual");
    stop = installKeyboard();
    expect(viewportTag.content).toBe("width=device-width, interactive-widget=resizes-visual");
    stop();
    viewportTag.content = "width=device-width";
    defineNavigator(IPHONE);
    stop = installKeyboard();
    expect(viewportTag.content).toBe("width=device-width");
  });

  test("the browser has shrunk the page: the keyboard is told, and nothing is lifted", () => {
    defineNavigator(ANDROID);
    stop = installKeyboard();
    input().focus();
    layout = 400; // `100dvh` followed the keyboard down
    raise(400);
    expect(getKeyboardState()).toEqual({ up: true, height: 314, lift: 0 });
    expect(cssVar("--keyboard-inset")).toBe("");
    expect(root().hasAttribute("data-keyboard")).toBe(true);
    layout = 714; // the back button: the field keeps the focus
    raise(714);
    expect(getKeyboardState().up).toBe(false);
    expect(root().hasAttribute("data-keyboard")).toBe(false);
  });

  test("a window made lower by the divider of a split screen has no keyboard, and one that comes later is told", () => {
    defineNavigator(ANDROID);
    stop = installKeyboard();
    const el = input();
    el.focus();
    advance(3000); // a slow tablet
    layout = 400;
    raise(400);
    expect(getKeyboardState().up).toBe(true);
    layout = 714;
    raise(714);
    advance(500);
    layout = 322;
    raise(322);
    expect(getKeyboardState().up).toBe(false);
    advance(3000);
    el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    advance(3000);
    layout = 200;
    raise(200);
    expect(getKeyboardState()).toEqual({ up: true, height: 122, lift: 0 });
  });

  test("one that does not know how leaves it to the page", () => {
    defineNavigator(ANDROID);
    stop = installKeyboard();
    input().focus();
    advance(200);
    expect(cssVar("--keyboard-inset")).toBe("");
    raise(400);
    expect(getKeyboardState()).toEqual({ up: true, height: 314, lift: 314 });
  });
});

describe("installing", () => {
  test("a second install on the same root does nothing, and the first can be undone", () => {
    stop = installKeyboard();
    const again = installKeyboard();
    input().focus();
    raise(384);
    again();
    expect(getKeyboardState().up).toBe(true);
    stop();
    expect(cssVar("--keyboard-inset")).toBe("");
    expect(getKeyboardState().up).toBe(false);
    expect(document.querySelector("[aria-hidden]")).toBeNull();
    stop = installKeyboard();
    input("again").focus();
    raise(384);
    expect(getKeyboardState().up).toBe(true);
  });

  test("uninstalled, it no longer reacts", () => {
    stop = installKeyboard();
    stop();
    input().focus();
    raise(384);
    expect(getKeyboardState().up).toBe(false);
  });

  test("`fit` adds the rule that shrinks the page, and removes it", () => {
    stop = installKeyboard({ fit: "#app" });
    expect(document.head.textContent).toContain("#app");
    stop();
    expect(document.head.textContent).not.toContain("#app");
  });

  test("without a visual viewport it does nothing and does not throw", () => {
    Object.defineProperty(window, "visualViewport", { value: null, configurable: true });
    const off = installKeyboard();
    input().focus();
    advance(100);
    expect(getKeyboardState().up).toBe(false);
    off();
  });

  test("tells subscribers when it goes up and down, not on every frame", async () => {
    const { subscribeKeyboard } = await import("./controller");
    let calls = 0;
    const off = subscribeKeyboard(() => void calls++);
    stop = installKeyboard();
    const el = input();
    el.focus();
    raise(384);
    const up = calls;
    expect(up).toBeGreaterThan(0);
    advance(300);
    expect(calls).toBe(up);
    el.blur();
    viewport.set(714);
    advance(600);
    expect(calls).toBeGreaterThan(up);
    off();
  });
});

/** Areas that scroll, clamp and glide, a window that moves, and fields placed in what scrolls. */
describe("attacks on what shows", () => {
  let windowY = 0;
  beforeEach(() => {
    windowY = 0;
    Object.defineProperty(window, "scrollY", { get: () => windowY, configurable: true });
    window.scrollTo = ((_x: number, y: number) => void (windowY = y)) as typeof window.scrollTo;
  });
  const keyboard = (): number => parseFloat(cssVar("--keyboard-inset")) || 0;
  const box = (top: number, bottom: number): DOMRect =>
    ({ top, bottom, left: 0, width: 402, height: bottom - top }) as DOMRect;

  function area(parent: HTMLElement, edges: () => readonly [number, number], content: number, start = 0): HTMLElement {
    const el = document.createElement("div");
    el.style.overflowY = "auto";
    const height = (): number => edges()[1] - edges()[0];
    const clamp = (v: number): number => Math.min(Math.max(0, content - height()), Math.max(0, v));
    let y = start;
    let glide = 0;
    Object.defineProperties(el, {
      scrollTop: {
        get: () => (y = clamp(y)),
        set(v: number) {
          cancelAnimationFrame(glide);
          y = clamp(v);
        },
      },
      clientHeight: { get: height },
      scrollHeight: { get: () => Math.max(content, height()) },
    });
    el.scrollBy = ((by: ScrollToOptions) => {
      const from = el.scrollTop;
      const to = clamp(from + (by.top ?? 0));
      if (by.behavior !== "smooth") return void (el.scrollTop = to);
      cancelAnimationFrame(glide);
      const began = clock.now;
      const go = (): void => {
        const t = Math.min(1, (clock.now - began) / 250);
        y = clamp(from + (to - from) * t);
        if (t < 1) glide = requestAnimationFrame(go);
      };
      glide = requestAnimationFrame(go);
    }) as typeof el.scrollBy;
    el.getBoundingClientRect = () => box(edges()[0] - windowY, edges()[1] - windowY);
    parent.append(el);
    return el;
  }
  /** A page that gives way to the keyboard. */
  const page = (): readonly [number, number] => [0, layout - keyboard()];

  function place(el: HTMLElement, within: HTMLElement | undefined, top: number, height = 40): void {
    el.getBoundingClientRect = () => {
      const moved = parseFloat(el.style.transform.replace("translateY(", "")) || 0;
      const at = moved + (within ? within.getBoundingClientRect().top + top - within.scrollTop : top - windowY);
      return box(at, at + height);
    };
  }
  const shows = (el: HTMLElement): readonly [number, number] => {
    const { top, bottom } = el.getBoundingClientRect();
    return [Math.round(top), Math.round(bottom)];
  };
  const type = (el: HTMLElement): void => void el.dispatchEvent(new Event("input", { bubbles: true }));
  /** The top of the element, frame by frame. */
  const watch = (el: HTMLElement, ms = 600): number[] => {
    const seen: number[] = [];
    for (let t = 0; t < ms; t += 16) {
      advance(16);
      seen.push(shows(el)[0]);
    }
    return seen;
  };

  test("the field before, scrolled out at the top, comes to rest under a sticky title bar, not behind it", () => {
    stop = installKeyboard();
    const form = area(document.body, page, 2000, 600);
    const bar = document.createElement("header");
    bar.style.position = "sticky";
    bar.getBoundingClientRect = () => box(0, 52);
    form.append(bar);
    const hit = document.elementsFromPoint;
    document.elementsFromPoint = (_x, y) => (y < 52 ? [bar, form] : [form]);
    const low = input("low", form);
    const high = input("high", form);
    place(low, form, 800);
    place(high, form, 300);
    low.focus();
    raise(384);
    high.focus();
    advance(600);
    document.elementsFromPoint = hit;
    expect(shows(high)).toEqual([68, 108]);
  });

  test("a wrapper with no room for all of it gives way to the field in it", () => {
    stop = installKeyboard();
    const form = area(document.body, page, 1600, 300);
    const card = document.createElement("div");
    card.setAttribute("data-keyboard-field", "");
    form.append(card);
    place(card, form, 400, 420);
    const el = input("foot", card);
    place(el, form, 770);
    el.focus();
    raise(384);
    expect(shows(el)).toEqual([328, 368]);
  });

  test("a field in a bar that sticks does not make the rows scroll, on focus or while typing", () => {
    stop = installKeyboard();
    for (const edge of ["top", "bottom"] as const) {
      const rows = area(document.body, page, 3000, 1000);
      const bar = document.createElement("div");
      bar.style.position = "sticky";
      bar.style[edge] = "0px";
      const height = 52;
      const at = (): number => (edge === "top" ? 0 : page()[1] - height);
      bar.getBoundingClientRect = () => box(at(), at() + height);
      rows.append(bar);
      const el = input(edge, bar);
      el.getBoundingClientRect = () => box(at() + 6, at() + 46);
      el.focus();
      raise(384);
      for (let i = 0; i < 20; i++) type(el);
      advance(100);
      expect(rows.scrollTop).toBe(1000);
      el.blur();
      viewport.set(714);
      advance(600);
      rows.remove();
    }
  });

  test("a field among the rows of a chat at its end is not carried away by it", () => {
    stop = installKeyboard();
    const chat = area(document.body, page, 2000, 1286);
    chat.setAttribute("data-keyboard-scroll", "end");
    const el = input("inline", chat);
    place(el, chat, 1400);
    el.focus();
    viewport.set(384);
    expect(new Set(watch(el))).toEqual(new Set([114]));
  });

  test("no room made: from a low field to a high one takes the pan back", () => {
    stop = installKeyboard();
    const low = input("low");
    const high = input("high");
    place(low, undefined, 640, 50);
    place(high, undefined, 100);
    low.focus();
    raise(384);
    expect(shows(low)[1]).toBeLessThanOrEqual(384);
    high.focus();
    advance(600);
    expect(shows(high)).toEqual([100, 140]);
  });

  test("no room made: a keyboard that got lower still counts", () => {
    stop = installKeyboard();
    const low = input("low");
    const high = input("high");
    place(low, undefined, 640, 50);
    place(high, undefined, 100);
    high.focus();
    raise(334);
    raise(384);
    low.focus();
    advance(600);
    expect(shows(low)[1]).toBeLessThanOrEqual(384);
  });

  test("from a field in a sheet straight to one on the page behind it: the page makes room", () => {
    const behind = document.createElement("div");
    behind.getBoundingClientRect = () => box(0, 714);
    behind.toggleAttribute("inert", true);
    document.body.append(behind);
    let room = 0;
    const off = avoidKeyboard(behind, (px) => (room = px));
    stop = installKeyboard();
    const composer = input("composer", behind);
    composer.getBoundingClientRect = () => box(660 - room - windowY, 704 - room - windowY);
    const inSheet = input("sheet");
    inSheet.focus();
    raise(384);
    expect(room).toBe(0);
    behind.toggleAttribute("inert", false);
    composer.focus();
    advance(600);
    expect([room, windowY]).toEqual([330, 0]);
    off();
  });

  test("areas inside one another share the way instead of each going all of it", () => {
    stop = installKeyboard();
    const outer = area(document.body, page, 2000);
    const inner = area(outer, () => [100 - outer.scrollTop, 700 - outer.scrollTop], 1500);
    const el = input("nested", inner);
    place(el, inner, 450);
    el.focus();
    viewport.set(384);
    const seen = watch(el);
    expect(Math.min(...seen)).toBe(seen.at(-1)!);
    expect(shows(el)[1]).toBeLessThanOrEqual(384);
  });

  test("an area the keyboard does not reach stays as it is", () => {
    stop = installKeyboard();
    const list = area(document.body, () => [60, 360], 1500, 400);
    const el = input("above", list);
    place(el, list, 600);
    el.focus();
    raise(384);
    expect(list.scrollTop).toBe(400);
  });

  test("a form left while the keyboard rises stops moving", () => {
    stop = installKeyboard();
    const form = area(document.body, () => [0, 660 - keyboard()], 1200, 500);
    const last = input("last", form);
    place(last, form, 1150);
    const outside = input("outside");
    outside.getBoundingClientRect = () => box(665 - keyboard(), 709 - keyboard());
    last.focus();
    viewport.set(384);
    advance(48);
    const left = form.scrollTop;
    outside.focus();
    advance(600);
    expect(form.scrollTop).toBe(left);
  });

  test("whichever field is typed in after any run of switches, it shows", () => {
    let seed = 3;
    const random = (n: number): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
    for (let run = 0; run < 100; run++) {
      document.body.innerHTML = "";
      viewport.set(714);
      const off = installKeyboard();
      const form = area(document.body, page, 1400, 686);
      form.setAttribute("data-keyboard-scroll", "");
      const fields = [690, 800, 900, 1000, 1100, 1200, 1300].map((top, i) => {
        const el = input(`f${i}`, form);
        place(el, form, top);
        return el;
      });
      fields[random(7)]!.focus();
      viewport.set(384);
      for (let i = 0; i < 6; i++) {
        advance(random(30) * 16);
        fields[random(7)]!.focus();
        if (random(2)) viewport.set(344 + random(3) * 30);
      }
      advance(900);
      const [top, bottom] = shows(document.activeElement as HTMLElement);
      off();
      expect(top).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeLessThanOrEqual(viewport.height);
    }
  });

  test("pinched in, typing leaves the window where the person put it", () => {
    stop = installKeyboard();
    const el = input();
    place(el, undefined, 200);
    el.focus();
    raise(384);
    viewport.set(192, { pinch: 2, offsetTop: 150 });
    windowY = 40;
    type(el);
    expect(windowY).toBe(40);
  });

  describe("what takes the caret out of view without typing", () => {
    // happy-dom's observer never calls; this one does when the test says that something moved.
    const watched = new Set<() => void>();
    const moved = (): void => watched.forEach((tell) => tell());
    let observer: typeof IntersectionObserver;
    let margin = "";
    beforeEach(() => {
      watched.clear();
      observer = globalThis.IntersectionObserver;
      globalThis.IntersectionObserver = class {
        constructor(
          readonly tell: () => void,
          options: IntersectionObserverInit,
        ) {
          margin = options.rootMargin ?? "";
        }
        observe(): void {
          watched.add(this.tell);
        }
        disconnect(): void {
          watched.delete(this.tell);
        }
      } as unknown as typeof IntersectionObserver;
    });
    afterEach(() => void (globalThis.IntersectionObserver = observer));

    const touch = (type: string, clientY: number, target: Element): void => {
      const touches = type === "touchend" ? [] : [{ clientX: 100, clientY }];
      target.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { touches }));
    };
    const select = (): void => void document.dispatchEvent(new Event("selectionchange"));

    /** Scrolls as someone else would. */
    const scrollTo = (area: HTMLElement, top: number): void => {
      area.scrollTop = top;
      area.dispatchEvent(new Event("scroll"));
    };

    /** A form with a field at `at.top` of its content, focused, the keyboard up. */
    const typing = (): { form: HTMLElement; el: HTMLInputElement; at: { top: number } } => {
      stop = installKeyboard({ dismissOnDrag: false });
      const form = area(document.body, page, 3000);
      const at = { top: 200 };
      const el = input("field", form);
      el.getBoundingClientRect = () => {
        const top = form.getBoundingClientRect().top + at.top - form.scrollTop;
        return box(top, top + 40);
      };
      el.focus();
      raise(384);
      advance(1200);
      return { form, el, at };
    };

    test("a message that appears above the field: it is brought back above the keyboard", () => {
      const { el, at } = typing();
      expect(margin).toBe("0px 0px -330px 0px");
      expect(shows(el)).toEqual([200, 240]);
      at.top = 500;
      moved();
      expect(shows(el)).toEqual([328, 368]);
    });

    test("scrolled away by hand, the field is left there until the person comes back to it", () => {
      const { form, el } = typing();
      touch("touchstart", 300, form);
      scrollTo(form, 900);
      moved();
      touch("touchend", 200, form);
      moved();
      expect(form.scrollTop).toBe(900);
      select();
      expect(shows(el)[0]).toBeGreaterThanOrEqual(0);
    });

    test("scrolled by VoiceOver or a trackpad, which no touch tells of, it is let be as well", () => {
      const { form } = typing();
      advance(1000);
      scrollTo(form, 900);
      moved();
      advance(400);
      expect(form.scrollTop).toBe(900);
    });

    test("iOS scrolls on by itself after the caret moved: once it is done the caret is brought back", () => {
      const { form, el } = typing();
      select();
      for (const top of [60, 120, 400, 700]) {
        advance(48);
        scrollTo(form, top);
      }
      expect(form.scrollTop).toBe(700);
      advance(200);
      expect(shows(el)[0]).toBeGreaterThanOrEqual(0);
      expect(shows(el)[1]).toBeLessThanOrEqual(384);
    });

    test("a caret moved under the finger moves the page only once the finger is up", () => {
      const { form, el, at } = typing();
      touch("touchstart", 220, el);
      touch("touchmove", 190, el);
      at.top = 500;
      select();
      expect(form.scrollTop).toBe(0);
      touch("touchend", 190, el);
      expect(shows(el)).toEqual([328, 368]);
    });

    test("on the way to another field the glide is not cut short", () => {
      const { form } = typing();
      const next = input("next", form);
      place(next, form, 900);
      next.focus();
      const seen = watch(next, 300);
      const again = new Set<number>();
      form.scrollTop = 0;
      next.blur();
      next.focus();
      for (let i = 0; i < 20; i++) {
        moved();
        select();
        advance(16);
        again.add(next.getBoundingClientRect().top);
      }
      expect(seen.at(-1)).toBe(328);
      expect(again.size).toBeGreaterThan(8);
    });

    test("nothing is watched once the keyboard is down", () => {
      const { el } = typing();
      expect(watched.size).toBe(1);
      el.blur();
      viewport.set(714);
      advance(600);
      expect(watched.size).toBe(0);
    });
  });

  test("a page behind a dialog that hides it with aria-hidden stays as it is", () => {
    const behind = document.createElement("div");
    behind.getBoundingClientRect = () => box(0, 714);
    behind.setAttribute("aria-hidden", "true");
    document.body.append(behind);
    let room = 0;
    const off = avoidKeyboard(behind, (px) => (room = px));
    stop = installKeyboard();
    input("in-dialog").focus();
    raise(384);
    expect(room).toBe(0);
    off();
  });
});

describe("drawn by the browser", () => {
  interface Slide {
    readonly el: HTMLElement;
    readonly from: string;
    readonly to: string;
    readonly end: () => void;
    cancelled: boolean;
    readonly cancel: () => void;
    /** Where it was moved on to. */
    readonly movedTo: () => number | undefined;
    /** How long it stands at its start. */
    readonly hold: number;
    /** When it began, by the clock. */
    readonly began: () => number | undefined;
  }
  let slides: Slide[] = [];
  let width: PropertyDescriptor | undefined;
  beforeEach(() => {
    slides = [];
    width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", { value: 402, configurable: true });
    Object.assign(HTMLElement.prototype, { checkVisibility: () => true, getAnimations: () => [] });
    type Frame = { transform?: string; translate?: string; offset?: number };
    setAnimate(function (
      this: HTMLElement,
      frames: Frame[],
      { fill, duration = 0 }: { fill?: string; duration?: number } = {},
    ) {
      let end = (): void => {};
      let fail: (reason: Error) => void = () => {};
      const finished = new Promise<void>((resolve, reject) => {
        end = resolve;
        fail = reject;
      });
      // Until one that only fills forwards begins, the page's own thread has the part, by its style.
      const first =
        fill === "forwards" ? (frames[0]!.transform ? this.style : { translate: this.style.translate }) : frames[0]!;
      const [from = "", to = ""] = [first, frames.at(-1)!].map(
        (frame) => (frame as Frame).transform ?? frame.translate,
      );
      let moved: number | undefined;
      const animation = {
        startTime: undefined as number | undefined,
        get currentTime(): number {
          return moved ?? clock.now - (this.startTime ?? clock.now);
        },
        set currentTime(to: number) {
          moved = to;
        },
      };
      const slide: Slide = {
        el: this,
        from,
        to,
        end,
        cancelled: false,
        cancel: () => {
          slide.cancelled = true;
          fail(new Error("cancelled"));
        },
        hold: (frames[1]?.offset ?? 0) * duration,
        movedTo: () => moved,
        began: () => animation.startTime,
      };
      slides.push(slide);
      return Object.assign(animation, { finished, cancel: slide.cancel });
    });
  });
  afterEach(() => {
    stop();
    setAnimate(undefined);
    if (width) Object.defineProperty(HTMLElement.prototype, "offsetWidth", width);
    Reflect.deleteProperty(globalThis, "KeyframeEffect");
    for (const name of ["checkVisibility", "getAnimations"]) Reflect.deleteProperty(HTMLElement.prototype, name);
  });

  /** A chat: rows that rest at their end, a bar under them, both in a page that makes room. */
  const chat = () => {
    stop = installKeyboard();
    let room = 0;
    const at = (el: HTMLElement, top: () => number, height: () => number): void => {
      el.getBoundingClientRect = () => ({ top: top(), bottom: top() + height(), height: height() }) as DOMRect;
    };
    const page = document.createElement("main");
    const list = document.createElement("div");
    const rows = document.createElement("div");
    const bar = document.createElement("form");
    const title = document.createElement("header");
    [rows.id, bar.id, title.id] = ["rows", "bar", "title"];
    document.body.append(page);
    page.append(title, list, bar);
    list.append(rows);
    list.style.overflowY = "auto";
    list.setAttribute("data-keyboard-scroll", "end");
    let scrolledTo = 1400;
    Object.defineProperties(list, {
      clientHeight: { get: () => 600 - room },
      scrollHeight: { value: 2000 },
      scrollTop: {
        configurable: true,
        get: () => (scrolledTo = Math.min(scrolledTo, 1400 + room)),
        set: (v: number) => void (scrolledTo = Math.max(0, Math.min(v, 1400 + room))),
      },
    });
    at(page, () => 0, () => 714 - room); // prettier-ignore
    at(title, () => 0, () => 53); // prettier-ignore
    at(list, () => 53, () => 600 - room); // prettier-ignore
    at(rows, () => 53 - list.scrollTop, () => 2000); // prettier-ignore
    at(bar, () => 653 - room, () => 61); // prettier-ignore
    const field = input("say", bar);
    at(field, () => 660 - room, () => 40); // prettier-ignore
    const outer = document.createElement("div");
    at(outer, () => 0, () => 714); // prettier-ignore
    avoidKeyboard(outer, (px) => (room = px));
    return { outer, list, rows, bar, field, title, room: () => room };
  };
  const px = (transform: string): number => parseFloat(transform.slice("translateY(".length));
  const landed = async (): Promise<void> => {
    for (const s of slides.filter((s) => !s.cancelled)) s.end();
    await new Promise((done) => real.setTimeout(done, 0));
  };

  test("the way up: laid out as before, what moves slides, and the page makes its room at the end", async () => {
    const { field, title, room } = chat();
    field.focus();
    viewport.set(384);
    expect(slides.map((s) => [s.el.id, s.from, s.to])).toEqual([
      ["rows", "translateY(0px)", "translateY(-330px)"],
      ["bar", "translateY(0px)", "translateY(-330px)"],
    ]);
    expect(slides.map((s) => s.el.id)).not.toContain(title.id);
    expect(room()).toBe(0);
    expect(field.style.caretColor).toBe("transparent");
    expect(getKeyboardState()).toEqual({ up: true, height: 330, lift: 330 });
    advance(32); // it styles all anew, so the first picture goes out before it
    expect(root().getAttribute("data-keyboard-gliding")).toBe("up");
    await landed();
    expect(root().hasAttribute("data-keyboard-gliding")).toBe(false);
    expect(room()).toBe(330);
    expect(cssVar("--keyboard-inset")).toBe("330px");
    expect(field.style.caretColor).toBe("");
    expect(slides.every((s) => s.cancelled)).toBe(true);
  });

  test("the way up is looked at once, where it ends: each look lays out the whole page", async () => {
    const { field } = chat();
    const values: string[] = [];
    const { setProperty } = root().style;
    root().style.setProperty = function (name: string, value: string) {
      if (name === "--keyboard-inset") values.push(value);
      setProperty.call(this, name, value);
    };
    try {
      field.focus();
      viewport.set(384);
      expect(values).toEqual(["330px"]);
    } finally {
      root().style.setProperty = setProperty;
    }
  });

  test("the page keeps its own values through all of it, so that what is in it is not restyled for the looks", async () => {
    const { field, outer } = chat();
    const values: string[] = [];
    const { setProperty, removeProperty } = outer.style;
    outer.style.setProperty = function (name: string, value: string) {
      if (name === "--keyboard-inset") values.push(value);
      setProperty.call(this, name, value);
    };
    outer.style.removeProperty = function (name: string) {
      if (name === "--keyboard-inset") values.push("");
      return removeProperty.call(this, name);
    };
    field.focus();
    viewport.set(384);
    await landed();
    const up = ["330px", "", "330px"]; // for the look, back, and once it has landed
    expect(values).toEqual(up);
    field.blur();
    advance(16);
    await landed();
    expect(values).toEqual([...up, ""]);
  });

  test("the root's variables, which style the whole document anew, wait until the page is at rest", async () => {
    stop = installKeyboard();
    const page = document.createElement("main");
    const [front, back] = [document.createElement("section"), document.createElement("section")];
    page.append(back, front);
    document.body.append(page);
    page.getBoundingClientRect = () => ({ top: 0, bottom: 714, height: 714 }) as DOMRect;
    const rests: boolean[] = [];
    const off = avoidKeyboard(page, (_px, isAtRest) => rests.push(isAtRest), () => front); // prettier-ignore
    const field = input("say", front);
    const own = (el: HTMLElement): string => el.style.getPropertyValue("--keyboard-inset");
    field.focus();
    viewport.set(384);
    expect([cssVar("--keyboard-inset"), own(page), own(back), own(front)]).toEqual(["", "", "", ""]);
    await landed();
    advance(600);
    expect([cssVar("--keyboard-inset"), own(front)]).toEqual(["330px", "330px"]);
    expect(rests.at(-1)).toBe(true);
    field.blur();
    advance(0);
    // Taken away already it would have the root's, which are still there.
    expect([cssVar("--keyboard-inset"), own(front)]).toEqual(["330px", "0px"]);
    await landed();
    advance(600);
    expect([cssVar("--keyboard-inset"), own(front)]).toEqual(["", ""]);
    off();
  });

  test("looked at as the finger comes down, it is not looked at again as the keyboard comes, unless it has changed since", async () => {
    const { bar, field, room } = chat();
    field.focus();
    viewport.set(384);
    await landed();
    const again = async (between: () => void): Promise<number> => {
      field.blur();
      advance(16);
      await landed();
      advance(600);
      slides = [];
      field.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", pointerId: 1 }));
      advance(16);
      expect([room(), cssVar("--keyboard-inset"), slides.length]).toEqual([0, "", 0]);
      between();
      let looks = 0;
      const { setProperty } = root().style;
      root().style.setProperty = (name: string, value: string) => {
        if (name === "--keyboard-inset") looks++;
        setProperty.call(root().style, name, value);
      };
      field.focus();
      viewport.set(384);
      Reflect.deleteProperty(root().style, "setProperty");
      expect(slides.map((s) => s.el.id)).toEqual(["rows", "bar"]);
      await landed();
      expect(room()).toBe(330);
      return looks;
    };
    expect(await again(() => {})).toBe(0);
    const grown = (): void => {
      bar.getBoundingClientRect = () => ({ top: 633 - room(), bottom: 714 - room(), height: 81 }) as DOMRect;
    };
    expect(await again(grown)).toBe(1);
  });

  test("the way down: the page has its whole height at once, and what moves slides from where it was", async () => {
    const { bar, field, room } = chat();
    field.focus();
    viewport.set(384);
    await landed();
    slides = [];
    expect(bar.style.willChange).toBe("opacity"); // its layer is kept for the way back
    field.blur();
    advance(16);
    expect(root().getAttribute("data-keyboard-gliding")).toBe("down");
    expect(room()).toBe(0);
    expect(slides.map((s) => [s.el.id, s.to])).toEqual([
      ["rows", "translateY(0px)"],
      ["bar", "translateY(0px)"],
    ]);
    // Not from where it was: the keyboard is on its way by the time iOS draws the page again, and it joins that there.
    for (const s of slides) {
      expect(px(s.from)).toBeGreaterThan(-330);
      expect(px(s.from)).toBeLessThan(-100);
    }
    await landed();
    expect(bar.style.willChange).toBe("");
    expect(cssVar("--keyboard-inset")).toBe("");
  });

  test("a window that iOS scrolls as the page is laid out for the way down is put back before anything is measured", async () => {
    let windowY = 72;
    Object.defineProperty(window, "scrollY", { get: () => windowY, configurable: true });
    window.scrollTo = ((_x: number, y: number) => void (windowY = y)) as typeof window.scrollTo;
    setBleed({ top: 72, bottom: 145 });
    try {
      const { title, bar, field } = chat();
      for (const el of [title, bar]) {
        const inWindow = el.getBoundingClientRect.bind(el);
        el.getBoundingClientRect = () => {
          const { top, bottom, height } = inWindow();
          return { top: top + 72 - windowY, bottom: bottom + 72 - windowY, height } as DOMRect;
        };
      }
      field.focus();
      viewport.set(384);
      await landed();
      slides = [];
      field.blur();
      const { removeProperty } = root().style;
      root().style.removeProperty = function (name: string) {
        windowY = 72 + 145;
        return removeProperty.call(this, name);
      };
      advance(16);
      root().style.removeProperty = removeProperty;
      expect(windowY).toBe(72);
      expect(slides.map((s) => s.el.id)).toEqual(["rows", "bar"]);
      expect(slides.map((s) => s.to)).toEqual(["translateY(0px)", "translateY(0px)"]);
      for (const s of slides) expect(px(s.from)).toBeGreaterThan(-330);
    } finally {
      setBleed({ top: 0, bottom: 0 });
    }
  });

  test("put away while the field in it keeps the focus, an area stays where it is scrolled to", async () => {
    const { list, rows } = chat();
    const line = input("line", rows);
    line.getBoundingClientRect = () => {
      const top = rows.getBoundingClientRect().top + 1950;
      return { top, bottom: top + 20, height: 20 } as DOMRect;
    };
    line.focus();
    viewport.set(384);
    await landed();
    viewport.set(714);
    advance(400);
    await landed();
    expect(cssVar("--keyboard-inset")).toBe("");
    expect(list.scrollTop).toBe(1400);
  });

  test("the way down stands at its start until iOS draws again after the field has lost the focus", async () => {
    const { field } = chat();
    field.focus();
    viewport.set(384);
    await landed();
    slides = [];
    let had: (number | undefined)[] = [];
    field.addEventListener("blur", () => (had = slides.map((s) => s.movedTo())));
    const at = { bubbles: true, pointerType: "touch", pointerId: 1, clientX: 100, clientY: 200 };
    document.body.dispatchEvent(new PointerEvent("pointerdown", at));
    document.body.dispatchEvent(new PointerEvent("pointerup", at));
    expect(document.activeElement).toBe(field);
    advance(16);
    advance(16);
    expect(document.activeElement).not.toBe(field);
    expect(had).toEqual([undefined, undefined]);
    advance(32);
    expect(slides.map((s) => s.movedTo())).toEqual([952, 952]); // half a frame and the keyboard's own 40 ms before the end of its wait
  });

  test("the way down goes by the clock of the keyboard, however late the page gets to it", async () => {
    const { field } = chat();
    field.focus();
    viewport.set(384);
    await landed();
    slides = [];
    const lostAt = clock.now;
    field.blur();
    // The page was busy as the timer was due.
    clock.now += 40;
    advance(0);
    expect(slides.map((s) => s.began())).toEqual([lostAt + 40, lostAt + 40]);
  });

  test("a field taken off the page with the focus in it: down at once, though Safari tells of no focus lost", async () => {
    const { field } = chat();
    field.focus();
    viewport.set(384);
    await landed();
    slides = [];
    const lostAt = clock.now;
    const hush = (e: Event): void => e.stopImmediatePropagation();
    window.addEventListener("focusout", hush, true);
    field.remove();
    window.removeEventListener("focusout", hush, true);
    await Promise.resolve();
    advance(0);
    expect(slides.length).toBeGreaterThan(0);
    for (const s of slides) expect(s.began()).toBe(lostAt + 40);
  });

  describe("a tap on a field", () => {
    const finger = (type: string, el: Element): void => {
      const at = { clientX: 100, clientY: 680 };
      const touches = type === "touchend" ? [] : [at];
      const e = new Event(type, { bubbles: true, cancelable: true });
      el.dispatchEvent(Object.assign(e, { touches, changedTouches: [at] }));
    };
    /** The focus is iOS's only if the page has not taken it. */
    const tap = (el: HTMLInputElement): "page" | "iOS" => {
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", pointerId: 1 }));
      finger("touchstart", el);
      advance(48);
      finger("touchend", el);
      if (document.activeElement === el) return "page";
      el.focus();
      return "iOS";
    };
    const down = async (el: HTMLElement): Promise<void> => {
      el.blur();
      advance(16);
      viewport.set(714);
      await landed();
      advance(600);
      slides = [];
    };
    /** Up once: from then on the page knows how high the keyboard is. */
    const known = async () => {
      const parts = chat();
      tap(parts.field);
      advance(112);
      viewport.set(384);
      await landed();
      await down(parts.field);
      return parts;
    };

    test("empty, it gets the focus from the page, which is on its way before iOS tells of the keyboard", async () => {
      const { field, room } = await known();
      const at = clock.now;
      expect(tap(field)).toBe("page");
      advance(16);
      expect(slides.map((s) => s.el.id)).toEqual(["rows", "bar"]);
      expect(slides[0]!.began()).toBe(clock.now);
      expect(getKeyboardState().up).toBe(false); // that only iOS can say
      advance(at + 48 + 112 - clock.now);
      viewport.set(384);
      expect(getKeyboardState().up).toBe(true);
      expect(slides).toHaveLength(2);
      await landed();
      expect(room()).toBe(330);
    });

    test("it stands at its start until iOS tells of the keyboard, however long that takes, and sets off then", async () => {
      const { field } = await known();
      for (const after of [60, 112, 300]) {
        tap(field);
        const at = clock.now;
        advance(16);
        const moves = [...slides];
        expect(moves).toHaveLength(2);
        const began = moves[0]!.began()!;
        advance(at + after - clock.now);
        for (const s of moves) {
          expect(s.hold).toBeGreaterThan(clock.now - began);
          expect(s.movedTo()).toBeUndefined();
        }
        viewport.set(384);
        for (const s of moves) expect(s.movedTo()).toBeCloseTo(s.hold);
        await landed();
        await down(field);
      }
    });

    test("it is let go before the rest of the page hears of the keyboard", async () => {
      const { subscribeKeyboard } = await import("./controller");
      const { field } = await known();
      tap(field);
      advance(112);
      const [slide] = slides;
      let movedTo: number | undefined;
      const stop = subscribeKeyboard(() => (movedTo = slide!.movedTo()));
      viewport.set(384);
      stop();
      expect(movedTo).toBeCloseTo(slide!.hold);
    });

    /** What Safari tells of the place under the finger. */
    const tells = (told: () => { offsetNode: Node; offset: number } | null): void => {
      Object.assign(document, { caretPositionFromPoint: told });
    };
    afterEach(() => void Reflect.deleteProperty(document, "caretPositionFromPoint"));

    test("with text the page puts the caret where the finger was, and is on its way as with none", async () => {
      const { field } = await known();
      field.value = "Tide and time";
      field.setSelectionRange(0, 0);
      tells(() => ({ offsetNode: field, offset: 11 }));
      expect(tap(field)).toBe("page");
      expect([field.selectionStart, field.selectionEnd]).toEqual([13, 13]);
      advance(16);
      expect(slides.map((s) => s.el.id)).toEqual(["rows", "bar"]);
    });

    test("with text it is left to iOS where Safari does not tell the place", async () => {
      const { field } = await known();
      field.value = "Tide";
      for (const told of [null, { offsetNode: document.body, offset: 1 }]) {
        tells(() => told);
        expect(tap(field)).toBe("iOS");
        advance(32);
        expect(slides).toEqual([]);
        field.blur();
        advance(600);
        slides = [];
      }
    });

    test("an editor with text is not looked at before the tap has put its caret", async () => {
      const { rows } = await known();
      const area = scroller(rows.ownerDocument.body, { top: 0, bottom: 714, clientHeight: 714, scrollHeight: 3000 });
      area.setAttribute("data-keyboard-text", "");
      const editor = document.createElement("textarea");
      editor.value = "Tide";
      rects.set(editor, { top: 600, bottom: 660 });
      area.append(editor);
      // A look at the way up scrolls what the field is in, and back again.
      const written: number[] = [];
      let top = 0;
      Object.defineProperty(area, "scrollTop", { get: () => top, set: (to: number) => void written.push((top = to)) });
      area.scrollBy = ((by: ScrollToOptions) => void written.push(by.top ?? 0)) as typeof area.scrollBy;
      editor.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", pointerId: 1 }));
      advance(32);
      expect(written).toEqual([]);
    });

    test("no keyboard comes, as with one on the table: the page goes back, and waits the next time", async () => {
      const { field, room } = await known();
      tap(field);
      advance(16);
      expect(slides).toHaveLength(2);
      advance(400);
      await landed();
      advance(600);
      expect([room(), root().hasAttribute("data-keyboard")]).toEqual([0, false]);
      field.blur();
      advance(600);
      slides = [];
      tap(field);
      advance(32);
      expect(slides).toEqual([]);
    });
  });

  test("turned round half way, it goes on from there and never lands twice", async () => {
    const { field, room } = chat();
    field.focus();
    viewport.set(384);
    const up = slides;
    slides = [];
    field.blur();
    advance(16);
    expect(up.every((s) => s.cancelled)).toBe(true);
    await landed();
    expect(room()).toBe(0);
    expect(cssVar("--keyboard-inset")).toBe("");
  });

  /** An animation of the app's on a part, of these properties. */
  const animated = (...properties: string[]): Animation[] => {
    class Effect {
      getKeyframes = (): unknown[] => [
        {
          offset: 0,
          easing: "linear",
          composite: "auto",
          ...Object.fromEntries(properties.map((name) => [name, "0"])),
        },
      ];
    }
    Object.assign(globalThis, { KeyframeEffect: Effect });
    return [{ effect: new Effect() }] as unknown as Animation[];
  };

  test("a part that something else sizes is left to the move by the frame, which starts where it is seen", async () => {
    const { bar, field, room } = chat();
    bar.getAnimations = () => animated("height");
    field.focus();
    viewport.set(384);
    expect(slides.length).toBe(0);
    advance(600);
    expect(room()).toBe(330);
    field.blur();
    expect(slides.length).toBe(0);
    expect(room()).toBe(330);
    advance(600);
    expect(room()).toBe(0);
  });

  test("what a scroll moves stands still by itself, and the parts in it slide all the same", () => {
    const { bar, field } = chat();
    const [way] = animated("transform") as [Animation];
    Object.assign(way.effect!, { target: bar.parentElement });
    Object.assign(way, { timeline: {} });
    Object.assign(document, { getAnimations: () => [way] });
    try {
      field.focus();
      viewport.set(384);
      expect(slides.map((s) => s.el.id)).toEqual(["rows", "bar"]);
    } finally {
      Reflect.deleteProperty(document, "getAnimations");
    }
  });

  test("a talk that glides after its last words by `translate` slides with the keyboard, and by no more than that", () => {
    const { rows, bar, field } = chat();
    const [way] = animated("translate") as [Animation];
    Object.assign(way.effect!, { target: rows });
    rows.getAnimations = () => [way];
    // It goes on while the page is measured: 1px with each look.
    let left = 40;
    const atRest = rows.getBoundingClientRect.bind(rows);
    rows.getBoundingClientRect = () => {
      rows.style.setProperty("translate", `0px ${--left}px`);
      const { top, bottom, height } = atRest();
      return { top: top + left, bottom: bottom + left, height } as DOMRect;
    };
    Object.assign(document, { getAnimations: () => [way] });
    const computed = globalThis.getComputedStyle;
    globalThis.getComputedStyle = ((el: HTMLElement) =>
      el === rows ? { translate: `0px ${left}px` } : computed(el)) as typeof getComputedStyle;
    try {
      field.focus();
      viewport.set(384);
      expect(slides.map((s) => [s.el.id, s.from, s.to])).toEqual([
        [rows.id, "translateY(0px)", "translateY(-330px)"],
        [bar.id, "translateY(0px)", "translateY(-330px)"],
      ]);
    } finally {
      globalThis.getComputedStyle = computed;
      Reflect.deleteProperty(document, "getAnimations");
    }
  });

  test("in a page that is being left all goes down with the keyboard", async () => {
    const { rows, bar, field, room } = chat();
    const page = bar.closest("main")!;
    field.focus();
    viewport.set(384);
    await landed();
    slides = [];
    const [way] = animated("transform") as [Animation];
    Object.assign(way.effect!, { target: page });
    page.getAnimations = () => [way];
    page.style.transform = "matrix(1, 0, 0, 1, 120, 0)";
    Object.defineProperty(page, "offsetHeight", { get: () => 714 - room() });
    Object.assign(document, { getAnimations: () => [way] });
    try {
      field.blur();
      viewport.set(714);
      expect(slides.map((s) => s.el.id)).toEqual([rows.id, bar.id]);
    } finally {
      Reflect.deleteProperty(document, "getAnimations");
    }
  });

  test("once another page is in front, what is told on the way down is for both", async () => {
    stop = installKeyboard();
    const page = document.createElement("main");
    const [left, next] = [document.createElement("section"), document.createElement("section")];
    page.append(next, left);
    document.body.append(page);
    page.getBoundingClientRect = () => ({ top: 0, bottom: 714, height: 714 }) as DOMRect;
    let front = left;
    const off = avoidKeyboard(page, () => {}, () => front); // prettier-ignore
    const own = (el: HTMLElement): string => el.style.getPropertyValue("--keyboard-inset");
    const field = input("say", left);
    field.focus();
    viewport.set(384);
    await landed();
    expect([own(page), own(left)]).toEqual(["", "330px"]);
    front = next;
    field.blur();
    viewport.set(714);
    expect([own(page), own(left)]).toEqual(["0px", ""]);
    off();
  });

  test("a sheet that opens or closes meanwhile goes its own way, and by `translate` the way of the keyboard", () => {
    const { rows, field } = chat();
    const [way] = animated("transform") as [Animation];
    Object.assign(way.effect!, { target: rows });
    rows.getAnimations = () => [way];
    Object.defineProperty(rows, "offsetHeight", { value: 2000 });
    // It goes on while the page is measured: 5px with each look.
    let by = 0;
    const atRest = rows.getBoundingClientRect.bind(rows);
    rows.getBoundingClientRect = () => {
      rows.style.transform = `matrix(1, 0, 0, 1, 0, ${(by += 5)})`;
      const { top, bottom, height } = atRest();
      return { top: top + by, bottom: bottom + by, height } as DOMRect;
    };
    Object.assign(document, { getAnimations: () => [way] });
    try {
      field.focus();
      viewport.set(384);
      const { from, to } = slides.find((s) => s.el === rows)!;
      expect([from, to]).toEqual(["0px calc(0px + 0px)", "0px calc(0px + -330px)"]);
    } finally {
      Reflect.deleteProperty(document, "getAnimations");
    }
  });

  test("a sheet that opens as the keyboard goes only comes up, as long as it is behind the keyboard", async () => {
    // How far below its place it is when the keyboard begins to go, and whether it takes the keyboard's way too. One
    // that has not set off is held where it ends.
    for (const [below, playState, slid] of [
      [700, "running", false],
      [0, "paused", false],
      [200, "running", true],
    ] as const) {
      const { rows, field, room } = chat();
      field.focus();
      viewport.set(384);
      await landed();
      slides = [];
      const sheet = document.createElement("div");
      rows.closest("main")!.append(sheet);
      sheet.style.transform = `matrix(1, 0, 0, 1, 0, ${below})`;
      Object.defineProperty(sheet, "offsetHeight", { value: 300 });
      const top = () => 414 - room() + below;
      sheet.getBoundingClientRect = () => ({ top: top(), bottom: top() + 300, height: 300 }) as DOMRect;
      const [way] = animated("transform") as [Animation];
      Object.assign(way, { playState });
      Object.assign(way.effect!, { target: sheet });
      sheet.getAnimations = () => [way];
      Object.assign(document, { getAnimations: () => [way] });
      try {
        field.blur();
        advance(16);
        expect(slides.map((s) => s.el.id)).toContain("bar");
        expect(slides.some((s) => s.el === sheet)).toBe(slid);
      } finally {
        Reflect.deleteProperty(document, "getAnimations");
      }
      await landed();
      stop();
      document.body.replaceChildren();
    }
  });

  test("the move by the frame sets off once the page has been looked at, not that far into the way", () => {
    const { bar, field, room } = chat();
    bar.getAnimations = () => {
      clock.now += 60; // a page that takes long to lay out
      return animated("height");
    };
    field.focus();
    viewport.set(384);
    advance(16);
    expect(room()).toBeGreaterThan(0);
    expect(room()).toBeLessThan(330 / 4);
  });

  test("a sheet still on its way in goes the rest of it with the keyboard, in one move, or as it was if that cannot be", () => {
    for (const color of ["rgb(20, 20, 20)", "transparent"]) {
      slides = [];
      const { rows, bar, field } = chat();
      rows.parentElement!.removeAttribute("data-keyboard-scroll");
      Object.assign(bar.style, { backgroundColor: color, transform: "matrix(1, 0, 0, 1, 0, 90)" });
      const [way] = animated("transform") as [Animation];
      Object.assign(way.effect!, { getComputedTiming: () => ({ endTime: 450 }) });
      let isOver = false;
      Object.assign(way, { transitionProperty: "transform", currentTime: 40, finish: () => (isOver = true) });
      bar.getAnimations = () => (isOver ? [] : [way]);
      const atRest = bar.getBoundingClientRect.bind(bar);
      bar.getBoundingClientRect = () => {
        const { top, bottom, height } = atRest();
        const by = way.currentTime === 40 ? 90 : 0;
        return { top: top + by, bottom: bottom + by, height } as DOMRect;
      };
      field.focus();
      viewport.set(384);
      const drawn = color !== "transparent";
      expect(isOver).toBe(drawn);
      expect(slides.find((s) => s.el.id === "bar")?.from.split(" ")[0]).toBe(drawn ? "translateY(90px)" : undefined);
      if (!drawn) expect(way.currentTime).toBe(40);
      stop();
      document.body.replaceChildren();
    }
  });

  test("a page behind a sheet that closes stays as it is, also when the move is left to the frame", () => {
    // A phone with a 34px home indicator.
    const [computed, rect] = [globalThis.getComputedStyle, HTMLElement.prototype.getBoundingClientRect];
    globalThis.getComputedStyle = ((el: HTMLElement) =>
      el.style.position === "fixed" ? { paddingBottom: "34px" } : computed(el)) as typeof getComputedStyle;
    const page = document.createElement("div");
    // What the page is laid out with, each time the browser has to: less, and a list in it is no longer at its end.
    const insets = new Set<string>();
    HTMLElement.prototype.getBoundingClientRect = function () {
      const own = page.style.getPropertyValue("--keyboard-safe-bottom");
      insets.add(own || cssVar("--keyboard-safe-bottom") || "34px");
      return rect.call(this);
    };
    try {
      const { bar } = chat();
      page.getBoundingClientRect = () => ({ top: 0, bottom: 714, height: 714 }) as DOMRect;
      page.toggleAttribute("inert", true);
      document.body.append(page);
      const given: number[] = [];
      avoidKeyboard(page, (px) => given.push(px));
      bar.getAnimations = () => animated("height");
      document.querySelector<HTMLElement>("#say")!.focus();
      viewport.set(384);
      advance(600);
      page.toggleAttribute("inert", false);
      document.querySelector<HTMLElement>("#say")!.blur();
      viewport.set(714);
      advance(32);
      expect(page.hasAttribute("data-keyboard-behind")).toBe(true);
      advance(600);
      expect(page.hasAttribute("data-keyboard-behind")).toBe(false);
      expect(given).toEqual([]);
      expect([...insets]).toEqual(["34px"]);
    } finally {
      globalThis.getComputedStyle = computed;
      HTMLElement.prototype.getBoundingClientRect = rect;
    }
  });

  test("a bar whose colors change as its field gets the focus slides all the same", () => {
    const { bar, field } = chat();
    bar.getAnimations = () => animated("borderTopColor");
    field.focus();
    viewport.set(384);
    expect(slides.length).toBe(2);
  });

  test("a see-through bar does not slide over rows that stay where they are, a solid one does", () => {
    for (const [color, drawn] of [
      ["transparent", 0],
      ["rgb(20, 20, 20)", 1],
    ] as const) {
      slides = [];
      const { rows, bar, field, room } = chat();
      rows.parentElement!.removeAttribute("data-keyboard-scroll");
      bar.style.backgroundColor = color;
      field.focus();
      viewport.set(384);
      expect(slides.length).toBe(drawn);
      if (drawn === 0) advance(600);
      expect(room()).toBe(drawn === 0 ? 330 : 0);
      stop();
      document.body.replaceChildren();
      viewport.set(714);
    }
  });

  test("a see-through bar slides under words in the middle of an empty page, which it never reaches, a picture with them", () => {
    for (const reached of [false, true]) {
      slides = [];
      const { list, rows, bar, field, room } = chat();
      rows.remove();
      list.removeAttribute("data-keyboard-scroll");
      bar.style.backgroundColor = "transparent";
      const mark = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const words = document.createElement("h2");
      [mark.id, words.id] = ["mark", "words"];
      mark.animate = HTMLElement.prototype.animate;
      mark.getAnimations = () => [];
      list.append(mark, words);
      const put = (el: Element, from: number, height: number): void => {
        el.getBoundingClientRect = () => {
          const top = 53 + (600 - room()) / 2 + from;
          return { top, bottom: top + height, height } as DOMRect;
        };
      };
      put(mark, -60, 50);
      put(words, 0, reached ? 200 : 30); // so long that they end under the bar
      field.focus();
      viewport.set(384);
      const all = ["mark", "words", "bar"].map((id, i) => [
        id,
        "translateY(0px)",
        `translateY(-${i < 2 ? 165 : 330}px)`,
      ]);
      expect(slides.map((s) => [s.el.id, s.from, s.to])).toEqual(reached ? [] : all);
      stop();
      document.body.replaceChildren();
      viewport.set(714);
    }
  });

  test("the empty box that keeps the bottom inset slides over anything: nothing of it is seen", () => {
    const { rows, bar, field } = chat();
    rows.parentElement!.removeAttribute("data-keyboard-scroll");
    bar.style.backgroundColor = "transparent";
    bar.setAttribute(INSET_SPACER_ATTRIBUTE, "");
    field.focus();
    viewport.set(384);
    expect(slides.length).toBe(1);
  });

  test("uninstalled on the way, nothing of it is left", () => {
    const { bar, field } = chat();
    field.focus();
    viewport.set(384);
    stop();
    expect(slides.every((s) => s.cancelled)).toBe(true);
    expect(bar.style.willChange).toBe("");
    expect(field.style.caretColor).toBe("");
  });

  test("with the keyboard up a finger cannot drag the window, but scrolls, taps and drags in text are let be", async () => {
    const { rows, bar, field } = chat();
    field.focus();
    viewport.set(384);
    await landed();
    const drag = (target: Element, by: number): boolean => {
      const send = (type: string, clientY: number): Event => {
        const e = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(e, "touches", { value: type === "touchend" ? [] : [{ clientX: 100, clientY }] });
        target.dispatchEvent(e);
        return e;
      };
      send("touchstart", 300);
      const { defaultPrevented } = send("touchmove", 300 + by);
      send("touchend", 300 + by);
      return defaultPrevented;
    };
    expect(drag(bar, -20)).toBe(true);
    expect(drag(bar, 1)).toBe(false);
    expect(drag(rows, -20)).toBe(false);
    expect(drag(field, -20)).toBe(true);
    (field as HTMLInputElement).value = "words";
    (field as HTMLInputElement).setSelectionRange(0, 3);
    expect(drag(field, -20)).toBe(false);
  });

  test("a finger on the talk while the composer rises: the talk does not drop as it lands", async () => {
    const { field, list, rows } = chat();
    field.focus();
    viewport.set(384);
    const end = rows.getBoundingClientRect().top + px(slides.find((s) => s.el === rows)!.to);
    advance(100);
    const at = { clientX: 100, clientY: 200 };
    rows.dispatchEvent(
      Object.assign(new Event("touchstart", { bubbles: true }), { touches: [at], changedTouches: [at] }),
    );
    await landed();
    expect([rows.getBoundingClientRect().top, list.scrollTop]).toEqual([end, 1730]);
  });

  test("turned round in its first 60 px, the talk goes back with the composer", () => {
    const { field, rows } = chat();
    field.focus();
    viewport.set(384);
    advance(45 + 24);
    slides = [];
    const at = { bubbles: true, pointerType: "touch", pointerId: 1, clientX: 100, clientY: 20 };
    // What the browser shows by then: the rects of the harness know no transforms.
    const bar = document.getElementById("bar")!;
    let isShown = true;
    const moved = (get: () => DOMRect) => () => {
      const { top, bottom, height } = get();
      const off = isShown ? -30 : 0;
      return { top: top + off, bottom: bottom + off, height } as DOMRect;
    };
    for (const el of [rows, bar, field]) el.getBoundingClientRect = moved(el.getBoundingClientRect.bind(el));
    const { removeAttribute } = root();
    root().removeAttribute = function (name: string) {
      if (name === "data-keyboard-gliding") isShown = false; // the slides are cancelled with it
      removeAttribute.call(this, name);
    };
    document.body.dispatchEvent(new PointerEvent("pointerdown", at));
    document.body.dispatchEvent(new PointerEvent("pointerup", at));
    Reflect.deleteProperty(root(), "removeAttribute");
    expect(slides.map((s) => [s.el.id, s.from])).toEqual([
      ["rows", "translateY(-30px)"],
      ["bar", "translateY(-30px)"],
    ]);
  });

  test("told of a higher one half way: it does not stop in the air", () => {
    const { field } = chat();
    field.focus();
    viewport.set(384);
    advance(112);
    viewport.set(340);
    // Without a wait its second keyframe is its end, 300 ms on.
    expect(slides.filter((s) => !s.cancelled)[0]!.hold).toBe(300);
  });

  /** The same page as a form that scrolls. */
  const form = () => {
    const parts = chat();
    const { list, rows, room } = parts;
    list.removeAttribute("data-keyboard-scroll");
    let top = 300;
    Object.defineProperty(list, "scrollTop", {
      configurable: true,
      get: () => (top = Math.min(top, 1400 + room())),
      set: (v: number) => void (top = Math.max(0, Math.min(v, 1400 + room()))),
    });
    list.scrollBy = ((o: ScrollToOptions) => void (list.scrollTop += o.top ?? 0)) as typeof list.scrollBy;
    const put = (id: string, y: number) => {
      const el = input(id, rows);
      el.getBoundingClientRect = () => {
        const t = 53 - list.scrollTop + y;
        return { top: t, bottom: t + 40, height: 40 } as DOMRect;
      };
      return el;
    };
    return { ...parts, low: put("low", 800), next: put("next", 860) };
  };

  test("typing on the way up does not scroll a form twice", async () => {
    const { list, low } = form();
    low.focus();
    advance(16);
    viewport.set(384);
    low.dispatchEvent(new Event("input", { bubbles: true }));
    const mid = list.scrollTop;
    await landed();
    expect([mid, list.scrollTop]).toEqual([300, 586]); // 586 is also where it lands without typing
  });

  test("scrolled by hand on the way up, a form stays there", async () => {
    const { list, low } = form();
    low.focus();
    advance(16);
    viewport.set(384);
    advance(200);
    const at = { clientX: 100, clientY: 600 };
    list.dispatchEvent(
      Object.assign(new Event("touchstart", { bubbles: true }), { touches: [at], changedTouches: [at] }),
    );
    list.scrollTop += 350;
    list.dispatchEvent(new Event("scroll"));
    await landed();
    expect(list.scrollTop).toBe(586 + 350);
  });

  test("a slide that the app cancels does not keep the page from landing", async () => {
    const { rows, field, room } = chat();
    field.focus();
    viewport.set(384);
    advance(200);
    slides.find((s) => s.el === rows)!.cancel();
    await landed();
    advance(1000);
    expect([room(), root().hasAttribute("data-keyboard-gliding"), field.style.caretColor]).toEqual([330, false, ""]);
  });

  test("from the composer to a field in a dialog outside of the page, then Done: the dialog goes down with the keyboard", async () => {
    const { outer, field } = chat();
    outer.append(document.querySelector("main")!); // the page is in the box that makes room, as in a `StackView`
    document.body.append(outer);
    const dialog = document.createElement("div");
    dialog.id = "dialog";
    document.body.append(dialog);
    // It stands on the keyboard by the root's variable, as sheets and dialogs do.
    const lift = () => parseFloat(cssVar("--keyboard-inset")) || 0;
    dialog.getBoundingClientRect = () => ({ top: 414 - lift(), bottom: 714 - lift(), height: 300 }) as DOMRect;
    const name = input("name", dialog);
    name.getBoundingClientRect = () => ({ top: 500 - lift(), bottom: 540 - lift(), height: 40 }) as DOMRect;
    field.focus();
    viewport.set(384);
    await landed();
    advance(600);
    expect(dialog.getBoundingClientRect().bottom).toBe(384);
    name.focus();
    advance(600);
    slides = [];
    name.blur(); // Done over the keys
    advance(16);
    viewport.set(714);
    expect(slides.map((s) => s.el.id)).toContain("dialog");
  });

  /** Another app comes to the front, or this one does again. */
  const turn = (visibility: string): void => {
    Object.defineProperty(document, "visibilityState", { value: visibility, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  };

  test("back from another app to another chat: no keyboard comes, and the page does not wait for one", () => {
    setAnimate(undefined);
    stop = installKeyboard();
    const el = input();
    el.focus();
    raise(384);
    try {
      turn("hidden");
      advance(3000);
      turn("visible");
      viewport.set(714);
      advance(32);
      el.blur(); // its page is not the one in front any more
      advance(450);
      expect(cssVar("--keyboard-inset")).toBe("");
    } finally {
      Reflect.deleteProperty(document, "visibilityState");
    }
  });

  test("back from another app, then the phone is turned: the lift is that of the keyboard there", () => {
    setAnimate(undefined);
    stop = installKeyboard();
    const el = input();
    el.focus();
    raise(384);
    try {
      turn("hidden");
      advance(3000);
      turn("visible");
      viewport.set(714);
      advance(300);
      raise(384);
      advance(2000);
      Object.defineProperty(window, "innerWidth", { value: 756, configurable: true });
      [layoutWidth, layout] = [756, 330];
      raise(330 - 235);
      expect(cssVar("--keyboard-inset")).toBe("235px");
    } finally {
      Reflect.deleteProperty(document, "visibilityState");
    }
  });

  test("a dialog with a field opens over the page while that rises: the page keeps the place it has slid to", async () => {
    const { outer, field, room } = chat();
    outer.append(document.querySelector("main")!);
    document.body.append(outer);
    field.focus();
    viewport.set(384);
    expect(slides.map((s) => s.el.id)).toContain("bar");
    advance(100);
    const dialog = document.createElement("div");
    document.body.append(dialog);
    const name = input("name", dialog);
    outer.setAttribute("aria-hidden", "true");
    name.focus();
    advance(300);
    await landed();
    advance(600);
    expect(room()).toBe(330);
  });

  test("a sheet closes in mid-rise and the way down is left to the frame: the page behind it is not thrown up", async () => {
    const { field, bar } = chat(); // stands for the sheet, whose field it is
    const page = document.createElement("div");
    page.getBoundingClientRect = () => ({ top: 0, bottom: 714, height: 714 }) as DOMRect;
    page.toggleAttribute("inert", true);
    document.body.append(page);
    const given: number[] = [];
    const off = avoidKeyboard(page, (px) => given.push(px));
    field.focus();
    viewport.set(384);
    expect(slides.length).toBeGreaterThan(0);
    advance(200);
    // Safari's boxes have the slide in them, those of the harness do not.
    const still = bar.getBoundingClientRect.bind(bar);
    bar.getBoundingClientRect = () => {
      const { top, bottom, height } = still();
      const by = slides[0]!.cancelled ? 0 : 200;
      return { top: top - by, bottom: bottom - by, height } as DOMRect;
    };
    page.toggleAttribute("inert", false);
    bar.getAnimations = () => animated("height");
    field.blur();
    viewport.set(714);
    advance(600);
    off();
    expect(given).toEqual([]);
  });

  /** A chat as StackView has it: the field is inside the box that makes room. Counts what a browser would do for the reads: one after a write styles anew what has changed and lays the page out. */
  const counted = () => {
    stop = installKeyboard();
    let [room, y] = [0, 1400];
    const [outer, title, list, rows, bar] = ["main", "header", "div", "div", "form"].map((name) =>
      document.createElement(name),
    ) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    [rows.id, bar.id] = ["rows", "bar"];
    list.style.overflowY = "auto";
    list.setAttribute("data-keyboard-scroll", "end");
    document.body.append(outer);
    outer.append(title, list, bar);
    list.append(rows);
    const field = input("say", bar);
    const now = (): string[] => [
      root()
        .getAttributeNames()
        .map((name) => `${name}=${root().getAttribute(name)}`)
        .join(),
      outer.style.cssText,
      String(room),
    ];
    let before = now();
    let log: string[] = [];
    const read = (): void => {
      const next = now();
      const why = ["root", "page", "room"].filter((_, i) => next[i] !== before[i]);
      before = next;
      if (why.length > 0) log.push(why.join("+"));
    };
    const at = (el: HTMLElement, top: () => number, height: () => number): void => {
      el.getBoundingClientRect = () => (read(), { top: top(), bottom: top() + height(), height: height() } as DOMRect);
    };
    Object.defineProperties(list, {
      clientHeight: { get: () => (read(), 600 - room) },
      scrollHeight: { get: () => (read(), 2000) },
      scrollTop: {
        get: () => (read(), (y = Math.min(y, 1400 + room))),
        set: (v: number) => void (read(), (y = Math.max(0, Math.min(v, 1400 + room)))),
      },
    });
    at(
      outer,
      () => 0,
      () => 714,
    );
    at(
      title,
      () => 0,
      () => 53,
    );
    at(
      list,
      () => 53,
      () => 600 - room,
    );
    at(
      rows,
      () => 53 - list.scrollTop,
      () => 2000,
    );
    at(
      bar,
      () => 653 - room,
      () => 61,
    );
    at(
      field,
      () => 660 - room,
      () => 40,
    );
    const probe = document.querySelector<HTMLElement>('body > [aria-hidden="true"]')!;
    probe.getBoundingClientRect = () => (read(), { top: 0, bottom: 714, height: 714 } as DOMRect);
    avoidKeyboard(outer, (px) => (room = px));
    /** Those since it was last asked. The frame drawn at the end needs one as well if something is left. */
    const flushes = (): string[] => {
      read();
      const all = log;
      log = [];
      return all;
    };
    const touchDown = (): void =>
      void field.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", pointerId: 1 }));
    return { outer, list, bar, field, room: () => room, flushes, touchDown };
  };

  test("landing styles the page anew once for its variables and attributes, and once for its room", async () => {
    const { field, flushes } = counted();
    field.focus();
    viewport.set(384);
    await landed();
    field.blur();
    advance(16);
    viewport.set(714);
    await landed();
    advance(600);
    slides = [];
    field.focus();
    viewport.set(384);
    advance(200);
    flushes();
    await landed();
    expect(flushes()).toEqual(["root+page", "room"]);
    field.blur();
    advance(200);
    viewport.set(714);
    flushes();
    await landed();
    expect(flushes()).toEqual(["root+page"]);
  });
});
