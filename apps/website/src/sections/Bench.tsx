import { Live } from "../parts/Live";
import { Phone } from "../parts/Phone";
import { Sticker, type StickerName } from "../parts/Sticker";
import { useText } from "../parts/text";

const TABS: { shows: string; sticker: StickerName; name?: string; system?: string }[] = [
  { shows: "web", sticker: "globe" },
  { shows: "git", sticker: "git", name: "Git" },
  { shows: "ios", sticker: "swift", system: "iOS" },
  { shows: "android", sticker: "kotlin", system: "Android" },
];

/** What the agents do: the tabs beside a chat, on a computer and on a phone at once. */
export function Bench() {
  const t = useText().bench;
  return (
    <section id="work">
      <div className="wrap">
        <div className="head">
          <h2>{t.title}</h2>
          <p className="lead">{t.lead}</p>
        </div>
      </div>
      <div className="scene" id="bench">
        <div className="pin">
          <div className="wrap" style={{ width: "100%" }}>
            <div className="show">
              <div className="tabs" role="tablist" aria-label={t.tabs}>
                {TABS.map(({ shows, sticker, name, system }, n) => (
                  <button key={shows} role="tab" aria-selected={n === 0} tabIndex={n === 0 ? 0 : -1} data-t={shows}>
                    <span className="slot">
                      <Sticker name={sticker} />
                    </span>
                    {system ? (
                      <span>
                        {system}
                        <em> {t.simulator}</em>
                      </span>
                    ) : (
                      (name ?? t.app)
                    )}
                  </button>
                ))}
              </div>
              <div className="persp">
                <div className="stage">
                  <div className="screen">
                    <Live id="bench" shows="web" label={t.computer} />
                  </div>
                  <Phone>
                    <Live id="bench-phone" shows="web" label={t.phone} isPhone />
                  </Phone>
                </div>
              </div>
              <p className="try">
                <span data-small={t.trySmall}>{t.try}</span>
                {t.asks.map(([says, asks]) => (
                  <button key={asks} data-ask={asks}>
                    {says}
                  </button>
                ))}
              </p>
            </div>
          </div>
        </div>
      </div>
      <div className="wrap">
        <dl>
          {t.facts.map(({ title, text }) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <p className="how">
          <a href={t.more[0]}>{t.more[1]}</a>
        </p>
      </div>
    </section>
  );
}
