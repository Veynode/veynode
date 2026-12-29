import { Sticker } from "../parts/Sticker";
import { useText } from "../parts/text";

/** What has a page of its own. */
export function Further() {
  const { title: heading, pages } = useText().further;
  return (
    <section className="wrap" id="further">
      <div className="head">
        <h2>{heading}</h2>
      </div>
      <div className="further">
        {pages.map(({ href, sticker, title, text }) => (
          <a key={href} href={href}>
            <Sticker name={sticker} />
            <h3>{title}</h3>
            <p>{text}</p>
          </a>
        ))}
      </div>
    </section>
  );
}
