/** With the home folder as people write it. */
export const homely = (path: string): string => path.replace(/^(?:[a-z]:)?\/(Users|home)\/[^/]+/i, "~")
