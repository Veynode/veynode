import { createFileRoute } from "@tanstack/react-router";

import { Symbols } from "../parts/Symbols";
import { topicHead } from "../seo";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";
import { IosSimulatorRemote, IOS_SIMULATOR_FAQS } from "../sections/IosSimulatorRemote";

export const Route = createFileRoute("/ios-simulator-remote")({
  head: () =>
    topicHead({
      path: "/ios-simulator-remote",
      title: "Use Xcode's iOS Simulator from a browser or your phone",
      description:
        "Run Xcode's iOS Simulator on your Mac and see and tap it from another laptop, an iPad or your phone, beside Claude Code or Codex. Three ways compared, step by step.",
      headline: "Xcode's iOS Simulator, from any browser or phone",
      written: "2026-12-28",
      faqs: IOS_SIMULATOR_FAQS,
    }),
  component: Page,
});

function Page() {
  return (
    <>
      <Symbols />
      <Header />
      <IosSimulatorRemote />
      <Footer />
    </>
  );
}
