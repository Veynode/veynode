import { beforeEach, expect, test } from "bun:test";

import { Hand, type Held, keyOf } from "./act";
import type { Fields } from "./cdp";
import type { Look, Part } from "./look";

/** What the browser was told to do with a hand, and what it does then. */
let did: string[];
let on: Record<string, () => Promise<void>>;
let isMobile: boolean;
/** What is on top at any place is a frame. */
let isFrame: boolean;
/** Something else is on top there. */
let isCovered: boolean;
let look: Look;
let onShow: (isDown: boolean) => void;

const button = { kind: "other", type: "button", submits: false, form: null, tag: "button", words: "Save" };
/** By a word in what is run there. */
const RUNS: [RegExp, () => unknown][] = [
  [/isConnected/, () => true],
  [/contains|=== this/, () => !isCovered],
  [/isDisabled/, () => ({ ...button, isDisabled: false, isPassword: false, isSearch: false })],
  [/fencedframe/, () => isFrame],
];
const answers: Record<string, (params: Fields) => Fields> = {
  "DOM.resolveNode": () => ({ object: { objectId: "o" } }),
  "DOM.describeNode": () => ({ node: { backendNodeId: 1, nodeName: "BUTTON" } }),
  "DOM.getNodeForLocation": () => ({ backendNodeId: 1, frameId: "main" }),
  "DOM.getContentQuads": () => ({ quads: [[0, 0, 20, 0, 20, 20, 0, 20]] }),
  "Page.getLayoutMetrics": () => ({ cssVisualViewport: { clientWidth: 300, clientHeight: 300, pageX: 0, pageY: 0 } }),
  "Accessibility.getPartialAXTree": () => ({
    nodes: [{ ignored: false, role: { value: "button" }, name: { value: "Save" } }],
  }),
  "Runtime.callFunctionOn": ({ functionDeclaration, returnByValue }) => {
    const value = RUNS.find(([what]) => what.test(functionDeclaration as string))?.[1]();
    return { result: returnByValue ? { value } : { objectId: "o" } };
  },
};

beforeEach(() => {
  [did, on, isMobile, isFrame, isCovered, onShow] = [[], {}, false, false, false, () => {}];
  look = {
    main: "main",
    where: () => Promise.resolve({ url: "https://shop.example/", document: "a" }),
    reached: () => {
      const part = { id: "main", ask: look.ask };
      const url = "https://shop.example/";
      return Promise.resolve([{ id: "main", url, by: url, loader: "a", part, document: "" }]);
    },
    world: () => Promise.resolve(1),
    shown: () => Promise.resolve({ mobile: isMobile }),
    ask: async (method: string, params: Fields = {}) => {
      if (method.startsWith("Input.")) {
        did.push(params.type as string);
        await on[params.type as string]?.();
      }
      return answers[method]?.(params) ?? {};
    },
  } as unknown as Look;
});
async function handOn(): Promise<Hand> {
  const tab: Held = {
    show: ({ isDown }) => (onShow(isDown), false),
    ...{ dialog: () => undefined, usedAt: () => 0, files: undefined, pressed: () => {} },
  };
  const hand = new Hand(look, tab);
  await hand.begin();
  return hand;
}
const once = { double: false, right: false, isStill: undefined };

test("nothing is pressed once another page has come in the place of the one it was meant for", async () => {
  const hand = await handOn();
  let isAnother = false;
  hand.may = () => (isAnother ? Promise.reject(new Error("another")) : Promise.resolve());
  const thing = await hand.find({ element: 1, document: "" });
  onShow = (isDown) => void (isAnother = isDown);
  await expect(hand.click(thing, once)).rejects.toThrow("another");
  await expect(hand.press(keyOf("Enter"))).rejects.toThrow("another");
  expect(did).toEqual(["mouseMoved"]);
});

