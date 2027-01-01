import type { CSSProperties } from "react";

import { Live } from "../parts/Live";
import { Sticker } from "../parts/Sticker";
import { useText } from "../parts/text";

/** x: where its picture ends on the page New, in hundredths of the width. */
const COMPUTERS = [
  { sticker: "laptop", name: "MacBook Pro", x: 48.6 },
  { sticker: "server", name: "Linux box", x: 66.9 },
  { sticker: "mini", name: "Mac mini", x: 85.3 },
] as const;

export function Computers() {
  const t = useText().computers;
  return (
    <div className="scene" id="computers">
      <div className="pin">
        <div className="names">
          <h2>{t.title}</h2>
          <div className="row">
            {COMPUTERS.map(({ sticker, name }) => (
              <div key={sticker}>
                <i data-from={sticker}>
                  <Sticker name={sticker} />
                </i>
                {name}
              </div>
            ))}
          </div>
          <p className="lead">
            {t.lead} <a href={t.more[0]}>{t.more[1]}</a>
          </p>
        </div>
        <div className="board">
          <div className="screen">
            <Live id="overview" shows="overview" label={t.label} />
          </div>
          {COMPUTERS.map(({ sticker, x }) => (
            <i key={sticker} data-to={sticker} style={{ "--x": x, "--y": 13.8 } as CSSProperties} />
          ))}
        </div>
      </div>
    </div>
  );
}
