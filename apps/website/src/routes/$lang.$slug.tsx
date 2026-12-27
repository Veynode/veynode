import { createFileRoute, notFound } from "@tanstack/react-router";

import { isLocale, isLocalizedSlug, type Locale, type LocalizedSlug } from "../parts/locales";
import { Symbols } from "../parts/Symbols";
import { Footer } from "../sections/End";
import { Header } from "../sections/Header";
import { getLocalizedPage } from "../sections/i18n";
import { LocalizedPage } from "../sections/LocalizedPage";
import { topicHead } from "../seo";

export const Route = createFileRoute("/$lang/$slug")({
  beforeLoad: ({ params }) => {
    if (!isLocale(params.lang) || !isLocalizedSlug(params.slug) || !getLocalizedPage(params.lang, params.slug))
      throw notFound();
  },
  head: ({ params }) => {
    if (!isLocale(params.lang) || !isLocalizedSlug(params.slug)) return {};
    const page = getLocalizedPage(params.lang, params.slug);
    if (!page) return {};
    return topicHead({
      path: `/${params.lang}/${params.slug}`,
      title: page.title,
      description: page.description,
      headline: page.headline,
      written: "2026-12-28",
      lang: params.lang,
      alternates: params.slug,
      faqs: page.faqs,
    });
  },
  component: Page,
});

function Page() {
  const { lang, slug } = Route.useParams();
  return (
    <>
      <Symbols />
      <Header />
      <LocalizedPage lang={lang as Locale} slug={slug as LocalizedSlug} />
      <Footer />
    </>
  );
}
