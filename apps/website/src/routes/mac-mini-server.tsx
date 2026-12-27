import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";
import { MacMiniServer, MAC_MINI_FAQS } from "../sections/MacMiniServer";

export const Route = createFileRoute("/mac-mini-server")({
  head: () =>
    topicHead({
      path: "/mac-mini-server",
      title: "Mac mini remote desktop: control it from iPhone, iPad or PC",
      description:
        "Remote control a headless Mac mini from an iPhone, iPad or Windows PC, and keep Claude Code and Codex running on it. Sleep settings, permissions, HDMI dummy plugs, and three ways compared.",
      headline: "Remote control a headless Mac mini",
      written: "2026-12-28",
      alternates: "mac-mini-server",
      faqs: MAC_MINI_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <MacMiniServer />
      <Footer />
    </>
  );
}
