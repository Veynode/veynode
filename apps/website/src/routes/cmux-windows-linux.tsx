import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { CmuxAlternative, CMUX_FAQS } from "../sections/CmuxAlternative";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";

export const Route = createFileRoute("/cmux-windows-linux")({
  head: () =>
    topicHead({
      path: "/cmux-windows-linux",
      title: "cmux for Windows and Linux: what works, and alternatives",
      description:
        "The cmux app is for macOS only. What there is for Windows (a waitlist) and Linux (npx cmux in a terminal), and how Herdr, wmux and Veynode compare as alternatives that run there today.",
      headline: "cmux for Windows and Linux: what there is, and alternatives",
      written: "2026-12-28",
      alternates: "cmux-windows-linux",
      faqs: CMUX_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <CmuxAlternative />
      <Footer />
    </>
  );
}
