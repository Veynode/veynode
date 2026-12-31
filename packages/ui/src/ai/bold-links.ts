/**
 * A bare address ends at a space. In `**https://a.com**。` there is none in Chinese or Japanese, so the stars and the words
 * after them become part of it: nothing is bold, and the address is one that is blocked. In `<` and `>` it ends where it
 * should. Code stays as it is written.
 */
export const boldLinks = (text: string): string =>
  text.includes("**")
    ? text.replace(CODE_OR_ADDRESS, (all, _fence, _ticks, address?: string) => (address ? `<${address}>` : all))
    : text

// Code first, so that what is in it is not looked at. An address in a link or between brackets has its end already.
const CODE_OR_ADDRESS =
  /(?:^|(?<=\n)) *(```|~~~)[\s\S]*?(?:\n *\1|$)|(`+)[^\n]*?\2|(?<![<([])(?<!\[\*\*)(https?:\/\/[^\s*<>`"\u3000-\u303f\uff00-\uff65]+)(?=\*\*)/g
