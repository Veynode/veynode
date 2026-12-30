import type { ComputerForm, MacModel } from "@veynode/protocol";
import { dlopen, FFIType } from "bun:ffi";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

import { hasDesktop } from "../bench/displays";
import { ofWindows } from "../programs";

/** What a system says of the computer it runs on. */
export type Said = {
  maker?: string | undefined;
  product?: string | undefined;
  bios?: string | undefined;
  uuid?: string | undefined;
  /** The number of its case in SMBIOS. */
  chassis?: number | undefined;
  /** What a cloud wrote on that case. */
  asset?: string | undefined;
  env?: Record<string, string | undefined>;
  container?: boolean | undefined;
  wsl?: boolean | undefined;
};

const LOOK_MS = 2_000;
const HASH_SALT = "veynode-computer-color:";

const CLOUD_ENV_VARS = [
  "CODESPACE_NAME",
  "GITPOD_WORKSPACE_ID",
  "CLOUD_SHELL",
  "DEVSHELL_PROJECT_ID",
  "AWS_EXECUTION_ENV",
  "ECS_CONTAINER_METADATA_URI",
  "ECS_CONTAINER_METADATA_URI_V4",
  "FLY_APP_NAME",
  "FLY_MACHINE_ID",
  "RAILWAY_ENVIRONMENT",
  "RAILWAY_PROJECT_ID",
  "RENDER_SERVICE_ID",
  "REPL_ID",
  "KUBERNETES_SERVICE_HOST",
  "MODAL_TASK_ID",
  "RUNPOD_POD_ID",
  "E2B_SANDBOX_ID",
  "DAYTONA_SANDBOX_ID",
] as const;

const CLOUDS =
  /amazon ec2|amazon web services|\baws\b|google compute|digitalocean|hetzner|vultr|linode|akamai|alibaba cloud|aliyun|tencent cloud|qcloud|huawei cloud|scaleway|upcloud|openstack|cloudstack|ovhcloud|\bovh\b|volcengine|bytedance|ucloud|jdcloud|baidubce/i;
/** Azure and Oracle have the names of what also runs at home, and say it on the case only. */
const CLOUD_ASSETS = /^(7783-7084-3265-9085-8269-3286-77|OracleCloud\.com)$/i;
const CONTAINER_CGROUP = /docker|containerd|kubepods|podman|lxc/i;
const WSL_KERNEL = /microsoft|wsl/i;

/** The cases of SMBIOS, "System Enclosure or Chassis Types". */
const CASES: [ComputerForm, number[]][] = [
  ["laptop", [8, 9, 10, 14, 30, 31, 32]],
  ["server", [17, 23, 28, 29]],
  ["mini", [35, 36]],
];

/** Fallback Apple Silicon model identifiers when the IOKit `product` marketing name is unavailable. */
const APPLE_MODEL_KINDS: Record<string, MacModel> = {
  "Mac13,1": "mac-studio",
  "Mac13,2": "mac-studio",
  "Mac14,2": "macbook-air",
  "Mac14,3": "mac-mini",
  "Mac14,5": "macbook-pro",
  "Mac14,6": "macbook-pro",
  "Mac14,7": "macbook-pro",
  "Mac14,9": "macbook-pro",
  "Mac14,10": "macbook-pro",
  "Mac14,12": "mac-mini",
  "Mac14,13": "mac-studio",
  "Mac14,14": "mac-studio",
  "Mac14,15": "macbook-air",
  "Mac15,3": "macbook-pro",
  "Mac15,6": "macbook-pro",
  "Mac15,7": "macbook-pro",
  "Mac15,8": "macbook-pro",
  "Mac15,9": "macbook-pro",
  "Mac15,10": "macbook-pro",
  "Mac15,11": "macbook-pro",
  "Mac15,12": "macbook-air",
  "Mac15,13": "macbook-air",
  "Mac15,14": "mac-studio",
  "Mac16,1": "macbook-pro",
  "Mac16,5": "macbook-pro",
  "Mac16,6": "macbook-pro",
  "Mac16,7": "macbook-pro",
  "Mac16,8": "macbook-pro",
  "Mac16,9": "mac-studio",
  "Mac16,10": "mac-mini",
  "Mac16,11": "mac-mini",
  "Mac16,12": "macbook-air",
  "Mac16,13": "macbook-air",
};

const hasCloudEnv = (env: Record<string, string | undefined> | undefined): boolean =>
  env !== undefined && (env.CODESPACES === "true" || CLOUD_ENV_VARS.some((key) => Boolean(env[key])));

/** By what a PC says. Undefined: that says nothing, as in most virtual machines. */
export function formOfPc({
  maker = "",
  product = "",
  bios = "",
  uuid = "",
  chassis,
  asset = "",
  env,
  container = false,
  wsl = false,
}: Said): ComputerForm | undefined {
  if (hasCloudEnv(env) || container) return "cloud";
  if (wsl) return undefined;
  if (CLOUDS.test(`${maker} ${product}`) || /amazon/i.test(bios) || /^ec2/i.test(uuid) || CLOUD_ASSETS.test(asset))
    return "cloud";
  if (/^raspberry pi/i.test(product)) return "mini";
  return CASES.find(([, numbers]) => chassis !== undefined && numbers.includes(chassis))?.[0];
}

/** By the name of its model, such as "MacBook Pro". */
export const formOfMac = (model: string): ComputerForm =>
  model.startsWith("MacBook") ? "laptop" : /^Mac (mini|Studio)/.test(model) ? "mini" : "desktop";

