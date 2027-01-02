import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { appendFile, cp, readdir, readFile, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

import { ORIGIN } from "./src/links";
import { LOCALES, LOCALIZED_SLUGS, localesOf } from "./src/parts/locales";
import { markdownOfPage } from "./src/parts/markdown";

const DEMO = fileURLToPath(new URL("dist/demo", import.meta.url));
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};
const CHAT = fileURLToPath(new URL("dist/keyboard", import.meta.url));
const out = process.env.VEYNODE_WEBSITE_OUT ?? "dist/site";

/*
 * What each page may load, and nothing else. veynode.com/next, where the app was before, has the same origin, so a script
 * that got in here would reach who is signed in there.
 */
const COMMON = ["base-uri 'none'", "form-action 'none'", "frame-ancestors 'self'"];
const COUNTING = "https://static.cloudflareinsights.com";
const PAGE = [
  "default-src 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  // What Cloudflare counts visits with: it puts this script into each page as it hands that out.
  "connect-src 'self' https://cloudflareinsights.com",
  "frame-src 'self'",
  "media-src 'self'",
  "manifest-src 'self'",
  ...COMMON,
];

/** Cloudflare leaves out a longer line of `_headers`, and then there is no policy. */
const MOST_OF_A_LINE = 2000;

/** The scripts that are in these pages, by their hashes. Data blocks such as JSON-LD are never executed. */
async function scriptsIn(files: string[]): Promise<string> {
  const found = new Set<string>();
  for (const file of files)
    for (const [, attrs = "", script] of (await readFile(file, "utf8")).matchAll(/<script\b([^>]*)>(.*?)<\/script>/gs))
      if (script && !/\btype=["']?application\/ld\+json\b/i.test(attrs))
        found.add(`'sha256-${createHash("sha256").update(script).digest("base64")}'`);
  return [...found].join(" ");
}

/**
 * Takes out of the pages what TanStack Start writes for React in the browser, which there is none of here (src/client.ts).
 * It is another script in each page, and with the hash of every one the line of the policy gets too long.
 */
async function withoutHydration(out: string) {
  for (const name of await readdir(out, { recursive: true })) {
    if (!name.endsWith(".html") || name.startsWith("demo") || name.startsWith("keyboard/")) continue;
    const page = await readFile(join(out, name), "utf8");
    const rest = page.replace(/<script\b[^>]*>(.*?)<\/script>/gs, (all, script: string) =>
      script.includes("$_TSR") || script.includes("$tsr-stream-boundary") ? "" : all,
    );
    if (rest !== page) await writeFile(join(out, name), rest);
  }
}

const rule = (path: string, policy: string) => {
  const line = `  Content-Security-Policy: ${policy}`;
  if (line.length > MOST_OF_A_LINE)
    throw new Error(`The policy of ${path} has ${line.length} characters, more than Cloudflare takes`);
  // One path can match several rules, and a page keeps to every policy it gets.
  return `\n${path}\n  ! Content-Security-Policy\n${line}\n`;
};

/** For `_headers` of the pages in `out`. `appPolicy`: the file with that of the page an App of the demo runs in. */
async function policiesOf(out: string, appPolicy: string): Promise<string> {
  const pages = (await readdir(out)).filter((name) => name.endsWith(".html")).map((name) => join(out, name));
  const rules = [rule("/*", [...PAGE, `script-src 'self' ${COUNTING} ${await scriptsIn(pages)}`].join("; "))];
  for (const lang of LOCALES) {
    const dir = join(out, lang);
    if (!existsSync(dir)) continue;
    const localized = (await readdir(dir)).filter((name) => name.endsWith(".html")).map((name) => join(dir, name));
    if (localized.length)
      rules.push(
        rule(`/${lang}/*`, [...PAGE, `script-src 'self' ${COUNTING} ${await scriptsIn(localized)}`].join("; ")),
      );
  }
  const demo = join(out, "demo");
  if (existsSync(join(demo, "start.html")))
    rules.push(
      // As the app has it at app.veynode.com (apps/web/vite.config.ts).
      rule(
        "/demo/*",
        [
          // Of two for the same thing a browser takes the first.
          ...PAGE.filter((part) => !part.startsWith("media-src")).map((part) =>
            part.startsWith("connect-src") ? "connect-src 'self' data: blob:" : part,
          ),
          `script-src 'self' 'wasm-unsafe-eval' ${await scriptsIn([join(demo, "start.html")])}`,
          "media-src blob:",
          "worker-src 'self'",
        ].join("; "),
      ),
      // The page in the web tab of the demo. What the app asks of it is run in it as text (demo/wire.ts).
      rule(
        "/demo/tide",
        [
          "default-src 'none'",
          "style-src 'unsafe-inline'",
          "img-src 'self' data:",
          "font-src 'self'",
          `script-src 'unsafe-eval' ${await scriptsIn([join(demo, "tide.html")])}`,
          ...COMMON,
        ].join("; "),
      ),
      rule("/demo/app", await readFile(appPolicy, "utf8")),
    );
  return rules.join("");
}

/** Each page once more as Markdown, `/compare.md` beside `/compare`: what reads for an AI often asks for that. */
async function asMarkdown(out: string) {
  const folders = ["", ...LOCALES].filter((name) => existsSync(join(out, name)));
  for (const folder of folders)
    for (const name of await readdir(join(out, folder))) {
      if (!name.endsWith(".html")) continue;
      const page = await readFile(join(out, folder, name), "utf8");
      const text = markdownOfPage(page, ORIGIN);
      if (text) await writeFile(join(out, folder, name.replace(/html$/, "md")), text);
    }
}

/** After the pages are written: each has a script of its own, which the policy names by its hash. */
const policy: Plugin = {
  name: "veynode:policy",
  enforce: "post",
  apply: "build",
  buildApp: {
    order: "post",
    async handler({ environments }) {
      const out = environments.client!.config.build.outDir;
      await withoutHydration(out);
      await asMarkdown(out);
      await appendFile(join(out, "_headers"), await policiesOf(out, `${DEMO}-app-policy`));
    },
  },
};

/**
 * The app in the frames of the page, as `bun run demo` has built it: beside the page as it is, since Vite would change
 * its scripts and load them twice. Without it the page shows pictures of the app.
 */
const demo: Plugin = {
  name: "veynode:demo",
  configureServer({ middlewares }) {
    middlewares.use("/demo", async (request, response, next) => {
      const path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
      const folder = path.startsWith("/pages/") ? fileURLToPath(new URL("public/demo", import.meta.url)) : DEMO;
      const name = extname(path) ? path : `${path}.html`;
      const type = TYPES[extname(name)];
      if (path.includes("..") || !type || !existsSync(folder + name)) return next();
      response.setHeader("content-type", type);
      response.end(await readFile(folder + name));
    });
  },
  buildApp: {
    order: "post",
    async handler({ environments }) {
      if (existsSync(DEMO)) await cp(DEMO, `${environments.client!.config.build.outDir}/demo`, { recursive: true });
      else this.warn("The app of the page is not there: `bun run demo` builds it.");
    },
  },
};

/** The chat that /keyboard has the reader try, at /keyboard/chat, as `bun run demo` has built it. */
const chat: Plugin = {
  name: "veynode:chat",
  buildApp: {
    order: "post",
    async handler({ environments }) {
      if (existsSync(CHAT)) await cp(CHAT, `${environments.client!.config.build.outDir}/keyboard`, { recursive: true });
      else this.warn("The chat of /keyboard is not there: `bun run demo` builds it.");
    },
  },
};

export default defineConfig({
  // The website is for whoever comes, also on an old iPad. The app in it is not (src/scene/frames.ts).
  build: { outDir: out, assetsDir: "scripts", target: ["es2020", "safari15"] },
  plugins: [
    tanstackStart({
      prerender: { enabled: true, crawlLinks: false },
      pages: [
        { path: "/" },
        { path: "/zh", prerender: { outputPath: "/zh.html" } },
        { path: "/install", prerender: { outputPath: "/install.html" } },
        { path: "/compare", prerender: { outputPath: "/compare.html" } },
        { path: "/web-app", prerender: { outputPath: "/web-app.html" } },
        { path: "/mcp-apps", prerender: { outputPath: "/mcp-apps.html" } },
        { path: "/self-hosting", prerender: { outputPath: "/self-hosting.html" } },
        { path: "/claude-code-on-phone", prerender: { outputPath: "/claude-code-on-phone.html" } },
        { path: "/codex-from-phone", prerender: { outputPath: "/codex-from-phone.html" } },
        {
          path: "/claude-code-remote-control-not-working",
          prerender: { outputPath: "/claude-code-remote-control-not-working.html" },
        },
        {
          path: "/claude-code-auto-resume-after-limit",
          prerender: { outputPath: "/claude-code-auto-resume-after-limit.html" },
        },
        {
          path: "/claude-code-laptop-closed",
          prerender: { outputPath: "/claude-code-laptop-closed.html" },
        },
        { path: "/antigravity-from-phone", prerender: { outputPath: "/antigravity-from-phone.html" } },
        { path: "/claude-code-linux-app", prerender: { outputPath: "/claude-code-linux-app.html" } },
        { path: "/claude-code-codex-on-server", prerender: { outputPath: "/claude-code-codex-on-server.html" } },
        { path: "/mac-mini-server", prerender: { outputPath: "/mac-mini-server.html" } },
        { path: "/cmux-windows-linux", prerender: { outputPath: "/cmux-windows-linux.html" } },
        { path: "/happy-coder-alternative", prerender: { outputPath: "/happy-coder-alternative.html" } },
        { path: "/ios-simulator-remote", prerender: { outputPath: "/ios-simulator-remote.html" } },
        { path: "/agent-remote-desktop", prerender: { outputPath: "/agent-remote-desktop.html" } },
        { path: "/localhost-on-phone", prerender: { outputPath: "/localhost-on-phone.html" } },
        { path: "/keyboard", prerender: { outputPath: "/keyboard.html" } },
        { path: "/react-virtual-list-chat", prerender: { outputPath: "/react-virtual-list-chat.html" } },
        { path: "/several-computers", prerender: { outputPath: "/several-computers.html" } },
        { path: "/files", prerender: { outputPath: "/files.html" } },
        { path: "/foldable-phones", prerender: { outputPath: "/foldable-phones.html" } },
        { path: "/remote-desktop", prerender: { outputPath: "/remote-desktop.html" } },
        { path: "/privacy", prerender: { outputPath: "/privacy.html" } },
        { path: "/404", prerender: { outputPath: "/404.html" } },
        ...LOCALIZED_SLUGS.flatMap((slug) =>
          localesOf(slug).map((lang) => ({
            path: `/${lang}/${slug}`,
            prerender: { outputPath: `/${lang}/${slug}.html` },
          })),
        ),
      ],
      router: { quoteStyle: "double", semicolons: true },
    }),
    react(),
    demo,
    chat,
    policy,
  ],
  server: { host: "127.0.0.1", port: 5341, strictPort: true },
});
