import type { WebPointer } from "@veynode/protocol";
import { editingOf, MODIFIERS } from "@veynode/protocol/keys";

import type { BrowserEvent, Fields } from "./cdp";
import type { Look, Part, Reached } from "./look";
import { type Kept, plainName } from "./page-files";
import { roleName } from "./page-text";

/** On what is seen of the page, in its own px. */
export type Place = { x: number; y: number };
/** What a page asks with `alert`, `confirm` and the like. `url`: where it was asked. */
export type Dialog = { type: string; message: string; url: string };

/** What is to be known of a thing in a page before somebody has a hand on it. */
export type Thing = {
  /** The browser's number of it, and for what is in a frame that runs apart which page that is: as in its mark. */
  element: number;
  document: string;
  /** Of the page it is in, or of the frame. */
  url: string;
  /** As read_page has it, such as `button "Save"`. */
  called: string;
  name: string;
  /** All it says of itself. */
  words: string;
  /** `value`: a field that has no text in it, such as a date. `type`: which. */
  kind: "text" | "value" | "select" | "file" | "choice" | "other";
  type: string;
  isDisabled: boolean;
  isPassword: boolean;
  isSearch: boolean;
  /** Pressing it sends its form. */
  submits: boolean;
  /** How the form it is in goes, if it is in one. `script`: it names no address, so only its page knows. */
  form: "get" | "post" | "script" | null;
  /** The person or the agent chose this place on it. */
  at?: Place;
};

/** The tab whose page a hand is on. This lasts longer than one hand. */
export type Held = {
  /** Tells who watches it where the hand is. False: nobody does. */
  show: (pointer: Omit<WebPointer, "name" | "color" | "agent">) => boolean;
  dialog: () => Dialog | undefined;
  /** When the person last did something there themselves. */
  usedAt: () => number;
  /** What the page had the agent keep and it was not told of yet. Undefined: the browser gives that to the person. */
  files: Kept[] | undefined;
  /** A key was pressed there. */
  pressed: () => void;
  /** Where the hand was last, and when. */
  last?: (Place & { at: number }) | undefined;
};

/** The person has the page for themselves until they were quiet for so long. */
export const QUIET_MS = 3_000;
const PATIENCE_MS = 15_000;
const USED = "The person is using the page now. Try again later";

/** So long a thing may take until it is at rest and nothing is over it. */
const REACH_MS = 2_000;
const TRY_MS = 30;
const WAIT_MS = 5_000;
/** What was done has had its effect by then, or it takes long. */
const REST_MS = 2_000;
/** So long nothing changes in a page that is at rest. */
const STILL_MS = 100;

/** How long the pointer is on its way, for who watches it. */
const LEAST_MS = 150;
const MOST_MS = 400;
/** After this it is not there any more, and comes in where it is told next. */
const FADED_MS = 3_000;
/** So long it can be seen that something is pressed. A finger covers more, and is taken for a tap for much longer. */
const PRESS_MS = { mouse: 60, finger: 120 };
/** A finger rests for so long before it is lifted, or the page would fly on. */
const LIFT_MS = 80;
const MOVES = 10;
const FRAME_MS = 16;
/** A finger that moves less than this has tapped. */
const LEAST_PULL = 20;
/** A page has answered a finger long before this, unless it is busy with it. */
const TOUCH_MS = 1_000;

/** What can be pressed as a whole, whatever is in it. */
const CONTROLS =
  "a,button,input,select,textarea,summary,label,option,[contenteditable],[role=button],[role=link],[role=tab],[role=checkbox],[role=radio],[role=switch],[role=option],[role=treeitem],[role^=menuitem],[role=textbox],[role=combobox]";
/** What stands over a page as a whole. */
const LAYERS = "dialog,[role=dialog],[role=alertdialog],[popover],[role=menu],[role=listbox],header,nav,footer,iframe";

