import { expect, test } from "bun:test"

import { boldLinks } from "./bold-links"
import { responseBlocks } from "./response-blocks"

test("a bold address ends before the stars, also with Chinese right after them", () => {
  const [paragraph] = responseBlocks("打开：**https://a.example.com**。然后**重启**")
  expect(paragraph).toMatchObject({
    children: [
      { type: "text", value: "打开：" },
      { type: "strong", children: [{ type: "link", url: "https://a.example.com" }] },
      { type: "text", value: "。然后" },
      { type: "strong" },
    ],
  })
})

test("code and links that are written out stay as they are", () => {
  const text = "`**https://a.com**` [**https://a.com**](https://a.com)\n```\n**https://a.com**\n```"
  expect(boldLinks(text)).toBe(text)
})
