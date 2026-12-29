import { type Dial, type Line, type LineEvents, LEAST_MESSAGE, readSignal, STUN, wide } from "@veynode/link";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import type { DataChannel, PeerConnection } from "node-datachannel";

import { besideProgram, isInstalled } from "../programs";

type Native = { PeerConnection: typeof PeerConnection };

/** A program that is older than this code has none beside it. */
const FILE = besideProgram("direct", "node_datachannel.node");

let native: Native | undefined;
/** Only once somebody comes that way: it is 8 MB. */
function load(): Native {
  const here = createRequire(import.meta.url);
  // From the source it is where Bun has installed it. By a name that no bundler sees, as the build brings it itself.
  const [its, kind] = ["node-datachannel", `${process.platform}-${process.arch}`];
  native ??= (
    isInstalled ? here(FILE) : createRequire(here.resolve(its))(`@${its}/${kind}${GNU[process.platform] ?? ""}`)
  ) as Native;
  return native;
}
const GNU: Partial<Record<NodeJS.Platform, string>> = { linux: "-gnu", win32: "-msvc" };

/** Lets a browser reach this computer without the relay, by WebRTC. */
const dialRtc = (on: LineEvents, starts: boolean, bindAddress?: string): Line => {
  const peer = new (load().PeerConnection)("veynode", {
    iceServers: bindAddress ? [] : [STUN],
    ...(bindAddress && { bindAddress }),
    maxMessageSize: 2 * LEAST_MESSAGE,
  });
  let channel: DataChannel | undefined;
  let isClosed = false;
  // What it says comes from another thread, also after it was closed.
  const unlessClosed =
    <T extends unknown[]>(then: (...said: T) => void) =>
    (...said: T) => {
      if (!isClosed) then(...said);
    };
  const closed = unlessClosed(on.closed);
  const use = (its: DataChannel) => {
    channel = its;
    its.onMessage(
      unlessClosed((data) => {
        if (typeof data !== "string") on.hear(new Uint8Array(data));
      }),
    );
    its.onClosed(closed);
    const open = unlessClosed(() => (its.maxMessageSize() >= LEAST_MESSAGE ? on.open() : on.closed()));
    // It opens on another thread, so it may have before this is heard. Twice does no harm.
    its.onOpen(open);
    if (its.isOpen()) queueMicrotask(open);
  };
  peer.onLocalDescription(unlessClosed((sdp, type) => on.signal({ type, sdp })));
  peer.onLocalCandidate(unlessClosed((candidate, mid) => on.signal({ candidate, mid })));
  peer.onStateChange((state) => {
    if (state === "failed") closed();
  });
  peer.onDataChannel(unlessClosed(use));
  if (starts) use(peer.createDataChannel("veynode"));
  return {
    signal: (message) => {
      const said = readSignal(message);
      try {
        if (said && "sdp" in said) peer.setRemoteDescription(said.sdp, said.type);
        else if (said) peer.addRemoteCandidate(said.candidate, said.mid);
      } catch {
        // An address that it does not understand is one less to try.
        if (said && "sdp" in said) closed();
      }
    },
    send: (bytes) => {
      if (!channel?.isOpen()) throw new Error("The line is closed");
      channel.sendMessageBinary(bytes);
    },
    waits: () => (isClosed ? 0 : (channel?.bufferedAmount() ?? 0)),
    close: () => {
      isClosed = true;
      peer.close();
    },
  };
};

/**
 * `bindAddress`: only by this address, and no server is asked for others. Tests stay on 127.0.0.1 with it: the firewall
 * of macOS looks at what goes to any other address, also to one of this computer, and may take many seconds for that.
 */
export const dialBy = (bindAddress?: string): Dial => {
  const one: Dial = (on, starts) => dialRtc(on, starts, bindAddress);
  return wide(one, one);
};

export const dial: Dial | undefined = !isInstalled || existsSync(FILE) ? dialBy() : undefined;
