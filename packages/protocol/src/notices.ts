/** What the person hears of a chat while they do not look: an agent waits for them, or is done. */
export type Notice = {
  /** The chat to open. For a side chat it is the one that it belongs to. */
  sessionId: string;
  title: string;
  body: string;
  /** The scheduled task that this chat is a run of: its page has all that came of it. */
  task?: string | undefined;
  /** The id of the request to do something by hand, for the page to go right to where that is done. */
  take?: string | undefined;
  /** No chat, but where one is begun, in this folder. `sessionId` is empty then. */
  start?: { cwd?: string | undefined } | undefined;
};

/** Whether the system of a computer lets Veynode show notifications there. `unasked`: the person has not said yet. */
export type NoticesLet = "allowed" | "denied" | "unasked";

/**
 * Where a browser can be reached while no page of it is open: what `PushManager` gives it, and the two halves of the
 * key it asked for that with. Each browser makes that key itself and hands it to the person's computers, so these say
 * it to the push service without a gateway. What they say is encrypted for the browser.
 */
export type PushAddress = {
  endpoint: string;
  /** All in base64url. */
  p256dh: string;
  auth: string;
  publicKey: string;
  privateKey: string;
  /**
   * Where Veynode is in this browser, with the `/` at its end. Only of one that shows a notification by itself and opens
   * its address, without the service worker: Declarative Web Push, which Safari has.
   */
  app?: string | undefined;
};
