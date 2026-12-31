/**
 * Sticker icons. A sticker is a coloured body with a darker bottom band, a small white shine and
 * round ink marks, wrapped in a thick white outline, a soft drop shadow, a diagonal gloss and a
 * 4-6deg tilt. Below STICKER_MIN_SIZE it is drawn flat.
 */

import { commandMark, computersTo } from "./computers"
import { type FileKind, fileMarks } from "./files"
import { a, draw } from "./parts"
import { things } from "./things"

export type Paint = [body: string, shade: string, light: string, ink: string]

export const paints = {
  blue: ["#328cff", "#1f6fe0", "#bcd8ff", "#fff"],
  teal: ["#20bdb0", "#149c91", "#a8ebe5", "#fff"],
  green: ["#00c879", "#00a562", "#a3f0cc", "#fff"],
  yellow: ["#ffb337", "#e8931a", "#ffd596", "#3a2800"],
  orange: ["#ff7a18", "#e25f00", "#ffc49a", "#fff"],
  pink: ["#f653b5", "#d83a98", "#ffc2e6", "#fff"],
  purple: ["#a576ff", "#8454ea", "#d2c0ff", "#fff"],
  black: ["#3a3f4a", "#23262e", "#8b92a0", "#fff"],
  /** For places in the app, which stay quieter than the things in it. */
  steel: ["#7c9ccb", "#6485b8", "#d3e0f3", "#fff"],
  slate: ["#5d6880", "#4a556c", "#b4bfd2", "#fff"],
  sage: ["#6fae93", "#549479", "#cfe6db", "#fff"],
  mauve: ["#9d8dcb", "#7f6eb0", "#ddd5f1", "#fff"],
  lagoon: ["#5aa9b0", "#418f97", "#cce6e8", "#fff"],
  clay: ["#d98a6c", "#c07253", "#f5d6c8", "#fff"],
  sand: ["#e3b45c", "#cc9a40", "#eccb88", "#fff"],
} satisfies Record<string, Paint>

export type StickerColor = keyof typeof paints
/** Those a person can give an icon of theirs. The rest are the app's own. */
export const colorChoices = (Object.keys(paints) as StickerColor[]).filter(
  (color) => color !== "lagoon" && color !== "clay" && color !== "sand",
)

/** Below this a sticker is drawn flat: no outline, shadow or tilt. */
export const STICKER_MIN_SIZE = 24
/**
 * `size="row"`, in a row of a list. A sticker has air and an outline around its drawing, which is then about as large as
 * what has none, such as an agent's mark.
 */
export const ROW_STICKER = 38
export const ROW_MARK = 28
const BEZEL = "#2b2f39"

const pill = (x: number, y: number, w = 9, extra = "") =>
  `<rect x="${x}" y="${y}" width="${w}" height="2.6" rx="1.3" fill="#fff" opacity=".6" ${extra}/>`
const line = (d: string, ink: string) =>
  `<path d="${d}" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`

/** As `pill`, along an edge that is not straight. */
const shine = (d: string) =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.8" stroke-linecap="round"/>`

const PAGE = "M16 7h22l14 14v30a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6V13a6 6 0 0 1 6-6Z"
const page =
  (marks: (ink: string, light: string) => string) =>
  ([body, shade, light, ink]: Paint) =>
    `<path d="${PAGE}" fill="${body}"/>` +
    `<path d="M10 46h42v5a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6Z" fill="${shade}"/>` +
    `<path d="M38 7v9a5 5 0 0 0 5 5h9Z" fill="${light}"/>` +
    pill(15, 12) +
    marks(ink, light)
const WINDOW = "M14 11h36a7 7 0 0 1 7 7v28a7 7 0 0 1-7 7H14a7 7 0 0 1-7-7V18a7 7 0 0 1 7-7Z"
const FOLDER = "M13 12h12a5 5 0 0 1 3.9 1.9L32 18h19a6 6 0 0 1 6 6v22a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6Z"
const CAMERA =
  "M25 13h14a5 5 0 0 1 4.3 2.4L46 20h4a7 7 0 0 1 7 7v19a7 7 0 0 1-7 7H14a7 7 0 0 1-7-7V27a7 7 0 0 1 7-7h4l2.7-4.6A5 5 0 0 1 25 13Z"
const GEAR =
  "M24.6 14.1Q26.8 13.2 27.1 10.6L27.3 9Q27.6 6.4 30.2 6.4L33.8 6.4Q36.4 6.4 36.7 9L36.9 10.6Q37.2 13.2 39.4 14.1L39.4 14.1Q41.6 15 43.7 13.4L45 12.4Q47 10.8 48.8 12.6L51.4 15.2Q53.2 17 51.6 19L50.6 20.3Q49 22.4 49.9 24.6L49.9 24.6Q50.8 26.8 53.4 27.1L55 27.3Q57.6 27.6 57.6 30.2L57.6 33.8Q57.6 36.4 55 36.7L53.4 36.9Q50.8 37.2 49.9 39.4L49.9 39.4Q49 41.6 50.6 43.7L51.6 45Q53.2 47 51.4 48.8L48.8 51.4Q47 53.2 45 51.6L43.7 50.6Q41.6 49 39.4 49.9L39.4 49.9Q37.2 50.8 36.9 53.4L36.7 55Q36.4 57.6 33.8 57.6L30.2 57.6Q27.6 57.6 27.3 55L27.1 53.4Q26.8 50.8 24.6 49.9L24.6 49.9Q22.4 49 20.3 50.6L19 51.6Q17 53.2 15.2 51.4L12.6 48.8Q10.8 47 12.4 45L13.4 43.7Q15 41.6 14.1 39.4L14.1 39.4Q13.2 37.2 10.6 36.9L9 36.7Q6.4 36.4 6.4 33.8L6.4 30.2Q6.4 27.6 9 27.3L10.6 27.1Q13.2 26.8 14.1 24.6L14.1 24.6Q15 22.4 13.4 20.3L12.4 19Q10.8 17 12.6 15.2L15.2 12.6Q17 10.8 19 12.4L20.3 13.4Q22.4 15 24.6 14.1Z"
