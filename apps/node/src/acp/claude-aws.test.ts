import type { SignInPage } from "@veynode/protocol";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { isWindows } from "../programs";
import { awsOf, lacksAws } from "./claude-aws";
import { ownWays, signInItself } from "./own-sign-in";

const CONFIG = `
[default]
region = us-east-1
[profile work]
sso_session = corp
[profile role]
role_arn = arn:aws:iam::111122223333:role/dev
source_profile = work
[profile console]
login_session = arn:aws:iam::111122223333:user/me
[profile round]
source_profile = round
[profile a; rm -rf b]
sso_session = corp
[sso-session corp]
sso_start_url = https://example.awsapps.com/start
`;

let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "veynode-aws-"));
  writeFileSync(join(home, "config"), CONFIG);
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

const awsWith = (env: Record<string, string>, settings = {}, managed = {}) => {
  writeFileSync(join(home, "settings.json"), JSON.stringify(settings));
  writeFileSync(join(home, "managed.json"), JSON.stringify(managed));
  const own = { CLAUDE_CONFIG_DIR: home, AWS_CONFIG_FILE: join(home, "config") };
  return awsOf({ ...own, ...env }, join(home, "managed.json"));
};
const BEDROCK = { CLAUDE_CODE_USE_BEDROCK: "1" };

test("Claude Code signs in to AWS only where it is set to Bedrock, wherever that is set", () => {
  expect(awsWith({ AWS_PROFILE: "work" })).toBeUndefined();
  expect(awsWith({ CLAUDE_CODE_USE_BEDROCK: "0" })).toBeUndefined();
  const here = "sso login --profile work";
  expect(awsWith({ ...BEDROCK, AWS_PROFILE: "work" })?.signInWith?.here).toBe(here);
  expect(awsWith({}, { env: { ...BEDROCK, AWS_PROFILE: "work" } })?.signInWith?.here).toBe(here);
  const refresh = { awsAuthRefresh: "aws sso login --profile work" };
  expect(awsWith(BEDROCK, refresh)?.signInWith?.here).toBe(here);
  expect(
    awsWith({}, { env: { AWS_PROFILE: "console" } }, { env: { ...BEDROCK, AWS_PROFILE: "work" } })?.signInWith?.here,
  ).toBe(here);
});

test("each profile is signed in to as it is made, and one that cannot be is left alone", () => {
  const of = (AWS_PROFILE: string) => awsWith({ ...BEDROCK, AWS_PROFILE })?.signInWith;
  // What gives it its rights is what the person signs in to.
  expect(of("role")?.here).toBe("sso login --profile work");
  expect(of("console")).toEqual({ here: "login --profile console", away: "login --profile console --remote" });
  for (const name of ["default", "round", "nobody", "a; rm -rf b"]) expect(of(name)).toBeUndefined();
  expect(awsWith({ ...BEDROCK, AWS_PROFILE: "work", AWS_BEARER_TOKEN_BEDROCK: "key" })?.signInWith).toBeUndefined();
});

test("what a new sign-in to AWS helps against is told from what it does not", () => {
  const lacks = (words: string) => lacksAws({ kind: "service", agent: "Claude Code", words });
  const refused = "AWS authentication failed · refresh your AWS credentials · API Error: 403";
  expect(lacks("API Error: Could not load AWS credentials · The SSO session token is invalid.")).toBe(true);
  expect(lacks(`${refused} The security token included in the request is expired`)).toBe(true);
  expect(lacks(`${refused} User is not authorized to perform: bedrock:InvokeModel`)).toBe(false);
  expect(lacks("API Error: 529 Overloaded")).toBe(false);
});

test.skipIf(isWindows)(
  "whoever is away gets the page and the code of AWS, and Claude Code itself is not asked",
  async () => {
    const cli = join(home, "aws");
    // As the documentation of AWS has it.
    const said =
      "open the following URL:\nhttps://device.sso.us-east-1.amazonaws.com/\n\nThen enter the code:\nQCFK-N451\n";
    writeFileSync(cli, `#!/bin/sh\necho "$@" > '${home}/args'\nprintf '${said}'\n`, { mode: 0o755 });
    const aws = { ...awsWith({ ...BEDROCK, AWS_PROFILE: "work" })!, own: () => cli };
    const claude = { id: "claude", name: "Claude Code", signIn: "", command: () => [], through: () => aws };
    const pages: SignInPage[] = [];
    const onPage = (page: SignInPage) => void pages.push(page);
    await signInItself(claude, true, { onPage, takes: () => {}, signal: new AbortController().signal });
    expect(pages.at(-1)).toEqual({ url: "https://device.sso.us-east-1.amazonaws.com/", code: "QCFK-N451" });
    expect((await Bun.file(join(home, "args")).text()).trim()).toBe(
      "sso login --profile work --use-device-code --no-browser",
    );
    // Nothing is offered where the CLI of AWS is not installed.
    expect(ownWays({ ...claude, through: () => ({ ...aws, cli: "veynode-no-such-program" }) })).toEqual([]);
  },
);
