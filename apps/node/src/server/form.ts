import type { ComputerForm } from "@veynode/protocol";
import { dlopen, FFIType } from "bun:ffi";
import { readFile } from "node:fs/promises";

import { hasDesktop } from "../bench/displays";
import { ofWindows } from "../programs";

/** What a system says of the computer it runs on. */
type Said = {
  maker?: string | undefined;
  product?: string | undefined;
  /** The number of its case in SMBIOS. */
  chassis?: number | undefined;
  /** What a cloud wrote on that case. */
  asset?: string | undefined;
};

const LOOK_MS = 2_000;

const CLOUDS =
  /amazon ec2|google compute|digitalocean|hetzner|vultr|linode|akamai|alibaba cloud|tencent cloud|scaleway|upcloud|openstack|ovhcloud/i;
/** Azure and Oracle have the names of what also runs at home, and say it on the case only. */
const CLOUD_ASSETS = /^(7783-7084-3265-9085-8269-3286-77|OracleCloud\.com)$/;

/** The cases of SMBIOS, "System Enclosure or Chassis Types". */
const CASES: [ComputerForm, number[]][] = [
  ["laptop", [8, 9, 10, 14, 30, 31, 32]],
  ["server", [17, 23, 28, 29]],
  ["mini", [35, 36]],
];

/** By what a PC says. Undefined: that says nothing, as in most virtual machines. */
export function formOfPc({ maker = "", product = "", chassis, asset = "" }: Said): ComputerForm | undefined {
  if (CLOUDS.test(`${maker} ${product}`) || CLOUD_ASSETS.test(asset)) return "cloud";
  if (/^raspberry pi/i.test(product)) return "mini";
  return CASES.find(([, numbers]) => chassis !== undefined && numbers.includes(chassis))?.[0];
}

/** By the name of its model, such as "MacBook Pro". */
export const formOfMac = (model: string): ComputerForm =>
  model.startsWith("MacBook") ? "laptop" : /^Mac (mini|Studio)/.test(model) ? "mini" : "desktop";

/** What kind of computer this one is, for its icon. */
export async function formOfThis(): Promise<ComputerForm> {
  const usual = hasDesktop() ? "desktop" : "server";
  try {
    if (process.platform === "darwin") return formOfMac(await modelOfMac());
    if (process.platform === "win32") return formOfPc(await saidByWindows()) ?? roleInWindows();
    return formOfPc(await saidByLinux()) ?? usual;
  } catch {
    return usual;
  }
}

async function printed(command: string[]): Promise<string> {
  const child = Bun.spawn(command, { stdin: "ignore", stderr: "ignore", timeout: LOOK_MS, windowsHide: true });
  return await new Response(child.stdout).text();
}

async function modelOfMac(): Promise<string> {
  const said = await printed(["/usr/sbin/system_profiler", "-json", "SPHardwareDataType"]);
  const { SPHardwareDataType: all } = JSON.parse(said) as { SPHardwareDataType: { machine_name?: string }[] };
  return all[0]?.machine_name ?? "";
}

async function saidByLinux(): Promise<Said> {
  const read = async (path: string) => {
    try {
      return (await readFile(path, "utf8")).replaceAll("\0", "").trim();
    } catch {
      return undefined;
    }
  };
  const [maker, dmi, chassis, asset, board] = await Promise.all([
    ...["sys_vendor", "product_name", "chassis_type", "chassis_asset_tag"].map((of) => read(`/sys/class/dmi/id/${of}`)),
    // Boards such as a Raspberry Pi have no SMBIOS.
    read("/proc/device-tree/model"),
  ]);
  return { maker, product: dmi || board, chassis: chassis ? Number(chassis) : undefined, asset };
}

async function saidByWindows(): Promise<Said> {
  const said = await printed([ofWindows("reg.exe"), "query", String.raw`HKLM\HARDWARE\DESCRIPTION\System\BIOS`]);
  const value = (name: string) => new RegExp(`^\\s+${name}\\s+REG_SZ\\s+(.+?)\\s*$`, "m").exec(said)?.[1];
  return { maker: value("SystemManufacturer"), product: value("SystemProductName") };
}

/** Of POWER_PLATFORM_ROLE: Mobile and Slate, and the three kinds of servers. */
function roleInWindows(): ComputerForm {
  const { symbols, close } = dlopen(ofWindows("powrprof.dll"), {
    PowerDeterminePlatformRoleEx: { args: [FFIType.u32], returns: FFIType.i32 },
  });
  try {
    const role = symbols.PowerDeterminePlatformRoleEx(2);
    return role === 2 || role === 8 ? "laptop" : role === 4 || role === 5 || role === 7 ? "server" : "desktop";
  } finally {
    close();
  }
}
