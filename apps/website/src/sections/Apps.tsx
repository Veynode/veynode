import { FaqList, type FaqItem } from "../parts/FaqList";
import { Live } from "../parts/Live";
import { Sticker } from "../parts/Sticker";

const APPS = [
  { id: "scene", sticker: "cards", name: "3D scenes", text: "The agent writes a scene, and you walk around in it." },
  { id: "music", sticker: "audio", name: "Sheet music", text: "Notes on a page, and a play button." },
  { id: "shader", sticker: "picture", name: "Shaders", text: "A picture made of maths, on the graphics chip." },
  { id: "plan", sticker: "table", name: "Business plans", text: "Pull the sliders and see next year." },
  { id: "ios", sticker: "swift", name: "iOS simulator", text: "Every iPhone and iPad that Xcode has." },
  { id: "android", sticker: "kotlin", name: "Android", text: "Simulators, and real phones over adb." },
] as const;

const TRIED = [
  ["Blender", "Scenes you describe, modelled and rendered."],
  ["OpenSCAD", "Parts for the 3D printer, written as code."],
  ["vcad", "CAD parts from a description."],
  ["Burette", "Molecules and proteins in three dimensions."],
  ["ANATOMED", "The human body, layer by layer."],
  ["draw.io", "Flowcharts and other diagrams."],
] as const;

export const MCP_APPS_FAQS: readonly FaqItem[] = [
  {
    asks: "Which programs show MCP Apps on a phone?",
    answer:
      "Veynode does in the phone's browser, in a chat, in a tab or without a chat. Claude shows them in its apps for iOS and Android, and T3 Code in a thread in its mobile app. Read in their docs on 2 January 2027; there may be others.",
    body: (
      <>
        Veynode does in the phone's browser, in a chat, in a tab or without a chat. Claude shows them in{" "}
        <a href="https://claude.com/docs/connectors/building/mcp-apps/design-guidelines">
          its apps for iOS and Android
        </a>
        , and T3 Code{" "}
        <a href="https://github.com/pingdotgg/t3code/blob/v0.1.18/docs/user/html-renders.md">in a thread</a> in its
        mobile app. Read in their docs on 2 January 2027; there may be others.
      </>
    ),
  },
  {
    asks: "Do MCP Apps work with Claude Code and Codex?",
    answer:
      "Yes, in a program that shows them, as a terminal has no place for a page. In Veynode, Claude Code or Codex calls the tool, the App opens in a tab beside the chat, and the agent hears what you do in it.",
  },
  {
    asks: "Can I open an MCP App without asking an agent?",
    answer:
      "In Veynode yes, when the App says that it can be opened by a person. It then runs in a tab of its own, without a chat.",
  },
  {
    asks: "What is the difference between an MCP server and an MCP App?",
    answer:
      "An MCP server gives an agent tools, and their answers are text or data. An MCP App is such a server that also brings a page for its answers, which you can look at and use.",
  },
];

export function Apps() {
  return (
    <section className="wrap" id="apps">
      <div className="head">
        <h1>Some answers need more than text</h1>
        <p className="lead">
          An MCP App brings its own interface: a scene, a score, a phone. It runs in a tab beside the chat or without
          any chat, on the computer and in your pocket. Six of them are running here.
        </p>
      </div>
      <div className="desk">
        <div className="pick" role="group" aria-label="Apps">
          {APPS.map(({ id, sticker, name, text }, n) => (
            <button key={id} data-app={id} aria-pressed={n === 0}>
              <Sticker name={sticker} />
              <span>
                <b>{name}</b>
                <small>{text}</small>
              </span>
            </button>
          ))}
        </div>
        <div className="screen">
          <Live id="apps" shows="scene" label="MCP Apps in Veynode" />
        </div>
      </div>
      <h3 className="also">More that we tried, on a computer and at the size of a phone</h3>
      <dl className="more">
        {TRIED.map(([name, text]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <p className="note">
        MCP Apps are an open standard, so these come from many makers and are added separately. Veynode's own Git tab is
        one too.
      </p>
      <div id="topic">
        <h2>What an MCP App is</h2>
        <p>
          An MCP server gives an agent tools. An MCP App is a server that also brings a page to show what a tool made,
          and that you can press, turn and type in. The agent hears what you do there. The{" "}
          <a href="https://github.com/modelcontextprotocol/ext-apps">standard is open</a>, and the same App also runs in
          other programs that know it.
        </p>
        <h2>Add one to Veynode</h2>
        <ol>
          <li>
            Open the Marketplace in Veynode and press Install beside an App. The simulators for{" "}
            <a href="https://github.com/Veynode/ios-simulator-mcp-app">iOS</a> and{" "}
            <a href="https://github.com/Veynode/android-simulator-mcp-app">Android</a> are there too.
          </li>
          <li>Or ask your agent: it can add any MCP server you name, and even write one for you.</li>
          <li>Ask for something, and the App opens beside the chat. It stays when you go to your phone.</li>
        </ol>
        <h2>What to know before</h2>
        <ul>
          <li>An App runs in a frame of its own and cannot read your chat or your account.</li>
          <li>Its server runs on your computer like any program you install, so take it from people you trust.</li>
          <li>The iOS simulator needs a Mac with Xcode.</li>
        </ul>
        <h2>Questions</h2>
        <FaqList items={MCP_APPS_FAQS} />
      </div>
    </section>
  );
}
