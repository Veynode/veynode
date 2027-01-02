/** Things with more to their drawing: a second face, parts of their own. Each `sil` follows its art. */
import type { Drawing, Paint } from "./art"
import { a, dot, draw, shine } from "./parts"

const BEZEL = "#2b2f39"
const WARM = "#ffb337"
const STEEL = "#c9ced8"
const STEEL_DARK = "#9aa3b2"

type P = [number, number]
const n = (v: number) => Math.round(v * 100) / 100
const xy = ([x, y]: P) => `${n(x)} ${n(y)}`
const turn = (deg: number, [x, y]: P): P => {
  const r = (deg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return [32 + (x - 32) * c - (y - 32) * s, 32 + (x - 32) * s + (y - 32) * c]
}
/** A polygon with rounded corners: each point is [x, y, radius]. `deg`: turned about the middle of the box. */
const round = (points: [number, number, number?][], deg = 0) => {
  const all = points.map(([x, y, r]) => ({ p: turn(deg, [x, y]), r: r ?? 0 }))
  const toward = (from: P, to: P, by: number): P => {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1])
    const t = Math.min(by, len / 2) / len
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]
  }
  return (
    all
      .map(({ p, r }, i) => {
        const before = all[(i + all.length - 1) % all.length]!.p
        const after = all[(i + 1) % all.length]!.p
        return `${i ? "L" : "M"}${xy(toward(p, before, r))}Q${xy(p)} ${xy(toward(p, after, r))}`
      })
      .join("") + "Z"
  )
}
/** A circle, clockwise unless `back`. */
const disc = ([x, y]: P, r: number, back = false) =>
  `M${xy([x - r, y])}a${r} ${r} 0 1 ${back ? 0 : 1} ${2 * r} 0a${r} ${r} 0 1 ${back ? 0 : 1} ${-2 * r} 0Z`
const line = (d: string, ink: string, w = 4, opacity = 1) =>
  `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round"/>`

