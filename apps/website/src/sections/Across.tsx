import { Live } from "../parts/Live";
import { useText } from "../parts/text";

/** One agent, and the screens of the other computers. The app itself, where an @ has them. */
function AcrossDemo({ tryLabel }: { tryLabel?: string | undefined }) {
  const t = useText().across;
  return (
    <>
      <div className="screen">
        <Live id="across" shows="across" label={t.label} />
      </div>
      <p className="try">
        <span>{tryLabel ?? t.try}</span>
        {t.asks.map(([says, asks]) => (
          <button key={asks} data-across={asks}>
            {says}
          </button>
        ))}
      </p>
    </>
  );
}

/** At the head of the page about it. */
export function Across({
  title = "Remote desktop for coding agents",
  lead = "When Claude Code or Codex hits an OAuth login, a system popup or a native GUI app, Veynode lets you step straight into the computer's desktop — or name another computer with @ and watch the agent work there. Try it live below.",
  tryLabel,
}: {
  title?: string | undefined;
  lead?: string | undefined;
  tryLabel?: string | undefined;
}) {
  return (
    <section className="wrap solo" id="across">
      <div className="head">
        <h1>{title}</h1>
        <p className="lead">{lead}</p>
      </div>
      <AcrossDemo tryLabel={tryLabel} />
    </section>
  );
}

/** Within the page about several computers. */
export function AcrossPart() {
  const t = useText().across;
  return (
    <section id="across">
      <h2>{t.title}</h2>
      <p>{t.lead}</p>
      <AcrossDemo />
    </section>
  );
}
