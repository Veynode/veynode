import { Live } from "./Live";
import { Sticker, type StickerName } from "./Sticker";

const STICKERS = ["laptop", "folder", "monitor"] as const satisfies StickerName[];
/** Between which two of the places files go, there and back: the order of FLOWS in scene/files-show.ts. */
const FLOWS = [
  [0, 1],
  [1, 2],
  [2, 0],
] as const;

export type FilesDemoText = {
  says: string;
  /** What the desktop around the app is called. */
  yours: string;
  /** What files are dragged between: the desktop, Files and the screen. */
  places: readonly [string, string, string];
  hint: string;
  /** On a phone one computer is seen at a time, and nothing is dragged. */
  hintSmall: string;
};

/**
 * A computer with the app open on it, which has the files of a second one and the screen of a third. Files can be dragged
 * between all three: scene/files.ts. On a phone there is the app alone.
 */
export function FilesDemo({ says, yours, places, hint, hintSmall }: FilesDemoText) {
  return (
    <figure className="demo" id="files">
      <div className="around">
        <div className="around-menubar" aria-hidden="true">
          <b>{yours}</b>
          <span />
        </div>
        <div className="around-icons" />
        <div className="around-window">
          <div className="around-head" aria-hidden="true">
            <i />
            <i />
            <i />
            <span>Veynode</span>
          </div>
          <Live id="files" shows="files" label={says} />
        </div>
        <div className="around-held" aria-hidden="true" />
        <svg className="around-pointer" viewBox="0 0 24 28" aria-hidden="true">
          <path d="M3 2v20l5.2-4.8 3.5 8 4-1.7-3.5-7.9H20z" />
        </svg>
      </div>
      <div className="flows">
        {FLOWS.map(([from, to]) => (
          <button key={from} type="button" aria-label={`${places[from]} ⇄ ${places[to]}`}>
            <Sticker name={STICKERS[from]} />
            {places[from]}
            <svg className="both-ways" viewBox="0 0 20 16" aria-hidden="true">
              <path d="M2 5h15M13.5 1.5 17 5l-3.5 3.5M18 11H3M6.5 7.5 3 11l3.5 3.5" />
            </svg>
            <Sticker name={STICKERS[to]} />
            {places[to]}
          </button>
        ))}
      </div>
      <figcaption>
        <span className="for-wide">{hint}</span>
        <span className="for-small">{hintSmall}</span>
      </figcaption>
    </figure>
  );
}
