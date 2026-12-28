/**
 * Does something `again` after each time it is asked to: at most every so many `ms`, never while the last one is still
 * under way, and always once more after the last time.
 */
export function paced(act: () => Promise<unknown>, ms: number): { again: () => void; stop: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined
  let began = -Infinity
  let isBusy = false
  let isAsked = false
  let isOver = false
  const begin = async () => {
    timer = undefined
    isBusy = true
    began = Date.now()
    await act().catch(() => {})
    isBusy = false
    if (!isAsked) return
    isAsked = false
    again()
  }
  const again = () => {
    if (isOver) return
    if (isBusy) isAsked = true
    else timer ??= setTimeout(() => void begin(), Math.max(0, began + ms - Date.now()))
  }
  const stop = () => {
    isOver = true
    clearTimeout(timer)
  }
  return { again, stop }
}
