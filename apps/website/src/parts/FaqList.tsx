import type { ReactNode } from "react";

export type Faq = { asks: string; answer: string };
export type FaqItem = Faq & { body?: ReactNode };

/** Renders visible `<details>` items from the same array emitted into `FAQPage` JSON-LD. */
export function FaqList({ items }: { items: readonly FaqItem[] }) {
  return (
    <>
      {items.map(({ asks, answer, body }, n) => (
        <details key={asks} open={n === 0}>
          <summary>{asks}</summary>
          <p>{body ?? answer}</p>
        </details>
      ))}
    </>
  );
}