test("it is looked at again before each press", async () => {
  const hand = await handOn();
  let count = 0;
  const isStill = () => {
    if (++count === 2) throw new Error("says something else");
  };
  await expect(
    hand.click(await hand.find({ element: 1, document: "" }), { ...once, double: true, isStill }),
  ).rejects.toThrow("something else");
  expect(did).toEqual(["mouseMoved", "mousePressed", "mouseReleased"]);
});

test("what comes up under the mouse is not pressed in the place of what was meant", async () => {
  const hand = await handOn();
  const thing = await hand.find({ element: 1, document: "" });
  on.mouseMoved = () => Promise.resolve(void (isCovered = true));
  await expect(hand.click(thing, once)).rejects.toThrow("is covered by");
  expect(did).toEqual(["mouseMoved"]);
});

test("a frame that runs apart is not pressed, neither at a place nor within a thing", async () => {
  const hand = await handOn();
  const thing = await hand.find({ element: 1, document: "" });
  isFrame = true;
  await expect(hand.at({ x: 5, y: 5 })).rejects.toThrow("frame of another site");
  await expect(hand.click(thing, once)).rejects.toThrow("frame of another site");
  expect(did).toEqual([]);
});

test("what is in a frame that runs apart is pressed where the page has it, as small as it is shown there", async () => {
  const page: Part = { id: "main", ask: look.ask };
  const asked: Fields[] = [];
  const ask: Part["ask"] = (method, params = {}) => {
    if (method === "DOM.getContentQuads") return Promise.resolve({ quads: [[20, 20, 60, 20, 60, 60, 20, 60]] });
    if (method === "DOM.getNodeForLocation") {
      asked.push(params);
      return Promise.resolve({ backendNodeId: 1, frameId: "inner" });
    }
    isFrame = false;
    return look.ask(method, params);
  };
  const inner: Part = { id: "inner", within: page, ask };
  const { reached } = look;
  const url = "https://pay.example/";
  const frame = { id: "inner", url, by: url, loader: "b", part: inner, document: "70fe" };
  look.reached = async () => [...(await reached()), frame];
  look.value = <T>() => Promise.resolve({ width: 200, height: 200, left: 0, top: 500 } as T);
  Object.assign(answers, {
    "DOM.getFrameOwner": () => ({ backendNodeId: 7 }),
    // Half as large as it is in itself.
    "DOM.getBoxModel": () => ({ model: { content: [100, 50, 200, 50, 200, 150, 100, 150] } }),
  });
  const plain = answers["DOM.describeNode"]!;
  answers["DOM.describeNode"] = (params) => (isFrame ? { node: { frameId: "inner" } } : plain(params));
  const places: Fields[] = [];
  const onPage = look.ask;
  look.ask = (method, params = {}) => {
    if (method === "Input.dispatchMouseEvent") places.push({ x: params.x, y: params.y });
    // On the page there is only the frame.
    if (method === "DOM.getNodeForLocation") isFrame = true;
    return onPage(method, params);
  };
  page.ask = look.ask;
  const hand = await handOn();
  const thing = await hand.find({ element: 1, document: "70fe" });
  expect(thing.url).toBe(url);
  await hand.click(thing, once);
  expect(did).toEqual(["mouseMoved", "mousePressed", "mouseReleased"]);
  for (const place of places) expect(place).toEqual({ x: 120, y: 70 });
  expect(asked[0]).toEqual({ x: 40, y: 540 });
  answers["DOM.describeNode"] = plain;
});