const HOME =
  "M28.4 9.4a5.5 5.5 0 0 1 7.2 0L55 26.5a4 4 0 0 1-2.6 7H51V48a8 8 0 0 1-8 8H21a8 8 0 0 1-8-8V33.5h-1.4a4 4 0 0 1-2.6-7Z"
const BUBBLE =
  "M18 10h28a10 10 0 0 1 10 10v18a10 10 0 0 1-10 10H30l-10 8.5a2 2 0 0 1-3.3-1.5V48A10 10 0 0 1 8 38V20a10 10 0 0 1 10-10Z"
const CLOUD = "M20 49a12.5 12.5 0 0 1-2-24.8A15.5 15.5 0 0 1 47.3 21 14 14 0 0 1 45 49Z"
const KEY = "M20 9h24a11 11 0 0 1 11 11v24a11 11 0 0 1-11 11H20A11 11 0 0 1 9 44V20A11 11 0 0 1 20 9Z"
const MACBOOK_PRO =
  "M16 11h32a4 4 0 0 1 4 4v24h6v5.5a4.5 4.5 0 0 1-4.5 4.5h-43A4.5 4.5 0 0 1 6 44.5V39h6V15a4 4 0 0 1 4-4Z"
const MACBOOK_AIR =
  "M18 15h28a4 4 0 0 1 4 4v20h8l-2 4.2a3.5 3.5 0 0 1-3.2 2.3H11.2A3.5 3.5 0 0 1 8 43.2L6 39h8V19a4 4 0 0 1 4-4Z"
/** Seen a little from above: a square box that is wider at the front, on its round foot. */
const MAC_MINI =
  "M17 14h30a5 5 0 0 1 4.7 3.3L57.2 33a9 9 0 0 1 .8 3.7V42a6 6 0 0 1-6 6h-4v1a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3v-1h-4a6 6 0 0 1-6-6v-5.3a9 9 0 0 1 .8-3.7l5.5-15.7A5 5 0 0 1 17 14Z"
const MAC_STUDIO =
  "M18 10h28a8 8 0 0 1 8 8v23a8 8 0 0 1-8 8h-1v2a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3v-2h-1a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8Z"
