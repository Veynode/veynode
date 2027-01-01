import { packFrame, tabOf } from "@veynode/protocol";

import type { Sessions } from "../../acp/sessions";
import type { InstalledApps } from "../../bench/apps";
import type { Desktop } from "../../bench/desktop";
import { letToFront } from "../../bench/web/front";
import type { WebPages } from "../../bench/web/pages";
import { wslDistros } from "../../bench/wsl";
import { isByHand } from "../../bench/file-drag";
import { isBrowsed, isTyped } from "../deeds";
import { send, SYSTEM } from "../socket";
import { type AnswersTo, done } from "./answer";
import type { FileAnswers } from "./files";

/** What screen-relay writes at the sixth byte of a message with sound. */
const DESKTOP_SOUND = 8;

type Parts = {
  sessions: Sessions;
  desktop: Desktop;
  pages: WebPages;
  apps: InstalledApps;
  files: FileAnswers;
};

/** What comes as bytes in a channel: terminals, the desktop and web pages; and what else is asked of these. */
export function screenAnswers(parts: Parts): AnswersTo<"terminal" | "desktop" | "web" | "window" | "channel"> {
  const { sessions, desktop, pages, apps, files } = parts;
  return {
    "terminal/create": ({ agent, cwd, wsl }) =>
      wsl === undefined ? sessions.createTerminal(agent, cwd) : sessions.createWslTerminal(wsl, cwd),
    "terminal/wsl": async () => ({ distros: await wslDistros() }),
    "terminal/open": async (params, socket) => {
      const { data } = socket;
      const { channel, after, cols, rows } = params;
      const terminal = sessions.get(params.sessionId).terminals.get(params.tabId);
      const { watching, opened } = terminal.watch(
        after,
        { cols, rows },
        (output) => void socket.send(packFrame(channel, output), true),
      );
      data.channels.get(channel)?.leave();
      data.channels.set(channel, Object.assign(watching, { isDeed: isTyped }));
      await opened;
      return null;
    },
    "terminal/resize": (params, { data }) => {
      data.channels.get(params.channel)?.resize({ cols: params.cols, rows: params.rows });
      return null;
    },
    "terminal/install": async ({ sessionId }) => {
      await sessions.runInstall(sessionId);
      return null;
    },
    "terminal/restart": async (params) => {
      await sessions.get(params.sessionId).terminals.get(params.tabId).restart();
      return null;
    },
    "terminal/look": ({ sessionId, tabId }) => sessions.get(sessionId).terminals.look(tabId),
    "desktop/open": async (params, socket) => {
      const { data } = socket;
      const { channel, control, comesBack, sound, display, agent } = params;
      const { watching, opened } = desktop.watch(
        control,
        {
          // Its sound comes in 50 pieces a second, which may go along with the pictures.
          send: (message) => void socket.send(packFrame(channel, message), false, message[5] === DESKTOP_SOUND),
          closed: (taken) => send(socket, { event: "desktop_closed", channel, taken }),
        },
        { sound, display, comesBack, agent, after: data.channels.get(channel) },
      );
      data.channels.get(channel)?.leave();
      data.channels.set(channel, Object.assign(watching, control && { isDeed: isByHand }));
      return { ...(await opened), system: SYSTEM };
    },
    "desktop/clipboard": async (params, { data }) => {
      const watching = data.channels.get(params.channel);
      if (!watching) throw new Error("The desktop is not open any more");
      return await desktop.clipboard(watching, params.text);
    },
    "desktop/carry": async ({ channel, files, at }, { data }) => {
      const watching = data.channels.get(channel);
      if (!watching) throw new Error("The desktop is not open any more");
      return await desktop.carry(watching, files, at);
    },
    "desktop/let_go": async ({ channel, at, copy }, socket) => {
      const { data } = socket;
      const watching = data.channels.get(channel);
      if (!watching) return { took: false, comes: false };
      return await files.bring(await desktop.letGo(watching, at), copy, socket);
    },
    "desktop/take": async ({ channel, at }, { data }) => {
      const watching = data.channels.get(channel);
      if (!watching) throw new Error("The desktop is not open any more");
      return await desktop.take(watching, at);
    },
    "desktop/windows": () => desktop.windows(),
    "desktop/capture": ({ window }) => desktop.capture(window),
    "web/open": async (params, socket) => {
      const { channel, tabId, here, wanted } = params;
      if (!sessions.get(params.sessionId).bench.all.some(({ id, kind }) => id === tabOf(tabId) && kind === "web"))
        throw new Error("This tab is closed");
      const { watching, opened } = pages.open(
        tabId,
        here !== undefined,
        {
          send: (kind, payload) => void socket.send(packFrame(channel, Buffer.concat([Buffer.of(kind), payload]))),
          closed: (taken, why) => send(socket, { event: "web_closed", channel, taken, why }),
          // Pages from before `KEEPS_TABS_SINCE` do not say that the person has gone to it.
          used: () => sessions.find(params.sessionId)?.bench.see(tabOf(tabId)),
        },
        // On another computer it is one of a window there.
        socket.data.remote ? undefined : here,
        wanted,
      );
      socket.data.channels.get(channel)?.leave();
      socket.data.channels.set(channel, Object.assign(watching, { isDeed: isBrowsed }));
      return await opened;
    },
    "web/host": ({ sessionId }, { data }) => {
      data.hosts = data.remote ? undefined : (sessionId ?? undefined);
      // They have just opened it, and it says only later that they use it.
      data.usedAt ??= Date.now();
      return null;
    },
    "web/watch": async ({ sessionId, tabId, channel, width, height, form }, socket) => {
      const { data } = socket;
      if (!sessions.get(sessionId).bench.all.some(({ id, kind }) => id === tabId && kind === "web"))
        throw new Error("This tab is closed");
      const { watching, opened } = pages.watch(
        tabId,
        { width, height },
        {
          send: (kind, payload) => void socket.send(packFrame(channel, Buffer.concat([Buffer.of(kind), payload]))),
          closed: (taken, why) => send(socket, { event: "web_closed", channel, taken, why }),
        },
        form !== undefined,
      );
      data.channels.get(channel)?.leave();
      data.channels.set(channel, watching);
      await opened;
      return null;
    },
    "web/moved": ({ sessionId, tabId, url, title }) => {
      sessions.get(sessionId).bench.moveWeb(tabId, url, title);
      return null;
    },
    "web/size": ({ sessionId, tabId, size }) => {
      if (sessions.get(sessionId).bench.all.some(({ id }) => id === tabId)) pages.keepSize(tabId, size);
      return null;
    },
    "web/icon": ({ sessionId, tabId, icon }) => {
      sessions.get(sessionId).bench.setIcon(tabId, icon);
      return null;
    },
    "web/install": async () => {
      await pages.install();
      return null;
    },
    "web/uninstall": async () => {
      await pages.uninstall();
      return null;
    },
    "web/clear": async () => {
      await pages.clear();
      return null;
    },
    "web/sites": async () => ({ sites: await pages.sites() }),
    "web/sign_out": async ({ site }) => {
      await pages.signOut(site);
      return null;
    },
    "web/link": async ({ on }) => {
      await pages.link(on);
      return null;
    },
    "window/open": async ({ notice }) => {
      // Also for the app in it, once the person is done in their browser.
      letToFront();
      await pages.openWindow(notice);
      return null;
    },
    "window/place": ({ on }) => done(pages.place(on)),
    "desktop/picture": () => desktop.picture(),
    "desktop/apps": () => apps.list(),
    "desktop/app_icon": ({ id }) => apps.icon(id),
    "desktop/unlock": ({ on }) => desktop.unlocking(on),
    "channel/ack": (params, { data }) => {
      data.channels.get(params.channel)?.ack(params.bytes);
      return null;
    },
    "channel/close": (params, { data }) => {
      data.channels.get(params.channel)?.leave();
      data.channels.delete(params.channel);
      return null;
    },
  };
}