const path = (d: string, fill: string, more = "") => `<path d="${d}" fill="${fill}" ${more}/>`
const rect = (x: number, y: number, w: number, h: number, r: number, f: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`
const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`

const shade = (d: string, o = 0.18) => path(d, "#0b0d12", `fill-opacity="${o}"`)

/* Plug: two metal prongs, a head with a collar, a strain relief and a cable that goes on. */
const PRONGS = [
  [19, 4],
  [36, 4],
] as const
const prong = (x: number, y: number) => `M${x} ${y + 17}V${y + 4.5}a4.5 4.5 0 0 1 9 0V${y + 17}Z`
const HEAD = "M16 19h32a4 4 0 0 1 4 4v9c0 7-6 12-13 13H25c-7-1-13-6-13-13v-9a4 4 0 0 1 4-4Z"
const RELIEF = round([
  [23.5, 43],
  [40.5, 43],
  [37.5, 52, 2],
  [26.5, 52, 2],
])
const CABLE = "M27.5 49h9v1.5c0 2 1.5 3 4 3h10a4.25 4.25 0 0 1 0 8.5h-10c-8 0-13-4.500-13-11.500Z"
const plugArt = ([m, s, l]: Paint) =>
  PRONGS.map(
    ([x, y]) =>
      path(prong(x, y), STEEL_DARK) + path(`M${x} ${y + 17}V${y + 4.5}a4.5 4.5 0 0 1 4.5-4.5V${y + 17}Z`, STEEL),
  ).join("") +
  path(CABLE, "#3a3f4a") +
  path(RELIEF, s) +
  path(HEAD, m) +
  path("M12 32h40c0 7-6 12-13 13H25c-7-1-13-6-13-13Z", s) +
  path("M12 23a4 4 0 0 1 4-4h32a4 4 0 0 1 4 4v4H12Z", l) +
  a("flash", dot(32, 35.5, 3.6, WARM), "32px 35.5px", "--d:180ms") +
  shine("M17.5 33.500c.500 2.500 2 4.500 4 5.500")

/* Bell: a loop, a dome that flares, a thick lip and a clapper that hangs clear below it. */
const LOOP = disc([32, 10], 6.5)
const DOME = "M32 11c11 0 16.500 8 17 19c.300 7 2 10.500 5 13H10c3-2.500 4.700-6 5-13c.500-11 6-19 17-19Z"
const LIP = "M10.500 40.500h43a5 5 0 0 1 0 10h-43a5 5 0 0 1 0-10Z"
const CLAPPER = disc([32, 52.5], 7.5)
const bellArt = ([m, s, l]: Paint) =>
  path(CLAPPER, m) +
  path("M24.600 53.500h14.800a7.500 7.500 0 0 1-14.800 0Z", s) +
  path(LOOP, s) +
  dot(32, 8.5, 2.2, l) +
  path(DOME, m) +
  path("M40 14c6 3 8.700 8.500 9 16c.300 7 2 10.500 5 13H40c2-10 3-19 0-29Z", s, 'opacity=".55"') +
  path(LIP, s) +
  line("M11 43.500h42", l, 2.8, 0.75) +
  shine("M21 33c0-7.500 2.500-12.500 7-15", 0.6)

/* Hourglass: two heavy caps, a wide glass with a coloured edge and much sand. */
const HOUR =
  "M13 5h38a5.500 5.500 0 0 1 1 10.900V18c0 7-7 10-11 14c4 4 11 7 11 14v2.100A5.500 5.500 0 0 1 51 59H13a5.500 5.500 0 0 1-1-10.900V46c0-7 7-10 11-14c-4-4-11-7-11-14v-2.100A5.500 5.500 0 0 1 13 5Z"
const hourglassArt = ([m, s, l]: Paint) =>
  path(HOUR, s) +
  path(
    "M15.500 14h33v4c0 6-7.500 9.500-12 14c4.500 4.500 12 8 12 14v4h-33v-4c0-6 7.500-9.500 12-14c-4.500-4.500-12-8-12-14Z",
    l,
  ) +
  a(
    "drain",
    path("M18.500 20.500h27c-1.500 4.500-9 7.500-13.500 12c-4.500-4.500-12-7.500-13.500-12Z", s),
    "32px 32px",
  ) +
  line("M32 30v10", s, 3.6) +
  a("pile", path("M15.500 50c0-6 9-8 16.500-13c7.500 5 16.500 7 16.500 13Z", s), "32px 50px") +
  a("stream", line("M32 31v10", s, 3), "32px 31px") +
  [5, 48]
    .map(
      (y) =>
        rect(7.5, y, 49, 11, 5.5, m) +
        path(`M7.700 ${y + 6.5}h48.600a5.500 5.500 0 0 1-5.300 4.500H13a5.500 5.500 0 0 1-5.300-4.500Z`, s),
    )
    .join("") +
  shine("M14 9h10", 0.65)

/* Store: a bag with a thick handle, a folded side and one mark. */
const HANDLE_OUT = "M18.500 24v-7a12.500 12.500 0 0 1 25 0v7h-7v-7a5.500 5.500 0 0 0-11 0v7Z"
const BAG =
  "M12.500 19h37a4 4 0 0 1 4 3.700l2.800 29.800a5 5 0 0 1-5 5.500H12a5 5 0 0 1-5-5.500l1.500-29.800a4 4 0 0 1 4-3.700Z"
const SPARK =
  "M28 29c1.800 6.500 3.500 8.200 10 10c-6.500 1.800-8.200 3.500-10 10c-1.800-6.500-3.500-8.200-10-10c6.500-1.800 8.200-3.500 10-10Z"
const storeArt = ([m, s, , ink]: Paint) =>
  a("nudge", path(HANDLE_OUT, s), "31px 24px", "--y:-2px") +
  path(BAG, m) +
  /* The side of the bag, folded in. */
  path("M45 19h4.500a4 4 0 0 1 4 3.700l2.800 29.800a5 5 0 0 1-5 5.500H45l3.500-7Z", s) +
  dot(22, 24.5, 2.6, s) +
  dot(40, 24.5, 2.6, s) +
  path(SPARK, ink, `stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"`)

/* Wrench: open-ended, a wide head, a heavy handle with a groove. Drawn upright, then laid on the diagonal. */
const W = 45
const at = (x: number, y: number) => xy(turn(W, [x, y]))
const WRENCH =
  `M${at(24.5, 3.5)}L${at(24.5, 17)}C${at(24.5, 27)} ${at(39.5, 27)} ${at(39.5, 17)}L${at(39.5, 3.5)}` +
  `C${at(48, 6)} ${at(52, 13)} ${at(52, 20)}C${at(52, 29)} ${at(47, 34)} ${at(40, 37)}L${at(40, 52)}` +
  `C${at(40, 57)} ${at(37, 62)} ${at(32, 62)}C${at(27, 62)} ${at(24, 57)} ${at(24, 52)}L${at(24, 37)}` +
  `C${at(17, 34)} ${at(12, 29)} ${at(12, 20)}C${at(12, 13)} ${at(16, 6)} ${at(24.5, 3.5)}Z`
const wrenchArt = ([m, s, l]: Paint) =>
  path(WRENCH, m) +
  /* The side that turns from the light. */
  path(
    `M${at(39.5, 3.5)}C${at(48, 6)} ${at(52, 13)} ${at(52, 20)}C${at(52, 29)} ${at(47, 34)} ${at(40, 37)}L${at(40, 52)}` +
      `C${at(40, 57)} ${at(37, 62)} ${at(32, 62)}L${at(32, 33)}C${at(40, 32)} ${at(45, 27)} ${at(45, 20)}C${at(45, 14)} ${at(43, 10)} ${at(39.5, 8)}Z`,
    s,
  ) +
  line(`M${at(32, 33)}L${at(32, 47)}`, l, 4.6) +
  dot(...turn(W, [32, 54]), 3.6, l) +
  shine(`M${at(17, 22)}C${at(16.5, 17)} ${at(17.5, 13)} ${at(20, 10.5)}`)

/* Gamepad: two equal grips, a cross and two buttons of one weight, at one height. */
const PAD =
  "M19 14h26c9 0 14.500 6 16 15l2 13c1.500 9-4 14-10 13c-5-.800-7.500-6-11-10H22c-3.500 4-6 9.200-11 10c-6 1-11.500-4-10-13l2-13c1.500-9 7-15 16-15Z"
const padArt = ([m, s, , ink]: Paint) =>
  path(PAD, m) +
  path(
    "M1.500 39C5 46 9 45 13 41c3-3 5-4 9-4h20c4 0 6 1 9 4c4 4 8 5 11.500-2l.500 3c1.500 9-4 14-10 13c-5-.800-7.500-6-11-10H22c-3.500 4-6 9.200-11 10c-6 1-11.500-4-10-13Z",
    s,
  ) +
  a("press", line("M18.500 21.500v14M11.500 28.500h14", ink, 5.8), "18.5px 28.5px") +
  a("press", dot(41, 32.5, 4.7, ink), "41px 32.5px", "--d:150ms") +
  a("press", dot(50, 24.5, 4.7, WARM), "50px 24.5px", "--d:260ms") +
  shine("M20 17.500h9")

const LEGS = "M18 30L10 26M14 40H8M18 50L11 55M46 30L54 26M50 40H56M46 50L53 55"

const BUG =
  "M32 6a11 11 0 0 1 10.500 14.500C48.500 24 53 31 53 39c0 11.500-9.500 19.500-21 19.500S11 50.500 11 39c0-8 4.500-15 10.500-18.500A11 11 0 0 1 32 6Z" +
  [
    [18, 30, 10, 26],
    [14, 40, 8, 40],
    [18, 50, 11, 55],
    [46, 30, 54, 26],
    [50, 40, 56, 40],
    [46, 50, 53, 55],
  ]
    .map(([x1, y1, x2, y2]) => {
      const len = Math.hypot(x2! - x1!, y2! - y1!)
      const nx = (-(y2! - y1!) / len) * 3.6
      const ny = ((x2! - x1!) / len) * 3.6
      return `M${x1! - nx} ${y1! - ny}L${x2! - nx} ${y2! - ny}A3.6 3.6 0 0 1 ${x2! + nx} ${y2! + ny}L${x1! + nx} ${y1! + ny}Z`
    })
    .join("")

const FLASK =
  "M22 6h20a4 4 0 0 1 0 8h-1v10l13 21.500a7.5 7.5 0 0 1-6.500 11.500h-31A7.5 7.5 0 0 1 10 45.500L23 24V14h-1a4 4 0 0 1 0-8Z"

const PALETTE = "M33 8C48 8 58 18 58 31C58 45 46 57 30 57C15 57 6 46 6 33C6 19 18 8 33 8Z"

const ROCKET =
  "M29.5 6Q32 4 34.5 6C43 12.5 47 21 47 31L53.5 37.500Q57 41 57 46V51Q57 56 53 54L44 49.500H40C40 54 36 57.500 32 60.500C28 57.500 24 54 24 49.500H20L11 54Q7 56 7 51V46Q7 41 10.500 37.500L17 31C17 21 21 12.500 29.5 6Z"

const LID = box(6, 10, 52, 17, 5)

const BIN = box(10, 20, 44, 36, 6)

const SHEET = box(8, 12, 48, 45, 7)

const RINGS = box(17, 6, 8, 15, 4) + box(39, 6, 8, 15, 4)

const FRAME = box(7, 10, 50, 45, 7)

const BEHIND =
  "M23.500 6.500L51 12.300a5 5 0 0 1 3.900 5.900L49.100 45.600a5 5 0 0 1-5.900 3.900L15.800 43.700a5 5 0 0 1-3.900-5.900L17.600 10.400a5 5 0 0 1 5.900-3.900Z"

const FRONT = box(7, 18, 41, 39, 6)

const archive: Drawing = {
  tilt: -5,
  sil: LID + BIN,
  art: ([m, s, l]) =>
    path(BIN, s) +
    shade("M10 48h44v2a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6Z") +
    shade("M10 27h44v5H10Z", 0.24) +
    path(box(19, 34, 26, 15, 3.5), "#fff") +
    line("M26 41.500h12", s, 5) +
    path(LID, m) +
    path("M6 22h52a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5Z", l) +
    shine("M12 16h10"),
}

/** Digits of the calendar, each 10 wide and 14 high. Drawn, not set in a font, like the letters of files. */
const DIGITS = [
  "M5 0a5 7 0 0 1 0 14a5 7 0 0 1 0-14Z",
  "M2 3l4-3v14",
  "M.5 3.5C1 1 2.8 0 5 0c3 0 4.8 1.6 4.8 4C9.8 7 4 10.5.5 14H10",
  "M.8 1.5C2 .5 3.4 0 5 0c2.8 0 4.5 1.4 4.5 3.5S7.6 6.8 4.5 6.8c3.4 0 5.3 1.4 5.3 3.6S8 14 5 14c-2 0-3.5-.6-4.7-1.8",
  "M7.5 14V0L0 10h10",
  "M9 0H1.5L.8 6.6C2 5.6 3.4 5 5 5c3 0 5 1.8 5 4.5S8 14 5 14c-2 0-3.5-.6-4.6-1.8",
  "M8.5.5C4 1.5.5 5.5.5 9.5.5 12.3 2.4 14 5 14s4.7-1.8 4.7-4.5S7.7 5 5.2 5C3 5 1.3 6.2.7 8",
  "M0 0h10L3.5 14",
  "M5 0a4.2 3.3 0 0 1 0 6.6a4.2 3.3 0 0 1 0-6.6ZM5 6.6a4.8 3.7 0 0 1 0 7.4a4.8 3.7 0 0 1 0-7.4Z",
  "M1.5 13.5C6 12.5 9.5 8.5 9.5 4.5 9.5 1.7 7.6 0 5 0S.3 1.8.3 4.5 2.4 9 5 9c2 0 3.7-1.2 4.3-3",
]

/** The day of the month in the middle of the sheet. */
const date = (day: number) =>
  `<g transform="translate(32 39.5) scale(1.1 1.15)">` +
  [...String(day)]
    .map((digit, i, all) => {
      const x = all.length === 1 ? -5 : i * 15 - 12.5
      return `<g transform="translate(${x} -7)">${line(DIGITS[Number(digit)]!, BEZEL, 4.2)}</g>`
    })
    .join("") +
  `</g>`

/** `day`: of the month. The sheet is empty while nobody knows which it is. */
const calendar: Drawing = {
  tilt: 4,
  sil: SHEET + RINGS,
  art: ([m, s], day) =>
    path(SHEET, m) +
    path("M8 19a7 7 0 0 1 7-7h34a7 7 0 0 1 7 7v7H8Z", s) +
    path(box(12.5, 26, 39, 26.5, 3.5), "#fff") +
    (day === undefined ? "" : a("page", date(day), "32px 27px")) +
    path(box(18, 7, 6, 13, 3), BEZEL) +
    path(box(40, 7, 6, 13, 3), BEZEL),
}

const tabs: Drawing = {
  tilt: 4,
  sil: FRAME,
  art: ([m, s, l]) =>
    path(FRAME, m) +
    path("M7 48h50a7 7 0 0 1-7 7H14a7 7 0 0 1-7-7Z", s) +
    a("nudge", path(box(34.5, 15.5, 17.5, 8, 4), s), "43px 20px", "--x:-22.500px") +
    a(
      "nudge",
      path("M12 29V19.500a4.500 4.500 0 0 1 4.500-4.500h10a4.500 4.500 0 0 1 4.500 4.500V29Z", "#fff"),
      "21px 22px",
      "--x:21px",
    ) +
    path(box(12, 26, 40, 24, 3.5), "#fff") +
    draw("M19 34h26", s, 4.6) +
    draw("M19 42.500h15", l, 4.6, 90),
}

const cards: Drawing = {
  tilt: -5,
  sil: BEHIND + FRONT,
  art: ([m, s, , ink]) =>
    a("nudge", path(BEHIND, s), "35px 28px", "--x:3px;--y:-3px") +
    shade(box(9, 15.5, 41.5, 39, 7), 0.22) +
    path(FRONT, m) +
    path("M7 48h41v3a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6Z", s) +
    draw("M16 30h23", ink, 5.4) +
    draw("M16 39.500h14", ink, 5.4, 90),
}

/* Pin: seen a little from above, so the top of its head is a face of its own. */
const PIN =
  "M32 3.5c9.5 0 17 4.2 17 10 0 3.6-2.6 6.3-6.5 8l1 6.5C50 30 54 33.8 54 38.5 54 44.5 46 48.6 35.2 49.3V58a3.2 3.2 0 0 1-6.4 0V49.3C18 48.6 10 44.5 10 38.5 10 33.8 14 30 20.5 28l1-6.5C17.6 19.8 15 17.1 15 13.5 15 7.7 22.5 3.5 32 3.5Z"
const pinArt = ([m, s, l]: Paint) =>
  path("M27 44h10v20H27Z", STEEL) +
  path("M32.5 44h4.5v20h-4.5Z", STEEL_DARK) +
  `<ellipse cx="32" cy="38.5" rx="22" ry="11" fill="${m}"/>` +
  path("M10 38.5c3 5 11 8 22 8s19-3 22-8V52H35.2v-3h-6.4v3H10Z", s) +
  path("M21.5 18h21l1.5 16c-2 4-22 4-24 0Z", m) +
  path("M36 18h6.5l1.5 16c-1.5 2.5-5 3.2-8.5 3.2Z", s) +
  `<ellipse cx="32" cy="15" rx="17" ry="9.5" fill="${s}"/><ellipse cx="32" cy="12.5" rx="17" ry="9" fill="${l}"/>` +
  shine("M26.5 25l-.7 6.5")

export const things = {
  pin: { sil: PIN, tilt: 26, art: pinArt },
  plug: { sil: PRONGS.map(([x, y]) => prong(x, y)).join("") + HEAD + RELIEF + CABLE, tilt: -5, art: plugArt },
  bell: { sil: LOOP + DOME + LIP + CLAPPER, tilt: 7, art: bellArt },
  hourglass: { sil: HOUR, tilt: 6, art: hourglassArt },
  store: { sil: HANDLE_OUT + BAG, tilt: 5, art: storeArt },
  wrench: { sil: WRENCH, tilt: 0, art: wrenchArt },
  gamepad: { sil: PAD, tilt: -5, art: padArt },
  archive,
  calendar,
  tabs,
  cards,
  bug: {
    sil: BUG,
    tilt: 6,
    art: ([m, s, , ink]) =>
      line(LEGS, BEZEL, 7.2) +
      dot(32, 17, 11, BEZEL) +
      `<ellipse cx="32" cy="39" rx="21" ry="19.500" fill="${m}"/>` +
      path("M12 44c3 8.500 10.500 14.500 20 14.500S49 52.500 52 44c-4 5.500-11.500 9-20 9s-16-3.500-20-9Z", s) +
      path("M17 27c3.500-4.500 9-7.500 15-7.500s11.500 3 15 7.500c-4 3-9 4.500-15 4.500s-11-1.500-15-4.500Z", BEZEL) +
      line("M32 30v27", BEZEL, 4) +
      dot(21.5, 41, 5, ink) +
      dot(42.5, 41, 5, ink) +
      dot(27, 15.5, 3.4, "#fff") +
      dot(37, 15.5, 3.4, "#fff"),
  },
  rocket: {
    sil: ROCKET,
    tilt: 12,
    art: ([m, s, l]) =>
      path("M23 46h18c1 6-4 11-9 14.500C27 57 22 52 23 46Z", WARM) +
      path("M27.500 48h9c0 3.500-2 6-4.5 8-2.500-2-4.500-4.500-4.5-8Z", "#ffe08a") +
      path("M19 30L10.500 37.500Q7 41 7 46V51Q7 56 11 54L22 48ZM45 30l8.500 7.500Q57 41 57 46v5q0 5-4 3L42 48Z", s) +
      path(
        "M29.500 6Q32 4 34.500 6C43 12.500 47 21 47 31C47 39 45.500 45 43 49.500H21C18.500 45 17 39 17 31C17 21 21 12.500 29.500 6Z",
        m,
      ) +
      path("M41 14c4 5 6 10.500 6 17c0 8-1.500 14-4 18.500h-9C40 42 43.500 28 41 14Z", s) +
      dot(31.5, 27, 10, "#fff") +
      dot(31.5, 27, 6, l) +
      shine("M22.500 23c1-3.500 3-6.500 5.500-9"),
  },
  flask: {
    sil: FLASK,
    tilt: -5,
    art: ([m, s, l]) =>
      path(FLASK, s) +
      path("M27.500 14h9v11.200l12.8 21.400a3.5 3.5 0 0 1-3 5.400H17.700a3.5 3.5 0 0 1-3-5.400l12.8-21.400Z", l) +
      a(
        "slosh",
        path(
          "M20.500 37c4-2.500 8-2.500 11.500 0s7.500 2.500 11.500 0l5.800 9.600a3.5 3.5 0 0 1-3 5.400H17.700a3.5 3.5 0 0 1-3-5.400Z",
          m,
        ),
        "32px 52px",
      ) +
      a("bubble", dot(26, 45, 3.8, "#fff"), "26px 45px") +
      a("bubble", dot(37.5, 42.5, 3.2, "#fff"), "37.5px 42.5px", "--d:120ms") +
      rect(18, 6, 28, 8, 4, s) +
      shine("M30 18v8"),
  },
  palette: {
    sil: PALETTE,
    tilt: -6,
    art: ([m, s]) =>
      path(PALETTE, s) +
      path("M33 8c15 0 25 10 25 22c0 12-12 21-28 21C15 51 6 43 6 31C7 18 18 8 33 8Z", m) +
      [
        [16, 31, "#f0443e"],
        [24, 19, "#00a562"],
        [38.5, 17.5, "#328cff"],
        [48.5, 27.5, "#8454ea"],
      ]
        .map(([x, y, c], i) =>
          a("pop", dot(x as number, y as number, 6.2, c as string), `${x}px ${y}px`, `--s:1.2;--d:${i * 80}ms`),
        )
        .join("") +
      `<ellipse cx="37" cy="39.500" rx="7.5" ry="6" fill="${s}"/>` +
      path(
        "M29.800 41.200c.8-2.700 3.700-4.700 7.2-4.700s6.4 2 7.2 4.7c-1.2 2.500-4 4.300-7.2 4.300s-6-1.8-7.2-4.3Z",
        "#fff",
      ),
  },
} satisfies Record<string, Drawing>
