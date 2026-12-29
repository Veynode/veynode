import type { Failure } from "@veynode/protocol";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { find, isWindows } from "../programs";
import type { AgentProgram } from "./agents";

type Environment = Record<string, string | undefined>;
type Settings = { env?: Record<string, string>; awsAuthRefresh?: string };

/** What a company gives all of its computers. It counts more than what the person has set. */
const MANAGED = isWindows
  ? "C:\\Program Files\\ClaudeCode\\managed-settings.json"
  : process.platform === "darwin"
    ? "/Library/Application Support/ClaudeCode/managed-settings.json"
    : "/etc/claude-code/managed-settings.json";

function settingsIn(file: string): Settings {
  try {
    return (JSON.parse(readFileSync(file, "utf8")) as Settings | null) ?? {};
  } catch {
    // There is none, or Claude Code cannot read it either.
    return {};
  }
}

const isOn = (value = ""): boolean => /^(1|true|yes|on)$/i.test(value.trim());

/** The profiles in AWS's own file, each with what it says. */
function profilesIn(text: string): Map<string, Record<string, string>> {
  const profiles = new Map<string, Record<string, string>>();
  let now: Record<string, string> | undefined;
  for (const line of text.split("\n")) {
    const section = /^\s*\[\s*(.+?)\s*\]/.exec(line)?.[1];
    if (section !== undefined) {
      const name = section === "default" ? section : /^profile\s+["']?(.+?)["']?$/.exec(section)?.[1];
      now = name === undefined ? undefined : {};
      if (name !== undefined && now) profiles.set(name, now);
      continue;
    }
    const [, key, value] = /^\s*([\w-]+)\s*=\s*(.*?)\s*$/.exec(line) ?? [];
    if (now && key && value !== undefined) now[key] = value;
  }
  return profiles;
}

/** It is typed into a shell too. */
const PLAIN = /^[\w@+:/.][\w@+:/.-]*$/;

/** What the CLI of AWS is given to sign in with this profile, or with the one that it has its rights from. */
function signInOf(
  name: string,
  profiles: Map<string, Record<string, string>>,
  seen: string[] = [],
): AgentProgram["signInWith"] {
  const profile = profiles.get(name);
  if (!profile || !PLAIN.test(name) || seen.includes(name)) return undefined;
  const { sso_session, sso_start_url, login_session, source_profile } = profile;
  if (sso_session || sso_start_url) {
    const here = `sso login --profile ${name}`;
    // Else its page leads back to the computer, where the person is not.
    return { here, away: `${here} --use-device-code --no-browser`, unseen: true };
  }
  // It may ask for more than a code.
  if (login_session) return { here: `login --profile ${name}`, away: `login --profile ${name} --remote` };
  return source_profile ? signInOf(source_profile, profiles, [...seen, name]) : undefined;
}

/**
 * Where Claude Code has its models from Amazon Bedrock: what signs in there instead of Claude Code. It says itself that
 * somebody is signed in then, whether AWS lets them in or not. `signIn` is what helps, also when nothing here can do it.
 */
export function awsOf(env: Environment, managed = MANAGED): AgentProgram | undefined {
  const own = settingsIn(join(env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "settings.json"));
  const given = settingsIn(managed);
  const all: Environment = { ...env, ...own.env, ...given.env };
  if (!isOn(all.CLAUDE_CODE_USE_BEDROCK)) return undefined;
  const file = all.AWS_CONFIG_FILE || join(homedir(), ".aws", "config");
  const profiles = profilesIn(existsSync(file) ? readFileSync(file, "utf8") : "");
  const refresh = given.awsAuthRefresh ?? own.awsAuthRefresh ?? "";
  const named = all.AWS_PROFILE || /--profile[= ]["']?([^\s"']+)/.exec(refresh)?.[1];
  // A key counts more than a profile that nobody has named.
  const hasKey = all.AWS_BEARER_TOKEN_BEDROCK || (all.AWS_ACCESS_KEY_ID && !named);
  const signInWith = hasKey ? undefined : signInOf(named || "default", profiles);
  const signIn = !signInWith
    ? "Refresh the AWS credentials on its computer."
    : find("aws")
      ? "Sign in to AWS."
      : `Install the AWS CLI on its computer and run \`aws ${signInWith.here}\` there.`;
  return { id: "aws", name: "AWS", cli: "aws", command: () => [], signIn, ...(signInWith && { signInWith }) };
}

/**
 * Whether AWS did not let Claude Code in. It calls that a problem of the service, or of the connection after it has tried
 * again. AWS also refuses who is signed in and may not use the model: no new sign-in helps there.
 */
export const lacksAws = ({ words = "" }: Failure): boolean =>
  /could not load AWS credentials/i.test(words) ||
  (/AWS authentication failed/i.test(words) && /\bexpired\b|security token\b[^.]*\binvalid\b/i.test(words));
