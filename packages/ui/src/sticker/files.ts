/**
 * Files: a page, in a colour and with a mark for what is in it. Letters are drawn, not set in
 * a font, and heavier than the marks of other stickers: a row shows them 18px large.
 */
import type { StickerColor, StickerKind } from "./art"
import { a, dot } from "./parts"

type FileMark = { color: StickerColor; marks: (ink: string) => string }

const stroke = (d: string, ink: string, width = 4) =>
  `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`

/** Each 10 wide and 14 high. */
const LETTERS = {
  A: "M0 14L5 0l5 14M1.8 9.4h6.4",
  C: "M9.6 2.6A5.4 7 0 1 0 9.6 11.4",
  D: "M0 0h3.6a6 7 0 0 1 0 14H0Z",
  F: "M9 0H0v14M0 7h7.4",
  G: "M9.4 2.4A5.4 7 0 1 0 10 8H6.4",
  H: "M.4 0v14M9.6 0v14M.4 7h9.2",
  J: "M9 0v9.4a4.4 4.6 0 0 1-8.8.6",
  K: "M.6 0v14M9.6 0L.6 8.6M4 5.8l6 8.2",
  O: "M5 0a5 7 0 0 1 0 14a5 7 0 0 1 0-14Z",
  P: "M.4 14V0h4.8a4.2 4.2 0 0 1 0 8.4H.4",
  R: "M.4 14V0h4.8a4 4 0 0 1 0 8H.4M5.4 8l4.2 6",
  S: "M9.2 2.4C8.4.8 7 0 5 0 2.4 0 .7 1.3.7 3.4c0 4.7 8.9 2.5 8.9 7.2C9.6 12.7 7.8 14 5 14 2.7 14 1 13.2 0 11.6",
  T: "M0 0h10M5 0v14",
  W: "M0 0l2.8 14L5 3.5 7.2 14 10 0",
  Y: "M0 0l5 7 5-7M5 7v7",
}
const letters =
  (...of: (keyof typeof LETTERS)[]) =>
  (ink: string) => {
    const narrow = of.length > 2
    const [width, gap] = narrow ? [7, 5] : [11, 6]
    const left = 31 - (of.length * width + (of.length - 1) * gap) / 2
    return of
      .map(
        (letter, i) =>
          `<g transform="translate(${left + i * (width + gap)} 26) scale(${width / 10} 1.1)">${stroke(LETTERS[letter], ink, narrow ? 3.8 : 4)}</g>`,
      )
      .join("")
  }

const atom = (ink: string) =>
  a(
    "turn",
    [0, 60, 120]
      .map(
        (turn) =>
          `<ellipse cx="31" cy="34" rx="15" ry="5.8" transform="rotate(${turn} 31 34)" fill="none" stroke="${ink}" stroke-width="2.6"/>`,
      )
      .join(""),
    "31px 34px",
    "--a:120deg",
  ) + `<circle cx="31" cy="34" r="3" fill="${ink}"/>`
const hash = (ink: string) => stroke("M27 25l-3 18M38 25l-3 18M20 30.5h23M19 37.5h23", ink, 3.6)

