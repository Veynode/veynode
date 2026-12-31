import { Live } from "./Live";

type Props = {
  says: string;
  hint: string;
  /** On a phone one computer is seen at a time, and nothing is dragged. */
  hintSmall: string;
};

/** The app with the files of two computers, which can be dragged: scene/files.ts. */
export function FilesDemo({ says, hint, hintSmall }: Props) {
  return (
    <figure className="demo" id="files">
      <Live id="files" shows="files" label={says} />
      <figcaption>
        <span className="for-wide">{hint}</span>
        <span className="for-small">{hintSmall}</span>
      </figcaption>
    </figure>
  );
}
