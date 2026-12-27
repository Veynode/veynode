import { InstallCommand } from "../parts/Command";
import { Desk } from "../parts/Desk";
import { Dots } from "../parts/Dots";

export function Hero() {
  return (
    <div className="wrap hero" id="hero">
      <Dots />
      <div className="say">
        <h1>
          One ADE for all <br />
          your computers
        </h1>
        <p className="lead">
          A GUI for Claude Code, Codex and other coding agents on your Mac, Windows and Linux computers. Use them, and
          the whole desktop, from any browser or your phone.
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
