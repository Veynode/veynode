import type { DiskEntry } from "@veynode/protocol";

import type { Disk } from "./disks";

/** The files on a Mac's screen: a window of the Finder, those on the desktop, and what is dragged there. */

/** `paths`: they are of this computer. Else another one's, which are copied. */
export type Carried = {
  names: { name: string; folder?: true | undefined }[];
  paths?: string[] | undefined;
  copies?: true | undefined;
};
type Spot = { x: number; y: number };
type Frame = Spot & { w: number; h: number };
type Cell = Frame & { path: string; entry: DiskEntry };
export type Pens = {
  on: () => CanvasRenderingContext2D;
  box: (x: number, y: number, w: number, h: number, r: number | number[], fill: string) => void;
  text: (s: string, x: number, y: number, font: string, fill: string, align?: CanvasTextAlign) => number;
  sign: (name: string, x: number, y: number, size: number, color: string) => void;
};

const PLACES = ["Desktop", "Documents", "Downloads"];
const SIDE = 230;
/** Of a file with its name. It is large, as the whole screen is shown small. */
const CELL = { w: 206, h: 184 };
const ICON = 104;
const BLUE = "#0a6cff";
const TWICE_MS = 450;
const SLOP = 8;
const COLOURS: Record<string, string> = {
  pdf: "#e2483d",
  xlsx: "#1f8a4c",
  csv: "#1f8a4c",
  docx: "#2b67c9",
  mp3: "#d6457f",
  mov: "#5a5a66",
  zip: "#8a7a5c",
};
const isIn = ({ x, y, w, h }: Frame, at: Spot) => at.x > x && at.x < x + w && at.y > y && at.y < y + h;

function drawIcon(
  { on, box, text }: Omit<Pens, "sign">,
  font: string,
  name: string,
  isFolder: boolean,
  x: number,
  y: number,
) {
  const c = on();
  if (isFolder) {
    box(x + 4, y + 14, 44, 22, 7, "#4aa7e8");
    box(x + 4, y + 22, 96, 68, 9, "#6cc0f7");
    return;
  }
  const ending = name.includes(".") ? name.split(".").at(-1)!.toLowerCase() : "";
  if (/^(jpe?g|png|gif|webp|heic|avif)$/.test(ending)) {
    box(x + 2, y + 14, 100, 76, 6, "#ffffff");
    box(x + 7, y + 19, 90, 66, 3, "#8cc7e6");
    box(x + 7, y + 58, 90, 27, [0, 0, 3, 3], "#2f7f86");
    c.fillStyle = "#ffd27a";
    c.beginPath();
    c.arc(x + 72, y + 42, 9, 0, 7);
    c.fill();
  } else {
    c.save();
    c.shadowColor = "#00000040";
    c.shadowBlur = 6;
    c.shadowOffsetY = 2;
    box(x + 16, y + 2, 72, 94, 6, "#ffffff");
    c.restore();
    for (const [i, w] of [46, 52, 40].entries()) box(x + 26, y + 18 + i * 12, w, 4, 2, "#d5d8de");
    if (ending !== "")
      text(
        ending.slice(0, 4).toUpperCase(),
        x + 52,
        y + 82,
        `800 21px ${font}`,
        COLOURS[ending] ?? "#6b7280",
        "center",
      );
  }
}

/** The same for a page, as a picture of its own. */
export function pictureOfFile(name: string, isFolder: boolean): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement("canvas"), { width: ICON, height: ICON });
  const c = canvas.getContext("2d")!;
  const box: Pens["box"] = (x, y, w, h, r, fill) => {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  const text: Pens["text"] = (s, x, y, font, fill, align = "left") => {
    Object.assign(c, { font, fillStyle: fill, textAlign: align });
    c.fillText(s, x, y);
    return c.measureText(s).width;
  };
  drawIcon({ on: () => c, box, text }, "-apple-system, system-ui, sans-serif", name, isFolder, 0, 0);
  return canvas;
}

