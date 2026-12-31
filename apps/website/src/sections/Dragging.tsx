import { FilesDemo } from "../parts/FilesDemo";
import { useText } from "../parts/text";

/** Files between computers, with the same demo as on the page about them. */
export function Dragging() {
  const t = useText().files;
  return (
    <section className="wrap" id="dragging">
      <div className="head">
        <h2>{t.title}</h2>
        <p className="lead">{t.lead}</p>
      </div>
      <FilesDemo {...t.demo} />
      <p className="how">
        <a href={t.more[0]}>{t.more[1]}</a>
      </p>
    </section>
  );
}
