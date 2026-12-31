import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { Footer } from "../sections/End";
import { Files, FILES_FAQS } from "../sections/Files";
import { Header } from "../sections/Header";
import { topicHead } from "../seo";

export const Route = createFileRoute("/files")({
  head: () =>
    topicHead({
      path: "/files",
      title: "Manage files on all your computers, from a browser or phone · Veynode",
      description:
        "Open the folders of your Mac, Windows and Linux computers in a browser or on your phone. Drag files between computers, preview them, edit them, give them to an agent. End-to-end encrypted, free and open source.",
      headline: "The files of all your computers, in one window",
      written: "2026-12-31",
      alternates: "files",
      faqs: FILES_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <Files />
      <Footer />
    </>
  );
}
