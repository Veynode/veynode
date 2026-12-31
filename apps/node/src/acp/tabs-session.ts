import type { BenchTab } from "@veynode/protocol";

import { QuietSession } from "./quiet-session";

/** A session that begins empty: a line in the list, and the tabs the person opens in it. Its chats are tabs like the others. */
export class TabsSession extends QuietSession {
  /** The first chat that has a title names it, unless the person did. */
  nameAfter(chat: string, title: string): void {
    const { isUnasked, renamed, namedBy } = this.record;
    if (renamed || !(isUnasked || namedBy === chat) || title === this.session.title) return;
    this.record.namedBy = chat;
    this.record.isUnasked = undefined;
    this.setSession({ title });
  }

  protected override tabsChanged(tabs: BenchTab[]): void {
    const first = tabs.find(({ kind }) => kind !== "blank")?.kind;
    if (first !== this.session.onlyTabs?.first) this.setSession({ onlyTabs: { first } });
  }
}
