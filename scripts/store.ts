/**
 * Veynode in the Microsoft Store: the same version as on npm, made of the same packages: those in dist where this run has
 * packed them, else those that npm has. release.yml runs it, and RELEASES.md says how.
 *
 *     bun scripts/store.ts pack [x64 | arm64]   packs the MSIX for these into dist/store. Needs Zig, and Windows for its
 *                                      makeappx: elsewhere the folders that it would pack are left there
 *     bun scripts/store.ts submit      sends them to the Store, on GitHub only: Microsoft takes GitHub's word for it
 */
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { $ } from "bun";

import { version } from "../apps/node/package.json";
import { published } from "../apps/node/src/bench/web/electron";
import { buildMsix, msixVersion } from "./build-msix";
import { download } from "./download";
import { submit } from "./store-submission";

const DIST = resolve(import.meta.dir, "../dist");
const OUT = join(DIST, "store");
const APP = "9N4Q3KRLMJ65";
const NPM = "https://registry.npmjs.org/@veynode";
const KINDS = ["x64", "arm64"] as const;
const KITS = "C:/Program Files (x86)/Windows Kits/10/bin";
const isWindows = process.platform === "win32";
// That of Windows also unpacks a ZIP, and takes C: for a disk.
const tar = isWindows ? `${process.env.SystemRoot}/System32/tar.exe` : "tar";

const [what, only] = process.argv.slice(2);
if (what === "pack") await pack(KINDS.filter((kind) => !only || kind === only));
else if (what === "submit") await send();
else throw new Error("What: pack or submit?");

async function pack(kinds: readonly (typeof KINDS)[number][]): Promise<void> {
  if (version.includes("-")) throw new Error(`${version} is a beta, and the Store has none`);
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const code = join(OUT, "code");
  const packed = join(DIST, `veynode-cli-${version}.tgz`);
  if (existsSync(packed)) await unpacked(packed, undefined, code, 1);
  else {
    const { dist } = (await (await download(`${NPM}/cli/${version}`)).json()) as {
      dist: { tarball: string; integrity: string };
    };
    await unpacked(dist.tarball, dist.integrity, code, 1);
  }
  const { vn } = (await Bun.file(join(code, "package.json")).json()) as { vn: Record<string, string> };
  const packOne = async (kind: (typeof KINDS)[number]) => {
    const its = vn[`runtime-win32-${kind}`];
    const runtime = join(OUT, `runtime-${kind}`);
    const here = join(DIST, `veynode-cli-win32-${kind}-${its}.tgz`);
    const from = existsSync(here) ? here : `${NPM}/cli-win32-${kind}/-/cli-win32-${kind}-${its}.tgz`;
    await unpacked(from, vn[`sum-win32-${kind}`], runtime, 1);
    const wanted = published(`win32-${kind}`)!;
    const electron = join(OUT, `electron-${kind}`);
    const name = `v${wanted.version}/electron-v${wanted.version}-win32-${kind}.zip`;
    await unpacked(`https://github.com/electron/electron/releases/download/${name}`, wanted.sha256, electron, 0);
    const folder = join(OUT, kind);
    await buildMsix(folder, { runtime, code: join(code, "code"), electron }, kind);
    for (const one of [runtime, electron]) rmSync(one, { recursive: true });
    if (!isWindows) return;
    const kit = readdirSync(KITS)
      .filter((one) => one.startsWith("10."))
      .sort((one, other) => one.localeCompare(other, "en", { numeric: true }))
      .at(-1)!;
    const file = join(OUT, `Veynode_${msixVersion}_${kind}.msix`);
    const made = await $`${join(KITS, kit, "x64/makeappx.exe")} pack /o /d ${folder} /p ${file}`.quiet().nothrow();
    // It names every file, and what went wrong last.
    if (made.exitCode) throw new Error(`makeappx: ${made.stdout.toString().slice(-2000)}${made.stderr.toString()}`);
    rmSync(folder, { recursive: true });
  };
  await Promise.all(kinds.map(packOne));
  rmSync(code, { recursive: true });
  console.log(readdirSync(OUT).join("\n"));
}

/** `from`: an address or a file. `sum`: a SHA-256, or what npm calls the integrity of a package. */
async function unpacked(from: string, sum: string | undefined, folder: string, strip: number): Promise<void> {
  const file = `${folder}.archive`;
  const bytes = await (from.startsWith("https:") ? await download(from) : Bun.file(from)).bytes();
  const has = sum?.startsWith("sha512-")
    ? `sha512-${new Bun.CryptoHasher("sha512").update(bytes).digest("base64")}`
    : new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
  if (sum && has !== sum) throw new Error(`${from} is not what was published`);
  await Bun.write(file, bytes);
  mkdirSync(folder);
  await $`${tar} -xf ${file} -C ${folder} --strip-components ${strip}`;
  rmSync(file);
}

async function send(): Promise<void> {
  const packages = KINDS.map((kind) => join(OUT, `Veynode_${msixVersion}_${kind}.msix`));
  const archive = join(OUT, "packages.zip");
  rmSync(archive, { force: true });
  // They are packed already.
  await $`zip -0 -j -q ${archive} ${packages}`;
  const isNew = await submit({ app: APP, token: await tokenOfMicrosoft(), version: msixVersion, packages, archive });
  console.log(isNew ? `Microsoft looks at ${version} now, and then it is out` : `The Store has ${version} already`);
}

/** GitHub says which repository and environment this is, and the app in Microsoft Entra trusts that one: no secret. */
async function tokenOfMicrosoft(): Promise<string> {
  const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: key } = process.env;
  const { STORE_TENANT_ID: tenant, STORE_CLIENT_ID: client } = process.env;
  if (!url || !key) throw new Error("Only a job on GitHub with `id-token: write` may send it");
  if (!tenant || !client) throw new Error("STORE_TENANT_ID or STORE_CLIENT_ID is missing: see RELEASES.md");
  const word = await download(`${url}&audience=api://AzureADTokenExchange`, undefined, {
    authorization: `Bearer ${key}`,
  });
  const { value } = (await word.json()) as { value: string };
  const answer = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: client,
      client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
      client_assertion: value,
      scope: "https://manage.devcenter.microsoft.com/.default",
    }),
  });
  const said = (await answer.json()) as { access_token?: string; error_description?: string };
  if (!said.access_token) throw new Error(`Microsoft does not let GitHub in: ${said.error_description}`);
  return said.access_token;
}