/** Specific Apple Mac hardware model from IOKit marketing name or model identifier. */
export function macModelOf(product: string | undefined, model?: string): MacModel | undefined {
  const combined = `${product ?? ""}\n${model ?? ""}`;
  if (/macbook\s*pro/i.test(combined)) return "macbook-pro";
  if (/macbook\s*air/i.test(combined)) return "macbook-air";
  if (/mac\s*studio/i.test(combined)) return "mac-studio";
  if (/mac\s*mini/i.test(combined)) return "mac-mini";
  const id = /\b(Mac\d+,\d+)\b/.exec(combined)?.[1];
  return id ? APPLE_MODEL_KINDS[id] : undefined;
}

/** Irreversible local fingerprint of a stable OS machine ID so the raw hardware UUID never leaves this computer. */
export function hashMachineId(raw: string | undefined): string | undefined {
  const normalized = raw?.trim().toLowerCase();
  if (!normalized) return undefined;
  return createHash("sha256").update(HASH_SALT).update(normalized).digest("hex").slice(0, 16);
}

/** Extracts `IOPlatformUUID` from `ioreg -rd1 -c IOPlatformExpertDevice`. */
export const parseMacPlatformUuid = (output: string | undefined): string | undefined =>
  output ? /"IOPlatformUUID"\s*=\s*"([^"]+)"/.exec(output)?.[1]?.trim() : undefined;

/** Extracts `MachineGuid` from `reg query HKLM\SOFTWARE\Microsoft\Cryptography /v MachineGuid`. */
export const parseWindowsMachineGuid = (output: string | undefined): string | undefined =>
  output ? /MachineGuid\s+REG_\w+\s+([^\r\n]+)/i.exec(output)?.[1]?.trim() : undefined;

export type ComputerIdentity = {
  form: ComputerForm;
  macModel?: MacModel | undefined;
  machineHash?: string | undefined;
};

/** What kind of computer this one is and its stable local color fingerprint. */
export async function identityOfThis(): Promise<ComputerIdentity> {
  const usual: ComputerForm = hasDesktop() ? "desktop" : "server";
  try {
    if (process.platform === "darwin") {
      const [product, expert] = await Promise.all([
        printed(["/usr/sbin/ioreg", "-rd1", "-n", "product"]).catch(() => ""),
        printed(["/usr/sbin/ioreg", "-rd1", "-c", "IOPlatformExpertDevice"]).catch(() => ""),
      ]);
      const macModel = macModelOf(product, expert);
      const form: ComputerForm = hasCloudEnv(process.env)
        ? "cloud"
        : macModel === "macbook-pro" || macModel === "macbook-air"
          ? "laptop"
          : macModel === "mac-mini" || macModel === "mac-studio"
            ? "mini"
            : formOfMac(await modelOfMac().catch(() => ""));
      return {
        form,
        ...(form !== "cloud" && macModel && { macModel }),
        machineHash: hashMachineId(parseMacPlatformUuid(expert)),
      };
    }
    if (process.platform === "win32") {
      const [said, guid] = await Promise.all([
        saidByWindows().catch((): Said => ({})),
        printed([
          ofWindows("reg.exe"),
          "query",
          String.raw`HKLM\SOFTWARE\Microsoft\Cryptography`,
          "/v",
          "MachineGuid",
        ]).catch(() => ""),
      ]);
      return {
        form: formOfPc({ ...said, env: process.env }) ?? roleInWindows(),
        machineHash: hashMachineId(parseWindowsMachineGuid(guid)),
      };
    }
    const [said, machineId] = await Promise.all([
      saidByLinux().catch((): Said => ({})),
      readText("/etc/machine-id").then((id) => id || readText("/var/lib/dbus/machine-id")),
    ]);
    return {
      form: formOfPc({ ...said, env: process.env }) ?? usual,
      machineHash: hashMachineId(machineId),
    };
  } catch {
    return { form: usual };
  }
}

async function readText(path: string): Promise<string | undefined> {
  try {
    return (await readFile(path, "utf8")).replaceAll("\0", "").trim() || undefined;
  } catch {
    return undefined;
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
  const [maker, dmi, bios, chassis, asset, uuid, hypervisorUuid, board, cgroup, procVersion, osRelease] =
    await Promise.all([
      ...["sys_vendor", "product_name", "bios_vendor", "chassis_type", "chassis_asset_tag", "product_uuid"].map((of) =>
        readText(`/sys/class/dmi/id/${of}`),
      ),
      readText("/sys/hypervisor/uuid"),
      // Boards such as a Raspberry Pi have no SMBIOS.
      readText("/proc/device-tree/model"),
      readText("/proc/1/cgroup"),
      readText("/proc/version"),
      readText("/proc/sys/kernel/osrelease"),
    ]);
  const container =
    existsSync("/.dockerenv") ||
    existsSync("/run/.containerenv") ||
    (cgroup !== undefined && CONTAINER_CGROUP.test(cgroup));
  const wsl =
    Boolean(process.env.WSL_DISTRO_NAME || process.env.WSL_INTEROP) ||
    WSL_KERNEL.test(`${procVersion ?? ""}\n${osRelease ?? ""}`);
  return {
    maker,
    product: dmi || board,
    bios,
    uuid: uuid || hypervisorUuid,
    chassis: chassis ? Number(chassis) : undefined,
    asset,
    container,
    wsl,
  };
}

async function saidByWindows(): Promise<Said> {
  const said = await printed([ofWindows("reg.exe"), "query", String.raw`HKLM\HARDWARE\DESCRIPTION\System\BIOS`]);
  const value = (name: string) => new RegExp(`^\\s+${name}\\s+REG_SZ\\s+(.+?)\\s*$`, "m").exec(said)?.[1];
  return { maker: value("SystemManufacturer"), product: value("SystemProductName"), bios: value("BIOSVendor") };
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
