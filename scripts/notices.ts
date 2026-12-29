import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { download, fileOnGitHub } from "./download";
import { purlOf } from "./sbom";

const ROOT = resolve(import.meta.dir, "..");
const TAILWIND = "apps/web/node_modules/tailwindcss";
/** What each package is made of, and of the web app's tools the one whose styles are in it. */
const OURS = {
  programs: ["apps/node"],
  code: ["apps/node", "apps/web", TAILWIND],
  git: ["apps/git", TAILWIND],
};
const IS_LICENCE = /^(licen[cs]e|copying|notice)/i;

/** Whoever uses Claude Code gets it from Anthropic: see build-claude-adapter.ts. */
const NOT_IN_IT = "@anthropic-ai/claude-agent-sdk";

type Package = { name: string; version: string; license?: string; dependencies?: Record<string, string> };

/** These come as programs, and their code on GitHub is in this folder. */
const PROGRAMS = [
  ["agent-desktop", ""],
  ["agent-browser", "cli/"],
] as const;

/** A library that comes compiled, and what is compiled into it: its own package says nothing of that. */
const LIBRARY = "node-datachannel";
const IN_LIBRARY = [
  ["libdatachannel", "MPL-2.0", "paullouisageneau/libdatachannel", "LICENSE"],
  ["libjuice", "MPL-2.0", "paullouisageneau/libjuice", "LICENSE"],
  ["usrsctp", "BSD-3-Clause", "sctplab/usrsctp", "LICENSE.md"],
  ["libsrtp", "BSD-3-Clause", "cisco/libsrtp", "LICENSE"],
  ["plog", "MIT", "SergiusTheBest/plog", "LICENSE"],
  ["OpenSSL", "Apache-2.0", "openssl/openssl", "LICENSE.txt"],
] as const;

/** What the PDF reader brings along of others: fonts, and programs as WebAssembly. Their licences are beside them. */
const READER = "pdfjs-dist";
const IN_READER = [
  ["CMap Resources", "BSD-3-Clause", "https://github.com/adobe-type-tools/cmap-resources", "cmaps/LICENSE"],
  ["Foxit fonts", "BSD-3-Clause", "https://pdfium.googlesource.com/pdfium", "standard_fonts/LICENSE_FOXIT"],
  [
    "Liberation Sans 1.07.4",
    // Which has no name in SPDX.
    "GPL-2.0 with exceptions",
    "https://github.com/liberationfonts/liberation-1.7-fonts",
    "standard_fonts/LICENSE_LIBERATION",
  ],
  [
    "JBIG2 of PDFium",
    "BSD-3-Clause AND Apache-2.0",
    "https://github.com/mozilla/pdf.js.jbig2",
    "wasm/LICENSE_JBIG2",
    "wasm/LICENSE_PDFJS_JBIG2",
  ],
  [
    "OpenJPEG",
    "BSD-2-Clause",
    "https://github.com/mozilla/pdf.js.openjpeg",
    "wasm/LICENSE_OPENJPEG",
    "wasm/LICENSE_PDFJS_OPENJPEG",
  ],
  ["qcms", "MIT", "https://github.com/mozilla/pdf.js.qcms", "wasm/LICENSE_QCMS", "wasm/LICENSE_PDFJS_QCMS"],
] as const;

/** Something that others made. */
export type Part = {
  /** No other one has it. */
  id: string;
  name: string;
  version?: string;
  licence?: string | undefined;
  purl?: string;
  /** Where it comes from, and its sum, for what is in no registry. */
  url?: string;
  sha256?: string;
  isProgram?: boolean;
  /** Our own code asks for it, and not only another part. */
  isOurs?: boolean;
  /** The ids of the parts that it brings. */
  needs: string[];
};

/**
 * The licences of what others made that a release has parts of, to go along with it. All packages that our own depend
 * on, and what those do: a few too many, as a bundle leaves out what it does not use. And what is in the programs and
 * the WebAssembly among them, which they do not say themselves. `parts`: the same things for `sbom`. `of`: of the programs
 * with Bun, of the code, or of the Git App, as a release has them apart.
 */
