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
      title: "Continue Claude Code and Codex on another computer",
      description:
        "How to go on with a Claude Code or Codex chat on another computer: Remote Control, Codex Hand off, sync tools and Veynode compared, and the steps to move a Claude Code session by hand.",
      headline: "Continue Claude Code and Codex chats on another computer",
      written: "2026-12-26",
      changed: "2026-12-28",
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
