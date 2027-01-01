/**
 * Puts a Worker at veynode.com, once it is built: `bun scripts/deploy.ts web | website`. release.yml runs it.
 * A second word is one of `env` in its wrangler.jsonc: `bun scripts/deploy.ts web next`.
 *
 * What is there already is left alone, as each deployment of the gateway ends all connections. The version that is live
 * says what is in it by its tag: so also after a rollback, or a deployment by hand, which has none, it is known.
 *
 * Bing and the others of indexnow.org hear which pages of the website are new or changed.
 *
 * With GOES_OUT=false nothing goes out: it is only packed.
 */
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { $ } from "bun";

const SITEMAP = "https://veynode.com/sitemap.xml";
/** No secret: the file of this name in apps/website/public shows that the address is ours. */
const INDEXNOW_KEY = "19203890bf494d0414cdd2a351f13d8a";

const [place = "", environment = ""] = process.argv.slice(2);
const app = resolve(import.meta.dir, "../apps", place);
const configFile = join(app, "wrangler.jsonc");
if (!place || !existsSync(configFile)) throw new Error("Which: web or website?");
const { GOES_OUT, GITHUB_SHA, GITHUB_RUN_ATTEMPT = "1" } = process.env;

type Config = {
  name: string;
  env?: Record<string, Config>;
  assets?: { directory: string };
  d1_databases?: { binding: string; migrations_dir?: string }[];
};
const written = Bun.JSONC.parse(await Bun.file(configFile).text()) as Config;
const config = environment ? written.env?.[environment] : written;
if (!config) throw new Error(`${place} has no ${environment}`);
const { name } = config;
const databases = config.d1_databases ?? [];
const wrangler = (...words: string[]) => $`bunx wrangler ${words} --env=${environment}`.cwd(app);

const packed = mkdtempSync(join(tmpdir(), "veynode-deploy-"));
let tag: string;
try {
  await wrangler("deploy", "--dry-run", "--outdir", packed);
  // These say when, and in which folder, it was packed.
  for (const name of readdirSync(packed)) if (/^README\.md$|\.map$/.test(name)) rmSync(join(packed, name));
  const migrations = databases.flatMap(({ migrations_dir }) => (migrations_dir ? [join(app, migrations_dir)] : []));
  tag = await sumOf([
    configFile,
    packed,
    ...(config.assets ? [join(app, config.assets.directory)] : []),
    ...migrations,
  ]);
} finally {
  rmSync(packed, { recursive: true });
}

if (GOES_OUT === "false") console.log(`${name} is ${tag}, and stays here`);
// A run that is repeated may have broken off after the version was live, and before its routes were.
else if (GITHUB_RUN_ATTEMPT === "1" && (await liveTag()) === tag) console.log(`${name} is live already: ${tag}`);
else {
  const before = place === "website" ? await pagesOf(fetch(SITEMAP).then((it) => (it.ok ? it.text() : ""))) : undefined;
  for (const { binding } of databases) await wrangler("d1", "migrations", "apply", binding, "--remote");
  await wrangler("deploy", "--tag", tag, ...(GITHUB_SHA ? ["--message", GITHUB_SHA] : []));
  if (before?.size) await tellOfChanges(before);
}

/** Each address in a sitemap with the day it was changed on. Empty when it cannot be read. */
async function pagesOf(sitemap: Promise<string>): Promise<Map<string, string>> {
  const text = await sitemap.catch(() => "");
  return new Map([...text.matchAll(/<loc>(.*?)<\/loc><lastmod>(.*?)<\/lastmod>/g)].map(([, at, day]) => [at!, day!]));
}

/** The website is out by then, so nothing here makes the deployment fail. */
async function tellOfChanges(before: Map<string, string>) {
  const now = await pagesOf(Bun.file(join(app, "public/sitemap.xml")).text());
  const urlList = [...now].filter(([at, day]) => before.get(at) !== day).map(([at]) => at);
  if (!urlList.length) return;
  const answer = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: "veynode.com", key: INDEXNOW_KEY, urlList }),
    signal: AbortSignal.timeout(20_000),
  }).catch(String);
  console.log(`IndexNow, ${urlList.length} pages: ${typeof answer === "string" ? answer : answer.status}`);
}

/** Of all files in these, by their names in them. Short enough for a tag. */
async function sumOf(places: string[]): Promise<string> {
  const all = new Bun.CryptoHasher("sha256");
  for (const [at, one] of places.entries()) {
    const isFolder = statSync(one).isDirectory();
    const files = isFolder ? readdirSync(one, { recursive: true, encoding: "utf8" }) : [""];
    for (const name of files.toSorted()) {
      const file = join(one, name);
      if (!statSync(file).isFile()) continue;
      const sum = new Bun.CryptoHasher("sha256").update(await withoutTime(file)).digest("hex");
      all.update(JSON.stringify([at, name, sum]));
    }
  }
  return all.digest("hex").slice(0, 20);
}

/**
 * Each page has the moment in it at which it was built, and the policy in `_headers` the sums of its scripts, which follow
 * from that. All else in the pages counts.
 */
async function withoutTime(file: string): Promise<string | Uint8Array> {
  if (file.endsWith(".html")) return (await Bun.file(file).text()).replaceAll(/\bu:\d{13}\b/g, "u:0");
  if (basename(file) === "_headers") return (await Bun.file(file).text()).replaceAll(/'sha256-[\w+/=]+'/g, "'sha256'");
  return Bun.file(file).bytes();
}

/** Undefined when it is not known, or not the only one: then it is deployed. */
async function liveTag(): Promise<string | undefined> {
  try {
    const { versions } = await wrangler("deployments", "status", "--json").quiet().json();
    if (versions.length !== 1) return undefined;
    const { annotations } = await wrangler("versions", "view", versions[0].version_id, "--json").quiet().json();
    return annotations?.["workers/tag"];
  } catch {
    return undefined;
  }
}
