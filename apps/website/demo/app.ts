/**
 * Builds the app that is in the frames of the page: the web app of this repository, with a few places of it changed in a
 * copy. There its connection goes to the node in the page (src/node), and a web page in a tab is a frame.
 * build.ts makes that of the website with it, speed.ts the one it measures.
 */
import { $ } from "bun";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import { sharedSandboxResponse } from "@veynode/protocol";

const HERE = import.meta.dir;
const ROOT = resolve(HERE, "../../..");
const BASE = "/demo/";
/** With the policy of an App that declares no address outside, as all of the demo do. */
const APP = new URL("http://localhost/demo/app?csp=%7B%7D");

/** What is in the folder now, committed or not, without what Git ignores. */
async function copyFolder(to: string) {
  const files = (await $`git -C ${ROOT} ls-files -co --exclude-standard -z`.text()).split("\0").filter(Boolean);
  for (const file of new Set(files)) {
    const from = Bun.file(join(ROOT, file));
    // One that was deleted is still in the index.
    if (!(await from.exists())) continue;
    await mkdir(dirname(join(to, file)), { recursive: true });
    await Bun.write(join(to, file), from);
  }
}

type Build = {
  /** Gets the app, and nothing else is left in it. Beside it comes `<out>-app-policy`. */
  out: string;
  /** Where the copy is meanwhile. */
  inside: string;
  /** What to build. Without one, what is in the folder. */
  commit?: string | undefined;
  isMeasured?: boolean;
};

export async function buildApp({ out, inside, commit, isMeasured = false }: Build): Promise<void> {
  const copy = await mkdtemp(join(inside, "veynode-demo-"));
  const web = join(copy, "apps/web");

  /** Fails when the app is not as it was, so that nothing is left out unseen: look what became of it, and change it here. */
  const change = async (file: string, ...pairs: [from: string | RegExp, to: string][]) => {
    const path = join(web, "src", file);
    let text = await Bun.file(path).text();
    for (const [from, to] of pairs) {
      if (typeof from === "string" ? !text.includes(from) : !from.test(text)) throw new Error(`${file} has no ${from}`);
      text = text.replace(from, () => to);
    }
    await Bun.write(path, text);
  };

  try {
    if (commit) await $`git -C ${ROOT} archive ${commit} | tar -x -C ${copy}`;
    else await copyFolder(copy);
    await $`bun install --frozen-lockfile`.cwd(copy).quiet();

    await change(
      "data/hosted.ts",
      [/export const HOSTED =\n[\s\S]*?!== null\)/, "export const HOSTED = false"],
      [/BASE === "\/" \? "veynode-" : "veynode-next-"/, '"veynode-demo-"'],
    );
    await change("data/nodes.ts", [
      /export const isOwnHost = .*/,
      "export const isOwnHost = (_host: string): boolean => false",
    ]);
    // The home page has more frames than this one. Where a desktop is drawn around it, that is the computer it is open on: files can be dragged out onto it.
    await change("data/node.ts", [
      "() => isOwnHost(location.hostname)",
      '() => !!frameElement?.closest(".around") && (parent as any).demo?.onOut !== undefined',
    ]);
    // The policy of the page would also be that of an App put into its frame, so the App has a page of its own (app.html).
    await change("data/apps.ts", [/sandbox: \(url\) =>\n[\s\S]*?: undefined,\n/, 'sandbox: () => "/demo/app",\n']);
    await change(
      "router/client.tsx",
      [/^keepApp\(\)$/m, ""],
      [/^setTimeout\([\s\S]*?launch-image[\s\S]*?^\}, 3000\)$/m, ""],
      ['import { keepApp } from "./keep-app"\n', ""],
    );
    // The page around it goes to other places in it.
    const go = "(path: string) => (navigator as any).navigate(path, { replace: true, animate: false })";
    await change("routes/__root.tsx", [
      "const [queries] =",
      `useEffect(() => void ((window as any).__go = ${go}), [navigator])\n  const [queries] =`,
    ]);
    await change(
      "features/bench/web/Picking.tsx",
      ["let withPicture = true", "let withPicture = false"],
      // No pictures come that would say when it moved.
      ["isHere ? setInterval(again, FOLLOW_MS) : undefined", "setInterval(again, FOLLOW_MS)"],
    );
    // A picture of the desktop is a number: which one of the node's.
    await change(
      "shell/frames.ts",
      ['"VideoDecoder" in globalThis', "true"],
      [
        /if \(frame\.generation !== generation\) \{\n\s+const codec[\s\S]*?decoder\?\.decode\(.*\)\n/,
        `generation = frame.generation
        void createImageBitmap((parent as any).demo.screen(frame.data[0])).then((picture) => {
          if (over) return picture.close()
          on.decoded(frame.generation, frame.sequence, 0)
          draw(picture)
        }, () => {})
  `,
      ],
    );
    await $`cp ${HERE}/wire.ts ${HERE}/RemotePage.tsx ${web}/src/features/bench/web/`;
    // Its functions keep their names, to say which of them drew. The first script is then larger than it may be.
    if (isMeasured) await change("../vite.config.ts", [/^    firstScript,\n/m, ""]);
    await $`bun run build --base ${BASE} ${isMeasured ? ["--minify", "false"] : []}`.cwd(web).quiet();

    const built = join(web, "dist/client");
    await rm(out, { recursive: true, force: true });
    await $`mkdir -p ${out} && cp -R ${built}/assets ${out}/ && cp ${HERE}/tide.html ${out}/`;
    const app = sharedSandboxResponse(APP);
    await Bun.write(`${out}-app-policy`, app.headers.get("content-security-policy")!);
    await Bun.write(join(out, "app.html"), app);
    // A frame as narrow as a phone is one: a finger and no mouse, and room for the clock and the line below.
    for (const name of new Bun.Glob("*.css").scanSync(`${out}/assets`)) {
      const file = Bun.file(join(out, "assets", name));
      const css = (await file.text())
        .replaceAll(/\(pointer: ?coarse\)|\(hover: ?none\)/g, "(max-width:600px)")
        .replaceAll(/\(pointer: ?fine\)|\(hover: ?hover\)/g, "(min-width:601px)")
        .replaceAll(/env\(safe-area-inset-(top|bottom)[^)]*\)/g, "var(--in-$1,0px)");
      await file.write(css);
    }
    const shim = (await Bun.file(join(HERE, "shim.js")).text()).replace("__BASE__", JSON.stringify(BASE));
    const start = (await Bun.file(join(built, "404.html")).text())
      .replace("<head>", () => `<head><meta name="robots" content="noindex"/><script>${shim}</script>`)
      .replaceAll(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, "");
    await Bun.write(join(out, "start.html"), start);
  } finally {
    await rm(copy, { recursive: true, force: true });
  }
}
