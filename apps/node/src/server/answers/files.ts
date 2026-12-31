import { type NodeMessage, packFrame, type Params } from "@veynode/protocol";

import type { Awake } from "../../acp/awake";
import type { Sessions } from "../../acp/sessions";
import { compressOnDisk, extractOnDisk } from "../../bench/archive";
import type { Desktop, LetGo } from "../../bench/desktop";
import { aboutOnDisk, listDisk, lookOnDisk, moveOnDisk, readPiece, renameOnDisk, walkDisk } from "../../bench/disk";
import { findOnDisk } from "../../bench/disk-find";
import { diskPlaces, whereDisks } from "../../bench/disks";
import { news } from "../../bench/news";
import { appsFor, openOnDisk } from "../../bench/open-with";
import { keepGone, returnKept, trashKept } from "../../bench/trash";
import { emptyTrash, restore, trashed } from "../../bench/trash-can";
import { createFolder, listFolders } from "../../folders";
import { type AccessHolder, diskAccess, openPermissions, openSettings } from "../../mcp/computer-permissions";
import type { FolderIconStore } from "../../store/folder-icons";
import type { Copy, Copying } from "../copying";
import { Given } from "../given";
import { aboutProject, envOf, type GivingProjects } from "../giving-projects";
import { compareProject, projectState } from "../project-state";
import { projectOf, sameProject } from "../projects";
import type { SettingUp } from "../setting-up";
import { type Socket, send } from "../socket";
import { type AnswersTo, done } from "./answer";

/** So long after a piece of a file this computer still stays awake for the next one. */
const GIVES_MS = 60_000;

type Parts = {
  sessions: Sessions;
  copying: Copying;
  awake: Awake;
  giving: GivingProjects;
  setting: SettingUp;
  desktop: Desktop;
  folderIcons: FolderIconStore;
  /** What gets the permission to read the whole disk. */
  access: AccessHolder | undefined;
  sockets: ReadonlySet<Socket>;
  toAll: (message: NodeMessage) => void;
};

/** The files of the chats and of the whole disk, folders and projects, and what is copied between computers. */
export class FileAnswers {
  readonly #parts: Parts;
  /** Another computer gets files from here, until this is over. */
  #given: Timer | undefined;
  #moves = 0;
  /** The copies of files that only a page has. */
  readonly #givenOf = new Map<string, Given>();

  constructor(parts: Parts) {
    this.#parts = parts;
  }

