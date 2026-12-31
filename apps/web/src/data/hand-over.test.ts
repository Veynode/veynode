import { afterEach, expect, test } from "bun:test"
import { attachPath, attachSelection, nothingUnsent } from "@veynode/chat/log"

import { handOver } from "./hand-over"
import { unsent } from "./unsent"

afterEach(() => unsent.clear())

const file = attachSelection({ path: "a.ts", text: "one" } as Parameters<typeof attachSelection>[0])

test("what was not sent goes with a chat to another computer, and never over what is written there", () => {
  const paths = ["/old/deck/src/a.ts", "/old/deck-notes/b.md"].map(attachPath)
  unsent.change("a", (now) => ({ ...now, text: "half", attached: [file, ...paths] }))
  unsent.change("b", (now) => ({ ...now, text: "mine" }))
  handOver("a", "b", ["/old/deck", "C:\\new\\deck"])
  expect(unsent.of("b").text).toBe("mine")
  expect(unsent.of("a").text).toBe("half")

  unsent.drop("b")
  handOver("a", "b", ["/old/deck", "/new/deck"])
  expect(unsent.of("b")).toEqual({ ...nothingUnsent, text: "half", attached: [file, attachPath("/new/deck/src/a.ts")] })
  // Outside the folder, so it did not come along.
  expect(unsent.of("a")).toEqual({ ...nothingUnsent, attached: [paths[1]!] })
})
