import { useText } from "../parts/text";

/** Also in the document's data for search engines: see seo.ts. */
export function Questions() {
  const { title, all } = useText().questions;
  return (
    <section className="wrap" id="questions">
      <div className="two" style={{ alignItems: "start" }}>
        <h2>{title}</h2>
        <div>
          {all.map(({ asks, answer }, n) => (
            <details key={asks} open={n === 0}>
              <summary>{asks}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
