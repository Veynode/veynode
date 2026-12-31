import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Desktop } from "../sections/Desktop";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";
import { RemoteDesktop, REMOTE_DESKTOP_FAQS } from "../sections/RemoteDesktop";

export const Route = createFileRoute("/remote-desktop")({
  head: () =>
    topicHead({
      path: "/remote-desktop",
      title: "Control your Mac or PC from your phone, in the browser · Veynode",
      description:
        "Control your Mac, Windows or Linux computer from an iPhone, iPad or Android phone, with no app to install and no port to open: a trackpad under the screen, Esc and Ctrl keys, end-to-end encryption. Try it live.",
      headline: "Control your Mac or PC from your phone",
      changed: "2026-12-31",
      alternates: "remote-desktop",
      faqs: REMOTE_DESKTOP_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <main>
        <Desktop standalone />
        <RemoteDesktop />
      </main>
      <Footer />
    </>
  );
}
