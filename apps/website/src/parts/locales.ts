import { ORIGIN } from "../links";

export const LOCALES = ["zh", "ja", "es", "de", "fr"] as const;
export type Locale = (typeof LOCALES)[number];

const CORE_SLUGS = [
  "remote-desktop",
  "agent-remote-desktop",
  "claude-code-on-phone",
  "codex-from-phone",
  "mac-mini-server",
  "claude-code-auto-resume-after-limit",
  "claude-code-laptop-closed",
  "antigravity-from-phone",
  "claude-code-linux-app",
  "claude-code-codex-on-server",
  "several-computers",
  "cmux-windows-linux",
] as const;
export type CoreSlug = (typeof CORE_SLUGS)[number];
const REMOTE_CONTROL_FIX = "claude-code-remote-control-not-working";
/** In English and Chinese only. */
const CHINESE_TOO = ["files", "foldable-phones"] as const;
export type LocalizedSlug = CoreSlug | typeof REMOTE_CONTROL_FIX | (typeof CHINESE_TOO)[number];
export const LOCALIZED_SLUGS: readonly LocalizedSlug[] = [...CORE_SLUGS, REMOTE_CONTROL_FIX, ...CHINESE_TOO];

/** The languages that a page is in, besides English. */
export const localesOf = (slug: LocalizedSlug): readonly Locale[] =>
  slug === REMOTE_CONTROL_FIX ? ["ja"] : (CHINESE_TOO as readonly string[]).includes(slug) ? ["zh"] : LOCALES;

export const LOCALE_INFO: Record<Locale, { htmlLang: string; ogLocale: string; hreflang: string; label: string }> = {
  zh: { htmlLang: "zh-CN", ogLocale: "zh_CN", hreflang: "zh-Hans", label: "中文" },
  ja: { htmlLang: "ja", ogLocale: "ja_JP", hreflang: "ja", label: "日本語" },
  es: { htmlLang: "es", ogLocale: "es_ES", hreflang: "es", label: "Español" },
  de: { htmlLang: "de", ogLocale: "de_DE", hreflang: "de", label: "Deutsch" },
  fr: { htmlLang: "fr", ogLocale: "fr_FR", hreflang: "fr", label: "Français" },
};

export const isLocale = (value: string): value is Locale => (LOCALES as readonly string[]).includes(value);

export const isLocalizedSlug = (value: string): value is LocalizedSlug =>
  (LOCALIZED_SLUGS as readonly string[]).includes(value);

export function htmlLangOf(pathname: string): string {
  const first = pathname.split("/")[1] ?? "";
  return isLocale(first) ? LOCALE_INFO[first].htmlLang : "en";
}

export function alternatesFor(slug: LocalizedSlug): { hreflang: string; href: string }[] {
  const english = `${ORIGIN}/${slug}`;
  return [
    { hreflang: "en", href: english },
    ...localesOf(slug).map((lang) => ({ hreflang: LOCALE_INFO[lang].hreflang, href: `${ORIGIN}/${lang}/${slug}` })),
    { hreflang: "x-default", href: english },
  ];
}
