import { Live } from "../parts/Live";
import { Phone } from "../parts/Phone";
import { Sticker, type StickerName } from "../parts/Sticker";
import { useText } from "../parts/text";

const STICKERS: StickerName[] = ["camera", "swift", "tabs"];

/** `localhost` in it is an address, and looks like one. */
const withCode = (text: string) => {
  const [before, after] = text.split("localhost");
  return after === undefined ? (
    text
  ) : (
    <>
      {before}
      <code>localhost</code>
      {after}
    </>
  );
};

export function Away() {
  const t = useText();
  const { title, lead, steps, more } = t.away;
  return (
    <div className="scene" id="away">
      <div className="pin">
        <div className="wrap two" style={{ width: "100%" }}>
          <div>
            <h2>
              {title[0]} <br />
              {title[1]}
            </h2>
            <p className="lead" style={{ marginTop: 18 }}>
              {lead}
            </p>
            <ol className="steps">
              {steps.map(({ title, text }, n) => (
                <li key={title} className={n === 0 ? "on" : ""}>
                  <button data-step={n}>
                    <Sticker name={STICKERS[n]!} />
                    <span>
                      <b>{title}</b>
                      <small>{withCode(text)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <p className="more">
              <a href={more[0]}>{more[1]}</a>
            </p>
          </div>
          <Phone className="hand">
            <Live id="hand" shows="web" label={t.bench.phone} isPhone />
          </Phone>
        </div>
      </div>
    </div>
  );
}
