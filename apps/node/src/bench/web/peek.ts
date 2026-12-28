import { WEB, type WebSight } from "@veynode/protocol";

import type { SendPicture } from "./casts";
import type { BrowserEvent, BrowserLink } from "./cdp";
import { Pictures } from "./pictures";

const QUALITY = 60;
/** No picture sooner after the last one: it is for a glance, and may be on its way to a phone. */
const APART_MS = 150;

const encoder = new TextEncoder();

/**
 * Shows the page of a tab, small, to somebody who only looks at it: in a session of its own, so whoever has the page
 * notices nothing, and it keeps its size.
 */
export class Peek {
  readonly #process: BrowserLink;
  readonly #sessionId: string;
  readonly #send: SendPicture;
  readonly #onEnd: () => void;
  readonly #pictures: Pictures;
  #sight = "";
  #next: Timer | undefined;

  constructor(process: BrowserLink, sessionId: string, send: SendPicture, onEnd: () => void) {
    this.#process = process;
    this.#sessionId = sessionId;
    this.#send = send;
    this.#onEnd = onEnd;
    this.#pictures = new Pictures((payload) => send(WEB.picture, payload));
  }

  /** `width`, `height`: no picture is larger, in px. */
  async begin(width: number, height: number): Promise<void> {
    await this.#process.send("Page.enable", {}, this.#sessionId);
    const cast = { format: "jpeg", quality: QUALITY, maxWidth: width, maxHeight: height };
    await this.#process.send("Page.startScreencast", cast, this.#sessionId);
  }

  hear({ method, params }: BrowserEvent): void {
    if (method !== "Page.screencastFrame") return;
    const { data, metadata, sessionId } = params as {
      data: string;
      sessionId: number;
      metadata: { deviceWidth: number; deviceHeight: number };
    };
    // It gets the next one only then.
    const ack = () =>
      void this.#process.send("Page.screencastFrameAck", { sessionId }, this.#sessionId).catch(() => {});
    this.#next = setTimeout(ack, APART_MS);
    this.#see({ width: metadata.deviceWidth, height: metadata.deviceHeight });
    this.#pictures.add(data);
  }

  /** What the agent's pointer is told in. */
  #see(sight: WebSight): void {
    const said = JSON.stringify({ method: "Veynode.sight", params: sight });
    if (said === this.#sight) return;
    this.#sight = said;
    this.#send(WEB.text, encoder.encode(said));
  }

  drawn(): void {
    this.#pictures.drawn();
  }

  end(): void {
    clearTimeout(this.#next);
    this.#onEnd();
    void this.#process.send("Target.detachFromTarget", { sessionId: this.#sessionId }).catch(() => {});
  }
}
