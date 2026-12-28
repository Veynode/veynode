/**
 * Sends new packages to the Microsoft Store, by its submission API:
 * https://learn.microsoft.com/en-us/windows/uwp/monetize/manage-app-submissions. All else, such as the texts and the
 * pictures, stays as it was in the submission before, and is changed in Partner Center.
 */
import { basename } from "node:path";

type Package = { fileName: string; fileStatus: string; version?: string };
type Submission = {
  id: string;
  status: string;
  statusDetails?: { errors?: { code: string; details: string }[] };
  fileUploadUrl: string;
  targetPublishMode: string;
  applicationPackages: Package[];
};
type App = { lastPublishedApplicationSubmission?: { id: string }; pendingApplicationSubmission?: { id: string } };

type Update = {
  app: string;
  /** Of Microsoft Entra, for `https://manage.devcenter.microsoft.com`. */
  token: string;
  /** With four numbers, as the packages have it. */
  version: string;
  packages: string[];
  /** A ZIP with the packages in it. */
  archive: string;
};

const API = "https://manage.devcenter.microsoft.com";
/** The Store's storage takes no larger ones from the version of it that its addresses name. */
const BLOCK = 4 * 1024 * 1024;
const AT_ONCE = 8;
const ASK_MS = 15_000;
/** Microsoft names no time for it. */
const TAKEN_MS = 30 * 60_000;

/** False: the Store has this version already. It goes to everybody by itself, once Microsoft has looked at it. */
export async function submit(update: Update, api = API, askMs = ASK_MS): Promise<boolean> {
  const { app, token, version, packages, archive } = update;
  const ask = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const response = await fetch(`${api}/v1.0/my/applications/${app}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body === undefined ? (method === "GET" || method === "DELETE" ? undefined : "") : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`The Store says ${response.status} to ${method} ${path || app}: ${text}`);
    return (text ? JSON.parse(text) : undefined) as T;
  };

  const its = await ask<App>("GET", "");
  const read = async (one: { id: string } | undefined) => one && ask<Submission>("GET", `/submissions/${one.id}`);
  const last = await read(its.lastPublishedApplicationSubmission);
  const pending = await read(its.pendingApplicationSubmission);
  const has = (one: Submission | undefined) =>
    one?.applicationPackages.some((each) => each.version === version && each.fileStatus !== "PendingDelete");
  if (has(last) || (has(pending) && pending?.status !== "PendingCommit")) return false;
  // Somebody may be writing it in Partner Center, or Microsoft looks at it just now: it is not ours to throw away.
  if (pending)
    throw new Error(
      `The Store has a submission that is not out yet (${pending.status}): end it in Partner Center first`,
    );
  if (!last) throw new Error("The first submission is made in Partner Center, and has to be out before");

  const next = await ask<Submission>("POST", "/submissions");
  try {
    const { fileUploadUrl, ...all } = next;
    await ask("PUT", `/submissions/${next.id}`, {
      ...all,
      targetPublishMode: "Immediate",
      applicationPackages: [
        ...next.applicationPackages.map((one) => ({ ...one, fileStatus: "PendingDelete" })),
        ...packages.map((path) => ({
          fileName: basename(path),
          fileStatus: "PendingUpload",
          minimumDirectXVersion: "None",
          minimumSystemRam: "None",
        })),
      ],
    });
    await upload(archive, fileUploadUrl);
  } catch (error) {
    // Else it stands in the way of the next one.
    await ask("DELETE", `/submissions/${next.id}`).catch((also) => console.error(String(also)));
    throw error;
  }
  await ask("POST", `/submissions/${next.id}/commit`);

  const until = Date.now() + TAKEN_MS;
  for (;;) {
    const { status, statusDetails } = await ask<Submission>("GET", `/submissions/${next.id}/status`);
    if (status.endsWith("Failed")) {
      const why = statusDetails?.errors?.map(({ code, details }) => `${code}: ${details}`).join("\n");
      throw new Error(`The Store did not take it (${status}). It is in Partner Center\n${why ?? ""}`);
    }
    if (status !== "PendingCommit" && status !== "CommitStarted") return true;
    if (Date.now() > until) throw new Error(`The Store still has not taken it (${status}): look in Partner Center`);
    await Bun.sleep(askMs);
  }
}

async function upload(archive: string, to: string): Promise<void> {
  const file = Bun.file(archive);
  const blocks = Array.from({ length: Math.ceil(file.size / BLOCK) }, (_, index) => ({
    id: btoa(String(index).padStart(6, "0")),
    part: file.slice(index * BLOCK, (index + 1) * BLOCK),
  }));
  const put = async (what: string, body: Blob | string) => {
    for (let tries = 3; ; tries--) {
      const answer = await fetch(`${to}&${what}`, { method: "PUT", body }).catch((error: Error) => error);
      if (answer instanceof Response && answer.ok) return;
      // Not the address: whoever has it may write there.
      if (tries === 1)
        throw new Error(
          `The Store did not get the packages: ${answer instanceof Response ? answer.status : answer.name}`,
        );
      await Bun.sleep(1000);
    }
  };
  const left = blocks.values();
  const some = async () => {
    for (const { id, part } of left)
      await put(`comp=block&blockid=${encodeURIComponent(id)}`, new Blob([await part.arrayBuffer()]));
  };
  await Promise.all(Array.from({ length: AT_ONCE }, some));
  const list = blocks.map(({ id }) => `<Latest>${id}</Latest>`).join("");
  await put("comp=blocklist", `<?xml version="1.0" encoding="utf-8"?><BlockList>${list}</BlockList>`);
}
