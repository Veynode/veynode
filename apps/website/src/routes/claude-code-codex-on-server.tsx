import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { OnServer, SERVER_FAQS } from "../sections/OnServer";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";

export const Route = createFileRoute("/claude-code-codex-on-server")({
  head: () =>
    topicHead({
      path: "/claude-code-codex-on-server",
      title: "Claude Code and Codex on a server: SSH, VPS, from your phone",
      description:
        "Run Claude Code and Codex on a VPS or your own server, and use them from a laptop or phone. tmux, Remote Control, the ChatGPT app and Veynode compared, with fixes for SSH, pasted pictures and Codex that does not connect.",
      headline: "Claude Code and Codex on a server, from your laptop or phone",
      written: "2026-12-28",
      alternates: "claude-code-codex-on-server",
      faqs: SERVER_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <OnServer />
      <Footer />
    </>
  );
}