test("what is in a frame within a frame that runs apart is not pressed in a page shown smaller", async () => {
  const url = "https://pay.example/";
  const ids = ["main", "inner", "deep"];
  const parts: Part[] = [];
  // Each is all of the one around it, and only the last has something else in it.
  for (const [at, id] of ids.entries()) {
    const ask: Part["ask"] = (method, params = {}) => {
      if (method === "DOM.getNodeForLocation") {
        isFrame = id !== "deep";
        return Promise.resolve({ backendNodeId: 1, frameId: id });
      }
      if (method === "DOM.describeNode" && isFrame) return Promise.resolve({ node: { frameId: ids[at + 1] } });
      return onPage(method, params);
    };
    parts.push({ id, ...(at > 0 && { within: parts[at - 1]! }), ask });
  }
  const onPage = look.ask;
  look.ask = parts[0]!.ask;
  look.value = <T>() => Promise.resolve({ width: 300, height: 300, left: 0, top: 0 } as T);
  look.reached = () =>
    Promise.resolve(parts.map((part) => ({ id: part.id, url, by: url, loader: "a", part, document: part.id })));
  const { "Page.getLayoutMetrics": metrics } = answers;
  let scale = 1;
  const cssVisualViewport = () => ({ clientWidth: 300, clientHeight: 300, pageX: 0, pageY: 0, scale });
  Object.assign(answers, {
    "Page.getLayoutMetrics": () => ({ cssVisualViewport: cssVisualViewport() }),
    "DOM.getFrameOwner": () => ({ backendNodeId: 7 }),
    "DOM.getBoxModel": () => ({ model: { content: [0, 0, 300, 0, 300, 300, 0, 300] } }),
  });
  try {
    const hand = await handOn();
    const thing = await hand.find({ element: 1, document: "deep" });
    await hand.click(thing, once);
    expect(did).toEqual(["mouseMoved", "mousePressed", "mouseReleased"]);
    did = [];
    scale = 0.7;
    await expect(hand.click(thing, once)).rejects.toThrow("frame of another site");
    expect(did).toEqual([]);
  } finally {
    answers["Page.getLayoutMetrics"] = metrics!;
  }
});

test("a finger that scrolls by so little that it would tap does nothing", async () => {
  isMobile = true;
  await expect((await handOn()).scroll(undefined, -3)).rejects.toThrow("taps");
  expect(did).toEqual([]);
});

test("a finger does not wait for the answer of a page that is gone", async () => {
  isMobile = true;
  const hand = await handOn();
  on.touchStart = () => {
    const frame = { id: "main", loaderId: "b" };
    queueMicrotask(() => look.onEvent?.({ method: "Page.frameNavigated", params: { frame }, sessionId: "s" }));
    return new Promise(() => {});
  };
  await hand.click(await hand.find({ element: 1, document: "" }), once);
  expect(did).toEqual(["touchStart", "touchEnd"]);
});

test("a key is told as the browser wants it, and the clipboard's are not for an agent", () => {
  expect(keyOf("Shift+Tab")).toEqual({ key: "Tab", code: "Tab", keyCode: 9, modifiers: 8 });
  expect(keyOf("Meta+a")).toMatchObject({ key: "a", code: "KeyA", keyCode: 65, modifiers: 4 });
  expect(keyOf("+")).toMatchObject({ key: "+", modifiers: 0 });
  expect(keyOf("Space").key).toBe(" ");
  // The last ones would be an Enter that nobody is asked about.
  for (const written of ["Return", "Hyper+A", "ab", "\r", "Shift+\n"])
    expect(() => keyOf(written)).toThrow("There is no key");
  for (const written of ["Meta+V", "Control+c"]) expect(() => keyOf(written)).toThrow("clipboard");
});

test("a shortcut does what it says, by the key of either system where an agent may not know which it is", async () => {
  const hand = await handOn();
  const told: unknown[] = [];
  answers["Input.dispatchKeyEvent"] = ({ type, commands }) => {
    if (type !== "keyUp") told.push(commands);
    return {};
  };
  for (const written of ["Meta+a", "Control+A", "Control+Shift+z", "Meta+Backspace"]) await hand.press(keyOf(written));
  delete answers["Input.dispatchKeyEvent"];
  const cleared = process.platform === "darwin" ? ["deleteToBeginningOfLine"] : undefined;
  expect(told).toEqual([["selectAll"], ["selectAll"], ["redo"], cleared]);
});
