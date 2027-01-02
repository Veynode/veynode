/** Which card of a grid is under the pointer, by where the cards are laid out and not by where they glide just now. */
export function placeAt(list: HTMLElement, { x, y }: { x: number; y: number }): number {
  const { left, top } = list.getBoundingClientRect()
  return [...list.children].findIndex((one) => {
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = one as HTMLElement
    const [right, down] = [x - left - offsetLeft, y - top - offsetTop]
    return right >= 0 && right < offsetWidth && down >= 0 && down < offsetHeight
  })
}
