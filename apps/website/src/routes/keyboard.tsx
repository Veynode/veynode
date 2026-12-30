import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";
import { Keyboard, KEYBOARD_FAQS } from "../sections/Keyboard";

export const Route = createFileRoute("/keyboard")({
  head: () =>
    topicHead({
      path: "/keyboard",
      title: "iOS Safari: keyboard covers the input, and how to fix it",
      description:
        "Why the iPhone keyboard covers a fixed input and 100dvh does not change, the fix with visualViewport, and a free library that moves the page with the keyboard. With a demo.",
      headline: "The iPhone keyboard covers your input. How to fix it",
      written: "2026-12-30",
      faqs: KEYBOARD_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <Keyboard />
      <Footer />
    </>
  );
}
