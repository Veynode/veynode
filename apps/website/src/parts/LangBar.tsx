import { LOCALE_INFO, localesOf, type Locale, type LocalizedSlug } from "./locales";

/** Bidirectional switcher across English and the other languages of a page. */
export function LangBar({ slug, current }: { slug: LocalizedSlug; current?: Locale }) {
  return (
    <nav className="langs" aria-label="Languages">
      <a href={`/${slug}`} hrefLang="en" aria-current={current === undefined ? "page" : undefined}>
        English
      </a>
      {localesOf(slug).map((lang) => {
        const { hreflang, label } = LOCALE_INFO[lang];
        return (
          <a
            key={lang}
            href={`/${lang}/${slug}`}
            hrefLang={hreflang}
            aria-current={current === lang ? "page" : undefined}
          >
            {label}
          </a>
        );
      })}
    </nav>
  );
}
