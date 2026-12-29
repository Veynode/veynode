import { useLocation } from "@tanstack/react-router";

import { APP, GITHUB, NPM } from "../links";
import { InstallCommand } from "../parts/Command";
import { Dots } from "../parts/Dots";
import { Sticker } from "../parts/Sticker";
import { type Text, useText } from "../parts/text";

const ELSEWHERE: Text["end"]["here"] = [
  [GITHUB, "GitHub", "git"],
  [NPM, "npm", "terminal"],
];

const links = (all: Text["end"]["here"]) =>
  all.map(([href, name, sticker]) => (
    <a key={href} href={href}>
      <span>{name}</span>
      <Sticker name={sticker} />
    </a>
  ));

export function End() {
  const { open, hero, end } = useText();
  return (
    <div className="wrap" id="end">
      <Dots />
      <h2>{end.title}</h2>
      <div className="act">
        <InstallCommand />
        <a className="btn" href={APP}>
          {open}
        </a>
      </div>
      <p className="soft">
        <a href="/install">{hero.install}</a>
      </p>
      <nav className="dock" aria-label={end.more}>
        {links(end.here)}
        <i />
        {links(ELSEWHERE)}
      </nav>
    </div>
  );
}

export function Footer() {
  const { home, other, footer } = useText();
  const { pathname } = useLocation();
  return (
    <footer className="wrap">
      <div>
        <div>
          <a className="logo" href={home}>
            <img src="/icon-192.png" alt="" width="28" height="28" loading="lazy" />
            Veynode
          </a>
          {footer.free}
          {pathname === home && (
            <p>
              <a href={other.href} hrefLang={other.hreflang} lang={other.hreflang}>
                {other.name}
              </a>
            </p>
          )}
        </div>
        {footer.columns.map(({ title, links }) => (
          <div key={title}>
            <b>{title}</b>
            <ul>
              {links.map(([href, name]) => (
                <li key={href}>
                  <a href={href}>{name}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </footer>
  );
}