/** These run in the page, beside its own scripts. */
const UP = "const up = (one) => one.assignedSlot ?? one.parentNode ?? one.host;";
const CONTROL_AT = `function () {
  ${UP}
  const it = this.nodeType === 1 ? this : this.parentElement;
  const over = [];
  for (let one = it; one; one = up(one)) if (one.nodeType === 1) over.push(one);
  const control = over.find((one) => one.matches(${JSON.stringify(CONTROLS)}));
  if (control) return control.localName === "label" && control.control ? control.control : control;
  // A script may listen anywhere: an icon belongs to the few words beside it.
  const said = over.find((one) => one.innerText?.trim());
  return said && said.innerText.length <= 100 ? said : it;
}`;
const ABOUT = `function () {
  const read = (one, name) => (one ? (Element.prototype.getAttribute.call(one, name) ?? "") : "");
  const isInput = this.localName === "input";
  const type = isInput || this.localName === "button" ? this.type : "";
  const isButton = this.localName === "button" || (isInput && /^(submit|image|button|reset)$/.test(type));
  const submits = Boolean(this.form) && isButton && /^(submit|image)$/.test(type);
  const kindOf = () => {
    if (this.localName === "select") return "select";
    if (this.localName === "textarea" || this.isContentEditable) return "text";
    if (!isInput || isButton) return "other";
    if (type === "file") return "file";
    if (/^(checkbox|radio)$/.test(type)) return "choice";
    return /^(date|datetime-local|time|month|week|color|range)$/.test(type) ? "value" : "text";
  };
  const kind = kindOf();
  const of = (name) => (submits && read(this, "form" + name)) || read(this.form, name);
  const form = !this.form ? null : /^post$/i.test(of("method")) ? "post" : of("method") || of("action") ? "get" : "script";
  const said = [kind === "other" ? this.innerText || this.textContent : "", isButton ? this.value : "", read(this, "aria-label"), read(this, "title"), read(this, "alt")];
  return {
    ...{ kind, type, submits, form, tag: this.localName },
    words: said.join(" ").replace(/\\s+/g, " ").trim().slice(0, 300),
    isDisabled: this.matches(":disabled") || this.closest("[aria-disabled=true]") !== null || (kind === "text" && this.readOnly === true),
    isPassword: type === "password" || /\\b(current|new)-password\\b/.test(read(this, "autocomplete")),
    isSearch: type === "search" || /^(searchbox|combobox)$/.test(read(this, "role")) || this.closest("search,[role=search]") !== null,
  };
}`;
/** Whether what is on top there belongs to it. A label is as good as what it is the label of. */
const HAS = `function (hit) {
  ${UP}
  for (let one = hit; one; one = up(one)) if (one === this || (one.localName === "label" && one.control === this)) return true;
  return false;
}`;
const LAYER = `function (below) {
  const it = this.nodeType === 1 ? this : this.parentElement;
  const layer = it.closest(${JSON.stringify(LAYERS)});
  return layer && !(below && layer.contains(below)) ? layer : it;
}`;
/** What is in one that runs apart is not known here, only that it is there. */
const IS_FRAME = "function () { return /^(i?frame|fencedframe|object|embed)$/.test(this.localName) }";
const LABEL = "function () { return this.labels?.[0] ?? null }";
const CENTER = `function () { this.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }) }`;
const FOCUSED = `(() => {
  let one = document.activeElement;
  while (one?.shadowRoot?.activeElement) one = one.shadowRoot.activeElement;
  return one === document.body ? null : one;
})()`;
/** Puts the cursor behind what is there, or takes all of it. */
const SELECT = `function (all) {
  const chosen = this.ownerDocument.getSelection();
  if (this.select) this.select();
  else chosen.selectAllChildren(this);
  if (all) return;
  if (this.select) chosen.modify("move", "forward", "character");
  else chosen.collapseToEnd();
}`;
/** A list and a date open a window of the system's, where no hand of an agent's gets to. */
const GIVE = `function (value) {
  const { get, set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  const before = get.call(this);
  this.focus();
  set.call(this, value);
  if (get.call(this) === "" && value !== "") return void set.call(this, before);
  for (const name of ["input", "change"]) this.dispatchEvent(new Event(name, { bubbles: true, composed: name === "input" }));
  return get.call(this);
}`;
const CHOOSE = `function (wanted) {
  const plain = (text) => text.replace(/\\s+/g, " ").trim();
  const all = [...this.options];
  const found =
    all.find((one) => plain(one.label) === plain(wanted)) ?? all.find((one) => one.value === wanted) ??
    all.find((one) => plain(one.label).toLowerCase() === plain(wanted).toLowerCase());
  if (!found || found.disabled || found.closest("optgroup:disabled"))
    return { has: all.filter((one) => !one.disabled).slice(0, 50).map((one) => plain(one.label)) };
  this.focus();
  found.selected = true;
  for (const name of ["input", "change"]) this.dispatchEvent(new Event(name, { bubbles: true, composed: name === "input" }));
  return { chosen: plain(found.label) };
}`;
/** Of the places from the middle to the side the first one with which the page itself goes, and not a list in it. */
const ROLLS = `(() => {
  const page = document.scrollingElement ?? document.documentElement;
  const isList = (one) => one !== page && one !== document.body && one.scrollHeight > one.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(one).overflowY);
  const rolls = ({ x, y }) => {
    for (let one = document.elementFromPoint(x, y); one; one = one.parentElement) if (isList(one) || one.localName === "iframe") return false;
    return true;
  };
  const places = [0.5, 0.25, 0.75, 0.02, 0.98].flatMap((x) => [0.5, 0.25, 0.75].map((y) => ({ x: innerWidth * x, y: innerHeight * y })));
  return (page.scrollHeight > page.clientHeight + 1 && places.find(rolls)) || places[0];
})()`;
/** How far all is that goes with a finger there. In a frame nobody knows. */
const goneAt = ({ x, y }: Place) => `(() => {
  const gone = [scrollY];
  for (let one = document.elementFromPoint(${x}, ${y}); one; one = one.parentElement)
    gone.push(one.localName === "iframe" ? Math.random() : one.scrollTop);
  return gone.join();
})()`;
const AT_REST = `new Promise((done) => {
  const end = () => (watch.disconnect(), done());
  let timer = setTimeout(end, ${STILL_MS});
  const watch = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(end, ${STILL_MS});
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  setTimeout(end, 5 * ${STILL_MS});
})`;

const FORMS: Record<string, string> = {
  ...{ date: "2026-12-24", time: "14:30", "datetime-local": "2026-12-24T14:30", month: "2026-12", week: "2026-W52" },
  ...{ color: "#ff8800", range: "7" },
};

const KEYS: Record<string, number> = {
  ...{ Backspace: 8, Tab: 9, Enter: 13, Escape: 27, Space: 32, PageUp: 33, PageDown: 34, End: 35, Home: 36 },
  ...{ ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Insert: 45, Delete: 46 },
  ...Object.fromEntries(Array.from({ length: 12 }, (_, at) => [`F${at + 1}`, 112 + at])),
};
/** The browser of a page is on this computer. */
const IS_MAC = process.platform === "darwin";

export type Key = { key: string; code: string; keyCode: number; modifiers: number };

