import { existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

import { answerOf } from "../../programs";
import { replaceFile } from "../../store/json-file";
import type { Line } from "./windows-shell";

/**
 * "Open in Veynode" in the menu that the Finder of a Mac has for a folder: a service of the person's own, as Automator
 * makes them. It needs no signature, and stays when Veynode is updated.
 */
const NAME = "Open in Veynode";

type Value = string | number | boolean | Value[] | { [key: string]: Value };

const escaped = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function xml(value: Value): string {
  if (typeof value === "string") return `<string>${escaped(value)}</string>`;
  if (typeof value === "number") return `<integer>${value}</integer>`;
  if (typeof value === "boolean") return `<${value}/>`;
  if (Array.isArray(value)) return `<array>${value.map(xml).join("")}</array>`;
  const entries = Object.entries(value).map(([key, one]) => `<key>${escaped(key)}</key>${xml(one)}`);
  return `<dict>${entries.join("")}</dict>`;
}

const plist = (value: Value) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">${xml(value)}</plist>
`;

const FINDER = "com.apple.finder";
const FOLDER = "com.apple.Automator.fileSystemObject.folder";
const NOTHING = "com.apple.Automator.nothing";

const INFO = plist({
  NSServices: [
    {
      NSMenuItem: { default: NAME },
      NSMessage: "runWorkflowAsService",
      NSIconName: "NSActionTemplate",
      NSRequiredContext: { NSApplicationIdentifier: FINDER },
      NSSendFileTypes: ["public.folder"],
    },
  ],
});

/** The words of a shell. */
export const shellLine = (command: string[]): string =>
  command.map((word) => `'${word.replaceAll("'", `'\\''`)}'`).join(" ");

/** The folder is the first word that the script gets. */
export const folderScript = ({ program, words }: Line): string =>
  [shellLine([program]), words, 'show folder "$1"'].filter(Boolean).join(" ");

const flow = (line: Line) =>
  plist({
    AMApplicationBuild: "534",
    AMApplicationVersion: "2.10",
    AMDocumentVersion: "2",
    actions: [
      {
        action: {
          AMAccepts: { Container: "List", Optional: true, Types: ["com.apple.cocoa.string"] },
          AMActionVersion: "2.0.3",
          AMApplication: ["Automator"],
          AMProvides: { Container: "List", Types: ["com.apple.cocoa.string"] },
          ActionBundlePath: "/System/Library/Automator/Run Shell Script.action",
          ActionName: "Run Shell Script",
          // `inputMethod`: as words of the script.
          ActionParameters: {
            ...{ COMMAND_STRING: folderScript(line), CheckedForUserDefaultShell: true },
            ...{ inputMethod: 1, shell: "/bin/sh", source: "" },
          },
          BundleIdentifier: "com.apple.RunShellScript",
          CFBundleVersion: "2.0.3",
          "Class Name": "RunShellScriptAction",
          InputUUID: "5E6B4C0C-6D0B-4E0B-9C43-0F6C8B8E1D01",
          OutputUUID: "5E6B4C0C-6D0B-4E0B-9C43-0F6C8B8E1D02",
          UUID: "5E6B4C0C-6D0B-4E0B-9C43-0F6C8B8E1D03",
        },
        isViewVisible: 1,
      },
    ],
    connectors: {},
    workflowMetaData: {
      applicationBundleID: FINDER,
      inputTypeIdentifier: FOLDER,
      outputTypeIdentifier: NOTHING,
      presentationMode: 15,
      processesInput: false,
      serviceApplicationBundleID: FINDER,
      serviceInputTypeIdentifier: FOLDER,
      serviceOutputTypeIdentifier: NOTHING,
      serviceProcessesInput: false,
      systemImageName: "NSActionTemplate",
      useAutomaticInputType: false,
      workflowTypeIdentifier: "com.apple.Automator.servicesMenu",
    },
  });

/** `apps`: the folder with the person's apps, which has their services beside it. */
const serviceBeside = (apps: string) => join(dirname(apps), "Library/Services", `${NAME}.workflow`);

/** So that the menu has it, or has it no more, right away. */
const tellSystem = () => answerOf(["/System/Library/CoreServices/pbs", "-update"], process.env);

export async function placeInFinder(apps: string, line: Line): Promise<void> {
  const at = join(serviceBeside(apps), "Contents");
  const files = { "Info.plist": INFO, "document.wflow": flow(line) };
  const isThere = Object.entries(files).every(([name, text]) => {
    const file = join(at, name);
    return existsSync(file) && readFileSync(file, "utf8") === text;
  });
  if (isThere) return;
  for (const [name, text] of Object.entries(files)) replaceFile(join(at, name), text);
  await tellSystem();
}

export async function takeFromFinder(apps: string): Promise<void> {
  const at = serviceBeside(apps);
  if (!existsSync(at)) return;
  rmSync(at, { recursive: true });
  await tellSystem();
}
