import type { BenchTab } from "@veynode/protocol";

import { QuietSession } from "./quiet-session";

/** A session that begins empty: a line in the list, and the tabs the person opens in it. A chat can be added to it. */
export class TabsSession extends QuietSession {
  protected override tabsChanged(tabs: BenchTab[]): void {
    const first = tabs.find(({ kind }) => kind !== "blank")?.kind;
    if (first !== this.session.onlyTabs?.first) this.setSession({ onlyTabs: { first } });
  }
}
