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
      title: "Run Claude Code and Codex on multiple computers",
      description:
        "One list for the coding agents on your Mac, Mac mini, Windows and Linux computers. Four ways compared, with sources: Veynode, Claude Desktop over SSH, the ChatGPT app, tmux.",
      headline: "Coding agents on multiple computers, in one place",
      written: "2026-12-26",
      changed: "2026-12-28",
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
