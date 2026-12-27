import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";
import { LaptopClosed, LID_FAQS } from "../sections/LaptopClosed";

export const Route = createFileRoute("/claude-code-laptop-closed")({
  head: () =>
    topicHead({
      path: "/claude-code-laptop-closed",
      title: "Does Claude Code keep running when you close your laptop?",
      description:
        "Not on that laptop: with the lid closed it sleeps. What goes on when you close the terminal, the laptop or the computer, and three ways to keep Claude Code and Codex running, also 24/7.",
      headline: "Does Claude Code keep running when you close the laptop?",
      written: "2026-12-28",
      alternates: "claude-code-laptop-closed",
      faqs: LID_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <LaptopClosed />
      <Footer />
    </>
  );
}
