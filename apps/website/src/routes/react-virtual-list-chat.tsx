import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";
import { ChatLists, CHAT_LISTS_FAQS } from "../sections/ChatLists";

export const Route = createFileRoute("/react-virtual-list-chat")({
  head: () =>
    topicHead({
      path: "/react-virtual-list-chat",
      title: "React virtual list for chat: TanStack, virtua and ours tested",
      description:
        "Why a React chat jumps when older messages load, and the setting that fixes it in TanStack Virtual and virtua. Three virtual lists measured with 2,000 AI answers, with the script.",
      headline: "Three React virtual lists for an AI chat, measured",
      written: "2026-12-30",
      faqs: CHAT_LISTS_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <ChatLists />
      <Footer />
    </>
  );
}