/** `Meta+A` as the browser wants it. */
export function keyOf(written: string): Key {
  const parts = written.split(/\+(?=.)/);
  const last = parts.pop()!;
  const held = parts.map((one) => (MODIFIERS as Record<string, number>)[one]);
  const isLetter = /^[a-z\d]$/i.test(last);
  // A line break is Enter, by a name that nobody asks about.
  if (held.includes(undefined) || (KEYS[last] === undefined && !/^\P{C}$/u.test(last)))
    throw new Error(
      `There is no key ${JSON.stringify(written)}. Such as: Enter, Escape, Tab, ArrowDown, Shift+Tab, Meta+A`,
    );
  const modifiers = held.reduce<number>((all, one) => all | one!, 0);
  if (modifiers & (MODIFIERS.Meta | MODIFIERS.Control) && /^[cvx]$/i.test(last))
    throw new Error("The clipboard is the person's. To write something there is type");
  const code = !isLetter ? (KEYS[last] ? last : "") : /\d/.test(last) ? `Digit${last}` : `Key${last.toUpperCase()}`;
  const keyCode = KEYS[last] ?? (isLetter ? last.toUpperCase().charCodeAt(0) : 0);
  return { key: last === "Space" ? " " : last, code, keyCode, modifiers };
}

const ELSEWHERE = "a frame of another site that cannot be reached";
const NO_CHOOSER = "A file is chosen with agent_browser: upload, with a selector and the path";
const SEEN = "({ width: innerWidth, height: innerHeight, left: scrollX, top: scrollY })";

type IsStill = (now: Thing) => void;
/** An element as the browser describes it, with what is in it. */
type Drawn = { backendNodeId: number; pseudoElements?: Drawn[]; children?: Drawn[]; shadowRoots?: Drawn[] };

type Object = { objectId: string; frame: Reached };
type Box = { left: number; top: number; right: number; bottom: number };

/** What a page may do that nobody asked for, and that an agent is to hear. */
type Came = { windows: string[]; files: boolean; downloads: string[] };

/**
 * An agent's hand on a page, by the way of its look: it does there what a person does, with the browser's own events of
 * a mouse, a finger or a keyboard. Who watches the page sees where.
 */
export class Hand {
  readonly #look: Look;
  readonly #tab: Held;
  readonly came: Came = { windows: [], files: false, downloads: [] };
  /**
   * Throws when it may do nothing there any more: the page is another one, or the person has stopped it. The browser
   * numbers what is on another page from the start again, so a mark would hit anything.
   */
  may: () => Promise<void> = () => Promise.resolve();
  /** What the page is still getting. */
  readonly #coming = new Map<string, string | undefined>();
  /** The frames that run apart, where something was done. What goes on in others, such as an ad, is of no matter. */
  readonly #used = new Set<Part>();
  #dragged: object | undefined;
  /** Through once the page there was is gone. It answers nothing any more then, and nobody says so. */
  #left = Promise.withResolvers<void>();
  /** The page is shown as a phone has it. */
  #isTouched = false;

  constructor(look: Look, tab: Held) {
    this.#look = look;
    this.#tab = tab;
    look.onEvent = (event) => this.#hear(event);
  }

