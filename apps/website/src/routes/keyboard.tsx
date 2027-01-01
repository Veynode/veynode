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
        "Why the iPhone keyboard covers a fixed input and 100dvh does not change, the fix with visualViewport, what interactive-widget does in iOS 27.3, and a free library. With a demo.",
      headline: "The iPhone keyboard covers your input. How to fix it",
      written: "2026-12-30",
      changed: "2027-01-01",
      picture: {
        file: "share-keyboard.jpg",
        alt: "The same chat twice on an iPhone: with nothing done the keyboard pushes the title bar out of sight, with @veynode/keyboard it stays",
      },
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
