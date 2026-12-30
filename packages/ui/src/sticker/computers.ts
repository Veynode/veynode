/**
 * Computers with the mark of their system on the screen. The marks are nobody's trademarks: the looped square of a
 * Mac's keys, an arched window, a penguin of our own.
 */
import type { Drawing, Paint, StickerColor } from "./art"

/** `any`: nobody knows its system, and there is no mark. */
type System = "mac" | "windows" | "linux" | "any"
type Form = "laptop" | "desktop" | "mini" | "server" | "cloud"
export type ComputerKind = `${Form}-${System}`

const BEZEL = "#2b2f39"
const LAPTOP = "M13 9h38a5 5 0 0 1 5 5v29h5v3a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6v-3h5V14a5 5 0 0 1 5-5Z"
const DESKTOP =
  "M10 6h44a6 6 0 0 1 6 6v29a6 6 0 0 1-6 6H40l1 7h4a2 2 0 0 1 0 4H19a2 2 0 0 1 0-4h4l1-7H10a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6Z"
const MINI = "M14 14h36a10 10 0 0 1 10 10v16a10 10 0 0 1-10 10H14A10 10 0 0 1 4 40V24A10 10 0 0 1 14 14Z"
const SERVER = "M14 5h36a6 6 0 0 1 6 6v42a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V11a6 6 0 0 1 6-6Z"
const CLOUD = "M17 54a14.5 14.5 0 0 1-2-28.8A18.5 18.5 0 0 1 49.5 21 16.8 16.8 0 0 1 47 54Z"

const shine = (d: string) =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.8" stroke-linecap="round"/>`
const unit = (y: number, light: string) =>
  `<rect x="12" y="${y}" width="40" height="5.5" rx="2.7" fill="#4b5160"/><circle cx="16.5" cy="${y + 2.75}" r="1.5" fill="${light}"/>`

