import { Live } from "./Live";

export type FilesDemoText = {
  says: string;
  /** What the desktop around the app is called. */
  yours: string;
  /** What is shown, there and back: desktop and Files, Files and screen, screen and desktop. */
  flows: readonly [string, string, string];
  hint: string;
  /** On a phone one computer is seen at a time, and nothing is dragged. */
  hintSmall: string;
};

/**
 * A computer with the app open on it, which has the files of a second one and the screen of a third. Files can be dragged
 * between all three: scene/files.ts. On a phone there is the app alone.
 */
export function FilesDemo({ says, yours, flows, hint, hintSmall }: FilesDemoText) {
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
        {flows.map((flow) => (
          <button key={flow} type="button">
            {flow}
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
