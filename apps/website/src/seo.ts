import { APP, GITHUB, NPM, ORIGIN, STORE, X, YOUTUBE } from "./links";
import type { Faq } from "./parts/FaqList";
import { alternatesFor, LOCALE_INFO, type Locale, type LocalizedSlug } from "./parts/locales";
import { QUESTIONS } from "./sections/Questions";

const TITLE = "Claude Code and Codex GUI for Mac, Windows and Linux · Veynode";
const DESCRIPTION =
  "A free, open-source GUI for Claude Code, Codex and other coding agents. It runs them on your Mac, Windows and Linux computers, and you use all of them from any browser or your phone.";
/** Search engines take us for others with nearly the same name. */
const NOT_THEM =
  "The open-source app for coding agents at veynode.com. Not veynode.app, a hosting service for client websites, and not Veynod.";
/** Another name with another picture: who has shown the page before keeps the old one by its name. */
const PICTURE = `${ORIGIN}/share-desk.jpg`;
const PICTURE_ALT =
  "Veynode: one ADE for all your computers. A small clay computer among a laptop, a screen, a phone and two servers";

const ABOUT = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${ORIGIN}/#organization`,
      name: "Veynode",
      url: `${ORIGIN}/`,
      logo: `${ORIGIN}/icon-512.png`,
      description: DESCRIPTION,
      disambiguatingDescription: NOT_THEM,
      sameAs: [GITHUB, NPM, X, YOUTUBE],
    },
    {
      "@type": "WebSite",
      "@id": `${ORIGIN}/#website`,
      name: "Veynode",
      url: `${ORIGIN}/`,
      inLanguage: "en",
      publisher: { "@id": `${ORIGIN}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${ORIGIN}/#software`,
      name: "Veynode",
      description: DESCRIPTION,
      url: `${ORIGIN}/`,
      image: PICTURE,
      applicationCategory: "DeveloperApplication",
      operatingSystem: "macOS, Windows, Linux",
      browserRequirements: "The interface runs in any current browser, also on phones",
      installUrl: `${ORIGIN}/install`,
      sameAs: [APP, STORE],
      featureList: [
        "Run Claude Code, Codex, OpenCode and ACP coding agents across Mac, Windows and Linux in one list",
        "Browser remote desktop with a dedicated phone trackpad and Esc, Ctrl and arrow keys",
        "Instant handover when an agent uses desktop apps, plus cross-computer app control with @",
        "Side-by-side tabs for terminals, Git diffs, files, localhost web previews and MCP Apps",
        "Remote Xcode iOS Simulator and Android emulator streaming via MCP Apps",
        "End-to-end encryption, zero usage telemetry, and a one-command self-hosted gateway",
      ],
      license: "https://www.gnu.org/licenses/agpl-3.0.html",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      publisher: { "@id": `${ORIGIN}/#organization` },
    },
    {
      "@type": "FAQPage",
      "@id": `${ORIGIN}/#questions`,
      mainEntity: QUESTIONS.map(({ asks, answer }) => ({
        "@type": "Question",
        name: asks,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ],
};

/** What search engines and those who show a link read of the page. */
export const homeHead = () => ({
  meta: [
    { title: TITLE },
    { name: "description", content: DESCRIPTION },
    { name: "robots", content: "index, follow, max-image-preview:large, max-snippet:-1" },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "Veynode" },
    { property: "og:locale", content: "en_US" },
    { property: "og:url", content: `${ORIGIN}/` },
    { property: "og:title", content: TITLE },
    { property: "og:description", content: DESCRIPTION },
    { property: "og:image", content: PICTURE },
    { property: "og:image:type", content: "image/jpeg" },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: PICTURE_ALT },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:site", content: "@veynode" },
    { name: "twitter:title", content: TITLE },
    { name: "twitter:description", content: DESCRIPTION },
    { name: "twitter:image", content: PICTURE },
    { name: "twitter:image:alt", content: PICTURE_ALT },
  ],
  links: [
    { rel: "canonical", href: `${ORIGIN}/` },
    { rel: "alternate", type: "text/plain", href: `${ORIGIN}/llms.txt`, title: "LLMs summary" },
  ],
  scripts: [{ type: "application/ld+json", children: JSON.stringify(ABOUT) }],
});

type Topic = {
  path: string;
  title: string;
  description: string;
  headline: string;
  written?: string;
  changed?: string;
  faqs?: readonly Faq[];
  lang?: Locale;
  alternates?: LocalizedSlug;
};

/** The same for a page about one thing. */
export const topicHead = ({
  path,
  title,
  description,
  headline,
  written = "2026-12-25",
  changed = written,
  faqs,
  lang,
  alternates,
}: Topic) => {
  const url = ORIGIN + path;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "TechArticle",
      "@id": `${url}#article`,
      headline,
      description,
      url,
      image: PICTURE,
      inLanguage: lang ? LOCALE_INFO[lang].htmlLang : "en",
      datePublished: written,
      dateModified: changed,
      author: { "@id": `${ORIGIN}/#organization`, "@type": "Organization", name: "Veynode", url: `${ORIGIN}/` },
      publisher: { "@id": `${ORIGIN}/#organization`, "@type": "Organization", name: "Veynode", url: `${ORIGIN}/` },
      about: { "@id": `${ORIGIN}/#software`, "@type": "SoftwareApplication", name: "Veynode", url: `${ORIGIN}/` },
      isPartOf: { "@id": `${ORIGIN}/#website` },
    },
  ];
  if (faqs?.length) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${url}#questions`,
      mainEntity: faqs.map(({ asks, answer }) => ({
        "@type": "Question",
        name: asks,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    });
  }
  const about = { "@context": "https://schema.org", "@graph": graph };
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "index, follow, max-image-preview:large, max-snippet:-1" },
      { property: "og:type", content: "article" },
      { property: "og:site_name", content: "Veynode" },
      { property: "og:locale", content: lang ? LOCALE_INFO[lang].ogLocale : "en_US" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:image", content: PICTURE },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@veynode" },
    ],
    links: [
      { rel: "canonical", href: url },
      { rel: "alternate", type: "text/plain", href: `${ORIGIN}/llms.txt`, title: "LLMs summary" },
      ...(alternates
        ? alternatesFor(alternates).map(({ hreflang, href }) => ({ rel: "alternate", hrefLang: hreflang, href }))
        : []),
    ],
    scripts: [{ type: "application/ld+json", children: JSON.stringify(about) }],
  };
};
