import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { AntigravityFromPhone, ANTIGRAVITY_FAQS } from "../sections/AntigravityFromPhone";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";

export const Route = createFileRoute("/antigravity-from-phone")({
  head: () =>
    topicHead({
      path: "/antigravity-from-phone",
      title: "Antigravity remote control from your phone, also in Europe",
      description:
        "Control Antigravity on your computer from an iPhone or Android phone: with Antigravity Mobile, Google's Remote Control in the browser, or Veynode. What each needs and lacks, and what works in the EU, the UK and Switzerland.",
      headline: "Antigravity remote control from your phone",
      written: "2026-12-28",
      changed: "2027-01-02",
      alternates: "antigravity-from-phone",
      faqs: ANTIGRAVITY_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <AntigravityFromPhone />
      <Footer />
    </>
  );
}
