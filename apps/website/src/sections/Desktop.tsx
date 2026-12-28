import type { CSSProperties } from "react";

import { Live } from "../parts/Live";
import { Phone } from "../parts/Phone";

type Box = [left: number, top: number, width: number, height: number];
/** In percent of the picture. home.py beside key.py cuts the layers, and prints this. */
const MONITOR: Box = [22.211, 4.204, 55.895, 79.279];
const FIGURE: Box = [6.105, 41.642, 28.316, 47.247];
const FACE: Box = [13.263, 51.351, 16.421, 22.973];
/** The corners of the computer's screen, from the upper left one clockwise. */
const SCREEN = [
  [23.773, 7.449],
  [76.656, 7.074],
  [76.813, 66.994],
  [24.162, 68.85],
] as const;

const FACTS = [
  {
    title: "Nothing to install",
    text: "On the phone it is a page in Safari or Chrome. Tap the picture of a computer, and you are on it.",
  },
  {
    title: "A trackpad and keys",
    text: "Your finger covers nothing. Esc, Ctrl and the arrows are there too, and a pinch looks closer.",
  },
  {
    title: "Step in at any time",
    text: "Your agents use the same desktop. Touch it, and they keep off until you are done.",
  },
  {
    title: "Mac, Windows and Linux",
    text: "No port to open and no VPN. All that goes between them is encrypted from end to end.",
  },
];

const place = ([left, top, width, height]: Box): CSSProperties => ({
  left: `${left}%`,
  top: `${top}%`,
  width: `${width}%`,
  height: `${height}%`,
});
/** By day and by night: only the one that is seen is fetched, and not before it is near. */
const Layer = ({ name, box = [0, 0, 100, 100] }: { name: string; box?: Box }) =>
  ["light", "dark"].map((theme) => (
    <img
      key={theme}
      className={theme}
      src={`/pictures/home/${theme}-${name}.webp`}
      alt=""
      loading="lazy"
      decoding="async"
      style={place(box)}
    />
  ));

/** The computer that stays at home, and the phone that shows its desktop: scene/desktop.ts makes them one. */
export function Desktop({
  standalone = false,
  title,
  lead,
  facts,
}: {
  standalone?: boolean;
  title?: string | undefined;
  lead?: string | undefined;
  facts?: readonly { title: string; text: string }[] | undefined;
}) {
  return (
    <section className={standalone ? "wrap solo" : "wrap"} id="desktop">
      <div className="head">
        {standalone ? (
          <>
            <h1>{title ?? "Control your Mac or PC from your phone"}</h1>
            <p className="lead">
              {lead ??
                "Veynode opens the whole desktop of your Mac, Windows or Linux computer in the browser of your iPhone, iPad or Android phone, with a trackpad under the screen, Esc and Ctrl keys, end-to-end encryption, and Claude Code or Codex right beside it. This one is live: move the pointer on the phone's trackpad and watch the computer."}
            </p>
          </>
        ) : (
          <>
            <h2>Your computer stays at home. Its desktop comes with you.</h2>
            <p className="lead">
              The whole screen on your phone, with a trackpad under it. This one is live: move the pointer, and watch
              the computer.
            </p>
          </>
        )}
      </div>
      <div className="far">
        <div className="room" aria-hidden="true">
          <Layer name="shadow" />
          <Layer name="monitor" box={MONITOR} />
          <div className="lit">
            <canvas />
            <svg className="arrow" viewBox="0 0 24 36">
              <path d="M2 2v26.500l6.300-6 4.200 10 4.600-1.900-4.200-9.900 8.700-.3z" />
            </svg>
          </div>
          <Layer name="figure" box={FIGURE} />
          <span className="face" style={place(FACE)}>
            {["eyes", "mouth", "happy"].map((name) => (
              <i key={name} className={name}>
                <Layer name={name} />
              </i>
            ))}
          </span>
          {SCREEN.map(([x, y]) => (
            <b key={x} style={{ left: `${x}%`, top: `${y}%` }} />
          ))}
        </div>
        <Phone>
          <Live id="desk" shows="desk" label="The desktop of the Mac mini on a phone" isPhone />
          <i className="finger" aria-hidden="true" />
        </Phone>
      </div>
      <dl>
        {(facts ?? FACTS).map(({ title, text }) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      {!standalone && (
        <p className="how">
          <a href="/remote-desktop">How the remote desktop works, and what it needs</a>
        </p>
      )}
    </section>
  );
}
