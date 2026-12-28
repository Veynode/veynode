import { answerOf, isWindows, ofWindows, quoted } from "../programs";

const KEPT = String.raw`HKCU\Software\Microsoft\Windows\CurrentVersion\Lxss`;
/** What only runs containers: there is no shell in it for a person. */
const NOT_FOR_PEOPLE = /^(docker-desktop|rancher-desktop|podman-)/;

/** `said`: what reg.exe prints of them. */
export const distrosIn = (said: string): string[] =>
  [...said.matchAll(/^\s+DistributionName\s+REG_SZ\s+(.*?)\s*$/gm)]
    .map(([, name]) => name!)
    .filter((name) => !NOT_FOR_PEOPLE.test(name))
    .toSorted();

/** The Linux systems the person has in WSL. Asked of the registry: `wsl.exe` would start the service for that. */
export async function wslDistros(): Promise<string[]> {
  if (!isWindows) return [];
  const said = await answerOf([ofWindows("reg.exe"), "query", KEPT, "/s", "/v", "DistributionName"], process.env);
  return distrosIn(said?.out ?? "");
}

/** What PowerShell runs for its shell. Quoted, `~` is the home folder there and not here. */
export const wslLine = (distro: string, folder: string | undefined): string =>
  `wsl.exe -d ${quoted(distro, true)} --cd ${quoted(folder ?? "~", true)}`;
