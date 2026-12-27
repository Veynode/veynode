import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { CodexFromPhone, CODEX_FAQS } from "../sections/CodexFromPhone";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";

export const Route = createFileRoute("/codex-from-phone")({
  head: () =>
    topicHead({
      path: "/codex-from-phone",
      title: "How to control Codex from your phone: Mac, Windows and Linux",
      description:
        "Three ways to use Codex from an iPhone or Android phone: the ChatGPT app, SSH with tmux, or Veynode. Which computers each one reaches, also Linux servers, how to connect, and what to check when it fails.",
      headline: "Control Codex from your phone",
      written: "2026-12-28",
      alternates: "codex-from-phone",
      faqs: CODEX_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <CodexFromPhone />
      <Footer />
    </>
  );
}
