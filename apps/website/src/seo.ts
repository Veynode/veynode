import { APP, GITHUB, NPM, ORIGIN, STORE, X, YOUTUBE } from "./links";
import type { Faq } from "./parts/FaqList";
import { alternatesFor, LOCALE_INFO, type Locale, type LocalizedSlug } from "./parts/locales";
import { TEXTS } from "./parts/text";

const TITLE = "Veynode: all your computers in one place, with Claude Code and Codex";
const DESCRIPTION =
  "One workspace for all your Mac, Windows and Linux computers. Follow and take over Claude Code, Codex and other coding agents from your phone or any browser, and use each computer's desktop, terminals and files. Free, open source and end-to-end encrypted.";
/** Search engines take us for others with nearly the same name. */
const NOT_THEM =
  "The open-source app for coding agents at veynode.com. Not veynode.app, a hosting service for client websites, and not Veynod.";
/** Another name with another picture: who has shown the page before keeps the old one by its name. */
const PICTURE = `${ORIGIN}/share-computers.jpg`;
const PICTURE_ALT =
  "Veynode: every computer, in your hand. A small clay computer among a laptop, a screen, a phone and two servers";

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
      mainEntity: TEXTS.en.questions.all.map(({ asks, answer }) => ({
        "@type": "Question",
        name: asks,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ],
};

const ZH_TITLE = "Veynode：多台电脑统一管理，Claude Code 和 Codex 随处可用";
const ZH_DESCRIPTION =
  "把你的 Mac、Windows 和 Linux 电脑放进同一个工作台。用手机或任何浏览器，查看和接手电脑上的 Claude Code、Codex 等编程 Agent，也能用远程桌面、终端和文件。免费开源，全程端到端加密。";
const ZH_ABOUT = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": `${ORIGIN}/zh#page`,
      name: ZH_TITLE,
      description: ZH_DESCRIPTION,
      url: `${ORIGIN}/zh`,
      inLanguage: LOCALE_INFO.zh.htmlLang,
      isPartOf: { "@id": `${ORIGIN}/#website` },
      about: { "@id": `${ORIGIN}/#software`, "@type": "SoftwareApplication", name: "Veynode", url: `${ORIGIN}/` },
      publisher: { "@id": `${ORIGIN}/#organization`, "@type": "Organization", name: "Veynode", url: `${ORIGIN}/` },
    },
    {
      "@type": "FAQPage",
      "@id": `${ORIGIN}/zh#questions`,
      inLanguage: LOCALE_INFO.zh.htmlLang,
      mainEntity: TEXTS.zh.questions.all.map(({ asks, answer }) => ({
        "@type": "Question",
        name: asks,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ],
};

const HOMES = {
  en: { url: `${ORIGIN}/`, title: TITLE, description: DESCRIPTION, locale: "en_US", about: ABOUT },
  zh: {
    url: `${ORIGIN}/zh`,
    title: ZH_TITLE,
    description: ZH_DESCRIPTION,
    locale: LOCALE_INFO.zh.ogLocale,
    about: ZH_ABOUT,
  },
};

/** What search engines and those who show a link read of the home page. */
export const homeHead = (lang: keyof typeof HOMES) => {
  const { url, title, description, locale, about } = HOMES[lang];
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "index, follow, max-image-preview:large, max-snippet:-1" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Veynode" },
      { property: "og:locale", content: locale },
      { property: "og:url", content: url },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:image", content: PICTURE },
      { property: "og:image:type", content: "image/jpeg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: PICTURE_ALT },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@veynode" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: PICTURE },
      { name: "twitter:image:alt", content: PICTURE_ALT },
    ],
    links: [
      { rel: "canonical", href: url },
      { rel: "alternate", hrefLang: "en", href: HOMES.en.url },
      { rel: "alternate", hrefLang: LOCALE_INFO.zh.hreflang, href: HOMES.zh.url },
      { rel: "alternate", hrefLang: "x-default", href: HOMES.en.url },
      { rel: "alternate", type: "text/plain", href: `${ORIGIN}/llms.txt`, title: "LLMs summary" },
      { rel: "alternate", type: "text/markdown", href: url === HOMES.en.url ? `${url}index.md` : `${url}.md` },
    ],
    scripts: [{ type: "application/ld+json", children: JSON.stringify(about) }],
  };
};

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
  /** Its own picture of 1200 x 630 px in `public/`, for where the page is shared. */
  picture?: { file: string; alt: string };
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
  picture,
}: Topic) => {
  const url = ORIGIN + path;
  const image = picture ? `${ORIGIN}/${picture.file}` : PICTURE;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "TechArticle",
      "@id": `${url}#article`,
      headline,
      description,
      url,
      image,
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
      { property: "og:image", content: image },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: picture?.alt ?? PICTURE_ALT },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@veynode" },
    ],
    links: [
      { rel: "canonical", href: url },
      { rel: "alternate", type: "text/plain", href: `${ORIGIN}/llms.txt`, title: "LLMs summary" },
      { rel: "alternate", type: "text/markdown", href: `${url}.md` },
      ...(alternates
        ? alternatesFor(alternates).map(({ hreflang, href }) => ({ rel: "alternate", hrefLang: hreflang, href }))
        : []),
    ],
    scripts: [{ type: "application/ld+json", children: JSON.stringify(about) }],
  };
};
