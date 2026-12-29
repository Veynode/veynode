import type { CSSProperties } from "react";

import { Live } from "../parts/Live";
import { Sticker } from "../parts/Sticker";
import { useText } from "../parts/text";

/** x: where its picture ends in the overview, in hundredths of the width. */
const COMPUTERS = [
  { sticker: "laptop", name: "MacBook Pro", x: 44.3 },
  { sticker: "server", name: "Linux box", x: 70.7 },
  { sticker: "mini", name: "Mac mini", x: 97.1 },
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
            <i key={sticker} data-to={sticker} style={{ "--x": x, "--y": 8.9 } as CSSProperties} />
          ))}
        </div>
      </div>
    </div>
  );
}
