import { expect, test } from "bun:test"

import { bytesInWords, partInWords } from "./setup-words"

test("a size has as many digits as people say, and never a thousand of a unit", () => {
  expect([0, 999, 1000, 999_499, 999_500, 9_940_000, 9_960_000, 84_200_000].map(bytesInWords)).toEqual([
    ...["0 B", "999 B", "1 KB", "999 KB", "1.0 MB", "9.9 MB", "10 MB", "84 MB"],
  ])
  expect([900_000_000, 999_700_000, 2_100_000_000].map(bytesInWords)).toEqual(["900 MB", "1.0 GB", "2.1 GB"])
})

test("how much has come is in the unit of the whole, and never more than that", () => {
  expect(partInWords(52_000_000, 84_000_000)).toBe("52 of 84 MB")
  expect(partInWords(900_000_000, 2_100_000_000)).toBe("0.9 of 2.1 GB")
  expect(partInWords(85_000_000, 84_000_000)).toBe("84 of 84 MB")
})
