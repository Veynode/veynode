/** What the parts of an App's bridge share: JSON-RPC, and what an App may have sent. */
export type Json = Record<string, unknown>

export const NOT_FOUND = -32601
export const INVALID = -32602
export const FAILED = -32000

export class RpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message)
  }
}

export const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v)

export const textOf = (content: unknown): string =>
  Array.isArray(content)
    ? content.flatMap((c) => (isObject(c) && typeof c.text === "string" ? [c.text] : [])).join("\n")
    : ""
