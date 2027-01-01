import { GITHUB } from "../links";
import { Command } from "../parts/Command";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { Sticker } from "../parts/Sticker";

const DEPLOY = `${GITHUB}/tree/main/deploy`;

export const SELF_HOSTING_FAQS: readonly FaqItem[] = [
  {
    asks: "Is there a self-hosted alternative to Claude Code Remote Control?",
    answer:
      "Yes. Veynode runs Claude Code, Codex and other agents on your own computers and shows them in any browser and on a phone, through a gateway that you can host yourself. It works with API keys too, and it also shows the terminals, the files and the whole desktop of each computer. Veynode and its gateway are open source under AGPL-3.0.",
  },
  {
    asks: "Can the gateway read my chats or my code?",
    answer:
      "No. What your devices say to each other is encrypted from end to end, and the gateway has no keys for it. It does see your email address, network addresses, which devices there are and when they connect. It also brings the web app to your browser, so use one whose owner you trust. A test in the repository attacks a real gateway to show what it can and cannot do.",
    body: (
      <>
        No. What your devices say to each other is encrypted from end to end, and the gateway has no keys for it. It
        does see your email address, network addresses, which devices there are and when they connect. It also brings
        the web app to your browser, so use one whose owner you trust.{" "}
        <a href={`${GITHUB}/blob/main/.github/GATEWAY.md`}>A test in the repository</a> attacks a real gateway to show
        what it can and cannot do.
      </>
    ),
  },
  {
    asks: "Do I need a server or a domain?",
    answer:
      "Not on Cloudflare: the gateway runs there as a Worker in your own account, at a workers.dev address, and starts on the free plan. In Docker, or on a computer that runs Veynode, it needs an address with https that your devices can reach.",
  },
  {
    asks: "Do I have to open ports on my computers or use a VPN?",
    answer:
      "No. Your computers connect outwards to the gateway. Only the gateway itself has to be reachable, and on Cloudflare it is.",
  },
];

export function SelfHosting() {
  return (
    <>
      <div className="own">
        <div className="scene" id="own">
          <div className="pin">
            <div className="wrap" style={{ width: "100%" }}>
              <div className="head" style={{ margin: 0 }}>
                <h1>Host all of it yourself, the relay too</h1>
                <p className="lead">
                  Your devices find each other through a gateway. Use ours, or run your own with one command. Either
                  way, what they say is encrypted from end to end.
                </p>
              </div>
              <div className="map">
                <ul>
                  <li data-a="0">
                    <Sticker name="laptop" />
                    MacBook Pro
                  </li>
                  <li data-a="1">
                    <Sticker name="server" />
                    Linux box
                  </li>
                  <li data-a="2">
                    <Sticker name="mini" />
                    Mac mini
                  </li>
                </ul>
                <div className="gate">
                  <b>Your gateway</b> Knows which devices you have. Cannot read what they say.
                </div>
                <ul>
                  <li data-b="0">
                    <Sticker name="tabs" />
                    Your phone
                  </li>
                  <li data-b="1">
                    <Sticker name="globe" />A browser anywhere
                  </li>
                </ul>
              </div>
              <Command text="vn start --gateway --gateway-url https://gateway.example.com" />
            </div>
          </div>
        </div>
      </div>
      <section className="wrap" id="topic">
        <h2>Three places for a gateway</h2>
        <div className="scroll" tabIndex={0} role="region" aria-label="Three places for a gateway">
          <table>
            <thead>
              <tr>
                <th scope="col">Where</th>
                <th scope="col">What you need</th>
                <th scope="col">How</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Cloudflare</th>
                <td data-name="What you need">An account there. No server, no domain. It starts on the free plan</td>
                <td data-name="How">
                  <a href={`${DEPLOY}/cloudflare`}>A button that deploys it</a>
                </td>
              </tr>
              <tr>
                <th scope="row">Docker</th>
                <td data-name="What you need">A server, and a domain that leads to it</td>
                <td data-name="How">
                  <a href={`${DEPLOY}/docker`}>A compose file, with Caddy for the https</a>
                </td>
              </tr>
              <tr>
                <th scope="row">A computer that runs Veynode</th>
                <td data-name="What you need">Something in front that brings the https</td>
                <td data-name="How">One command, as below</td>
              </tr>
            </tbody>
          </table>
        </div>

        <h2>On a computer that runs Veynode</h2>
        <ol>
          <li>
            Start it with the line above, on a computer that your devices can reach. It listens on{" "}
            <code>127.0.0.1:11480</code>.
          </li>
          <li>
            Put https in front of it, with Caddy (<code>reverse_proxy 127.0.0.1:11480</code>) or a tunnel. Without https
            a browser gives a page no keys, and nothing can be encrypted.
          </li>
          <li>Open its address in a browser and make your account there. It brings the whole web app.</li>
          <li>
            On each computer, paste the line it shows, or run this:
            <Command text="vn login --server https://gateway.example.com" />
          </li>
        </ol>

        <h2>Good to know</h2>
        <ul>
          <li>
            To keep others out, set <code>VEYNODE_ACCOUNT_OPEN_SIGNUP=0</code> when you start it. Then only the first
            account can be made.
          </li>
          <li>
            It sends no mail. The link for a new password is in <code>vn logs</code>.
          </li>
          <li>
            <code>vn start --no-gateway</code> ends it.
          </li>
          <li>
            A gateway cannot read what your devices say, but it brings the web app that you type your password into. So
            use only one whose owner you trust.
          </li>
        </ul>

        <h2>Do you need one?</h2>
        <p>
          On one computer you need no gateway at all. With several, ours at veynode.com is free and sees which devices
          connect, but not your chats or your code. <a href="/privacy">All that it sees</a>. Take your own if you would
          rather not depend on us for that.
        </p>

        <h2>Questions</h2>
        <FaqList items={SELF_HOSTING_FAQS} />
      </section>
    </>
  );
}
