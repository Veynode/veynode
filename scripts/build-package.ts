/**
 * One of our packages as other projects get it from npm, into the folder that is named: JavaScript and types instead of
 * the TypeScript that the workspaces here read. It publishes nothing.
 *
 *     bun scripts/build-package.ts keyboard <folder>
 */
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { $ } from "bun";

const ROOT = resolve(import.meta.dir, "..");
/** Those under a licence that lets others build on them. */
const PACKAGES = ["keyboard", "virtual-list"];

const [name = "", out] = process.argv.slice(2);
if (!PACKAGES.includes(name) || !out) throw new Error(`bun scripts/build-package.ts <${PACKAGES.join("|")}> <folder>`);
const from = join(ROOT, "packages", name);
const to = resolve(out);
if (existsSync(to) && readdirSync(to).length > 0) throw new Error(`${to} is not empty`);

const about = await Bun.file(join(from, "package.json")).json();
const entries = Object.entries<string>(about.exports);

// A file for each file, and no bundle: who installs it has a bundler, and Bun's own would write its loader into it.
const built = mkdtempSync(join(tmpdir(), "package-"));
try {
  await $`bunx tsc -p ${from} --composite false --emitDeclarationOnly false --outDir ${built}`.cwd(ROOT).quiet();
  const src = join(built, "src");
  for (const file of readdirSync(src)) {
    if (!/\.(d\.ts|js)$/.test(file) || file.includes(".test.")) continue;
    // Browsers and Node want the end of the name.
    const text = await Bun.file(join(src, file)).text();
    await Bun.write(join(to, "dist", file), text.replace(/((?:from |import |import\()")(\.\/[^"]+)(")/g, "$1$2.js$3"));
  }
} finally {
  rmSync(built, { recursive: true });
}

for (const file of readdirSync(from)) if (/^(LICENSE|.+\.md)$/.test(file)) cpSync(join(from, file), join(to, file));

const { private: _, scripts: _scripts, devDependencies: _dev, exports: _exports, ...rest } = about;
const published = {
  ...rest,
  homepage: about.homepage ?? `https://github.com/Veynode/veynode/tree/main/packages/${name}#readme`,
  repository: { type: "git", url: "git+https://github.com/Veynode/veynode.git", directory: `packages/${name}` },
  bugs: "https://github.com/Veynode/veynode/issues",
  sideEffects: false,
  files: ["dist", "*.md"],
  exports: Object.fromEntries(
    entries.map(([entry, file]) => {
      const path = `./dist/${basename(file, ".ts")}`;
      return [entry, { types: `${path}.d.ts`, default: `${path}.js` }];
    }),
  ),
};
await Bun.write(join(to, "package.json"), `${JSON.stringify(published, null, 2)}\n`);
console.log(`${about.name}@${about.version} is in ${to}`);
