import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentLoadingTask,
  PDFDataRangeTransport,
} from "pdfjs-dist/legacy/build/pdf.mjs"
// oxlint-disable-next-line import/default -- Vite gives it one: the address of the built file.
import workerSrc from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"

import { readFrom, type Source } from "../../../../data/media"

GlobalWorkerOptions.workerSrc = workerSrc

/** What some files need beside themselves: letters of fonts that are not in them, and what unpacks scans. */
const ASSETS = Object.fromEntries(
  Object.entries({
    ...import.meta.glob<string>("/node_modules/pdfjs-dist/cmaps/*.bcmap", {
      query: "?url&no-inline",
      import: "default",
      eager: true,
    }),
    ...import.meta.glob<string>("/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}", {
      query: "?url&no-inline",
      import: "default",
      eager: true,
    }),
    ...import.meta.glob<string>("/node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms_bg}.wasm", {
      query: "?url&no-inline",
      import: "default",
      eager: true,
    }),
  }).map(([path, url]) => [path.split("/").at(-1)!, url]),
)

class Assets {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const url = ASSETS[filename]
    // oxlint-disable-next-line no-restricted-globals -- The page's own files.
    const answer = url === undefined ? undefined : await fetch(url)
    if (!answer?.ok) throw new Error(`There is no ${filename}`)
    return new Uint8Array(await answer.arrayBuffer())
  }
}

/** Opens a PDF, of which only what is looked at is read. `onFail`: something of it did not come. */
export function openPdf(source: Source, onFail: (error: Error) => void): PDFDocumentLoadingTask {
  const ends = new AbortController()
  class Parts extends PDFDataRangeTransport {
    override requestDataRange(begin: number, end: number) {
      readFrom(source, begin, end - begin, ends.signal).then(
        (part) => {
          if (!ends.signal.aborted) this.onDataRange(begin, part)
        },
        (error: Error) => {
          if (!ends.signal.aborted) onFail(error)
        },
      )
    }
    override abort() {
      ends.abort()
    }
  }
  return getDocument({
    range: new Parts(source.bytes, null),
    rangeChunkSize: 256 * 1024,
    // Not all of it, which may be much, only because it is open.
    disableAutoFetch: true,
    disableStream: true,
    useWorkerFetch: false,
    BinaryDataFactory: Assets,
  })
}

/** Why it is not shown, in words for a person. */
export const whyNot = (error: Error): string =>
  error.name === "PasswordException"
    ? "This PDF is locked with a password"
    : error.name === "InvalidPDFException"
      ? "This PDF is damaged"
      : error.message