export const fileMarks = {
  ts: { color: "blue", marks: letters("T", "S") },
  tsx: { color: "teal", marks: atom },
  js: { color: "yellow", marks: letters("J", "S") },
  jsx: { color: "yellow", marks: atom },
  json: {
    color: "sage",
    marks: (ink) =>
      stroke(
        "M26 25c-4 0-4.5 1.5-4.5 4.5S21 34 18 34c3 0 3.5 1.5 3.5 4.5S22 43 26 43M36 25c4 0 4.5 1.5 4.5 4.5S41 34 44 34c-3 0-3.5 1.5-3.5 4.5S40 43 36 43",
        ink,
        3.8,
      ),
  },
  html: { color: "orange", marks: (ink) => stroke("M23 27l-7 7 7 7M39 27l7 7-7 7M33.5 26l-5 16", ink, 3.8) },
  css: { color: "purple", marks: hash },
  scss: { color: "pink", marks: hash },
  vue: { color: "green", marks: (ink) => stroke("M17 26l14 17 14-17M26 26l5 6.5 5-6.5", ink, 4) },
  markdown: {
    color: "steel",
    marks: (ink) => stroke("M15.5 41V27l6 7 6-7v14M40 27v13M34.5 35.5l5.5 5.5 5.5-5.5", ink, 3.8),
  },
  python: { color: "blue", marks: letters("P", "Y") },
  rust: { color: "orange", marks: letters("R", "S") },
  go: { color: "teal", marks: letters("G", "O") },
  c: {
    color: "slate",
    marks: (ink) => `<g transform="translate(24 25) scale(1.35 1.25)">${stroke(LETTERS.C, ink)}</g>`,
  },
  cpp: {
    color: "blue",
    marks: (ink) =>
      `<g transform="translate(14.5 26) scale(1.1)">${stroke(LETTERS.C, ink)}</g>` +
      stroke("M33 34h7M36.5 30.5v7M42.5 34h6M45.5 30.5v7", ink, 2.8),
  },
  csharp: {
    color: "purple",
    marks: (ink) =>
      `<g transform="translate(15 26) scale(1.1)">${stroke(LETTERS.C, ink)}</g>` +
      stroke("M36.5 28l-1.5 12M42.5 28L41 40M33 31.5h12M32.5 36.5h12", ink, 2.6),
  },
  java: {
    color: "orange",
    // A mug, full, and its steam.
    marks: (ink) =>
      stroke("M38 34h2.5a5 5 0 0 1 0 10H37", ink, 4) +
      `<path d="M16.5 30h23v10a9 9 0 0 1-9 9h-5a9 9 0 0 1-9-9Z" fill="${ink}"/>` +
      a("rise", stroke("M28.5 25c-4.5-3.5 3.5-6.5-.5-11.5", ink, 4.4), "28px 25px"),
  },
  kotlin: { color: "purple", marks: letters("K", "T") },
  swift: { color: "orange", marks: letters("S", "W") },
  ruby: {
    color: "pink",
    // One solid stone: its facets are shades of it.
    marks: (ink) =>
      `<path d="M22.5 23h17L48 33 33 49.5a2.7 2.7 0 0 1-4 0L14 33Z" fill="${ink}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>` +
      `<path d="M23 34.5h16L31 49Z" fill="#000" fill-opacity=".13"/><path d="M39 34.5h8L31 49.5Z" fill="#000" fill-opacity=".27"/>` +
      `<path d="M14 33.5h34" stroke="#000" stroke-opacity=".34" stroke-width="2.4"/>`,
  },
  php: { color: "purple", marks: letters("P", "H", "P") },
  shell: {
    color: "black",
    marks: (ink) =>
      a("nudge", stroke("M18 27l7 7-7 7", ink, 4.2), "22px 34px", "--x:3px") +
      a("blink", stroke("M31 42h12", ink, 4.2)),
  },
  database: {
    color: "teal",
    marks: (ink) =>
      stroke("M19 28v11.5c0 2.5 5 4.5 12 4.5s12-2 12-4.5V28M19 34c0 2.5 5 4.5 12 4.5S43 36.5 43 34", ink, 3.2) +
      `<ellipse cx="31" cy="27.5" rx="12" ry="4.2" fill="${ink}" stroke="${ink}" stroke-width="3.2"/>`,
  },
  config: {
    color: "slate",
    marks: (ink) =>
      stroke("M17 29h28M17 39h28", ink, 3.4) +
      a("nudge", dot(37, 29, 4.6, ink), "37px 29px", "--x:-12px") +
      a("nudge", dot(25, 39, 4.6, ink), "25px 39px", "--x:12px"),
  },
  lock: {
    color: "steel",
    marks: (ink) =>
      a("nudge", stroke("M25 33v-3.5a6 6 0 0 1 12 0V33", ink, 3.6), "31px 33px", "--y:-4px") +
      `<rect x="20" y="32" width="22" height="14" rx="4" fill="${ink}"/>`,
  },
  pdf: { color: "pink", marks: letters("P", "D", "F") },
  video: {
    color: "purple",
    marks: (ink) =>
      `<path d="M25 27v14l13-7Z" fill="${ink}" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/>`,
  },
  audio: {
    color: "pink",
    marks: (ink) =>
      stroke("M26 40V27.5l14-3V37", ink, 3.6) +
      a("hop", dot(22.5, 40.5, 4.6, ink)) +
      a("hop", dot(36.5, 37.5, 4.6, ink), "32px 32px", "--d:110ms"),
  },
  archive: {
    color: "yellow",
    marks: (ink) =>
      stroke("M28 12h3M31 17.5h3M28 23h3M31 28.5h3", ink, 3.4) +
      `<rect x="26" y="33" width="10" height="12" rx="3.5" fill="none" stroke="${ink}" stroke-width="3.4"/>`,
  },
  font: {
    color: "black",
    marks: (ink) =>
      `<g transform="translate(16 26) scale(1.3 1.2)">${stroke(LETTERS.A, ink, 3.4)}</g>` +
      stroke("M44 34v8.5M44 38.5a4 4 0 1 1-8 0a4 4 0 0 1 8 0Z", ink, 3.6),
  },
} satisfies Record<string, FileMark>

export type FileKind = keyof typeof fileMarks

/** What is not here is a page of text. */
const KINDS: Partial<Record<StickerKind, string>> = {
  ts: "ts mts cts",
  tsx: "tsx",
  js: "js mjs cjs",
  jsx: "jsx",
  json: "json jsonc json5 jsonl",
  html: "html htm xml",
  css: "css",
  scss: "scss sass less",
  vue: "vue",
  markdown: "md mdx markdown",
  python: "py pyi ipynb",
  rust: "rs",
  go: "go",
  c: "c h",
  cpp: "cc cpp cxx hpp hh hxx",
  csharp: "cs",
  java: "java jar",
  kotlin: "kt kts",
  swift: "swift",
  ruby: "rb gemfile rakefile",
  php: "php",
  shell: "sh bash zsh fish ps1 bat cmd",
  database: "sql db sqlite sqlite3",
  config: "yaml yml toml ini conf env editorconfig dockerfile makefile",
  lock: "lock lockb",
  pdf: "pdf",
  video: "mp4 mov webm mkv avi m4v",
  audio: "mp3 wav m4a flac ogg aac",
  archive: "zip gz tgz tar rar 7z xz zst",
  font: "ttf otf woff woff2",
  table: "xlsx xls csv tsv numbers",
  picture: "png jpg jpeg gif webp avif heic svg ico bmp tif tiff",
  git: "gitignore gitattributes gitmodules gitkeep",
}
const kindOf = new Map(
  Object.entries(KINDS).flatMap(([kind, endings]) =>
    endings.split(" ").map((ending) => [ending, kind as StickerKind] as const),
  ),
)

/** A file's sticker by its name: what is after the last dot, or all of a name without one (`Dockerfile`). */
export function fileSticker(path: string): StickerKind {
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase()
  if (/^(package-lock\.json|pnpm-lock\.yaml|npm-shrinkwrap\.json|go\.sum)$/.test(name)) return "lock"
  // `.env.local`
  if (name.startsWith(".env.")) return "config"
  return kindOf.get(name.slice(name.lastIndexOf(".") + 1)) ?? "doc"
}
