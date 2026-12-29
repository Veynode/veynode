import { InstallCommand } from "../parts/Command";
import { Desk } from "../parts/Desk";
import { Dots } from "../parts/Dots";
import { useText } from "../parts/text";

export function Hero() {
  const { title, lead, free, install } = useText().hero;
  return (
    <div className="wrap hero" id="hero">
      <Dots />
      <div className="say">
        <h1>
          {title[0]} <br />
          {title[1]}
        </h1>
        <p className="lead">{lead}</p>
        <InstallCommand />
        <p className="soft" style={{ fontSize: 15 }}>
          {free} <a href="/install">{install}</a>
        </p>
      </div>
      <Desk />
    </div>
  );
}
