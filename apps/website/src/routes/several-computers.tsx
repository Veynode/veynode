import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";
import { Several, SEVERAL_FAQS } from "../sections/Several";

export const Route = createFileRoute("/several-computers")({
  head: () =>
    topicHead({
      path: "/several-computers",
      title: "Use Claude Code and Codex on multiple computers and devices",
      description:
        "What syncs across devices in Claude Code and Codex, and what does not. Four ways to continue a chat on another computer or your phone, compared, and how to move a session by hand.",
      headline: "Use Claude Code and Codex on multiple computers",
      written: "2026-12-26",
      changed: "2026-12-29",
      alternates: "several-computers",
      faqs: SEVERAL_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <Several />
      <Footer />
    </>
  );
}
