import type { QuotaMeter, QuotaPool } from "@agentclientprotocol/sdk/unstable";

import type { Ask, Bridge } from "./bridge";

/** Where `glm-acp-agent` says that it can be asked for its usage: not in ACP, but in its own words. */
const USAGE = "glm-acp-agent/usage";
/** It answers with what it knew before for so long. */
const KEPT_MS = 60_000;
/** From here on that may have been the last of it. */
const NEARLY = 90;
/** What the tools of its plan may be called. A model answers without them. */
const OF_TOOLS = "calls";

type Window = {
  id: string;
  label: string;
  usedPercent: number;
  windowDurationMins?: number;
  used?: number;
  limit?: number;
  remaining?: number;
  unit?: string;
  resetsAt?: string;
};
type Usage = { checkedAt: string; windows: Window[] };

const isOver = ({ usedPercent, remaining }: Window) => usedPercent >= 100 || remaining === 0;

/** GLM fails at its limit as at anything else, and does not say over ACP what is left, but answers when it is asked. */
export const glmBridge: Bridge = {
  fits: ({ _meta }) => (_meta as Record<string, unknown> | null | undefined)?.[USAGE] !== undefined,
  quota: async (ask) => ({ pools: poolsOf(await usageOf(ask)) }),
  async limit(ask) {
    const usage = await usageOf(ask);
    const age = Date.now() - Date.parse(usage.checkedAt);
    const known = limitIn(usage);
    if (known || !usage.windows.some((one) => one.unit !== OF_TOOLS && one.usedPercent >= NEARLY)) return known;
    // It was asked before the turn failed, and now says the same as then.
    if (!(age > 1000 && age < KEPT_MS)) return undefined;
    await Bun.sleep(KEPT_MS - age);
    return limitIn(await usageOf(ask));
  },
};

const usageOf = async (ask: Ask) => (await ask("_glm/usage")) as Usage;

export function poolsOf({ windows }: Usage): QuotaPool[] {
  if (windows.length === 0) return [];
  return [{ poolId: "glm", label: "GLM", meters: windows.map(meterOf) }];
}

function meterOf(window: Window): QuotaMeter {
  const { id, label, usedPercent, windowDurationMins: minutes, used, limit, remaining, unit, resetsAt } = window;
  return {
    meterId: id,
    label,
    usedPercent,
    ...(minutes && { window: `PT${minutes}M` }),
    ...(used !== undefined && { used }),
    ...(limit !== undefined && { limit }),
    ...(remaining !== undefined && { remaining }),
    ...(unit && { unit }),
    ...(resetsAt && { resetsAt }),
    ...(isOver(window) && { status: "exceeded" }),
  };
}

/** The limit that keeps the model from answering now, and when the last of them is over. */
export function limitIn({ windows }: Usage, now = Date.now()): { resetsAt?: string } | undefined {
  // What it knew before may be over by now.
  const over = windows.filter(
    (one) => one.unit !== OF_TOOLS && isOver(one) && !(one.resetsAt && Date.parse(one.resetsAt) <= now),
  );
  if (over.length === 0) return undefined;
  const last = Math.max(...over.map(({ resetsAt = "" }) => Date.parse(resetsAt) || 0));
  return last ? { resetsAt: new Date(last).toISOString() } : {};
}