  #hear({ method, params, sessionId }: BrowserEvent): void {
    const { requestId, type = "", frameId } = params as { requestId: string; type?: string; frameId?: string };
    if (method === "Network.requestWillBeSent") {
      // Of a frame that runs by itself nobody says here when it has come.
      const isFrame = type === "Document" && frameId !== this.#look.main;
      if (!isFrame && !/^(EventSource|Ping|Media)$/.test(type)) this.#coming.set(requestId, sessionId);
    } else if (method === "Page.frameRequestedNavigation" && frameId === this.#look.main) {
      if (params.disposition === "currentTab") this.#coming.set("another page", sessionId);
    } else if (method === "Network.loadingFinished" || method === "Network.loadingFailed")
      this.#coming.delete(requestId);
    else if (method === "Page.frameNavigated") {
      const { frame } = params as { frame: { parentId?: string; loaderId: string } };
      if (frame.parentId !== undefined) return;
      // Nobody says any more what became of the rest.
      for (const id of this.#coming.keys()) if (id !== frame.loaderId) this.#coming.delete(id);
      this.#left.resolve();
      this.#left = Promise.withResolvers();
    } else if (method === "Target.detachedFromTarget") {
      for (const [id, of] of this.#coming) if (of === params.sessionId) this.#coming.delete(id);
    } else if (method === "Page.windowOpen") this.came.windows.push(params.url as string);
    else if (method === "Page.downloadWillBegin") {
      this.came.downloads.push(params.suggestedFilename as string);
      // It was no other page after all.
      this.#coming.delete("another page");
    } else if (method === "Page.fileChooserOpened") this.came.files = true;
    else if (method === "Input.dragIntercepted") this.#dragged = params.data as object;
  }

  /** The page is getting something, or goes to another one. */
  get isBusy(): boolean {
    return this.#coming.size > 0;
  }

  async begin(): Promise<void> {
    this.#isTouched = (await this.#look.shown()).mobile;
    await this.#listen(this.#look.ask);
  }
  async #listen(ask: Part["ask"]): Promise<void> {
    await ask("Network.enable");
    // Else the system would ask for a file, on the screen of this computer.
    await ask("Page.setInterceptFileChooserDialog", { enabled: true });
  }
  /** What is done in a frame is done in those around it too, as far as a page knows. */
  async #use(part: Part): Promise<void> {
    for (let one = part; one.within; one = one.within) {
      if ([...this.#used].some(({ id, ask }) => id === one.id && ask === one.ask)) continue;
      await this.#listen(one.ask);
      this.#used.add(one);
    }
  }

  /** The person comes first: waits until they have done nothing in the page for a while. */
  async quiet(): Promise<void> {
    const late = Date.now() + PATIENCE_MS;
    for (;;) {
      const left = this.#tab.usedAt() + QUIET_MS - Date.now();
      if (left <= 0) return;
      if (Date.now() + left > late) throw new Error(USED);
      await Bun.sleep(left);
    }
  }

  /** What has this mark. */
  async find({ element, document }: Pick<Thing, "element" | "document">): Promise<Thing> {
    const found = await this.#objectOf(element, await this.#frames(document));
    if (found) return await this.#about(found);
    throw new Error(`e${element}${document && `.${document}`} is not on the page any more: read_page again`);
  }

  /** What is seen at a place. */
  async at(place: Place): Promise<Thing> {
    const hit = await this.#hit(place);
    if (!hit) throw new Error(`There is nothing at ${place.x}, ${place.y}: that is not on what is seen of the page`);
    if (hit.isFrame) throw new Error(`That is ${ELSEWHERE}`);
    return { ...(await this.#about(await this.#run(hit, CONTROL_AT))), at: place };
  }

  /** What the keys go to. */
  async focused(): Promise<Thing | undefined> {
    const frames = await this.#frames();
    let [frame] = frames;
    while (frame) {
      const { part } = frame;
      const contextId = await this.#look.world(part, frame.id);
      const { result } = await part.ask("Runtime.evaluate", { expression: FOCUSED, contextId });
      const { objectId } = result as { objectId?: string };
      if (objectId === undefined) return undefined;
      const { node } = await part.ask("DOM.describeNode", { objectId });
      const { nodeName, frameId } = node as { nodeName: string; frameId?: string };
      if (!/^i?frame$/i.test(nodeName)) return await this.#about({ objectId, frame });
      frame = frames.find(({ id }) => id === frameId);
    }
    throw new Error(`The keys would go to ${ELSEWHERE}`);
  }

  /** How much larger than itself the page is shown: below 1 where a wide one is fitted to a phone. */
  async #scale(): Promise<number> {
    const { cssVisualViewport } = await this.#look.ask("Page.getLayoutMetrics");
    return (cssVisualViewport as { scale: number }).scale;
  }

  /** The page and the frames in it, or those whose marks end with this. */
  async #frames(document?: string): Promise<Reached[]> {
    const all = await this.#look.reached();
    return document === undefined ? all : all.filter((one) => one.document === document);
  }

  /** It as an object of the one of these frames that it is in. */
  async #objectOf(element: number, frames: Reached[]): Promise<Object | undefined> {
    for (const frame of frames) {
      const { part, id } = frame;
      // A frame may be gone by now.
      const resolved = async () => {
        const executionContextId = await this.#look.world(part, id);
        return await part.ask("DOM.resolveNode", { backendNodeId: element, executionContextId });
      };
      const got = await resolved().catch(() => undefined);
      const { objectId } = (got?.object ?? {}) as { objectId?: string };
      if (objectId === undefined) continue;
      const found = { objectId, frame };
      // One that was taken out is still there for a script that has it.
      if (await this.#ran(found, "function () { return this.isConnected }")) return found;
    }
    return undefined;
  }

  /** Runs something on it, and gives what comes of that as an object there. */
  async #run({ objectId, frame }: Object, functionDeclaration: string, other?: Object): Promise<Object> {
    const args = other === undefined ? [] : [{ objectId: other.objectId }];
    const { result } = await frame.part.ask("Runtime.callFunctionOn", {
      ...{ objectId, functionDeclaration, arguments: args },
    });
    return { objectId: (result as { objectId: string }).objectId, frame };
  }
  /** The same, with what comes of it as it is. */
  async #ran<T>({ objectId, frame }: Object, functionDeclaration: string, argument?: object): Promise<T> {
    const { result, exceptionDetails } = await frame.part.ask("Runtime.callFunctionOn", {
      ...{ objectId, functionDeclaration, returnByValue: true },
      arguments: argument === undefined ? [] : [argument],
    });
    if (exceptionDetails) throw new Error("The page does not let that be done");
    return (result as { value: T }).value;
  }

  async #about(it: Object): Promise<Thing> {
    const { by: url, part, document } = it.frame;
    const { node } = await part.ask("DOM.describeNode", { objectId: it.objectId });
    const about = await this.#ran<Omit<Thing, "element" | "document" | "url" | "called" | "name"> & { tag: string }>(
      it,
      ABOUT,
    );
    const { called, name } = await this.#calledOf(it, about);
    await this.#use(part);
    await this.may();
    return { ...about, element: (node as { backendNodeId: number }).backendNodeId, document, url, called, name };
  }

  async #calledOf(it: Object, about?: { words: string; tag: string }): Promise<{ called: string; name: string }> {
    const how = { objectId: it.objectId, fetchRelatives: false };
    const { nodes } = await it.frame.part.ask("Accessibility.getPartialAXTree", how);
    const [node] = nodes as { ignored: boolean; role?: { value: string }; name?: { value?: string } }[];
    const { words, tag } = about ?? (await this.#ran<{ words: string; tag: string }>(it, ABOUT));
    const role = node?.ignored || /^(none|generic)$/.test(node?.role?.value ?? "none") ? tag : node!.role!.value;
    const name = (node?.name?.value || words).replace(/\s+/g, " ").trim().slice(0, 80);
    return { called: `${roleName(role)}${name && ` ${JSON.stringify(name)}`}`, name };
  }

  /** How much is seen of the page or of a frame that runs apart, in its own px, and how far that has gone. */
  async #seen(part?: Part): Promise<{ width: number; height: number; left: number; top: number }> {
    if (part?.within) return await this.#look.value(SEEN, part);
    const { cssVisualViewport } = await this.#look.ask("Page.getLayoutMetrics");
    const { clientWidth, clientHeight, pageX, pageY } = cssVisualViewport as Record<string, number>;
    return { width: clientWidth!, height: clientHeight!, left: pageX!, top: pageY! };
  }

  /** The element that a frame which runs apart is in, by its number in the part around it. */
  async #ownerOf({ id, within }: Part): Promise<number> {
    return (await within!.ask("DOM.getFrameOwner", { frameId: id })).backendNodeId as number;
  }

  /** Where that frame is in the part around it, which may have made it larger or turned it. */
  async #laid(part: Part): Promise<Laid> {
    const backendNodeId = await this.#ownerOf(part);
    const { model } = await part.within!.ask("DOM.getBoxModel", { backendNodeId });
    const [x = 0, y = 0, rightX = 0, rightY = 0, , , downX = 0, downY = 0] = (model as { content: number[] }).content;
    const { width, height } = await this.#seen(part);
    const right = { x: (rightX - x) / width, y: (rightY - y) / width };
    return { corner: { x, y }, right, down: { x: (downX - x) / height, y: (downY - y) / height } };
  }

  /** What is on top there. Undefined: nothing, for it is not on what is seen. */
  async #hit(place: Place): Promise<(Object & { isFrame: boolean }) | undefined> {
    const frames = await this.#frames();
    let { part } = frames[0]!;
    let { x, y } = place;
    let around: (Object & { isFrame: boolean }) | undefined;
    for (;;) {
      const { width, height, left, top } = await this.#seen(part);
      // That is the border of the frame.
      if (x < 0 || y < 0 || x >= width || y >= height) return around;
      const at = { x: Math.round(x + left), y: Math.round(y + top) };
      const hit = await part.ask("DOM.getNodeForLocation", at).catch(() => undefined);
      if (!hit) return around;
      const { backendNodeId, frameId } = hit as { backendNodeId: number; frameId: string };
      const frame = frames.find((one) => one.id === frameId && one.part.id === part.id);
      const found =
        frame && ((await this.#objectOf(backendNodeId, [frame])) ?? (await this.#drawsAt(backendNodeId, frame)));
      if (!found) return around;
      const isFrame = await this.#ran<boolean>(found, IS_FRAME);
      await this.may();
      around = { ...found, isFrame };
      if (!isFrame) return around;
      const { node } = await part.ask("DOM.describeNode", { objectId: found.objectId });
      const inner = frames.find((one) => one.id === (node as { frameId?: string }).frameId && one.part.id === one.id);
      if (!inner || inner.part.id === part.id) return around;
      // In a page that is shown larger or smaller, the browser presses beside the place in a frame within such a frame.
      if (part.within && (await this.#scale()) !== 1) return around;
      ({ part } = inner);
      ({ x, y } = placeIn(await this.#laid(part), { x, y }));
    }
  }

  /** What a `::before` or `::after` belongs to, such as a shade under the mouse: no script can have that itself. */
  async #drawsAt(drawn: number, frame: Reached): Promise<Object | undefined> {
    const { part, id } = frame;
    const contextId = await this.#look.world(part, id);
    const { result } = await part.ask("Runtime.evaluate", { expression: "document.documentElement", contextId });
    const { objectId } = result as { objectId?: string };
    if (objectId === undefined) return undefined;
    const { node } = await part.ask("DOM.describeNode", { objectId, depth: -1, pierce: true });
    const all = [node as Drawn];
    for (let one = all.pop(); one; one = all.pop()) {
      if (one.pseudoElements?.some(({ backendNodeId }) => backendNodeId === drawn))
        return await this.#objectOf(one.backendNodeId, [frame]);
      all.push(...(one.children ?? []), ...(one.shadowRoots ?? []));
    }
    return undefined;
  }

  /** What is over it at this place, in words. Undefined: nothing. */
  async #over({ element, document }: Thing, place: Place): Promise<string | undefined> {
    const hit = await this.#hit(place);
    if (!hit) return "the edge of the page";
    const own = await this.#objectOf(element, await this.#frames(document));
    // It is not to be pressed there, or cannot be asked.
    if (own && hit.isFrame && hit.frame.part.id !== own.frame.part.id && isWithin(own.frame.part, hit.frame.part))
      return ELSEWHERE;
    let over: Object = hit;
    // Two things are only to be compared in one part: of what is in a frame within it, that is the frame.
    if (own && isWithin(hit.frame.part, own.frame.part))
      for (let { part } = hit.frame; part.id !== own.frame.part.id; part = part.within!) {
        const around = (await this.#frames()).filter((one) => one.part.id === part.within!.id);
        const owner = await this.#objectOf(await this.#ownerOf(part), around);
        if (!owner) return ELSEWHERE;
        over = owner;
      }
    // An object of one frame means nothing in another, even in one part.
    const isBeside = own?.frame.id === over.frame.id;
    if (isBeside && (await this.#ran<boolean>(own!, HAS, { objectId: over.objectId })))
      return hit.isFrame || over !== hit ? "a frame of another site that is in it" : undefined;
    return (await this.#calledOf(await this.#run(over, LAYER, isBeside ? own : undefined))).called;
  }

  /** Where it can be pressed, as far as that is on what is seen: the middle of each of its parts. */
  async #placesOn(element: number, part: Part): Promise<Place[]> {
    const got = await part.ask("DOM.getContentQuads", { backendNodeId: element }).catch(() => undefined);
    let boxes = ((got?.quads ?? []) as number[][]).map(boxOf);
    for (let one: Part | undefined = part; one && boxes.length > 0; one = one.within) {
      const { width, height } = await this.#seen(one);
      boxes = boxes
        .map(({ left, top, right, bottom }) => ({
          ...{ left: Math.max(0, left), top: Math.max(0, top) },
          ...{ right: Math.min(width, right), bottom: Math.min(height, bottom) },
        }))
        .filter(({ left, top, right, bottom }) => right - left >= 1 && bottom - top >= 1);
      if (!one.within) break;
      const laid = await this.#laid(one);
      boxes = boxes.map(({ left, top, right, bottom }) => {
        const corners = [left, top, right, top, right, bottom, left, bottom];
        return boxOf(
          [0, 2, 4, 6].flatMap((at) => {
            const { x, y } = placeFrom(laid, { x: corners[at]!, y: corners[at + 1]! });
            return [x, y];
          }),
        );
      });
    }
    return boxes.map(({ left, top, right, bottom }) => ({ x: (left + right) / 2, y: (top + bottom) / 2 }));
  }

  /** Where to press it, once it is seen and at rest, and nothing is over it. */
  async #reach(thing: Thing): Promise<Place> {
    const { element, called, kind, at } = thing;
    if (thing.isDisabled) throw new Error(`${called} is disabled`);
    const late = Date.now() + REACH_MS;
    const own = await this.#own(thing);
    const { part } = own.frame;
    // A box that is drawn by the page itself is often a label, with the real one hidden beside it.
    const label = kind === "choice" ? await this.#run(own, LABEL) : undefined;
    const beside = label?.objectId && (await part.ask("DOM.describeNode", { objectId: label.objectId })).node;
    const all = [element, ...(beside ? [(beside as { backendNodeId: number }).backendNodeId] : [])];
    if (!at)
      await part.ask("DOM.scrollIntoViewIfNeeded", { objectId: (beside ? label! : own).objectId }).catch(() => {});
    let isCentered = at !== undefined;
    let before = "";
    for (;;) {
      const places = at ? [at] : (await Promise.all(all.map((one) => this.#placesOn(one, part)))).flat();
      const now = JSON.stringify(places);
      const isLate = Date.now() > late;
      if (now === before) {
        let over: string | undefined;
        for (const place of places) {
          over = await this.#over(thing, place);
          if (over === undefined) return place;
        }
        if (isLate) throw new Error(over ? `${called} is covered by ${over}` : `${called} is not seen on the page`);
        // It may be under something that stays where it is while the page goes by. And a wheel from before may still
        // have been on its way, and have taken it out of sight again.
        if (!isCentered || (!at && places.length === 0)) await this.#ran(own, CENTER);
        isCentered = true;
      } else if (isLate) throw new Error(`${called} does not stand still`);
      before = now;
      await Bun.sleep(TRY_MS);
    }
  }

  async #own({ element, document, called }: Thing): Promise<Object> {
    const own = await this.#objectOf(element, await this.#frames(document));
    await this.may();
    if (own) return own;
    throw new Error(`${called} is not on the page any more: read_page again`);
  }

  /** Shows who watches where the hand is, and is as long on its way as they see it. */
  async #show({ x, y }: Place, isDown = false, ms = 0): Promise<boolean> {
    const isSeen = this.#tab.show({ x, y, by: this.#isTouched ? "finger" : "mouse", isDown, ms });
    this.#tab.last = { x, y, at: Date.now() + ms };
    if (isSeen && ms > 0) await Bun.sleep(ms);
    return isSeen;
  }
  async #travel(to: Place): Promise<boolean> {
    const { last } = this.#tab;
    const far = last && Date.now() - last.at < FADED_MS ? Math.hypot(to.x - last.x, to.y - last.y) : 0;
    return await this.#show(to, false, Math.round(Math.min(MOST_MS, LEAST_MS + far / 4)));
  }

  /** Has the hand over it. */
  async #goTo(thing: Thing): Promise<Place> {
    for (;;) {
      const place = await this.#reach(thing);
      if (!(await this.#travel(place))) return place;
      // The page has gone on meanwhile, and so has the person.
      await this.quiet();
      if ((await this.#over(thing, place)) === undefined) return place;
    }
  }

  /** What a page asks with `alert` stops it in the middle of that: then it is done. */
  async #do(method: string, params: Fields, ms?: number, silent?: Error): Promise<void> {
    if (this.#tab.dialog()) return;
    const done = this.#look.ask(method, params, ms, silent);
    await Promise.race([done, this.#left.promise]).catch((error: unknown) => {
      if (!this.#tab.dialog()) throw error;
    });
  }
  /** The same for what begins something there. */
  async #begin(does: () => Promise<void>): Promise<void> {
    if (this.#tab.dialog()) return;
    await this.may();
    await does();
  }
  #mouse(type: string, { x, y }: Place, more: Fields = {}): Promise<void> {
    return this.#do("Input.dispatchMouseEvent", { type, x, y, ...more });
  }
  async #touch(type: string, at?: Place): Promise<void> {
    const touch = { type, touchPoints: at ? [{ x: at.x, y: at.y }] : [] };
    // In Veynode's window it may wait until the person has written their word.
    if (type === "touchStart") return await this.#do("Input.dispatchTouchEvent", touch);
    const late = new Error("The finger was not answered");
    await this.#do("Input.dispatchTouchEvent", touch, TOUCH_MS, late).catch(async (error: unknown) => {
      if (error !== late) throw error;
      // Now and then the browser takes one for itself, to scroll, and says nothing. A page that hangs says nothing here.
      await this.#look.where();
    });
  }

  /** The mouse may have brought something up there, such as the buttons of a row, and so may a first press. */
  async #isOnTop(thing: Thing, place: Place): Promise<void> {
    if (this.#isTouched || this.#tab.dialog()) return;
    const over = await this.#over(thing, place);
    if (over !== undefined) throw new Error(`${thing.called} is covered by ${over} now that the mouse is there`);
  }

  /** `isStill`: throws when it is not to be pressed, now that the mouse is over it, or that it was pressed once. */
  async click(
    thing: Thing,
    { double, right, isStill }: { double: boolean; right: boolean; isStill: IsStill | undefined },
  ): Promise<void> {
    if (thing.kind === "select")
      throw new Error(`${thing.called} is a list: { do: "choose" } takes one of its options`);
    if (thing.kind === "file") throw new Error(NO_CHOOSER);
    if (thing.kind === "value" && thing.type === "color")
      throw new Error(`${thing.called} opens a window of the system's: { do: "type" } gives it a value`);
    if (right && this.#isTouched) throw new Error("The page is shown as on a phone, where no mouse has a right button");
    await this.#press(thing, isStill, double, right);
  }

  async #press(thing: Thing, isStill: IsStill | undefined, double = false, right = false): Promise<void> {
    const place = await this.#goTo(thing);
    const button = right ? "right" : "left";
    if (!this.#isTouched) await this.#begin(() => this.#mouse("mouseMoved", place));
    for (let clickCount = 1; clickCount <= (double ? 2 : 1); clickCount++) {
      if (isStill && !this.#tab.dialog()) isStill(await this.find(thing));
      await this.#isOnTop(thing, place);
      const isSeen = await this.#show(place, true);
      const how = { button, clickCount };
      if (this.#isTouched) await this.#begin(() => this.#touch("touchStart", place));
      else await this.#begin(() => this.#mouse("mousePressed", place, { ...how, buttons: right ? 2 : 1 }));
      if (isSeen) await Bun.sleep(PRESS_MS[this.#isTouched ? "finger" : "mouse"]);
      if (this.#isTouched) await this.#touch("touchEnd");
      else await this.#mouse("mouseReleased", place, how);
      await this.#show(place);
    }
  }

  async hover(thing: Thing): Promise<void> {
    if (this.#isTouched) throw new Error("The page is shown as on a phone, where nothing hovers: click it");
    const place = await this.#goTo(thing);
    await this.#begin(() => this.#mouse("mouseMoved", place));
  }

  /** Puts the cursor into a field, behind what is in it. */
  async enter(thing: Thing, isStill?: IsStill): Promise<void> {
    await this.#press(thing, isStill);
    const field = await this.focused();
    if (field?.kind === "text" && isSameElement(field, thing)) await this.#select(field, false);
  }
  async #select(field: Thing, all: boolean): Promise<void> {
    await this.#ran(await this.#own(field), SELECT, { value: all });
  }

  /** Writes where the cursor is. */
  async write(field: Thing, text: string, clear: boolean): Promise<void> {
    if (clear) await this.#select(field, true);
    if (text) await this.#begin(() => this.#do("Input.insertText", { text }));
    else if (clear) await this.press(keyOf("Backspace"));
  }

  /** Gives a field a value that nobody writes as a text, such as a date. */
  async give(thing: Thing, value: string): Promise<void> {
    await this.#goTo(thing);
    const own = await this.#own(thing);
    const given = await this.#ran<string | undefined>(own, GIVE, { value });
    if (given === undefined) throw new Error(`${thing.called} takes a value such as ${FORMS[thing.type]}`);
  }

  async choose(thing: Thing, option: string): Promise<void> {
    if (thing.kind !== "select")
      throw new Error(`${thing.called} is no list of the browser's own: click it, and then what you want in it`);
    await this.#goTo(thing);
    const own = await this.#own(thing);
    const { has } = await this.#ran<{ has?: string[] }>(own, CHOOSE, { value: option });
    if (has) throw new Error(`${thing.called} has no ${JSON.stringify(option)}. It has: ${has.join(", ")}`);
  }

  async press({ key, code, keyCode, modifiers }: Key): Promise<void> {
    const isShortcut = (modifiers & (MODIFIERS.Meta | MODIFIERS.Control)) !== 0;
    const text = isShortcut ? "" : key === "Enter" ? "\r" : [...key].length === 1 ? key : "";
    // An agent does not always know which system the page is on: for these two either key will do.
    const isEither = isShortcut && /^[az]$/i.test(key);
    const main = IS_MAC ? MODIFIERS.Meta : MODIFIERS.Control;
    const command = editingOf(key, isEither ? main | (modifiers & MODIFIERS.Shift) : modifiers, IS_MAC);
    const how = { key, code, modifiers, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode };
    const down = {
      ...{ type: text ? "keyDown" : "rawKeyDown", ...how },
      ...(text && { text, unmodifiedText: text }),
      ...(command && { commands: [command] }),
    };
    await this.#begin(() => this.#do("Input.dispatchKeyEvent", down));
    await this.#do("Input.dispatchKeyEvent", { type: "keyUp", ...how });
    this.#tab.pressed();
  }

  /** To a thing, or by so many px: with what is there, or with the page. */
  async scroll(on: Thing | undefined, by: number | undefined): Promise<void> {
    if (by === undefined) {
      if (on) await this.#reachWith(on);
      return;
    }
    if (this.#isTouched && Math.abs(by) < LEAST_PULL)
      throw new Error(`A finger scrolls by ${LEAST_PULL} px at least: with less it taps`);
    const { height } = await this.#seen();
    const at = on ? (on.at ?? (await this.#reach(on))) : await this.#look.value<Place>(ROLLS);
    if (!this.#isTouched) {
      await this.#travel(at);
      return await this.#begin(() => this.#mouse("mouseWheel", at, { deltaX: 0, deltaY: by }));
    }
    // A finger has only so much room, and is put down again.
    const [least, most] = [height * 0.1, height * 0.9];
    for (let left = by; Math.abs(left) >= LEAST_PULL && !this.#tab.dialog();) {
      const from = on ? at.y : left > 0 ? height * 0.8 : height * 0.2;
      const to = Math.min(Math.max(from - left, least), most);
      if (Math.abs(from - to) < LEAST_PULL) break;
      left -= from - to;
      const before = await this.#look.value(goneAt({ x: at.x, y: from }));
      await this.#travel({ x: at.x, y: from });
      await this.#pull({ x: at.x, y: from }, { x: at.x, y: to });
      // It is at its end.
      if (!this.#tab.dialog() && (await this.#look.value(goneAt({ x: at.x, y: from }))) === before) break;
    }
  }
  async #reachWith(thing: Thing): Promise<void> {
    await this.#ran(await this.#own(thing), CENTER);
    await this.#travel(await this.#reach({ ...thing, isDisabled: false }));
  }

  /** A finger that is put down, moves and is lifted. */
  async #pull(from: Place, to: Place): Promise<void> {
    await this.#show(from, true);
    await this.#begin(() => this.#touch("touchStart", from));
    for (const place of wayOf(from, to)) {
      await this.#show(place, true, FRAME_MS);
      await this.#touch("touchMove", place);
    }
    await Bun.sleep(LIFT_MS);
    await this.#touch("touchEnd");
    await this.#show(to);
  }

  async drag(on: Thing, to: Thing): Promise<void> {
    await this.#reach({ ...to, isDisabled: false });
    const from = await this.#goTo(on);
    const [end] = to.at ? [to.at] : await this.#placesOn(to.element, (await this.#own(to)).frame.part);
    if (!end) throw new Error(`${on.called} and ${to.called} are not seen at the same time`);
    if (this.#isTouched) return await this.#pull(from, end);
    // The system would take it over else, with the person's own mouse.
    await this.#look.ask("Input.setInterceptDrags", { enabled: true });
    this.#dragged = undefined;
    try {
      await this.#begin(() => this.#mouse("mouseMoved", from));
      await this.#isOnTop(on, from);
      await this.#show(from, true);
      await this.#begin(() => this.#mouse("mousePressed", from, { button: "left", buttons: 1, clickCount: 1 }));
      let data: object | undefined;
      const carry = (type: string, at: Place) => this.#do("Input.dispatchDragEvent", { type, ...at, data });
      for (const place of wayOf(from, end)) {
        await this.#show(place, true, FRAME_MS);
        if (!data) {
          await this.#mouse("mouseMoved", place, { button: "left", buttons: 1 });
          data = this.#dragged;
          if (data) await carry("dragEnter", place);
        } else await carry("dragOver", place);
      }
      if (data) {
        await carry("dragOver", end);
        await carry("drop", end);
      }
      await this.#mouse("mouseReleased", end, { button: "left", clickCount: 1 });
      await this.#show(end);
    } finally {
      if (!this.#tab.dialog()) await this.#look.ask("Input.setInterceptDrags", { enabled: false });
    }
  }

  /** Waits until this can be read on the page. */
  async wait(text: string, read: () => Promise<string[]>): Promise<void> {
    const late = Date.now() + WAIT_MS;
    while (!(await read()).some((line) => line.includes(text))) {
      if (this.#tab.dialog()) return;
      if (Date.now() > late) throw new Error(`${JSON.stringify(text)} did not come within ${WAIT_MS / 1000} s`);
      await Bun.sleep(STILL_MS);
    }
  }

  /**
   * The files that the page had it keep and that it was not told of yet. Waits for what is still coming, but not for
   * longer than this. `theirs`: the browser has given it to the person.
   */
  async files(ms: number): Promise<(Kept | { name: string; state: "theirs" })[]> {
    const { files } = this.#tab;
    if (!files) return this.came.downloads.splice(0).map((name) => ({ name: plainName(name), state: "theirs" }));
    const late = Date.now() + ms;
    while (files.some(({ state }) => state === "coming") && Date.now() < late) await Bun.sleep(TRY_MS);
    const told = files.map((file) => ({ ...file }));
    files.splice(0, files.length, ...files.filter(({ state }) => state === "coming"));
    return told;
  }

  /** Waits until what was done has had its effect: nothing is on its way, and nothing changes. But not for long. */
  async rest(): Promise<void> {
    const late = Date.now() + REST_MS;
    while (Date.now() < late && !this.#tab.dialog()) {
      // It may be another page in the middle of that.
      const isStill = await this.#look.value(AT_REST).then(
        () => true,
        () => false,
      );
      // One of these may be gone by now.
      await Promise.all([...this.#used].map((part) => this.#look.value(AT_REST, part).catch(() => {})));
      if (isStill && this.#coming.size === 0 && this.#look.isLoaded) return;
      await Bun.sleep(TRY_MS);
    }
  }
}

/** A frame in what is around it: its corner, and where one px to the right and one down in it go there. */
type Laid = { corner: Place; right: Place; down: Place };
const placeFrom = ({ corner, right, down }: Laid, { x, y }: Place): Place => ({
  x: corner.x + right.x * x + down.x * y,
  y: corner.y + right.y * x + down.y * y,
});
/** The other way round. Of a frame that is as thin as a line there is none. */
function placeIn({ corner, right, down }: Laid, at: Place): Place {
  const [x, y] = [at.x - corner.x, at.y - corner.y];
  const whole = right.x * down.y - right.y * down.x;
  return { x: (x * down.y - y * down.x) / whole, y: (y * right.x - x * right.y) / whole };
}
function boxOf(quad: number[]): Box {
  const [xs, ys] = [quad.filter((_, at) => at % 2 === 0), quad.filter((_, at) => at % 2 === 1)];
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}
function isWithin(part: Part, outer: Part): boolean {
  for (let one: Part | undefined = part; one; one = one.within) if (one.id === outer.id) return true;
  return false;
}
export const isSameElement = (one: Thing, other: Thing): boolean =>
  one.element === other.element && one.document === other.document;

/** The places on the way, with the first ones near: a page takes it for a drag once it has moved a little. */
function wayOf(from: Place, to: Place): Place[] {
  return Array.from({ length: MOVES }, (_, at) => {
    const part = ((at + 1) / MOVES) ** 1.5;
    return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
  });
}
