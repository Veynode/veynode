import { expect, test } from "bun:test"

import { titleToKeep } from "./title-to-keep"

test("only a title the person changed is kept", () => {
  const written = (value: string) => titleToKeep({ value, defaultValue: "Fix login" })
  expect([written("Fix login"), written(" Fix login "), written("  "), written(" Fix sign-in ")]).toEqual([
    undefined,
    undefined,
    undefined,
    "Fix sign-in",
  ])
})
