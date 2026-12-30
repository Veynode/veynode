import { COMPUTER_PERMISSIONS, type ComputerPermission, type DiskAccess } from "@veynode/protocol";
import { existsSync } from "node:fs";

import { answerOf, toAllow } from "../programs";

type Permission = ComputerPermission | "full_disk";
type Page = Permission | "folders";

const PAGES: Record<Page, string> = {
  accessibility: "Privacy_Accessibility",
  screen_recording: "Privacy_ScreenCapture",
  full_disk: "Privacy_AllFiles",
  folders: "Privacy_FilesAndFolders",
};

const CHECK_MS = 5_000;

/** `program`: the one macOS gives its permissions to. `guide`: the window that shows the person how. */
/** `upgrade`: there is a newer one, which the person has to allow again. */
export type PermissionHolder = {
  program: string;
  guide: string;
  upgrade?: { isDue: () => boolean; make: () => void };
};

let guiding: Bun.Subprocess | undefined;

/** On this computer. */
export function openSettings(page: Page): void {
  if (process.platform !== "darwin") return;
  Bun.spawn(["/usr/bin/open", `x-apple.systempreferences:com.apple.preference.security?${PAGES[page]}`]);
}

/**
 * Takes the person through these, on this computer. The window that shows how has macOS ask for each, opens its page of
 * System Settings, and goes on to the next one once it is given.
 */
export function openPermissions(permissions: Permission[], holder: PermissionHolder | undefined): void {
  const [first] = permissions;
  if (process.platform !== "darwin" || first === undefined) return;
  if (!holder || !existsSync(holder.guide)) return openSettings(first);
  guiding?.kill();
  guiding = Bun.spawn([holder.guide, holder.program, ...permissions], { stdio: ["ignore", "ignore", "ignore"] });
}

/** What the person has not given to that program. It is started for each answer: one that runs may not hear of a yes. */
export async function missingFor(program: string): Promise<ComputerPermission[]> {
  const said = await Promise.all(
    COMPUTER_PERMISSIONS.map((one) => answerOf([program, "--check", one], process.env, CHECK_MS)),
  );
  return COMPUTER_PERMISSIONS.filter((_, i) => said[i]?.code === 1);
}

/** `hasFullDisk`: whether the node has it already, and not only its holder. `restart`: starts the node again, which then has it. */
export type AccessHolder = PermissionHolder & { hasFullDisk: () => boolean; restart: () => void };

/** How it stands with Full Disk Access. Null where it is not Veynode's own program that macOS would give it to. */
export async function diskAccess(holder: AccessHolder | undefined): Promise<DiskAccess | null> {
  if (!holder) return null;
  const said = await answerOf([holder.program, "--check", "full_disk"], process.env);
  const isAllowed = said?.code === 0;
  return {
    program: toAllow(holder.program),
    state: !isAllowed ? "missing" : holder.hasFullDisk() ? "allowed" : "restart",
  };
}
