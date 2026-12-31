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

/** The tabs beside a chat, on a computer and on a phone at once. */
export function Bench() {
  const t = useText().bench;
  return (
    <>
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
        <p className="cap">
          <b>{t.capTitle}</b>
          {t.cap} <a href={t.capMore[0]}>{t.capMore[1]}</a>
        </p>
      </div>
    </>
  );
}