/** `at`: the middle of its mark, and how large that is. `under`: what is behind the mark, as a number of its paint. */
type Body = {
  color: StickerColor
  tilt: number
  sil: string
  at: [x: number, y: number, size: number]
  under: 0 | 1
  art: (p: Paint) => string
}
const bodies: Record<Form, Body> = {
  laptop: {
    color: "blue",
    tilt: -5,
    sil: LAPTOP,
    at: [32, 26, 22],
    under: 1,
    art: ([m, s]) =>
      `<path d="M13 9h38a5 5 0 0 1 5 5v29H8V14a5 5 0 0 1 5-5Z" fill="${BEZEL}"/>` +
      `<rect x="11.3" y="12.3" width="41.4" height="27.4" rx="2.4" fill="${m}"/>` +
      `<path d="M52.7 18v19.3a2.4 2.4 0 0 1-2.4 2.4H22Z" fill="${s}"/>` +
      `<path d="M3 43h58v3a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6Z" fill="#dfe3e9"/>` +
      `<path d="M3 47.5h58a6 6 0 0 1-6 4.5H9a6 6 0 0 1-6-4.5Z" fill="#b9bfc9"/>` +
      `<path d="M25 43h14v.8a2 2 0 0 1-2 2H27a2 2 0 0 1-2-2Z" fill="#9aa1ad"/>`,
  },
  desktop: {
    color: "teal",
    tilt: 4,
    sil: DESKTOP,
    at: [32, 25.2, 25],
    under: 1,
    art: ([m, s]) =>
      `<path d="M24 44h16l1 10h4a2 2 0 0 1 0 4H19a2 2 0 0 1 0-4h4Z" fill="#c9ced6"/>` +
      `<path d="M17.5 56h29a2 2 0 0 1-1.5 2H19a2 2 0 0 1-1.5-2Z" fill="#a6adb9"/>` +
      `<rect x="4" y="6" width="56" height="41" rx="6" fill="${BEZEL}"/>` +
      `<rect x="7.5" y="9.5" width="49" height="31.5" rx="3" fill="${m}"/>` +
      `<path d="M56.5 15v23a3 3 0 0 1-3 3H20Z" fill="${s}"/><circle cx="32" cy="44" r="1.3" fill="#8b92a0"/>`,
  },
  mini: {
    color: "green",
    tilt: -4,
    sil: MINI,
    at: [32, 29, 23],
    under: 0,
    art: ([m, s, l, ink]) =>
      `<path d="${MINI}" fill="${m}"/><path d="M4 42h56a10 10 0 0 1-10 8H14a10 10 0 0 1-10-8Z" fill="${s}"/>` +
      `${shine("M10.5 24a4.5 4.5 0 0 1 4.5-4.5")}<circle cx="51" cy="46" r="1.7" fill="${ink}"/>` +
      `<path d="M13 46h9" stroke="${l}" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  server: {
    color: "purple",
    tilt: 4,
    sil: SERVER,
    at: [32, 23.5, 24],
    under: 1,
    art: ([m, s, l]) =>
      `<path d="${SERVER}" fill="${BEZEL}"/><rect x="12" y="9" width="40" height="29" rx="4" fill="${m}"/>` +
      `<path d="M52 15v19a4 4 0 0 1-4 4H22Z" fill="${s}"/>${unit(41.5, l)}${unit(49.5, l)}`,
  },
  cloud: {
    color: "blue",
    tilt: 5,
    sil: CLOUD,
    at: [32, 35, 26],
    under: 0,
    art: ([m, s]) =>
      `<path d="${CLOUD}" fill="${m}"/><path d="M3 45h58.5A16.8 16.8 0 0 1 47 54H17A14.5 14.5 0 0 1 3 45Z" fill="${s}"/>` +
      shine("M20.5 19.5a13 13 0 0 1 6-5"),
  },
}

/** The mark of a Mac's keys, around 32, 32 and 56 large. */
const command = (ink: string) =>
  `<path d="M25 25h14v14h-14Z M25 25v-7a7 7 0 1 0-7 7Z M39 25v-7a7 7 0 1 1 7 7Z M25 39v7a7 7 0 1 1-7-7Z M39 39v7a7 7 0 1 0 7-7Z" fill="none" stroke="${ink}" stroke-width="7.4" stroke-linejoin="round"/>`

/** That mark around `x`, `y`, `size` large. */
export const commandMark = (x: number, y: number, size: number, ink: string) =>
  `<g transform="translate(${x} ${y}) scale(${size / 56}) translate(-32 -32)">${command(ink)}</g>`

/** Each around 32, 32 and 56 large. `hole`: what is seen through it. */
const marks: Record<System, (ink: string, hole: string) => string> = {
  mac: (ink) => command(ink),
  windows: (ink) =>
    `<path d="M32 8.5a18 18 0 0 1 18 18V52a3.5 3.5 0 0 1-3.5 3.5h-29A3.5 3.5 0 0 1 14 52V26.5a18 18 0 0 1 18-18ZM32 9v46M14 32h36" fill="none" stroke="${ink}" stroke-width="6.5"/>`,
  linux: (ink, hole) =>
    `<g transform="translate(6.8 6.8) scale(2.1)">` +
    `<path d="M12 .6C8.2.6 6.2 3.3 6.2 6.9c0 2.5-.5 4-1.8 6-1.1 1.8-1.8 3.5-1.8 5.3 0 3.6 3.8 5.2 9.4 5.2s9.4-1.6 9.4-5.2c0-1.8-.7-3.5-1.8-5.3-1.3-2-1.8-3.5-1.8-6C17.8 3.3 15.8.6 12 .6Z" fill="${ink}"/>` +
    `<path d="M12 9.6c-3.2 0-5.3 3.6-5.3 7.3 0 3.4 2.1 4.5 5.3 4.5s5.3-1.1 5.3-4.5c0-3.7-2.1-7.3-5.3-7.3Z" fill="${hole}"/>` +
    `<circle cx="9.9" cy="5.7" r="1.25" fill="${hole}"/><circle cx="14.1" cy="5.7" r="1.25" fill="${hole}"/>` +
    `<path d="M9.6 8h4.8L12 10.6Z" fill="#ffb337" stroke="#ffb337" stroke-linejoin="round"/></g>`,
  any: () => "",
}

export const computersTo = <Of>(of: (color: StickerColor, drawing: Drawing) => Of) =>
  Object.fromEntries(
    Object.entries(bodies).flatMap(
      ([
        form,
        {
          color,
          tilt,
          sil,
          at: [x, y, size],
          under,
          art,
        },
      ]) =>
        Object.entries(marks).map(([system, mark]) => {
          const put = `translate(${x} ${y}) scale(${size / 56}) translate(-32 -32)`
          const whole = (paint: Paint) => `${art(paint)}<g transform="${put}">${mark(paint[3], paint[under])}</g>`
          return [`${form}-${system}`, of(color, { tilt, sil, art: whole })]
        }),
    ),
  ) as Record<ComputerKind, Of>
