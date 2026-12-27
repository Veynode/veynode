/**
 * Puts together what is in the MSIX package for Windows, as a folder that Microsoft's `makeappx pack /d <folder>` packs:
 * scripts/store.ts does both. `runtime`: the unpacked package `@veynode/cli-win32-…`. `code`: what build-code.ts made.
 * `electron`: its unpacked release for Windows. The Store signs it.
 */
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { basename, dirname, join, parse, resolve } from "node:path";

import { version } from "../apps/node/package.json";
import { published } from "../apps/node/src/bench/web/electron";
import { buildOutside } from "./build-outside";
import { buildStarter } from "./build-store-starter";

/** What Partner Center says of the app. A trial beside the installed one needs another name. */
const { VEYNODE_MSIX_NAME: NAME = "Veynode.Veynode" } = process.env;
const { VEYNODE_MSIX_PUBLISHER: PUBLISHER = "CN=019199A2-6740-4CB8-9DD0-944AF28DC88A" } = process.env;
/** The Store wants 0 at the end. */
export const msixVersion = `${process.env.VEYNODE_MSIX_VERSION ?? version.split("-")[0]}.0`;

/**
 * What Chromium says by itself, such as in the menu of a page, is there in these: all of them take 51 MB. Elsewhere it is
 * English. Web pages get the languages of Windows all the same.
 */
const LANGUAGES = new Set(
  "en-US en-GB zh-CN zh-TW ja ko de fr es es-419 pt-BR pt-PT it nl pl ru uk tr vi id".split(" "),
);

type Parts = { runtime: string; code: string; electron: string };

export async function buildMsix(out: string, { runtime, code, electron }: Parts, kind: "x64" | "arm64"): Promise<void> {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "assets"), { recursive: true });
  cpSync(runtime, out, { recursive: true });
  rmSync(join(out, "package.json"), { force: true });
  cpSync(code, join(out, "code"), { recursive: true });
  const browser = join(out, "electron", published(`win32-${kind}`)!.version);
  cpSync(electron, browser, {
    recursive: true,
    filter: (file) =>
      !file.endsWith(".pak") || basename(dirname(file)) !== "locales" || LANGUAGES.has(parse(file).name),
  });
  for (const file of ["package.json", "main.js"])
    cpSync(join(code, "window/starter", file), join(browser, "resources/app", file));

  await Promise.all(
    Object.entries({ open: "desktop", background: "start", store: "start" }).map(([program, words]) =>
      buildStarter(join(out, `${program}.exe`), words, kind),
    ),
  );

  await Promise.all([
    buildOutside(join(out, "outside.exe"), kind),
    buildOutside(join(out, "outside-agent.exe"), kind, "VEYNODE_AGENT"),
  ]);

  const icon = resolve(import.meta.dir, "../apps/web/public/icon-512.png");
  for (const [file, size] of [
    ["store", 50],
    ["small", 44],
    ["medium", 150],
  ] as const)
    await new Bun.Image(icon)
      .resize(size, size)
      .png()
      .write(join(out, "assets", `${file}.png`));

  await Bun.write(
    join(out, "AppxManifest.xml"),
    `<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:uap3="http://schemas.microsoft.com/appx/manifest/uap/windows10/3"
  xmlns:desktop="http://schemas.microsoft.com/appx/manifest/desktop/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap uap3 desktop rescap">
  <Identity Name="${NAME}" Publisher="${PUBLISHER}" Version="${msixVersion}" ProcessorArchitecture="${kind}" />
  <Properties>
    <DisplayName>Veynode</DisplayName>
    <PublisherDisplayName>Veynode</PublisherDisplayName>
    <Logo>assets\\store.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.22000.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Resources><Resource Language="en-us" /></Resources>
  <Applications>
    <Application Id="Veynode" Executable="open.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="Veynode" Description="Your coding agents, terminals and desktops in one place"
        BackgroundColor="transparent" Square150x150Logo="assets\\medium.png" Square44x44Logo="assets\\small.png" />
      <Extensions>
        <uap3:Extension Category="windows.appExecutionAlias" Executable="veynode.exe" EntryPoint="Windows.FullTrustApplication">
          <uap3:AppExecutionAlias><desktop:ExecutionAlias Alias="vn.exe" /></uap3:AppExecutionAlias>
        </uap3:Extension>
        <desktop:Extension Category="windows.startupTask" Executable="background.exe" EntryPoint="Windows.FullTrustApplication">
          <desktop:StartupTask TaskId="Veynode" Enabled="true" DisplayName="Veynode" />
        </desktop:Extension>
      </Extensions>
    </Application>
  </Applications>
  <Capabilities>
    <Capability Name="internetClient" />
    <rescap:Capability Name="runFullTrust" />
  </Capabilities>
</Package>
`,
  );
}
