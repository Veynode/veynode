import { APP } from "../links";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { FilesDemo } from "../parts/FilesDemo";
import { LangBar } from "../parts/LangBar";
import { useText } from "../parts/text";

export const FILES_FAQS: readonly FaqItem[] = [
  {
    asks: "Do my files go through your server?",
    answer:
      "Computers send them directly to each other when they can. Otherwise they go through a relay, end-to-end encrypted, so the relay cannot read them. They are not stored on a server.",
  },
  {
    asks: "Do I have to install it on every computer?",
    answer:
      "On every computer whose files you want to open, yes. On a phone or a borrowed computer, a browser is enough.",
  },
  {
    asks: "Can I copy whole folders?",
    answer: "Yes. A folder you download in a browser comes as a ZIP.",
  },
  { asks: "Do I need to open a port or set up a VPN?", answer: "No." },
];

/** In Chinese it is in i18n/zh.ts: a change to one needs the other. */
export function Files() {
  const { open } = useText();
  return (
    <main className="wrap" id="topic">
      <h1>The files of all your computers, in one window</h1>
      <p className="lead">
        Open the folders of each of your computers in a browser, in the desktop app or on your phone. Drag a file from
        one computer to another and it is copied there. No shared folder to set up, no upload to a cloud drive first.
      </p>
      <div className="act">
        <a className="btn" href={APP}>
          {open}
        </a>
        <a href="/install">Install</a>
      </div>
      <FilesDemo
        says="The desktop of a computer with Veynode open on it: the files of a Linux box beside the screen of a Mac mini"
        yours="Your computer"
        flows={["Your computer ⇄ Files", "Files ⇄ Remote desktop", "Remote desktop ⇄ Your computer"]}
        hint="Try it yourself: drag files between the desktop, the Linux box and the Mac mini's screen, in any direction. You can also drop some in from your real computer. This is an example, and your files are not uploaded."
        hintSmall="Try it: tap the circle beside a file, then Send to…, and copy it to the Mac mini. This is an example."
      />

      <h2>Copy files between computers</h2>
      <ul>
        <li>
          <b>Drag them over.</b> Open two folders side by side, or drag onto another tab. Between computers it always
          copies, so the original stays.
        </li>
        <li>
          <b>See how far it is.</b> Speed, time left, Cancel and Undo are on one card.
        </li>
        <li>
          <b>It continues after a break.</b> If the other computer goes off, the copy goes on from where it stopped once
          it is back within seven days.
        </li>
        <li>
          <b>Same name? It asks.</b> Keep both, replace or skip.
        </li>
      </ul>

      <h2>Works much like the Finder</h2>
      <ul>
        <li>
          <b>Four views.</b> Icons, list, columns and gallery. Space opens Quick Look.
        </li>
        <li>
          <b>What you are used to.</b> Tabs, undo, duplicate, compress and extract, favorite folders.
        </li>
        <li>
          <b>You can put it back.</b> What you delete goes to the Trash of its computer.
        </li>
        <li>
          <b>Search by name.</b> One search covers the home folders of all your computers.
        </li>
      </ul>

      <h2>Look without downloading</h2>
      <p>
        Pictures, videos, PDF, Excel and CSV, Markdown, HTML, code, and what is in a ZIP. You can edit text and code
        right there. Anything else opens in an app on its computer.
      </p>

      <h2>On your phone</h2>
      <p>Open a file from your computer, download it to the phone, or tap Send to… to copy it to another computer.</p>

      <h2>With agents and remote desktops</h2>
      <ul>
        <li>
          <b>Give it to an agent.</b> Drop a file into a chat and the agent can read it, even if it runs on another
          computer.
        </li>
        <li>
          <b>Drop it into a remote desktop.</b> It goes into the app there. You can drag files out, too.{" "}
          <a href="/remote-desktop">How the remote desktop works</a>.
        </li>
      </ul>

      <h2>Limits</h2>
      <ul>
        <li>This is not a sync service. After a copy, each side changes on its own.</li>
        <li>A computer has to be on and online for you to open its files.</li>
        <li>Remote folders do not show up in the Finder or File Explorer.</li>
        <li>Search looks at file names, not at what is in the files.</li>
        <li>A browser can download 2 GB at once. Copies between computers with Veynode have no such limit.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={FILES_FAQS} />
      <LangBar slug="files" />
    </main>
  );
}
