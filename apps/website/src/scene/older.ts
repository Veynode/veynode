/** What the scripts of the pages call and Safari 15.2 has not, as far as they need it. */

function fill(on: object, name: string, value: unknown): void {
  if (!(name in on)) Object.defineProperty(on, name, { value, configurable: true, writable: true });
}

export function fillIn(): void {
  // Since Safari 15.4.
  fill(Array.prototype, "at", function (this: unknown[], i: number) {
    return this[i < 0 ? this.length + i : i];
  });
  fill(Array.prototype, "findLast", function (this: unknown[], is: (one: unknown) => boolean) {
    return this.filter((one) => is(one)).pop();
  });
  // Only recorded data is copied, which came from JSON.
  fill(globalThis, "structuredClone", (value: unknown) => JSON.parse(JSON.stringify(value)));
}
