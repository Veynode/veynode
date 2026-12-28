import type { AskCard, ComputerPermission } from "@veynode/protocol";

import type { Need } from "./consent";

/** The settings of a computer's system, where the person allows Veynode to see and use its apps. */
export type SystemSettings = {
  missing: () => Promise<ComputerPermission[]>;
  /** Opens them there, and shows the person how. */
  open: (missing: ComputerPermission[]) => void | Promise<void>;
  /** How long it waits before it looks again, in ms. */
  every?: number;
};

const LOOK_MS = 1_000;
/** Nobody is at that computer, or they do not want it after all. */
const LATE_MS = 10 * 60_000;

export const PERMISSION_NAMES: Record<ComputerPermission, string> = {
  accessibility: "Accessibility",
  screen_recording: "Screen Recording",
};
const USES: Record<ComputerPermission, string> = {
  accessibility: "to click and type in apps",
  screen_recording: "to see their windows",
};

/** What the person is asked before the settings open. `at`: the other computer it is on. */
export function systemNeed(missing: ComputerPermission[], at: string | undefined): Omit<Need, "once"> {
  const card: AskCard = {
    about: "settings",
    system: at === undefined ? {} : { at },
    line: at === undefined ? "macOS asks for this once" : `Someone has to click this at ${at}`,
  };
  return {
    id: "system",
    title: `Let agents use apps on ${at ?? "this Mac"}`,
    text: [
      "macOS wants you to turn this on yourself, in its settings:",
      ...missing.map((one) => `- **${PERMISSION_NAMES[one]}**, ${USES[one]}`),
    ].join("\n"),
    yes: at === undefined ? "Allow" : `Open settings on ${at}`,
    decline: "Not now",
    card,
  };
}

/** Opens the settings and passes once the person has allowed it all there. `say`: how far they are, on the card. */
export async function permit(
  { missing, open, every = LOOK_MS }: SystemSettings,
  {
    card,
    say = () => {},
    signal,
  }: { card: AskCard; say?: ((card: AskCard) => void) | undefined; signal?: AbortSignal },
): Promise<void> {
  const until = Date.now() + LATE_MS;
  let left = await missing();
  const all = left.length;
  if (all > 0) await open(left);
  let said: ComputerPermission | undefined;
  while (left[0] !== undefined) {
    if (left[0] !== said) {
      said = left[0];
      const step = all > 1 ? `Step ${all - left.length + 1} of ${all} · turn on` : "Turn on";
      say({ ...card, line: `${step} ${PERMISSION_NAMES[said]}` });
    }
    await Bun.sleep(every);
    signal?.throwIfAborted();
    if (Date.now() > until) throw new Error("it was not allowed in the settings");
    left = await missing();
  }
  say({ ...card, line: "Agents can use the apps" });
}