export async function notices(of: keyof typeof OURS): Promise<{ text: string; parts: Part[] }> {
  const found = new Map<string, string>();
  const parts = new Map<string, Part>();
  /** By their folders: what each is called in `parts`, or undefined for our own. */
  const seen = new Map<string, Part | undefined>();
  const add = (folder: string): Part | undefined => {
    if (seen.has(folder)) return seen.get(folder);
    const text = readFileSync(join(folder, "package.json"), "utf8");
    const { name, version, license, dependencies = {} } = JSON.parse(text) as Package;
    let part: Part | undefined;
    if (!name.startsWith("@veynode/")) {
      const texts = readdirSync(folder)
        .filter((file) => IS_LICENCE.test(file))
        .map((file) => readFileSync(join(folder, file), "utf8"));
      if (license === undefined && texts.length === 0) throw new Error(`${name} does not say its licence`);
      found.set(`${name} ${version}`, [`Licence: ${license ?? "see below"}`, ...texts].join("\n\n"));
      const purl = purlOf("npm", name, version);
      // It may be there twice, in two folders.
      part = parts.get(purl) ?? { id: purl, name, version, licence: license, purl, needs: [] };
      parts.set(purl, part);
    }
    seen.set(folder, part);
    for (const dependency of Object.keys(dependencies)) {
      if (dependency === NOT_IN_IT) continue;
      const its = add(folderOf(dependency, folder));
      if (its && part) part.needs.push(its.id);
      else if (its) its.isOurs = true;
    }
    return part;
  };
  for (const folder of OURS[of]) add(realpathSync(join(ROOT, folder)));

  if (of === "programs") {
    // Of the packages only these have one, or are one.
    const theirs = [...PROGRAMS.map(([name]) => name as string), LIBRARY];
    const kept = [...parts.values()].filter(({ name }) => theirs.includes(name));
    const texts = kept.map(({ name, version }) => [`${name} ${version}`, found.get(`${name} ${version}`)!] as const);
    parts.clear();
    found.clear();
    for (const part of kept) parts.set(part.id, { ...part, needs: [] });
    for (const [name, text] of texts) found.set(name, text);
    found.set(`Bun ${Bun.version}`, await fileOnGitHub("oven-sh/bun", `bun-v${Bun.version}`, "LICENSE.md"));
    parts.set("bun", {
      ...{ id: "bun", name: "bun", version: Bun.version, licence: "MIT", isProgram: true, isOurs: true, needs: [] },
      url: `https://github.com/oven-sh/bun/releases/tag/bun-v${Bun.version}`,
    });
    const library = [...parts.values()].find(({ name }) => name === LIBRARY)!;
    // As SPDX writes it.
    library.licence = "MPL-2.0";
    for (const [name, licence, repo, file] of IN_LIBRARY) {
      const url = `https://github.com/${repo}`;
      found.set(
        `${name}, in ${LIBRARY}`,
        `Licence: ${licence}. Its source: ${url}\n\n${await fileOnGitHub(repo, "HEAD", file)}`,
      );
      // Which version, that package does not say.
      parts.set(name, { id: name, name, licence, url, needs: [] });
      library.needs.push(name);
    }
    for (const [program, folder] of PROGRAMS) {
      const its = [...parts.values()].find(({ name }) => name === program)!;
      its.isProgram = true;
      const { version } = its;
      const lock = Bun.TOML.parse(await fileOnGitHub(`vercel-labs/${program}`, `v${version}`, `${folder}Cargo.lock`));
      // Those without a source are its own.
      const crates = (lock as { package: (Package & { source?: string })[] }).package.filter(({ source }) => source);
      // Hundreds at once, and crates.io closes the connection.
      for (let from = 0; from < crates.length; from += 20)
        await Promise.all(
          crates.slice(from, from + 20).map(async ({ name, version }) => {
            const { licence, text } = await licenceOfCrate(name, version);
            found.set(`${name} ${version}, in ${program}`, text);
            const purl = purlOf("cargo", name, version);
            parts.set(purl, { id: purl, name, version, licence, purl, needs: [] });
            its.needs.push(purl);
          }),
        );
    }
  } else if (of === "code") {
    for (const { id, name, version } of [...parts.values()])
      if (name === LIBRARY || PROGRAMS.some(([program]) => program === name)) {
        parts.delete(id);
        found.delete(`${name} ${version}`);
      }
    found.set("Ghostty, in @wterm/ghostty", await fileOnGitHub("ghostty-org/ghostty", "main", "LICENSE"));
    // Which version, that package does not say.
    parts.set("ghostty", { id: "ghostty", name: "ghostty", licence: "MIT", needs: [] });
    [...parts.values()].find(({ name }) => name === "@wterm/ghostty")!.needs.push("ghostty");
    const reader = [...parts.values()].find(({ name }) => name === READER)!;
    const folder = folderOf(READER, join(ROOT, "apps/web"));
    for (const [name, licence, url, ...files] of IN_READER) {
      const texts = files.map((file) => readFileSync(join(folder, file), "utf8"));
      found.set(`${name}, in ${READER}`, [`Licence: ${licence}. Its source: ${url}`, ...texts].join("\n\n"));
      parts.set(name, { id: name, name, licence, url, needs: [] });
      reader.needs.push(name);
    }
  }
  const line = "=".repeat(80);
  const text = [...found]
    .toSorted(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, its]) => `${line}\n${name}\n${its.trim()}\n`)
    .join("\n");
  return { text, parts: [...parts.values()].toSorted((a, b) => (a.id < b.id ? -1 : 1)) };
}

/** Where a package gets another one from. */
function folderOf(name: string, from: string): string {
  const folder = join(from, "node_modules", name);
  if (existsSync(folder)) return realpathSync(folder);
  if (from === dirname(from)) throw new Error(`${name} is not installed`);
  return folderOf(name, dirname(from));
}

async function licenceOfCrate(name: string, version: string): Promise<{ licence?: string | undefined; text: string }> {
  const crate = new Bun.Archive(
    await (await download(`https://static.crates.io/crates/${name}/${version}/download`)).bytes(),
  );
  const files = [...(await crate.files())].map(([path, file]) => ({ name: path.split("/").slice(1).join("/"), file }));
  const about = Bun.TOML.parse(await files.find((file) => file.name === "Cargo.toml")!.file.text());
  const { license } = (about as { package: Partial<Package> }).package;
  const texts = files.filter((file) => IS_LICENCE.test(file.name)).map(({ file }) => file.text());
  // Older ones write a stroke for "or", which SPDX does not know.
  const licence = license?.replaceAll(/\s*\/\s*/g, " OR ");
  return { licence, text: [`Licence: ${license ?? "see below"}`, ...(await Promise.all(texts))].join("\n\n") };
}