  #connectGiven(one: Given, channel: number, socket: Socket): void {
    const { hear: type, lost: leave } = one.connect((want) => send(socket, { event: "file_wanted", channel, want }));
    socket.data.channels.get(channel)?.leave();
    socket.data.channels.set(channel, { type, leave, resize: () => {}, ack: () => {} });
  }

  async #beginCopy(params: Params<"disk/copy">, socket: Socket): Promise<{ same: string[] }> {
    const { id, from } = params;
    if (typeof from !== "object") return await this.#parts.copying.begin(params as Copy);
    // Asked for once more, as the connection went before the answer.
    if (this.#givenOf.has(id)) return { same: [] };
    const one = new Given(from.items);
    this.#givenOf.set(id, one);
    this.#connectGiven(one, from.channel, socket);
    try {
      return await this.#parts.copying.begin({ ...params, from: one });
    } finally {
      void this.#parts.copying.isThere(id).then(() => this.#givenOf.delete(id));
    }
  }

  /** An app took files that were let go over it. Those that are not here yet come to where it wants them. */
  async bring(
    { took, folder, settle }: LetGo,
    copy: Params<"desktop/let_go">["copy"],
    socket: Socket,
  ): Promise<{ took: boolean; comes: boolean }> {
    if (folder === undefined || !copy) return { took, comes: false };
    try {
      await this.#beginCopy({ ...copy, to: { folder }, same: "both" }, socket);
    } catch (error) {
      settle(false);
      throw error;
    }
    void this.#parts.copying.isThere(copy.id).then(settle);
    return { took, comes: true };
  }

  /** Another computer gets files from here, and says nothing when it has them all. */
  #staysForGiving(): void {
    clearTimeout(this.#given);
    this.#parts.awake.set("gives files", true);
    this.#given = setTimeout(() => {
      this.#given = undefined;
      this.#parts.awake.set("gives files", false);
    }, GIVES_MS).unref();
  }

  async #moveFiles({ id, paths, to, same }: Params<"disk/move">) {
    // Asked for once more, as the connection went before the answer.
    if (this.#parts.copying.has(id)) return { same: [], made: [], comes: true as const };
    this.#parts.awake.set("moves files", ++this.#moves > 0);
    try {
      const { replaced, ...moved } = await moveOnDisk(paths, to, same, (move) => this.#parts.copying.move(id, move));
      return { ...moved, ...(replaced.length > 0 && { replaced: keepGone(id, replaced) }) };
    } finally {
      this.#parts.awake.set("moves files", --this.#moves > 0);
    }
  }

  /** While it packs or unpacks, the computer stays awake and is not started again. */
  async #pack<T>(work: () => Promise<T>): Promise<T> {
    this.#parts.awake.set("moves files", ++this.#moves > 0);
    try {
      return await work();
    } finally {
      this.#parts.awake.set("moves files", --this.#moves > 0);
    }
  }

  /** Files are on their way to another computer or within this one: no moment to start again. */
  get isAtWork(): boolean {
    return this.#moves > 0 || this.#given !== undefined;
  }

  close(): void {
    clearTimeout(this.#given);
  }

  get answers(): AnswersTo<"file" | "disk" | "folder" | "project"> {
    const { sessions, copying, giving, setting, desktop, folderIcons, access, sockets, toAll } = this.#parts;
    return {
      "disk/status": () => diskAccess(access),
      "disk/settings": ({ only }) => {
        if (only) openSettings(only);
        else openPermissions(["full_disk"], access);
        return null;
      },
      "disk/restart": () => {
        if (!access) throw new Error("Start it again in a terminal there: vn restart");
        access.restart();
        return null;
      },
      "file/read": ({ sessionId, ...file }, socket) =>
        news({
          look: () => sessions.get(sessionId).readFile(file),
          isWanted: () => sockets.has(socket),
          where: () => sessions.get(sessionId).whereFile(file.path),
          follows: `${sessionId} ${file.path}`,
          known: file.known,
        }),
      "file/part": async ({ sessionId, channel, ...which }, socket) => {
        socket.send(packFrame(channel, await sessions.get(sessionId).readPart(which)));
        return null;
      },
      "file/write": ({ sessionId, ...file }) => sessions.get(sessionId).writeFile(file),
      "file/list": ({ sessionId, folders, known }, socket) =>
        news({
          look: sessions.get(sessionId).listFiles(folders, known),
          isWanted: () => sockets.has(socket),
          where: () => sessions.get(sessionId).whereListed(folders),
          follows: [sessionId, ...folders].join("\n"),
          known,
        }),
      "file/find": (params) => sessions.get(params.sessionId).findFiles(params.text),
      "file/where": (params) => sessions.get(params.sessionId).whereIs(params.path),
      "disk/places": ({ known }, socket) =>
        news({
          look: () => diskPlaces(known),
          isWanted: () => sockets.has(socket),
          where: whereDisks,
          follows: "disk places",
          known,
        }),
      "disk/look": ({ path, within }) => lookOnDisk(path, within),
      "disk/about": ({ path }) => aboutOnDisk(path),
      "disk/list": ({ path, known }, socket) =>
        news({
          look: () => listDisk(path, known),
          isWanted: () => sockets.has(socket),
          where: async () => ({ folders: [path] }),
          follows: `disk ${path}`,
          known,
        }),
      "disk/find": ({ text, again }) => findOnDisk(text, { again }),
      "disk/rename": ({ path, name }) => renameOnDisk(path, name),
      "disk/apps": ({ path }) => appsFor(path),
      "disk/open": ({ path, app }) => done(openOnDisk(path, app)),
      "disk/compress": ({ paths }) => this.#pack(() => compressOnDisk(paths)),
      "disk/extract": ({ path }) => this.#pack(() => extractOnDisk(path)),
      "disk/trash": ({ id, paths }) => trashKept(id, paths),
      "disk/put_back": ({ id }) => done(returnKept(id)),
      "disk/trashed": () => trashed(),
      "disk/restore": ({ at }) => done(restore(at)),
      "disk/empty_trash": () => done(emptyTrash()),
      "disk/move": (params) => this.#moveFiles(params),
      "disk/copy": (params, socket) => this.#beginCopy(params, socket),
      "disk/drag_soon": () => {
        desktop.dragSoon();
        return null;
      },
      "disk/drag_out": async ({ files, copy }, socket) => {
        const { lifted, ...landed } = await desktop.dragOut(files);
        return { lifted, ...(await this.bring(landed, copy, socket)) };
      },
      "disk/drag_back": ({ isBack }) => {
        desktop.dragBack(isBack);
        return null;
      },
      "disk/give": ({ id, channel }, socket) => {
        const one = this.#givenOf.get(id);
        if (one) this.#connectGiven(one, channel, socket);
        return null;
      },
      "disk/stop": ({ id }) => {
        copying.stop(id);
        return null;
      },
      "disk/walk": ({ paths }) => {
        this.#staysForGiving();
        return walkDisk(paths);
      },
      "disk/piece": async ({ channel, ...piece }, socket) => {
        this.#staysForGiving();
        giving.used(piece.path);
        socket.send(packFrame(channel, await readPiece(piece)));
        return null;
      },
      "folder/list": (params) => listFolders(params.path),
      "folder/create": (params) => createFolder(params.path, params.name),
      "folder/project": (params) => projectOf(params.path),
      "project/about": async ({ path }) => await aboutProject(path),
      "project/place": async (params) => await setting.place(params),
      "project/pack": async (params) => await giving.pack(params),
      "project/packed": ({ id }) => {
        giving.letGo(id);
        return null;
      },
      "project/env": async ({ path }) => await envOf(path),
      "project/set_up": async ({ to, ...bring }) => {
        const { id } = setting.same(bring) ?? (await setting.begin(bring, false));
        if (to === "again") setting.again(id);
        else if (to === "git") await setting.installGit(id);
        return setting.get(id)!;
      },
      "project/stop": ({ id }) => {
        setting.stop(id);
        return null;
      },
      "folder/same": (params) => sameProject(params, sessions.foldersUsed()),
      "folder/state": async ({ path }) => await projectState(path, sessions.chatsInFolders()),
      "folder/compare": async (params) => await compareProject(params, sessions.chatsInFolders()),
      "folder/icon": (params) => {
        folderIcons.set(params.path, params.icon);
        toAll({ event: "folder_icons", folderIcons: folderIcons.all() });
        return null;
      },
    };
  }
}
