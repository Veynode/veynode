import { Button, type DiffLine, type DiffUnder, enterSends, scrollAreaOf, Textarea, toast } from "@veynode/ui"
import { MessageSquareIcon } from "lucide-react"
import { useEffect, useRef } from "react"

import type { GitScope } from "../git"
import { anchorOf, type Comment, placeIn, wordsOf } from "./comments"
import { change, read, sendComments, useView } from "./store"
import { useRun } from "./use-run"

/** The one that was just begun: only its field takes the focus by itself, not those a page finds when it loads. */
let begun: string | undefined

const put = (id: string, patch: Partial<Comment>) =>
  change({ comments: read().comments.map((one) => (one.id === id ? { ...one, ...patch } : one)) })
const remove = (id: string) => change({ comments: read().comments.filter((one) => one.id !== id) })

/** Opens a field under a line, or that of the comment which is there. */
function begin(scope: GitScope, path: string, lines: DiffLine[], place: number): void {
  // Fields that were opened and left with nothing in them go.
  const kept = read().comments.filter((one) => wordsOf(one) !== "")
  const there = kept.find((one) => one.scope === scope && one.path === path && placeIn(lines, one.line) === place)
  begun = there?.id ?? crypto.randomUUID()
  const comments = there
    ? kept.map((one) => (one === there ? { ...one, draft: one.draft ?? one.words } : one))
    : [...kept, { id: begun, scope, path, line: anchorOf(lines, place), words: "", draft: "" }]
  change({ comments })
}

/** The comments in a file, each under its line. `lost`: those whose line is another one by now. */
export function useComments(scope: GitScope | undefined, path: string, lines: DiffLine[]) {
  const { comments, takesFiles } = useView()
  if (!scope || !takesFiles) return { under: undefined, lost: [], onComment: undefined }
  const under: DiffUnder[] = []
  const lost: Comment[] = []
  for (const one of comments) {
    if (one.scope !== scope || one.path !== path) continue
    const place = placeIn(lines, one.line)
    if (place === undefined) lost.push(one)
    else under.push({ place, key: one.id, is: <CommentCard comment={one} /> })
  }
  return {
    under: under.toSorted((a, b) => a.place - b.place),
    lost,
    onComment: (place: number) => begin(scope, path, lines, place),
  }
}

/** Over the file: what they are about has changed since, and stands with them. */
export function LostComments({ comments }: { comments: Comment[] }) {
  return comments.map((one) => (
    <div key={one.id} className="mx-1.5 mb-1.5 rounded-(--corner-inner) border bg-background">
      <p className="px-3 pt-2 text-sm text-muted-foreground">This line has changed since</p>
      <p className="truncate px-3 font-mono text-sm">{one.line.text.trim()}</p>
      <CommentCard comment={one} />
    </div>
  ))
}

function CommentCard({ comment }: { comment: Comment }) {
  const { id, words, draft } = comment
  if (draft !== undefined) return <CommentField comment={comment} draft={draft} />
  return (
    <div className="flex items-center gap-1 p-1.5">
      <button
        type="button"
        className="min-w-0 flex-1 rounded-xl bg-(--surface) px-3 py-2 text-left text-sm wrap-anywhere whitespace-pre-wrap hover:bg-(--surface-2)"
        title="Edit"
        onClick={() => {
          begun = id
          put(id, { draft: words })
        }}
      >
        {words}
      </button>
      <Button variant="ghost" size="sm" onClick={() => remove(id)}>
        Remove
      </Button>
    </div>
  )
}

function CommentField({ comment: { id, words, line }, draft }: { comment: Comment; draft: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // The keyboard of a phone makes the page lower, and the field may be under its end then, or once it has more lines.
    const look = () => {
      const element = box.current!
      if (!element.contains(document.activeElement)) return
      const area = scrollAreaOf(element)
      const bar = document.querySelector("[data-foot]")
      const foot = bar?.checkVisibility({ visibilityProperty: true }) ? bar.getBoundingClientRect().top : Infinity
      const under = element.getBoundingClientRect().bottom - Math.min(area.getBoundingClientRect().bottom, foot)
      if (under > 0) area.scrollTop += under + 8
    }
    look()
    addEventListener("resize", look)
    const grows = new ResizeObserver(look)
    grows.observe(box.current!)
    return () => {
      removeEventListener("resize", look)
      grows.disconnect()
    }
  }, [])
  const cancel = () => (words ? put(id, { draft: undefined }) : remove(id))
  const save = () => (draft.trim() ? put(id, { words: draft.trim(), draft: undefined }) : cancel())
  return (
    <div ref={box} className="flex flex-col gap-1.5 p-1.5">
      <Textarea
        // In the tap itself, or a phone shows no keyboard.
        ref={(field) => {
          if (!field || begun !== id) return
          begun = undefined
          field.focus({ preventScroll: true })
          field.setSelectionRange(field.value.length, field.value.length)
        }}
        rows={2}
        className="max-h-40"
        placeholder="What should change here?"
        aria-label={`Comment on line ${line.no}`}
        value={draft}
        onChange={(e) => put(id, { draft: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !e.nativeEvent.isComposing) {
            e.preventDefault()
            cancel()
            return
          }
          const onScreen = matchMedia("(pointer: coarse)").matches && !e.metaKey && !e.ctrlKey
          if (!enterSends(e.nativeEvent, onScreen)) return
          e.preventDefault()
          save()
        }}
      />
      <div className="flex justify-end gap-1.5">
        <Button variant="ghost" size="sm" onClick={cancel}>
          Cancel
        </Button>
        <Button size="sm" disabled={!draft.trim()} onClick={save}>
          Comment
        </Button>
      </div>
    </div>
  )
}

/** All comments go to the chat at once. */
export function CommentsBar({ count }: { count: number }) {
  const [busy, run] = useRun()
  const discard = () => {
    const { comments } = read()
    change({ comments: [] })
    toast.offer(`Discarded ${count} ${count === 1 ? "comment" : "comments"}`, "Undo", () =>
      change({ comments: [...comments, ...read().comments] }),
    )
  }
  return (
    <div className="flex items-center gap-1.5 p-2 pl-6 text-sm">
      <MessageSquareIcon className="size-4 flex-none text-muted-foreground" />
      <span className="flex-1 pl-1 tabular-nums">
        {count} {count === 1 ? "comment" : "comments"}
      </span>
      <Button variant="ghost" size="sm" disabled={busy} onClick={discard}>
        Discard
      </Button>
      <Button size="sm" busy={busy} onClick={() => run(sendComments())}>
        Add to chat
      </Button>
    </div>
  )
}
