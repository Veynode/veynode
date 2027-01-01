/**
 * Line diffs for showing an edit: what an agent changed in a file (ACP's `diff` content: a path,
 * the text before or null for a new file, the text after). Myers' algorithm over lines, then
 * hunks with a few lines of context, the unchanged stretches between them folded, and the
 * characters that changed inside a replaced line marked.
 */

type DiffLineKind = "context" | "add" | "del"

export type DiffLine = {
  kind: DiffLineKind
  /** 1-based line numbers; a deleted line has no new number, an added one no old number. */
  oldNo?: number | undefined
  newNo?: number | undefined
  text: string
  /** The changed part of a replaced line: [start, end) in `text`. */
  mark?: readonly [number, number] | undefined
}

type DiffHunk = {
  lines: DiffLine[]
  /** Unchanged lines folded away before this hunk (shown as "Show N unchanged lines"). */
  hiddenBefore: number
  /** Where the hunk starts in `FileDiffModel.lines`, so a fold can be opened. */
  start: number
}

export type FileDiffModel = {
  /** Every line, context included: what a fold opens onto. */
  lines: DiffLine[]
  hunks: DiffHunk[]
  /** Unchanged lines folded away after the last hunk. */
  hiddenAfter: number
  additions: number
  deletions: number
  kind: "new" | "deleted" | "changed" | "unchanged"
}

/** A long diff shows so many lines at first, */
const FIRST_LINES = 12
/** and is a long one if that hides so many: a button is as high as two of them. */
const LEAST_HIDDEN = 4
/** So is one whose few lines have so many characters, such as a file that is all in one line: the styles cut that. */
const MANY_CHARACTERS = 3600

/**
 * Before which place in its lines a diff ends while only its first lines are shown. Undefined for one that is short enough
 * to be shown whole. What a fold opens onto does not count, or opening one would hide what comes after it.
 */
export function firstLines({ hunks }: Pick<FileDiffModel, "hunks">): number | undefined {
  let shown = 0
  let characters = 0
  let cut: number | undefined
  for (const { start, lines } of hunks) {
    if (cut === undefined && shown + lines.length >= FIRST_LINES) cut = start + FIRST_LINES - shown
    shown += lines.length
    if (shown >= FIRST_LINES + LEAST_HIDDEN) return cut
    for (const line of lines) characters += line.text.length
    if (cut !== undefined && characters >= MANY_CHARACTERS) return cut
  }
  const end = hunks.at(-1)
  return characters >= MANY_CHARACTERS && end ? end.start + end.lines.length : undefined
}

type Op = { kind: DiffLineKind; a?: number; b?: number }

/** Unchanged stretches this short are shown, not folded: a fold of 2 lines saves nothing. */
const MIN_FOLD = 3

export function splitLines(text: string | null | undefined): string[] {
  if (!text) return []
  const lines = text.split(/\r?\n/)
  if (lines.at(-1) === "") lines.pop()
  return lines
}

/** The shortest edit script from `a` to `b`, as context / del / add ops. */
export function diffLines(a: readonly string[], b: readonly string[]): Op[] {
  return build<Op>(
    a,
    b,
    (a, b) => ({ kind: "context", a, b }),
    (a) => ({ kind: "del", a }),
    (b) => ({ kind: "add", b }),
  )
}

/** Build either the edit script or the display lines directly. Only the middle needs a search. */
function build<T>(
  a: readonly string[],
  b: readonly string[],
  same: (a: number, b: number) => T,
  del: (a: number) => T,
  add: (b: number) => T,
): T[] {
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let end = 0
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  const lines: T[] = []
  for (let i = 0; i < start; i++) lines.push(same(i, i))
  let middle: Op[] | undefined
  if (start + end < a.length && start + end < b.length) {
    const old = a.slice(start, a.length - end)
    const now = b.slice(start, b.length - end)
    middle = search(old, now, MANY_CHANGES) ?? withoutOwn(old, now)
  }
  if (!middle) {
    for (let i = start; i < a.length - end; i++) lines.push(del(i))
    for (let i = start; i < b.length - end; i++) lines.push(add(i))
  } else {
    for (const op of middle) {
      if (op.kind === "context") lines.push(same(start + op.a!, start + op.b!))
      else if (op.kind === "del") lines.push(del(start + op.a!))
      else lines.push(add(start + op.b!))
    }
  }
  for (let i = end; i > 0; i--) lines.push(same(a.length - i, b.length - i))
  return lines
}

/** With more lines added and removed than this, only those that both sides have are searched: see `withoutOwn`. */
const MANY_CHANGES = 1000
/** With more than this of those, they all count as changed, as in what the node says of a change (`linesChanged`). */
const MOST_MOVED = 3000

