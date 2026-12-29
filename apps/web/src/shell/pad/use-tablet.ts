import { useMediaQuery } from "@veynode/ui"

import { savedAtom } from "../use-saved"

/**
 * Whether fingers can point at a computer's picture itself: a screen for fingers that no phone has, on its side
 * neither.
 */
export const useTablet = () => useMediaQuery("(pointer: coarse) and (width >= 700px) and (height > 500px)")

/** There the person wants the picture to be a trackpad, for what is too small to point at. */
export const tabletPadAtom = savedAtom("tablet-trackpad", (saved) => saved === true)
