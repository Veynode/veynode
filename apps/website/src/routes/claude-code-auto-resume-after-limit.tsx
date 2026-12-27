import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";
import { LimitResume, LIMIT_FAQS } from "../sections/LimitResume";

export const Route = createFileRoute("/claude-code-auto-resume-after-limit")({
  head: () =>
    topicHead({
      path: "/claude-code-auto-resume-after-limit",
      title: "Auto-resume Claude Code and Codex after the usage limit resets",
      description:
        "Claude Code can continue by itself when the usage limit resets. How to turn that on, why it sometimes does not, what to do in Codex, and how to set it from your phone.",
      headline: "Auto-resume Claude Code and Codex after a usage limit",
      written: "2026-12-28",
      alternates: "claude-code-auto-resume-after-limit",
      faqs: LIMIT_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <LimitResume />
      <Footer />
    </>
  );
}