/** Myers' O(ND) diff. Undefined with more than `most` changes: it keeps 2 bytes times the square of them. */
function search(a: readonly string[], b: readonly string[], most: number): Op[] | undefined {
  const n = a.length
  const m = b.length
  if (Math.abs(n - m) > most) return undefined
  const max = Math.min(n + m, most)
  // Round d reaches d + 1 diagonals (-d, -d + 2, ..., d). Keep them packed
  // so the next round reads the trace directly, without a second copy.
  const trace: Int32Array[] = []
  let found = false
  for (let d = 0; d <= max && !found; d++) {
    const before = trace[d - 1]
    const reach = new Int32Array(d + 1)
    trace.push(reach)
    for (let i = 0; i <= d; i++) {
      const k = 2 * i - d
      const left = before?.[i - 1] ?? 0
      const right = before?.[i] ?? 0
      let x = i === 0 || (i !== d && left < right) ? right : left + 1
      let y = x - k
      while (x < n && y < m && a[x] === b[y]) {
        x++
        y++
      }
      reach[i] = x
      if (x >= n && y >= m) {
        found = true
        break
      }
    }
  }
  if (!found) return undefined
  // Walk the trace back from the end to recover the script.
  const ops: Op[] = []
  let x = n
  let y = m
  for (let d = trace.length - 1; d >= 0; d--) {
    const before = trace[d - 1]
    const reached = (diagonal: number) => before?.[(diagonal + d - 1) / 2] ?? 0
    const k = x - y
    const down = k === -d || (k !== d && reached(k - 1) < reached(k + 1))
    const prevK = down ? k + 1 : k - 1
    const prevX = reached(prevK)
    const prevY = prevX - prevK
    while (x > prevX && y > prevY) ops.push({ kind: "context", a: --x, b: --y })
    if (d > 0) {
      if (down) ops.push({ kind: "add", b: --y })
      else ops.push({ kind: "del", a: --x })
    }
  }
  return ops.reverse()
}

/**
 * The script for too many changes to search. A line that only one side has was changed in any case, so the search is
 * for the others. Undefined when none are kept: remove everything, then add everything.
 */
function withoutOwn(a: readonly string[], b: readonly string[]): Op[] | undefined {
  const inA = new Set(a)
  const y: number[] = []
  for (let i = 0; i < b.length; i++) if (inA.has(b[i]!)) y.push(i)
  if (!y.length) return undefined
  const shared = y.map((i) => b[i]!)
  const inBoth = new Set(shared)
  const x: number[] = []
  for (let i = 0; i < a.length; i++) if (inBoth.has(a[i]!)) x.push(i)
  const kept = search(
    x.map((i) => a[i]!),
    shared,
    MOST_MOVED,
  )
  if (!kept) return undefined
  const ops: Op[] = []
  let i = 0
  let j = 0
  const upTo = (toA: number, toB: number) => {
    while (i < toA) ops.push({ kind: "del", a: i++ })
    while (j < toB) ops.push({ kind: "add", b: j++ })
  }
  for (const op of kept) {
    if (op.kind !== "context") continue
    upTo(x[op.a as number] as number, y[op.b as number] as number)
    ops.push({ kind: "context", a: i++, b: j++ })
  }
  upTo(a.length, b.length)
  return ops
}

/** The changed middle of a replaced line: everything between their common start and end. */
export function changedSpan(
  before: string,
  after: string,
): { before: [number, number]; after: [number, number] } | undefined {
  let start = 0
  while (start < before.length && start < after.length && before[start] === after[start]) start++
  let end = 0
  while (
    end < before.length - start &&
    end < after.length - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end++
  if (start === 0 && end === 0) return undefined
  return { before: [start, before.length - end], after: [start, after.length - end] }
}

/** Marks the changed characters of each deleted line paired with the added line that replaced it. */
function markReplacements(lines: DiffLine[]) {
  for (let i = 0; i < lines.length;) {
    if (lines[i]?.kind !== "del") {
      i++
      continue
    }
    let dels = i
    while (lines[dels]?.kind === "del") dels++
    let adds = dels
    while (lines[adds]?.kind === "add") adds++
    const pairs = Math.min(dels - i, adds - dels)
    for (let p = 0; p < pairs; p++) {
      const del = lines[i + p] as DiffLine
      const add = lines[dels + p] as DiffLine
      const span = changedSpan(del.text, add.text)
      if (span) {
        del.mark = span.before
        add.mark = span.after
      }
    }
    i = adds
  }
}

/**
 * A file's diff, ready to draw: hunks with `context` unchanged lines around each change, the
 * stretches between them folded.
 */
export function fileDiff(
  oldText: string | null | undefined,
  newText: string | null | undefined,
  context = 3,
): FileDiffModel {
  const a = splitLines(oldText)
  const b = splitLines(newText)
  const kind =
    oldText == null || oldText === "" ? (newText ? "new" : "unchanged") : newText == null ? "deleted" : "changed"
  const lines = build<DiffLine>(
    a,
    b,
    (i, j) => ({ kind: "context", oldNo: i + 1, newNo: j + 1, text: a[i]! }),
    (i) => ({ kind: "del", oldNo: i + 1, text: a[i]! }),
    (j) => ({ kind: "add", newNo: j + 1, text: b[j]! }),
  )
  // Each line beyond the original length is an addition, and vice versa.
  const additions = lines.length - a.length
  const deletions = lines.length - b.length
  if (!additions && !deletions)
    return { lines, hunks: [], hiddenAfter: lines.length, additions, deletions, kind: "unchanged" }

  if (additions && deletions) markReplacements(lines)

  // Merge the context around successive changes, including gaps too short to fold.
  const hunks: DiffHunk[] = []
  let start = 0
  let end = 0
  let hiddenBefore = 0
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]!.kind === "context") continue
    const gap = i - context - end
    if (gap > MIN_FOLD) {
      if (end) hunks.push({ lines: lines.slice(start, end), start, hiddenBefore })
      hiddenBefore = gap
      start = i - context
    }
    end = Math.min(lines.length, i + context + 1)
  }
  if (lines.length - end <= MIN_FOLD) end = lines.length
  hunks.push({ lines: lines.slice(start, end), start, hiddenBefore })
  return { lines, hunks, hiddenAfter: lines.length - end, additions, deletions, kind }
}
