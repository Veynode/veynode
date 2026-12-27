import { keepFile, toast } from "@veynode/ui"

/** Saves the files an App has for the person. When they did not just press something in it, they are asked first. */
export function saveFromApp(files: File[], pressed: boolean, from: string): void {
  const save = async () => {
    // One after the other: a phone has only one sheet at a time.
    for (const file of files) await keepFile(file)
  }
  if (pressed) return void save()
  const what = files.length === 1 ? `“${files[0]!.name}”` : `${files.length} files`
  toast.offer(`Save ${what}?`, "Save", () => void save(), { sticker: "doc", detail: `From ${from}` })
}
