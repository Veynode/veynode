import { getDefaultStore } from "jotai"

import { savedAtom } from "../../shell/use-saved"

/**
 * What is remembered of projects on other computers, for while those are away: the `most` that were looked at last.
 * `isRight`: whether what is kept under this name is that.
 */
export function knownProjects<Known extends { at: number }>(
  name: Parameters<typeof savedAtom>[0],
  most: number,
  isRight: (one: Partial<Known>) => boolean,
) {
  const read = (saved: unknown): Record<string, Known> => {
    if (typeof saved !== "object" || saved === null) return {}
    const isKnown = ([, one]: [string, Partial<Known> | null]) => typeof one?.at === "number" && isRight(one)
    return Object.fromEntries(Object.entries(saved as Record<string, Known>).filter(isKnown))
  }
  const atom = savedAtom(name, read)
  const all = () => getDefaultStore().get(atom)
  return {
    all,
    remember: (now: Record<string, Known>): void => {
      const known = Object.entries({ ...all(), ...now }).toSorted(([, a], [, b]) => b.at - a.at)
      getDefaultStore().set(atom, Object.fromEntries(known.slice(0, most)))
    },
  }
}
