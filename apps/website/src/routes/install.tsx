import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Footer } from "../sections/End";
import { Guide } from "../sections/Guide";
import { Header } from "../sections/Header";

export const Route = createFileRoute("/install")({
  head: () =>
    topicHead({
      path: "/install",
      title: "Install Veynode on Windows, Mac or Linux",
      description:
        "On Windows from the Microsoft Store, on a Mac or Linux with one line. Each step with a picture, also if you have never opened a terminal.",
      headline: "Install Veynode",
      changed: "2026-12-26",
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <Guide />
      <Footer />
    </>
  );
}