const rect = (x: number, y: number, w: number, h: number, rx: number, fill: string, extra = "") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${extra}/>`
const DISC = "M32 8a24 24 0 0 1 0 48a24 24 0 0 1 0-48Z"
const MINI = "M14 20h36a9 9 0 0 1 9 9v10a9 9 0 0 1-9 9H14a9 9 0 0 1-9-9V29a9 9 0 0 1 9-9Z"
const CHIP = "M19 10h26a9 9 0 0 1 9 9v26a9 9 0 0 1-9 9H19a9 9 0 0 1-9-9V19a9 9 0 0 1 9-9Z"
const SHIELD =
  "M29.5 7.8a6 6 0 0 1 5 0L50 14a5 5 0 0 1 3 4.6V31c0 12-8 20-18.5 25a6 6 0 0 1-5 0C19 51 11 43 11 31V18.6A5 5 0 0 1 14 14Z"
const PHONE = "M22 6h20a7 7 0 0 1 7 7v38a7 7 0 0 1-7 7H22a7 7 0 0 1-7-7V13a7 7 0 0 1 7-7Z"
const FILM = "M13 12h38a6 6 0 0 1 6 6v28a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6Z"
const BOOK = "M17 8h31a5 5 0 0 1 5 5v38a5 5 0 0 1-5 5H17a7 7 0 0 1-7-7V15a7 7 0 0 1 7-7Z"
const GAUGE =
  "M32 12a25 25 0 0 1 25 25 24 24 0 0 1-4 13 5 5 0 0 1-4 2H15a5 5 0 0 1-4-2A24 24 0 0 1 7 37a25 25 0 0 1 25-25Z"

const FOUR =
  "M28 11Q31 7 36 7L42.5 7Q47.5 7 47.5 12L47.5 35Q47.5 37 49.5 37L52 37Q56 37 56 41L56 45.5Q56 49.5 52 49.5L49.5 49.5Q47.5 49.5 47.5 51.5L47.5 53.8Q47.5 58 43 58L38 58Q33.5 58 33.5 53.8L33.5 51.5Q33.5 49.5 31.5 49.5L13 49.5Q8 49.5 8 44.5L8 43Q8 38 11 34ZM32.3 37Q33.5 37 33.5 35.8L33.5 23.1Q33.5 21.5 32.6 22.8L23.4 35.7Q22.5 37 24.1 37Z"

const SUN =
  "M26.5 14a12.5 12.5 0 0 1 0 25a12.5 12.5 0 0 1 0-25ZM23.9 44.5A2.6 2.6 0 0 1 29.1 44.5L29.1 47A2.6 2.6 0 0 1 23.9 47ZM11.9 37.4A2.6 2.6 0 0 1 15.6 41.1L13.8 42.8A2.6 2.6 0 0 1 10.2 39.2ZM8.5 23.9A2.6 2.6 0 0 1 8.5 29.1L6 29.1A2.6 2.6 0 0 1 6 23.9ZM15.6 11.9A2.6 2.6 0 0 1 11.9 15.6L10.2 13.8A2.6 2.6 0 0 1 13.8 10.2ZM29.1 8.5A2.6 2.6 0 0 1 23.9 8.5L23.9 6A2.6 2.6 0 0 1 29.1 6ZM41.1 15.6A2.6 2.6 0 0 1 37.4 11.9L39.2 10.2A2.6 2.6 0 0 1 42.8 13.8Z"
const MOON = "M42.5 28.5a2.2 2.2 0 0 1 2.7 2.9a11 11 0 0 0 11.5 14.8a2.2 2.2 0 0 1 1.8 3.5A17 17 0 1 1 42.5 28.5Z"
const ROBOT =
  "M20 17h9.5v-4.2a4.5 4.5 0 1 1 5 0V17H44a10 10 0 0 1 10 10v2h.5a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4H54v1a10 10 0 0 1-10 10H20a10 10 0 0 1-10-10v-1h-.5a4 4 0 0 1-4-4v-7a4 4 0 0 1 4-4h.5v-2a10 10 0 0 1 10-10Z"
const LENS = "M27 7a19.5 19.5 0 0 1 0 39a19.5 19.5 0 0 1 0-39Z"
const HANDLE = "M44.2 36.4L55.4 47.6A5.5 5.5 0 0 1 47.6 55.4L36.4 44.2Z"
const POINTER =
  "M8.6 15.8A5.5 5.5 0 0 1 15.8 8.6L51.8 22.8A5 5 0 0 1 52.1 32L39.5 38A3 3 0 0 0 38 39.5L32 52.1A5 5 0 0 1 22.8 51.8Z"

/** `day`: of the month, for the one drawing that shows it. */
export type Drawing = { tilt: number; sil: string; art: (p: Paint, day?: number) => string }

const filesTo = <Of>(of: (mark: (typeof fileMarks)[FileKind], nth: number) => Of) =>
  Object.fromEntries(Object.entries(fileMarks).map(([kind, mark], nth) => [kind, of(mark, nth)])) as Record<
    FileKind,
    Of
  >

export const drawings = {
  ...filesTo(({ marks }, nth): Drawing => ({ tilt: nth % 2 ? 5 : -5, sil: PAGE, art: page(marks) })),
  ...computersTo((_, drawing) => drawing),
  ...things,
  search: {
    tilt: -4,
    sil: LENS + HANDLE,
    art: ([m, s, l]) =>
      `<path d="${HANDLE}" fill="${s}"/><path d="${LENS}" fill="${m}"/>` +
      `<path d="M27 46A19.5 19.5 0 0 0 46.2 30H7.8A19.5 19.5 0 0 0 27 46Z" fill="${s}"/>` +
      `<circle cx="27" cy="26.5" r="12.5" fill="${l}"/>` +
      `<path d="M15.8 32a12.5 12.5 0 0 0 22.4 0Z" fill="#fff" opacity=".35"/>` +
      shine("M19 24.5a8.4 8.4 0 0 1 6-6"),
  },
  /** Any Mac: one of its keys. The id is stored with a computer's look. */
  apple: {
    tilt: -5,
    sil: KEY,
    art: ([m, s, , ink]) =>
      `<path d="${KEY}" fill="${m}"/>` +
      `<path d="M9 43h46v1a11 11 0 0 1-11 11H20A11 11 0 0 1 9 44Z" fill="${s}"/>` +
      shine("M14.5 21a7 7 0 0 1 7-6.5") +
      commandMark(32, 31, 32, ink),
  },
  "macbook-pro": {
    tilt: -5,
    sil: MACBOOK_PRO,
    art: ([m, s, l, ink]) =>
      `<path d="M16 11h32a4 4 0 0 1 4 4v24H12V15a4 4 0 0 1 4-4Z" fill="#1e222b"/>` +
      rect(14.5, 13.5, 35, 23, 2, m) +
      `<path d="M49.5 18.5v16a2 2 0 0 1-2 2H23Z" fill="${s}"/>` +
      `<path d="M27.5 13.5h9v2.2a1.6 1.6 0 0 1-1.6 1.6h-5.8a1.6 1.6 0 0 1-1.6-1.6Z" fill="#1e222b"/>` +
      pill(17.5, 16.5, 6.5) +
      commandMark(32, 24.5, 15, ink) +
      rect(24, 32.8, 16, 2, 1, l, ' opacity=".85"') +
      `<path d="M6 39h52v5.5a4.5 4.5 0 0 1-4.5 4.5h-43A4.5 4.5 0 0 1 6 44.5Z" fill="#3a404d"/>` +
      `<path d="M6 44.5h52a4.5 4.5 0 0 1-4.5 4.5h-43A4.5 4.5 0 0 1 6 44.5Z" fill="#262a34"/>` +
      `<path d="M26 39h12v1.6a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2Z" fill="#1c2028"/>` +
      rect(11, 42.5, 4.5, 1.6, 0.8, "#1a1d24") +
      rect(17, 42.5, 3, 1.6, 0.8, "#1a1d24"),
  },
  "macbook-air": {
    tilt: -7,
    sil: MACBOOK_AIR,
    art: ([m, s, l, ink]) =>
      `<path d="M18 15h28a4 4 0 0 1 4 4v20H14V19a4 4 0 0 1 4-4Z" fill="#363c48"/>` +
      `<path d="M18 15h28a4 4 0 0 1 4 4v1H14v-1a4 4 0 0 1 4-4Z" fill="#cdd4df" opacity=".45"/>` +
      rect(16.5, 17.5, 31, 19, 1.8, m) +
      `<path d="M16.5 19.3a1.8 1.8 0 0 1 1.8-1.8h27.4a1.8 1.8 0 0 1 1.8 1.8v6.2C41 29 25 22 16.5 27.5Z" fill="${l}" opacity=".5"/>` +
      `<path d="M16.5 33h31v1.7a1.8 1.8 0 0 1-1.8 1.8H18.3a1.8 1.8 0 0 1-1.8-1.8Z" fill="${s}" opacity=".65"/>` +
      commandMark(32, 27, 14, ink) +
      `<path d="M6 39h52l-2 4.2a3.5 3.5 0 0 1-3.2 2.3H11.2A3.5 3.5 0 0 1 8 43.2Z" fill="#eef1f6"/>` +
      `<path d="M7.3 42h49.4l-.7 1.2a3.5 3.5 0 0 1-3.2 2.3H11.2A3.5 3.5 0 0 1 8 43.2Z" fill="#c7ced9"/>` +
      `<path d="M27.5 39h9v1.2a1.4 1.4 0 0 1-1.4 1.4h-6.2a1.4 1.4 0 0 1-1.4-1.4Z" fill="#a8b0be"/>`,
  },
  "mac-mini": {
    tilt: -4,
    sil: MAC_MINI,
    art: ([m, s, l, ink]) =>
      `<path d="M16 46h32v3a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3Z" fill="#3a404d"/>` +
      `<path d="M17 14h30a5 5 0 0 1 4.7 3.3L58 36v3H6v-3l6.3-18.7A5 5 0 0 1 17 14Z" fill="${m}"/>` +
      `<path d="M6 37h52v5a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6Z" fill="${s}"/>` +
      pill(17, 17.5, 7) +
      `<g transform="translate(32 26.5) scale(1 .8)">${commandMark(0, 0, 21, ink)}</g>` +
      rect(13.5, 40.5, 3, 4.6, 1.5, BEZEL) +
      rect(19, 40.5, 3, 4.6, 1.5, BEZEL) +
      a("flash", `<circle cx="49.5" cy="42.8" r="2.2" fill="${l}"/>`, "49.5px 42.8px"),
  },
  "mac-studio": {
    tilt: 4,
    sil: MAC_STUDIO,
    art: ([m, s, l, ink]) =>
      `<path d="M19 47h26v4a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3Z" fill="#262a34"/>` +
      rect(10, 10, 44, 39, 8, m) +
      `<path d="M18 10h28a8 8 0 0 1 8 8v2.5H10V18a8 8 0 0 1 8-8Z" fill="${l}" opacity=".32"/>` +
      `<path d="M10 37h44v4a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8Z" fill="${s}"/>` +
      pill(15.5, 14.5, 9) +
      commandMark(32, 27, 18, ink) +
      rect(16.5, 40.5, 2.4, 5, 1.2, BEZEL) +
      rect(21, 40.5, 2.4, 5, 1.2, BEZEL) +
      rect(26.5, 42, 10.5, 2.6, 1.3, BEZEL) +
      `<circle cx="46" cy="43.2" r="1.9" fill="${ink}"/>`,
  },
  laptop: {
    tilt: -6,
    sil: "M16 13h32a4 4 0 0 1 4 4v23h5v3a5 5 0 0 1-5 5H12a5 5 0 0 1-5-5v-3h5V17a4 4 0 0 1 4-4Z",
    art: ([m, s]) =>
      `<path d="M16 13h32a4 4 0 0 1 4 4v23H12V17a4 4 0 0 1 4-4Z" fill="${BEZEL}"/>` +
      `<rect x="15.5" y="16.5" width="33" height="20.5" rx="2" fill="${m}"/>` +
      `<path d="M48.5 21v16h-24Z" fill="${s}"/>${pill(19, 20, 8)}` +
      `<path d="M7 40h50v3a5 5 0 0 1-5 5H12a5 5 0 0 1-5-5Z" fill="#dfe3e9"/>` +
      `<path d="M7 44h50a5 5 0 0 1-5 4H12a5 5 0 0 1-5-4Z" fill="#b9bfc9"/>` +
      `<path d="M26 40h12v1a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2Z" fill="#9aa1ad"/>`,
  },
  monitor: {
    tilt: 5,
    sil: "M12 9h40a5 5 0 0 1 5 5v25a5 5 0 0 1-5 5H38l1.5 7H44a2 2 0 0 1 0 4H20a2 2 0 0 1 0-4h4.5l1.5-7H12a5 5 0 0 1-5-5V14a5 5 0 0 1 5-5Z",
    art: ([m, s]) =>
      `<path d="M26 43h12l2 9h4a2 2 0 0 1 0 4H20a2 2 0 0 1 0-4h4Z" fill="#c9ced6"/>` +
      `<path d="M18 54h28a2 2 0 0 1-2 2H20a2 2 0 0 1-2-2Z" fill="#a6adb9"/>` +
      `<rect x="7" y="9" width="50" height="35" rx="5" fill="${BEZEL}"/>` +
      `<rect x="10.5" y="12.5" width="43" height="24" rx="2.5" fill="${m}"/>` +
      `<path d="M53.5 18v18.5h-27Z" fill="${s}"/>${pill(14, 16)}` +
      `<circle cx="32" cy="40.3" r="1.3" fill="#8b92a0"/>`,
  },
  server: {
    tilt: 4,
    sil: "M15 7h34a6 6 0 0 1 6 6v38a6 6 0 0 1-6 6H15a6 6 0 0 1-6-6V13a6 6 0 0 1 6-6Z",
    art: ([m, s, l, ink]) =>
      `<rect x="9" y="7" width="46" height="50" rx="6" fill="${m}"/>` +
      [12, 27, 42]
        .map(
          (y) =>
            `<rect x="13" y="${y}" width="38" height="11" rx="3.5" fill="${s}"/>` +
            `<circle cx="19" cy="${y + 5.5}" r="2" fill="${ink}"/>` +
            `<path d="M29 ${y + 5.5}h16" stroke="${l}" stroke-width="2.4" stroke-linecap="round"/>`,
        )
        .join(""),
  },
  mini: {
    tilt: -4,
    sil: MINI,
    art: ([m, s, l, ink]) =>
      `<path d="${MINI}" fill="${m}"/><path d="M5 36h54v3a9 9 0 0 1-9 9H14a9 9 0 0 1-9-9Z" fill="${s}"/>${pill(12, 25, 10)}` +
      `<circle cx="50" cy="42" r="2" fill="${ink}"/>` +
      `<path d="M13 42h14" stroke="${l}" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  vm: {
    tilt: -5,
    sil: "M22 8h29a6 6 0 0 1 6 6v23a6 6 0 0 1-6 6h-3v6a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6V26a6 6 0 0 1 6-6h3v-6a6 6 0 0 1 6-6Z",
    art: ([m, s, l, ink]) =>
      `<rect x="16" y="8" width="41" height="35" rx="6" fill="${l}"/>` +
      `<rect x="7" y="20" width="41" height="35" rx="6" fill="${m}"/>` +
      `<path d="M7 26a6 6 0 0 1 6-6h29a6 6 0 0 1 6 6v4H7Z" fill="${s}"/>` +
      `<circle cx="13.5" cy="25" r="1.7" fill="#fff"/><circle cx="19" cy="25" r="1.7" fill="#fff"/>` +
      line("M15 38l5 4-5 4 M25 46h10", ink),
  },
  cpu: {
    tilt: -5,
    sil: CHIP,
    art: ([m, s, l]) =>
      `<path d="M24 10v44 M32 10v44 M40 10v44 M10 24h44 M10 32h44 M10 40h44" stroke="#9aa1ad" stroke-width="3.4"/>` +
      `<rect x="15" y="15" width="34" height="34" rx="7" fill="${m}"/>` +
      `<path d="M15 34h34v8a7 7 0 0 1-7 7H22a7 7 0 0 1-7-7Z" fill="${s}"/>` +
      `<rect x="24.5" y="24.5" width="15" height="15" rx="4" fill="${l}"/>${pill(19, 19, 8)}`,
  },
  folder: {
    tilt: -5,
    sil: FOLDER,
    art: ([m, s]) =>
      `<path d="${FOLDER}" fill="${s}"/>${a("peek", rect(13, 30, 38, 18, 3, "#fff"), "32px 40px")}` +
      a("flap", rect(7, 24, 50, 28, 6, m) + pill(13, 29, 10), "32px 52px"),
  },
  /** The Trash. */
  trash: {
    tilt: 5,
    sil: "M25 7h14a5 5 0 0 1 5 5v2h8a5 5 0 0 1 5 5v3a4 4 0 0 1-4 4h-1l-3 25a7 7 0 0 1-7 6H22a7 7 0 0 1-7-6l-3-25h-1a4 4 0 0 1-4-4v-3a5 5 0 0 1 5-5h8v-2a5 5 0 0 1 5-5Z",
    art: ([m, s, l, ink]) =>
      `<path d="M12 24h40l-3.2 27a7 7 0 0 1-7 6H22.2a7 7 0 0 1-7-6Z" fill="${m}"/>` +
      line("M24 33l1 15 M32 33v15 M40 33l-1 15", ink) +
      a(
        "flap",
        rect(21, 7, 22, 12, 5, s) + rect(7, 14, 50, 12, 5, s) + pill(13, 18, 10) + rect(27, 11, 10, 4, 2, l),
        "52px 22px",
      ),
  },
  terminal: {
    tilt: -4,
    sil: WINDOW,
    art: ([m, s, , ink]) =>
      `<path d="${WINDOW}" fill="${m}"/><path d="M7 18a7 7 0 0 1 7-7h36a7 7 0 0 1 7 7v5H7Z" fill="${s}"/>` +
      `<circle cx="13.5" cy="17" r="1.7" fill="#fff"/><circle cx="19" cy="17" r="1.7" fill="#fff"/>` +
      draw("M16 32l6 5-6 5", ink) +
      a("blink", line("M28 43h11", ink)),
  },
  cloud: {
    tilt: 6,
    sil: CLOUD,
    art: ([m, s, , ink]) =>
      `<path d="${CLOUD}" fill="${m}"/>` +
      `<path d="M8.6 41h49.6A14 14 0 0 1 45 49H20a12.5 12.5 0 0 1-11.4-8Z" fill="${s}"/>` +
      pill(24, 20, 9, 'transform="rotate(-25 28 21)"') +
      `<path d="M24 36h16" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>` +
      a("flash", `<circle cx="24" cy="44.5" r="1.7" fill="${ink}"/>`, "24px 44.5px") +
      a("flash", `<circle cx="30" cy="44.5" r="1.7" fill="${ink}"/>`, "30px 44.5px", "--d:130ms"),
  },
  globe: {
    tilt: 6,
    sil: DISC,
    art: ([m, s, , ink]) =>
      `<path d="${DISC}" fill="${m}"/><path d="M11.8 45a24 24 0 0 0 40.4 0Z" fill="${s}"/>` +
      `<path d="M6 32h52" fill="none" stroke="${ink}" stroke-width="2.8"/>` +
      a(
        "spin3d",
        `<path d="M32 6.6a10.5 25.4 0 0 1 0 50.8a10.5 25.4 0 0 1 0-50.8Z" fill="none" stroke="${ink}" stroke-width="2.8"/>`,
      ) +
      pill(15, 18, 8, 'transform="rotate(-48 19 19)"'),
  },
  doc: {
    tilt: -5,
    sil: PAGE,
    art: page((ink) => draw("M18 27h18", ink) + draw("M18 34h24", ink, 3, 90) + draw("M18 41h14", ink, 3, 180)),
  },
  table: {
    tilt: 5,
    sil: PAGE,
    art: page(
      (ink) =>
        `<rect x="16.5" y="25.5" width="29" height="19" rx="2.5" fill="none" stroke="${ink}" stroke-width="3"/>` +
        draw("M16.5 32h29", ink) +
        draw("M16.5 38.5h29", ink, 3, 90) +
        draw("M26 25.5v19", ink, 3, 180),
    ),
  },
  /** A photo. */
  picture: {
    tilt: 5,
    sil: WINDOW,
    art: ([body, shade, light]) =>
      `<path d="${WINDOW}" fill="${light}"/>` +
      a("sunrise", `<circle cx="43" cy="23" r="5.5" fill="${paints.yellow[0]}"/>`, "43px 23px") +
      `<path d="M7 43L20.5 28.5a4 4 0 0 1 5.9 0L49 53H14a7 7 0 0 1-7-7Z" fill="${body}"/>` +
      `<path d="M27 53L40 38.5a4 4 0 0 1 5.9 0L56.8 47.5a7 7 0 0 1-6.8 5.5Z" fill="${shade}"/>`,
  },
  camera: {
    tilt: -5,
    sil: CAMERA,
    art: ([m, s, l, ink]) =>
      `<path d="${CAMERA}" fill="${m}"/><path d="M7 43h50v3a7 7 0 0 1-7 7H14a7 7 0 0 1-7-7Z" fill="${s}"/>${pill(13, 25, 6)}` +
      `<circle cx="32" cy="35.5" r="12" fill="${ink}"/>` +
      a(
        "iris",
        `<circle cx="32" cy="35.5" r="8" fill="${BEZEL}"/><circle cx="29" cy="32.5" r="2.6" fill="${l}"/>`,
        "32px 35.5px",
      ) +
      a("flash", `<circle cx="50" cy="27" r="2" fill="${ink}"/>`, "50px 27px"),
  },
  /** The overview, where the app opens. */
  home: {
    tilt: -5,
    sil: HOME,
    art: ([body, shade, , ink]) =>
      `<path d="${HOME}" fill="${body}"/><path d="M0 33.5L32 5l32 28.5Z" fill="${shade}"/>` +
      `<path d="M26 58V43a6 6 0 0 1 12 0v15Z" fill="#ffd596"/>` +
      a("door", `<path d="M25 58V43a7 7 0 0 1 14 0v15Z" fill="${ink}"/>`, "25px 47px"),
  },
  /** A new chat. */
  newChat: {
    tilt: -4,
    sil: BUBBLE,
    art: ([body, shade, , ink]) =>
      `<path d="${BUBBLE}" fill="${body}"/><path d="M0 40h64v24H0Z" fill="${shade}"/>` +
      `<path d="M32 20v18 M23 29h18" stroke="${ink}" stroke-width="5.5" stroke-linecap="round"/>`,
  },
  /** A branch that leaves the line it comes from. */
  git: {
    tilt: 5,
    sil: CHIP,
    art: ([body, shade, , ink]) =>
      `<path d="${CHIP}" fill="${body}"/><path d="M10 43h44v2a9 9 0 0 1-9 9H19a9 9 0 0 1-9-9Z" fill="${shade}"/>` +
      line("M24 22v20", ink) +
      draw("M41 27c0 7-6 8-17 9", ink) +
      [
        [24, 20],
        [24, 44],
        [41, 24],
      ]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="${ink}"/>`)
        .join(""),
  },
  /** What there is to know of something. */
  info: {
    tilt: -5,
    sil: DISC,
    art: ([body, shade, , ink]) =>
      `<path d="${DISC}" fill="${body}"/><path d="M11.8 45a24 24 0 0 0 40.4 0Z" fill="${shade}"/>` +
      `<circle cx="32" cy="20.5" r="3.8" fill="${ink}"/><path d="M32 31v13" stroke="${ink}" stroke-width="6.4" stroke-linecap="round"/>`,
  },
  /** The figure, for the 404 of an address that has no page. */
  four: {
    tilt: -7,
    sil: FOUR,
    art: ([body, shade]) => `<path d="${FOUR}" fill="${body}"/><path d="M33.5 49.5h14V58h-14Z" fill="${shade}"/>`,
  },
  /** Settings. Round and toothed, so it is not taken for the board beside it. */
  gear: {
    tilt: 5,
    sil: GEAR,
    art: ([body, shade, , ink]) =>
      `<path d="${GEAR}" fill="${body}"/><circle cx="32" cy="32" r="14" fill="${shade}"/><circle cx="32" cy="32" r="7.5" fill="${ink}"/>`,
  },
  /** How the app looks: by day and by night. */
  daylight: {
    tilt: -4,
    sil: SUN + MOON,
    art: ([m, s]) =>
      `<path d="${SUN}" fill="${m}"/><path d="M15.2 32a12.5 12.5 0 0 0 22.6 0Z" fill="${s}"/>${shine("M19.5 25c.6-2.6 2.2-4.4 4.7-5.2")}` +
      `<path d="${MOON}" fill="${paints.slate[0]}" stroke="#fff" stroke-width="6" paint-order="stroke"/>` +
      `<path d="M28.2 49.5a17 17 0 0 0 30.3.1L58 46.5Z" fill="${paints.slate[1]}"/>`,
  },
  /** Somebody, as in the picture of an account. */
  person: {
    tilt: -5,
    sil: DISC,
    art: ([m, , l, ink]) =>
      `<path d="${DISC}" fill="${m}"/><path d="M13 58c0-11 8-18.5 19-18.5S51 47 51 58Z" fill="${ink}"/>` +
      `<path d="M13 58c.2-3 .9-5.7 2-8h34c1.1 2.3 1.8 5 2 8Z" fill="${l}"/><circle cx="32" cy="26" r="9.5" fill="${ink}"/>` +
      pill(16, 17, 8, 'transform="rotate(-45 20 18)"'),
  },
  /** An agent, whichever. */
  robot: {
    tilt: 5,
    sil: ROBOT,
    art: ([m, s, l, ink]) =>
      `<rect x="5.5" y="29" width="53" height="15" rx="4" fill="${s}"/><path d="M29.5 10h5v9h-5Z" fill="${s}"/><circle cx="32" cy="9" r="4.5" fill="${l}"/>` +
      `<rect x="10" y="17" width="44" height="38" rx="10" fill="${m}"/><path d="M10 45h44a10 10 0 0 1-10 10H20a10 10 0 0 1-10-10Z" fill="${s}"/>` +
      `<rect x="15.5" y="25" width="33" height="17.5" rx="7.5" fill="${BEZEL}"/>${pill(18, 20)}` +
      a(
        "eyes",
        [22.5, 36.9].map((x) => `<rect x="${x}" y="29.5" width="4.6" height="8.5" rx="2.3" fill="${ink}"/>`).join(""),
        "32px 33.75px",
      ),
  },
  /** The mouse pointer. */
  pointer: {
    tilt: 5,
    sil: POINTER,
    art: ([m, s]) =>
      `<path d="${POINTER}" fill="${m}"/><path d="M4 4L38.5 38.5L27 66H0Z" fill="${s}"/>${shine("M19 15.5l14 5.3")}`,
  },
  /** A sign-in. */
  key: {
    tilt: 32,
    sil: "M32 5a15 15 0 0 1 5 29.2V40h6a2.5 2.5 0 0 1 2.5 2.5v3A2.5 2.5 0 0 1 43 48h-6v2h3a2.5 2.5 0 0 1 2.5 2.5v3A2.5 2.5 0 0 1 40 58H30a3 3 0 0 1-3-3V34.2A15 15 0 0 1 32 5Z",
    art: ([m, s, , ink]) =>
      `<path d="M32 5a15 15 0 0 1 5 29.2V40h6a2.5 2.5 0 0 1 2.5 2.5v3A2.5 2.5 0 0 1 43 48h-6v2h3a2.5 2.5 0 0 1 2.5 2.5v3A2.5 2.5 0 0 1 40 58H30a3 3 0 0 1-3-3V34.2A15 15 0 0 1 32 5Z" fill="${m}"/><path d="M33 34h16v26H33Z" fill="${s}"/><circle cx="32" cy="18" r="5.5" fill="${ink}"/>${pill(24, 10, 8, 'transform="rotate(-30 28 11)"')}`,
  },
  /** One hands its work to several. */
  workflow: {
    tilt: -5,
    sil: CHIP,
    art: ([m, s, , ink]) =>
      `<path d="${CHIP}" fill="${m}"/><path d="M10 43h44v2a9 9 0 0 1-9 9H19a9 9 0 0 1-9-9Z" fill="${s}"/>${pill(17, 14)}` +
      ["M21 32h22", "M21 32c11 0 9-12 21-12", "M21 32c11 0 9 12 21 12"].map((d) => draw(d, ink, 3.6)).join("") +
      `<circle cx="20" cy="32" r="5.4" fill="${ink}"/><circle cx="43" cy="20" r="4.4" fill="${ink}"/><circle cx="44" cy="32" r="4.4" fill="${ink}"/><circle cx="43" cy="44" r="4.4" fill="${ink}"/>`,
  },
  /** It was refused. */
  stop: {
    tilt: -5,
    sil: "M23.5 8h17a5 5 0 0 1 3.5 1.5L54.5 20a5 5 0 0 1 1.5 3.5v17a5 5 0 0 1-1.5 3.5L44 54.5a5 5 0 0 1-3.5 1.5h-17a5 5 0 0 1-3.5-1.5L9.5 44A5 5 0 0 1 8 40.5v-17A5 5 0 0 1 9.5 20L20 9.5A5 5 0 0 1 23.5 8Z",
    art: ([m, s, , ink]) =>
      `<path d="M23.5 8h17a5 5 0 0 1 3.5 1.5L54.5 20a5 5 0 0 1 1.5 3.5v17a5 5 0 0 1-1.5 3.5L44 54.5a5 5 0 0 1-3.5 1.5h-17a5 5 0 0 1-3.5-1.5L9.5 44A5 5 0 0 1 8 40.5v-17A5 5 0 0 1 9.5 20L20 9.5A5 5 0 0 1 23.5 8Z" fill="${m}"/><path d="M4 43h56v18H4Z" fill="${s}"/><rect x="18" y="27.5" width="28" height="8" rx="4" fill="${ink}"/>`,
  },
  shield: {
    tilt: 4,
    sil: SHIELD,
    art: ([m, s, , ink]) =>
      `<path d="${SHIELD}" fill="${m}"/>` +
      `<path d="M11.7 37h40.6C50 46 43 52 34.5 56a6 6 0 0 1-5 0C21 52 14 46 11.7 37Z" fill="${s}"/>${pill(17, 18)}` +
      draw("M23 32l6.5 6.5L42 26", ink, 5),
  },
  phone: {
    tilt: 6,
    sil: PHONE,
    art: ([m, s, l]) =>
      `<path d="${PHONE}" fill="${BEZEL}"/><rect x="18.5" y="10" width="27" height="44" rx="4" fill="${m}"/>` +
      `<path d="M18.5 40h27v10a4 4 0 0 1-4 4h-19a4 4 0 0 1-4-4Z" fill="${s}"/>` +
      `<rect x="27" y="12.5" width="10" height="3" rx="1.5" fill="${BEZEL}"/>` +
      a("pop", `<rect x="23" y="21" width="18" height="6" rx="3" fill="#fff"/>`, "41px 24px", "--s:1.18") +
      a("pop", `<rect x="23" y="30" width="12" height="6" rx="3" fill="${l}"/>`, "23px 33px", "--s:1.25;--d:180ms"),
  },
  film: {
    tilt: -4,
    sil: FILM,
    art: ([m, s, l]) =>
      `<path d="${FILM}" fill="${m}"/><path d="M7 43h50v3a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6Z" fill="${s}"/>` +
      // One hole more than is seen, to come in as the strip goes on.
      a(
        "reel",
        [13, 24, 35, 46, 57].map((x) => `<path d="M${x} 17.5h6 M${x} 47h6" stroke="${l}" stroke-width="4"/>`).join(""),
      ) +
      a(
        "pop",
        `<path d="M27 25.5a2 2 0 0 1 3-1.7l11 6.5a2 2 0 0 1 0 3.4l-11 6.5a2 2 0 0 1-3-1.7Z" fill="#fff"/>`,
        "32px 32px",
        "--s:1.2;--d:140ms",
      ),
  },
  book: {
    tilt: 5,
    sil: BOOK,
    art: ([m, s, l, ink]) =>
      `<path d="${BOOK}" fill="${m}"/><path d="M17 8h2v41h-9V15a7 7 0 0 1 7-7Z" fill="${s}"/>` +
      `<path d="M16 46h37v5a5 5 0 0 1-5 5H16a5 5 0 0 1 0-10Z" fill="${l}"/>` +
      `<path d="M17 50.5h36" stroke="${s}" stroke-width="2"/>${draw("M27 20h17", ink)}${draw("M27 28h11", ink, 3, 120)}`,
  },
  gauge: {
    tilt: -3,
    sil: GAUGE,
    art: ([m, s, l, ink]) =>
      `<path d="${GAUGE}" fill="${m}"/><path d="M8 44h48a24 24 0 0 1-3 6 5 5 0 0 1-4 2H15a5 5 0 0 1-4-2 24 24 0 0 1-3-6Z" fill="${s}"/>` +
      `<path d="M16 36a16 16 0 0 1 32 0" fill="none" stroke="${l}" stroke-width="4" stroke-linecap="round"/>` +
      a("needle", `<path d="M32 38l8-11" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`, "32px 38px") +
      `<circle cx="32" cy="38" r="4.5" fill="${ink}"/>`,
  },
  chart: {
    tilt: 4,
    sil: CHIP,
    art: ([m, s, l, ink]) =>
      `<path d="${CHIP}" fill="${m}"/><path d="M10 44h44v1a9 9 0 0 1-9 9H19a9 9 0 0 1-9-9Z" fill="${s}"/>` +
      [
        [21, 34, ink],
        [32, 27, l],
        [43, 22, ink],
      ]
        .map(([x, y, color], i) =>
          a(
            "grow",
            `<path d="M${x} ${y}V40" stroke="${color}" stroke-width="7" stroke-linecap="round"/>`,
            `${x}px 43.5px`,
            `--d:${i * 90}ms`,
          ),
        )
        .join(""),
  },
} satisfies Record<string, Drawing>

export type StickerKind = keyof typeof drawings

/** Something went wrong. Not one to choose: it is always red. */
export const alertDrawing = {
  tilt: -5,
  sil: DISC,
  art:
    `<path d="${DISC}" fill="#f0443e"/><path d="M11.8 45a24 24 0 0 0 40.4 0Z" fill="#d2322d"/>` +
    `<path d="M32 19.5v13" stroke="#fff" stroke-width="6.4" stroke-linecap="round"/><circle cx="32" cy="43.5" r="3.8" fill="#fff"/>`,
}

/** Each kind's default colour. */
export const defaultColor: Record<StickerKind, StickerColor> = {
  ...filesTo(({ color }): StickerColor => color),
  ...computersTo((color) => color),
  apple: "blue",
  "macbook-pro": "blue",
  "macbook-air": "teal",
  "mac-mini": "green",
  "mac-studio": "purple",
  laptop: "blue",
  monitor: "teal",
  server: "purple",
  mini: "green",
  vm: "yellow",
  cpu: "orange",
  folder: "yellow",
  trash: "steel",
  terminal: "black",
  cloud: "blue",
  globe: "teal",
  doc: "blue",
  table: "green",
  picture: "blue",
  camera: "purple",
  calendar: "orange",
  cards: "pink",
  tabs: "mauve",
  home: "steel",
  info: "steel",
  hourglass: "yellow",
  plug: "steel",
  key: "yellow",
  stop: "orange",
  workflow: "purple",
  git: "orange",
  gear: "slate",
  newChat: "sage",
  search: "lagoon",
  store: "steel",
  daylight: "yellow",
  bell: "clay",
  person: "sage",
  robot: "mauve",
  pointer: "slate",
  four: "blue",
  bug: "orange",
  rocket: "blue",
  palette: "yellow",
  shield: "green",
  phone: "teal",
  film: "purple",
  flask: "teal",
  book: "blue",
  wrench: "slate",
  gauge: "orange",
  gamepad: "purple",
  chart: "green",
  archive: "sand",
}
