import { Fragment } from "react";

import { APP } from "../links";
import { Command } from "../parts/Command";
import { FaqList } from "../parts/FaqList";
import { FilesDemo } from "../parts/FilesDemo";
import { Foldable } from "../parts/Foldable";
import { LangBar } from "../parts/LangBar";
import type { Locale, LocalizedSlug } from "../parts/locales";
import { PhonePicture } from "../parts/PhonePicture";
import { Ways } from "../parts/Ways";
import { Across, AcrossPart } from "./Across";
import { Desktop } from "./Desktop";
import { getLocalizedPage } from "./i18n";
import type { LocalizedPageData } from "./i18n/types";

function Body({ lang, slug, page }: { lang: Locale; slug: LocalizedSlug; page: LocalizedPageData }) {
  return (
    <>
      {!page.setup && (
        <div className="act">
          <a className="btn" href={APP}>
            {page.cta.openApp}
          </a>
          <a href="/install">{page.cta.installGuide}</a>
        </div>
      )}
      {page.demo && <FilesDemo {...page.demo} />}
      {page.folded && <Foldable {...page.folded} eager />}
      {page.disclosure && <p className="soft">{page.disclosure}</p>}
      {page.gestures && (
        <>
          <h2>{page.gestures.heading}</h2>
          <p>{page.gestures.intro}</p>
          <dl>
            {page.gestures.items.map(([does, how]) => (
              <div key={does}>
                <dt>{does}</dt>
                <dd>{how}</dd>
              </div>
            ))}
          </dl>
          <p className="soft">{page.gestures.foot}</p>
        </>
      )}
      {page.walls && (
        <>
          <h2>{page.walls.heading}</h2>
          <p>{page.walls.intro}</p>
          <ul>
            {page.walls.items.map(([bold, text]) => (
              <li key={bold}>
                <b>{bold}</b> {text}
              </li>
            ))}
          </ul>
        </>
      )}
      {page.comparison && (
        <>
          <h2>{page.comparison.heading}</h2>
          <Ways label={page.comparison.label} names={page.comparison.names} rows={page.comparison.rows} />
          {page.comparison.note && <p className="note">{page.comparison.note}</p>}
        </>
      )}

      {page.setup && (
        <>
          <h2>{page.setup.heading}</h2>
          {page.setup.picture ? (
            <div className="beside">
              <div>
                {page.setup.command && <Command text={page.setup.command} />}
                <ol>
                  {page.setup.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <p>{page.setup.outro}</p>
                <p>
                  <a href={APP}>{page.cta.openApp}</a> · <a href="/install">{page.cta.installGuide}</a>
                </p>
              </div>
              <PhonePicture shows={page.setup.picture.shows} says={page.setup.picture.says} />
            </div>
          ) : (
            <>
              {page.setup.command && <Command text={page.setup.command} />}
              <ol>
                {page.setup.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p>{page.setup.outro}</p>
              <p>
                <a href={APP}>{page.cta.openApp}</a> · <a href="/install">{page.cta.installGuide}</a>
              </p>
            </>
          )}
        </>
      )}

      {page.more?.map(({ heading, intro, command, items, picture }) => (
        <Fragment key={heading}>
          <h2>{heading}</h2>
          {intro && <p>{intro}</p>}
          {command && <Command text={command} />}
          {items && (
            <ul>
              {items.map(([bold, text]) => (
                <li key={bold}>
                  <b>{bold}</b> {text}
                </li>
              ))}
            </ul>
          )}
          {picture && <Foldable {...picture} />}
        </Fragment>
      ))}

      {page.across && <AcrossPart />}

      <h2>{page.limits.heading}</h2>
      <ul>
        {page.limits.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      <ul>
        {page.moreLinks.map(([href, label]) => (
          <li key={href}>
            <a href={href}>{label}</a>
          </li>
        ))}
      </ul>

      <h2>{page.faqHeading}</h2>
      <FaqList items={page.faqs} />
      <LangBar slug={slug} current={lang} />
    </>
  );
}

export function LocalizedPage({ lang, slug }: { lang: Locale; slug: LocalizedSlug }) {
  const page = getLocalizedPage(lang, slug);
  if (!page) return null;
  if (page.hero === "desktop") {
    return (
      <main>
        <Desktop standalone title={page.headline} lead={page.lead} facts={page.facts} />
        <section className="wrap" id="topic">
          <Body lang={lang} slug={slug} page={page} />
        </section>
      </main>
    );
  }
  if (page.hero === "across") {
    return (
      <main>
        <Across title={page.headline} lead={page.lead} tryLabel={page.tryLabel} />
        <section className="wrap" id="topic">
          <Body lang={lang} slug={slug} page={page} />
        </section>
      </main>
    );
  }
  return (
    <main className="wrap" id="topic">
      <h1>{page.headline}</h1>
      <p className="lead">{page.lead}</p>
      <Body lang={lang} slug={slug} page={page} />
    </main>
  );
}
