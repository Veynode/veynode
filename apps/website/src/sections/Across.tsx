import { Live } from "../parts/Live";
import { useText } from "../parts/text";

/** One agent, and the screens of the other computers. The app itself, where an @ has them. */
export function Across({
  standalone = false,
  title,
  lead,
  tryLabel,
}: {
  standalone?: boolean;
  title?: string | undefined;
  lead?: string | undefined;
  tryLabel?: string | undefined;
}) {
  const t = useText().across;
  return (
    <section className={standalone ? "wrap solo" : "wrap"} id="across">
      <div className="head">
        {standalone ? (
          <>
            <h1>{title ?? "Remote desktop for coding agents"}</h1>
            <p className="lead">
              {lead ??
                "When Claude Code or Codex hits an OAuth login, a system popup or a native GUI app, Veynode lets you step straight into the computer's desktop — or name another computer with @ and watch the agent work there. Try it live below."}
            </p>
          </>
        ) : (
          <>
            <h2>{t.title}</h2>
            <p className="lead">{t.lead}</p>
          </>
        )}
      </div>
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
    </section>
  );
}