export function makeFinder(disk: Disk, { on, box, text, sign }: Pens, font: string, later: () => void) {
  const placeAt = (name: string) => `${disk.home}/${name}`;
  let folder = placeAt("Documents");
  let chosen: string[] = [];
  let scroll = 0;
  let carried: Carried | undefined;
  let at: Spot = { x: 0, y: 0 };
  /** Pressed, and not dragged yet. */
  let pressed: { cell: Cell; at: Spot } | undefined;
  let last = { path: "", when: 0 };
  disk.watch(() => {
    chosen = disk.arrived;
    later();
  });
  const go = (to: string) => {
    folder = to;
    chosen = [];
    scroll = 0;
  };

  const inside = (win: Frame, head: number): Frame => ({
    x: win.x + SIDE,
    y: win.y + head,
    w: win.w - SIDE,
    h: win.h - head,
  });
  const cellsIn = (win: Frame, head: number): Cell[] => {
    const room = inside(win, head);
    const across = Math.floor((room.w - 16) / CELL.w);
    return disk.in(folder).map((entry, i) => ({
      x: room.x + 12 + (i % across) * CELL.w,
      y: room.y + 14 + Math.floor(i / across) * CELL.h - scroll,
      ...CELL,
      path: `${folder}/${entry.name}`,
      entry,
    }));
  };
  const placesIn = (win: Frame, head: number) =>
    PLACES.map((name, i) => ({ x: win.x + 12, y: win.y + head + 14 + i * 48, w: SIDE - 24, h: 42, name }));
  /** From the upper right corner down, as on a Mac. */
  const onDesktop = (): Cell[] =>
    disk.in(placeAt("Desktop")).map((entry, i) => ({
      x: 1600 - 16 - CELL.w * (1 + Math.floor(i / 4)),
      y: 60 + (i % 4) * CELL.h,
      ...CELL,
      path: `${placeAt("Desktop")}/${entry.name}`,
      entry,
    }));

  /** The middle of a long name goes, as its ending says what it is. */
  const cut = (name: string, wide: number, how: string) => {
    const c = on();
    c.font = how;
    let end = name.length;
    let short = name;
    while (c.measureText(short).width > wide && end > 6) short = `${name.slice(0, --end - 6)}…${name.slice(-6)}`;
    return short;
  };
  const icon = (name: string, isFolder: boolean, x: number, y: number) =>
    drawIcon({ on, box, text }, font, name, isFolder, x, y);
  const item = ({ x, y, path, entry }: Cell, ink: string) => {
    const isTarget = carried && entry.folder && target?.folder === path;
    const isChosen = chosen.includes(path) || isTarget;
    const middle = x + CELL.w / 2;
    if (isChosen) box(middle - ICON / 2 - 8, y + 2, ICON + 16, ICON + 8, 12, isTarget ? "#0a6cff40" : "#00000017");
    icon(entry.name, entry.folder === true, middle - ICON / 2, y + 6);
    const how = `500 22px ${font}`;
    const name = cut(entry.name, CELL.w - 22, how);
    on().font = how;
    const wide = on().measureText(name).width;
    if (isChosen) box(middle - wide / 2 - 8, y + 119, wide + 16, 30, 8, BLUE);
    text(name, middle, y + 141, how, isChosen ? "#fff" : ink, "center");
  };

  /** Where what is dragged would go now. */
  let target: { folder: string; isWindow?: boolean } | undefined;
  type Win = { win: Frame; head: number } | undefined;
  /** `win`: that of the Finder where it is under the pointer, and null is another app. */
  const find = (win: Win | null, where: Spot): typeof target => {
    if (win === null) return undefined;
    const cells = win ? cellsIn(win.win, win.head) : onDesktop();
    const own = cells.find((cell) => cell.entry.folder && isIn(cell, where) && !carried?.paths?.includes(cell.path));
    if (own) return { folder: own.path };
    if (!win) return { folder: placeAt("Desktop") };
    const place = placesIn(win.win, win.head).find((one) => isIn(one, where));
    if (place) return { folder: placeAt(place.name) };
    return isIn(inside(win.win, win.head), where) ? { folder, isWindow: true } : undefined;
  };

  return {
    /** To its documents, as at the start. */
    home: () => go(placeAt("Documents")),
    /** Where the middle of a file is in the window, or a free place there. */
    spot: (win: Frame, head: number, name?: string): Spot | undefined => {
      if (name === undefined) return { x: win.x + win.w - 160, y: win.y + win.h - 70 };
      const cell = cellsIn(win, head).find(({ entry }) => entry.name === name);
      return cell && { x: cell.x + CELL.w / 2, y: cell.y + ICON / 2 };
    },
    title: () => folder.slice(folder.lastIndexOf("/") + 1),
    draw: (win: Frame, head: number) => {
      const c = on();
      const room = inside(win, head);
      c.fillStyle = "#f1f2f4";
      c.fillRect(win.x, win.y, SIDE, win.h);
      c.fillStyle = "#fff";
      c.fillRect(room.x, win.y, room.w, win.h);
      for (const { x, y, w, h, name } of placesIn(win, head)) {
        const isTarget = carried && !target?.isWindow && target?.folder === placeAt(name);
        if (isTarget || folder === placeAt(name)) box(x, y, w, h, 10, isTarget ? BLUE : "#00000014");
        sign("folder", x + 26, y + 21, 25, isTarget ? "#ffffff" : BLUE);
        text(name, x + 48, y + 28, `500 21px ${font}`, isTarget ? "#fff" : "#1d1d1f");
      }
      c.save();
      c.beginPath();
      c.rect(room.x, room.y, room.w, room.h);
      c.clip();
      for (const cell of cellsIn(win, head)) item(cell, "#1d1d1f");
      c.restore();
      if (carried && target?.isWindow) {
        c.strokeStyle = BLUE;
        c.lineWidth = 6;
        c.beginPath();
        c.roundRect(room.x + 4, room.y + 1, room.w - 8, room.h - 6, 14);
        c.stroke();
      }
    },
    drawDesktop: () => {
      for (const cell of onDesktop()) item(cell, "#fff");
    },
    /** Over everything, at the pointer. */
    drawCarried: () => {
      if (!carried) return;
      const { names, paths } = carried;
      const c = on();
      const { name, folder: isFolder } = names[0]!;
      const [x, y] = [at.x + 14, at.y + 10];
      c.save();
      c.globalAlpha = 0.85;
      icon(name, isFolder === true, x, y);
      const how = `500 22px ${font}`;
      const short = cut(name, 220, how);
      c.font = how;
      box(x, y + 104, c.measureText(short).width + 20, 32, 9, BLUE);
      text(short, x + 10, y + 127, how, "#fff");
      c.restore();
      const badge = names.length > 1 ? String(names.length) : paths ? "" : "+";
      if (badge === "") return;
      box(x + 84, y - 6, 34, 34, 17, names.length > 1 ? "#ff3b30" : "#28a745");
      text(badge, x + 101, y + 19, `700 24px ${font}`, "#fff", "center");
    },
    /** A press in its window or on the desktop. False: there is nothing. */
    press: (win: Win, where: Spot): boolean => {
      at = where;
      const place = win && placesIn(win.win, win.head).find((one) => isIn(one, where));
      if (place) {
        go(placeAt(place.name));
        return true;
      }
      const cell = (win ? cellsIn(win.win, win.head) : onDesktop()).find((one) => isIn(one, where));
      chosen = cell ? [cell.path] : [];
      if (!cell) return false;
      const isTwice = last.path === cell.path && performance.now() - last.when < TWICE_MS;
      last = { path: cell.path, when: performance.now() };
      if (isTwice && cell.entry.folder && win) go(cell.path);
      else pressed = { cell, at: where };
      return true;
    },
    move: (win: Win | null, where: Spot): void => {
      at = where;
      if (pressed && Math.hypot(where.x - pressed.at.x, where.y - pressed.at.y) > SLOP) {
        const { path, entry } = pressed.cell;
        carried = { names: [{ name: entry.name, ...(entry.folder && { folder: true }) }], paths: [path] };
        pressed = undefined;
      }
      if (!carried) return;
      target = find(win, where);
      later();
    },
    release: (): void => {
      const [from, to] = [carried?.paths, target?.folder];
      const isOwn = carried !== undefined;
      pressed = carried = target = undefined;
      if (isOwn && from && to) disk.move(crypto.randomUUID(), from, to, "both");
      later();
    },
    /** From elsewhere they are over the screen now. */
    carry: (files: Carried): void => {
      carried = files;
      later();
    },
    carried: () => carried,
    /** They are let go, or taken away. Answers with the folder that they were over. */
    drop: (): string | undefined => {
      const to = target?.folder;
      pressed = carried = target = undefined;
      later();
      return to;
    },
    /** What the person drags there, and goes on dragging elsewhere. */
    take: (): { paths: string[]; folders: string[] } => {
      const paths = carried?.paths ?? [];
      const folders = paths.filter((path) => disk.at(path).folder);
      if (paths.length > 0) pressed = carried = target = undefined;
      later();
      return { paths, folders };
    },
    wheel: (win: Frame, head: number, notches: number): void => {
      const across = Math.floor((win.w - SIDE - 16) / CELL.w);
      const all = Math.ceil(disk.in(folder).length / across) * CELL.h + 28;
      scroll = Math.max(0, Math.min(all - (win.h - head), scroll - notches * 40));
    },
  };
}
