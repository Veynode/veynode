import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";
import { Versus, COMPARE_FAQS } from "../sections/Versus";
import { topicHead } from "../seo";

export const Route = createFileRoute("/compare")({
  head: () =>
    topicHead({
      path: "/compare",
      title: "Veynode vs Orca vs T3 Code · December 2026",
      description:
        "Three open source apps for running coding agents, compared from their docs and code: usage data, encryption, self-hosting, phones, remote desktop, price, and when to take which.",
      headline: "Veynode, Orca and T3 Code compared",
      written: "2026-12-25",
      changed: "2026-12-28",
      faqs: COMPARE_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <Versus />
      <Footer />
    </>
  );
}
