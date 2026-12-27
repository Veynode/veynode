import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";
import { OnPhone, ON_PHONE_FAQS } from "../sections/OnPhone";

export const Route = createFileRoute("/claude-code-on-phone")({
  head: () =>
    topicHead({
      path: "/claude-code-on-phone",
      title: "How to control Claude Code from your phone: 3 ways",
      description:
        "Remote Control, SSH with tmux, or Veynode: how each one works on iPhone and Android, what it needs, step by step, and what does not work.",
      headline: "Control Claude Code from your phone",
      changed: "2026-12-28",
      alternates: "claude-code-on-phone",
      faqs: ON_PHONE_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <OnPhone />
      <Footer />
    </>
  );
}
