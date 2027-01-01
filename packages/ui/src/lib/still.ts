/** The person wants nothing to move that need not. */
export const still = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches
