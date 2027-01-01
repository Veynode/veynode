import { useMediaQuery } from "@veynode/ui"

import { savedAtom } from "../use-saved"

/**
 * Whether fingers can point at a computer's picture itself: a screen for fingers that no phone has, on its side
 * neither. By the screen and not by the page's height, which the keyboard of Android takes from. Only an unfolded iPhone
 * still tells the size of its outer screen, so there the page is what is high enough. app.css asks the same.
 */
export const useTablet = () =>
  useMediaQuery(
    "(pointer: coarse) and (width >= 700px) and (((min-device-width: 600px) and (min-device-height: 600px)) or (height >= 600px))",
  )

/** There the person wants the picture to be a trackpad, for what is too small to point at. */
export const tabletPadAtom = savedAtom("tablet-trackpad", (saved) => saved === true)

/** A phone on its side, as `sideways:` of app.css has it. */
export const useSideways = () =>
  useMediaQuery(
    "(pointer: coarse) and (min-width: 560px) and (max-height: 500px) and ((max-device-width: 599px) or (max-device-height: 599px))",
  )
