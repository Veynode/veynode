import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";
import { SelfHosting, SELF_HOSTING_FAQS } from "../sections/SelfHosting";

export const Route = createFileRoute("/self-hosting")({
  head: () =>
    topicHead({
      path: "/self-hosting",
      title: "Self-host Veynode: your own gateway for coding agents",
      description:
        "Run the gateway between your computers, your browser and your phone yourself: on Cloudflare without a server, in Docker, or with one command. A self-hosted way to Claude Code and Codex from a phone, encrypted from end to end.",
      headline: "Host all of it yourself, the relay too",
      changed: "2027-01-02",
      faqs: SELF_HOSTING_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <div id="fly" aria-hidden="true" />
      <Header />
      <main>
        <SelfHosting />
      </main>
      <Footer />
    </>
  );
}
