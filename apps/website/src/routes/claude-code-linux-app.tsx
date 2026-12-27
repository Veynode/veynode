import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { LinuxApp, LINUX_FAQS } from "../sections/LinuxApp";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";

export const Route = createFileRoute("/claude-code-linux-app")({
  head: () =>
    topicHead({
      path: "/claude-code-linux-app",
      title: "Claude Code and Codex app for Linux: Ubuntu, Fedora, Arch",
      description:
        "Is there a desktop app for Claude Code or Codex on Linux? Which distributions Claude Desktop, the ChatGPT app and Veynode support, what is missing on Linux, and how to set up a server without a screen.",
      headline: "Claude Code and Codex on Linux, with a GUI",
      written: "2026-12-28",
      alternates: "claude-code-linux-app",
      faqs: LINUX_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <LinuxApp />
      <Footer />
    </>
  );
}
