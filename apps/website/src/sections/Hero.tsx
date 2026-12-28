import { InstallCommand } from "../parts/Command";
import { Desk } from "../parts/Desk";
import { Dots } from "../parts/Dots";

export function Hero() {
  return (
    <div className="wrap hero" id="hero">
      <Dots />
      <div className="say">
        <h1>
          Take over from <br />
          your phone
        </h1>
        <p className="lead">
          A GUI for Claude Code, Codex and other coding agents on all your computers. When one gets stuck, open that
          computer's desktop on your phone, do the one step, and it goes on.
        </p>
        <InstallCommand />
        <p className="soft" style={{ fontSize: 15 }}>
          Free and open source. <a href="/install">How to install it, step by step</a>
        </p>
      </div>
      <Desk />
    </div>
  );
}
