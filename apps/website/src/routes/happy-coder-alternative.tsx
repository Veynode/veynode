import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Footer } from "../sections/End";
import { HappyCoderAlternative, HAPPY_CODER_FAQS } from "../sections/HappyCoderAlternative";
import { Header } from "../sections/Header";

export const Route = createFileRoute("/happy-coder-alternative")({
  head: () =>
    topicHead({
      path: "/happy-coder-alternative",
      title: "Veynode vs Happy Coder vs VibeTunnel · December 2026",
      description:
        "Three open-source ways to use Claude Code and Codex from your phone or browser, compared from their repos and docs: encryption, mobile apps, desktops, licences and when to take which.",
      headline: "Veynode, Happy Coder and VibeTunnel",
      written: "2026-12-28",
      faqs: HAPPY_CODER_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <HappyCoderAlternative />
      <Footer />
    </>
  );
}
