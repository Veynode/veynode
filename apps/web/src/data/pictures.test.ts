import { expect, spyOn, test } from "bun:test"
import { QueryClient } from "@tanstack/react-query"

import { letGoOfBlobs, PICTURE } from "./blobs"
import { keepSent } from "./pictures"

/** Large enough to be named only. */
const PNG = btoa("picture".repeat(10_000))

test("a picture that two chats have stays until neither has it", () => {
  const queries = new QueryClient()
  letGoOfBlobs(queries)
  const gone = spyOn(URL, "revokeObjectURL")
  const sent = [{ type: "image" as const, data: PNG, mimeType: "image/png" }]
  keepSent(queries, "new", sent)
  keepSent(queries, "chat", sent)
  const [first, second] = queries.getQueriesData<string>({ queryKey: [PICTURE] }).map(([, data]) => data)
  expect(first).toStartWith("blob:")
  expect(second).toBe(first!)
  queries.removeQueries({ queryKey: [PICTURE, "new"] })
  expect(gone).not.toHaveBeenCalled()
  queries.removeQueries({ queryKey: [PICTURE, "chat"] })
  expect(gone).toHaveBeenCalledWith(first!)
  gone.mockRestore()
  queries.clear()
})
