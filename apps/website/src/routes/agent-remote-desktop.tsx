import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Across } from "../sections/Across";
import { AgentRemoteDesktop, AGENT_REMOTE_DESKTOP_FAQS } from "../sections/AgentRemoteDesktop";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";

export const Route = createFileRoute("/agent-remote-desktop")({
  head: () =>
    topicHead({
      path: "/agent-remote-desktop",
      title: "AI-native remote desktop for Claude Code and Codex · Veynode",
      description:
        "When a coding agent hits an OAuth login, a system popup or a native GUI app away from your desk, step straight into the desktop from your phone — or let an agent use apps on another computer with @.",
      headline: "Remote desktop for coding agents",
      written: "2026-12-28",
      alternates: "agent-remote-desktop",
      faqs: AGENT_REMOTE_DESKTOP_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <main>
        <Across standalone />
        <AgentRemoteDesktop />
      </main>
      <Footer />
    </>
  );
}
