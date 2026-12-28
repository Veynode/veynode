import type { Locale, LocalizedSlug } from "../../parts/locales";
import { DE_PAGES } from "./de";
import { ES_PAGES } from "./es";
import { FR_PAGES } from "./fr";
import { JA_PAGES } from "./ja";
import type { LocalizedPageData, LocalizedPages } from "./types";
import { ZH_PAGES } from "./zh";

const ALL: Record<Locale, LocalizedPages> = {
  zh: ZH_PAGES,
  ja: JA_PAGES,
  es: ES_PAGES,
  de: DE_PAGES,
  fr: FR_PAGES,
};

export const getLocalizedPage = (lang: Locale, slug: LocalizedSlug): LocalizedPageData | undefined => ALL[lang][slug];
