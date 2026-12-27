import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { RemoteControlFix, REMOTE_CONTROL_FAQS } from "../sections/RemoteControlFix";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";

export const Route = createFileRoute("/claude-code-remote-control-not-working")({
  head: () =>
    topicHead({
      path: "/claude-code-remote-control-not-working",
      title: "Claude Code Remote Control not working or disconnecting: fixes",
      description:
        "Why Claude Code Remote Control disconnects, does not connect or is not available, and how to fix it: by error message, from sleep and lost networks to API keys and organization policy.",
      headline: "Claude Code Remote Control not working",
      written: "2026-12-28",
      alternates: "claude-code-remote-control-not-working",
      faqs: REMOTE_CONTROL_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <RemoteControlFix />
      <Footer />
    </>
  );
}
