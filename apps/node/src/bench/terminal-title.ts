/** Maximum raw bytes kept for one OSC title payload; longer payloads are truncated. */
const MAX_BYTES = 1024;
/** Maximum characters kept in a title, matching `session/rename`. */
const MAX_CHARS = 200;
/** Maximum saved titles for CSI 22/23 window title stack operations. */
const MAX_STACK = 16;
/** Maximum digits in an OSC numeric code (we only act on 0 and 2). */
const MAX_CODE = 8;
/** Maximum bytes in a CSI parameter list we inspect (e.g. `22;2`). */
const MAX_CSI = 16;

const BEL = 0x07;
const CAN = 0x18;
const SUB = 0x1a;
const ESC = 0x1b;
const DIGIT_0 = 0x30;
const DIGIT_9 = 0x39;
const SEMICOLON = 0x3b;
const CSI_OPEN = 0x5b; // '['
const ST_END = 0x5c; // '\'
const OSC_OPEN = 0x5d; // ']'
const RIS = 0x63; // 'c'
const WINDOW_OP = 0x74; // 't'

type State = "normal" | "esc" | "osc_code" | "osc_title" | "osc_title_esc" | "osc_ignore" | "osc_ignore_esc" | "csi";

/**
 * Reads window title updates from a terminal's byte stream: OSC 0 and OSC 2 (terminated by BEL or 7-bit ST),
 * CSI 22/23 title push/pop, and RIS reset. Operates on raw bytes so UTF-8 multibyte characters (including ones
 * containing 0x9c, such as `✅` or `✨`) and sequences split across chunks are decoded intact.
 */
export class TerminalTitle {
  #state: State = "normal";
  #code = 0;
  #codeLen = 0;
  #csi = "";
  readonly #buf = new Uint8Array(MAX_BYTES);
  #len = 0;
  #current: string | undefined;
  readonly #stack: string[] = [];

  get title(): string | undefined {
    return this.#current;
  }

  /** Consumes raw bytes printed by the terminal, returning the new title if it changed in this chunk. */
  feed(bytes: Uint8Array): string | undefined {
    const before = this.#current;
    for (const byte of bytes) this.#step(byte);
    return this.#current !== before ? this.#current : undefined;
  }

  /** Clears parser state and saved titles, as when a new shell starts. */
  reset(): void {
    this.#state = "normal";
    this.#code = 0;
    this.#codeLen = 0;
    this.#csi = "";
    this.#len = 0;
    this.#current = undefined;
    this.#stack.length = 0;
  }

  #step(byte: number): void {
    switch (this.#state) {
      case "normal":
        if (byte === ESC) this.#state = "esc";
        return;

      case "esc":
        this.#afterEsc(byte);
        return;

      case "csi":
        if ((byte >= DIGIT_0 && byte <= DIGIT_9) || byte === SEMICOLON) {
          if (this.#csi.length < MAX_CSI) this.#csi += String.fromCharCode(byte);
          else this.#state = "normal";
          return;
        }
        if (byte === WINDOW_OP) {
          this.#windowOp(this.#csi);
          this.#state = "normal";
          return;
        }
        this.#state = byte === ESC ? "esc" : "normal";
        return;

      case "osc_code":
        if (byte >= DIGIT_0 && byte <= DIGIT_9) {
          if (this.#codeLen < MAX_CODE) {
            this.#code = this.#code * 10 + (byte - DIGIT_0);
            this.#codeLen++;
          } else {
            this.#state = "osc_ignore";
          }
          return;
        }
        if (byte === SEMICOLON) {
          if (this.#codeLen > 0 && (this.#code === 0 || this.#code === 2)) {
            this.#len = 0;
            this.#state = "osc_title";
          } else {
            this.#state = "osc_ignore";
          }
          return;
        }
        if (byte === BEL || byte === CAN || byte === SUB) this.#state = "normal";
        else if (byte === ESC) this.#state = "osc_ignore_esc";
        else this.#state = "osc_ignore";
        return;

      case "osc_title":
        if (byte === BEL) {
          this.#commit();
          this.#state = "normal";
        } else if (byte === ESC) {
          this.#state = "osc_title_esc";
        } else if (byte === CAN || byte === SUB) {
          this.#len = 0;
          this.#state = "normal";
        } else if (this.#len < MAX_BYTES) {
          this.#buf[this.#len++] = byte;
        }
        return;

      case "osc_title_esc":
        if (byte === ST_END) {
          this.#commit();
          this.#state = "normal";
          return;
        }
        this.#len = 0;
        this.#afterEsc(byte);
        return;

      case "osc_ignore":
        if (byte === BEL || byte === CAN || byte === SUB) this.#state = "normal";
        else if (byte === ESC) this.#state = "osc_ignore_esc";
        return;

      case "osc_ignore_esc":
        if (byte === ST_END) {
          this.#state = "normal";
          return;
        }
        this.#afterEsc(byte);
        return;
    }
  }

  #afterEsc(byte: number): void {
    if (byte === OSC_OPEN) {
      this.#code = 0;
      this.#codeLen = 0;
      this.#state = "osc_code";
    } else if (byte === CSI_OPEN) {
      this.#csi = "";
      this.#state = "csi";
    } else if (byte === RIS) {
      this.#stack.length = 0;
      if (this.#current !== undefined) this.#current = "";
      this.#state = "normal";
    } else {
      this.#state = byte === ESC ? "esc" : "normal";
    }
  }

  #windowOp(params: string): void {
    const [op, which = "0", extra] = params.split(";");
    if (extra !== undefined || !op) return;
    const code = Number(op);
    const target = which === "" ? 0 : Number(which);
    // Target 0 is both icon and window title, 2 is window title; 1 is icon only.
    if (target !== 0 && target !== 2) return;
    if (code === 22) {
      if (this.#stack.length >= MAX_STACK) this.#stack.shift();
      this.#stack.push(this.#current ?? "");
    } else if (code === 23 && this.#stack.length > 0) {
      this.#current = this.#stack.pop()!;
    }
  }

  #commit(): void {
    // `stream: true` omits an incomplete trailing UTF-8 sequence when the payload hit `MAX_BYTES`.
    const raw = new TextDecoder().decode(this.#buf.subarray(0, this.#len), { stream: this.#len === MAX_BYTES });
    this.#len = 0;
    this.#current = cleanTitle(raw);
  }
}

function cleanTitle(raw: string): string {
  // oxlint-disable-next-line no-control-regex -- Control characters are stripped from terminal titles.
  const text = raw
    .replace(/[\t\n\r]+/g, " ")
    .replace(/\p{Cc}/gu, "")
    .trim();
  return truncate(text, MAX_CHARS);
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  let end = max;
  const code = text.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) end--;
  return text.slice(0, end).trimEnd();
}
