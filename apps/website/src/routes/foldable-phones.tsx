import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { Footer } from "../sections/End";
import { FoldablePhones, FOLDABLE_FAQS } from "../sections/FoldablePhones";
import { Header } from "../sections/Header";
import { topicHead } from "../seo";

export const Route = createFileRoute("/foldable-phones")({
  head: () =>
    topicHead({
      path: "/foldable-phones",
      title: "Claude Code and Codex on iPhone Duo and other foldable phones",
      description:
        "Run Claude Code and Codex from an iPhone Duo or an Android foldable: the chat on one half, the page, Git or a terminal on the other. Folded like a laptop, your computer's screen is above and the trackpad below.",
      headline: "Claude Code and Codex on a foldable phone",
      written: "2027-01-02",
      alternates: "foldable-phones",
      faqs: FOLDABLE_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <FoldablePhones />
      <Footer />
    </>
  );
}
