import { useLocation } from "@tanstack/react-router";

import { APP, GITHUB } from "../links";
import { useText } from "../parts/text";

export function Header() {
  const { home, open, header } = useText();
  const { pathname } = useLocation();
  return (
    <header className="wrap">
      <nav aria-label={header.label}>
        <a className="logo" href={home}>
          <img src="/icon-192.png" alt="" width="32" height="32" />
          Veynode
        </a>
        {header.pages.map(([href, name]) => (
          <a key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
            {name}
          </a>
        ))}
        <a href={GITHUB}>GitHub</a>
        <button id="theme" aria-label={header.theme}>
          <svg className="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500Z" strokeLinejoin="round" />
          </svg>
          <svg
            className="sun"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600 19 19M5 19l1.400-1.400M17.600 6.400 19 5" />
          </svg>
        </button>
        <a className="btn" href={APP}>
          {open}
        </a>
      </nav>
    </header>
  );
}
