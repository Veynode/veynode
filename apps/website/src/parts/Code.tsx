import type { CSSProperties } from "react";
import { createHighlighterCoreSync } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import html from "shiki/langs/html.mjs";
import javascript from "shiki/langs/javascript.mjs";
import dark from "shiki/themes/github-dark-default.mjs";
import light from "shiki/themes/github-light-default.mjs";

const shiki = createHighlighterCoreSync({
  themes: [light, dark],
  langs: [html, javascript],
  engine: createJavaScriptRegexEngine(),
});

/** A sample of code in the colours of both themes: the build writes them, and nothing of shiki is in the browser. */
export function Code({ children, lang }: { children: string; lang: "html" | "javascript" }) {
  const lines = shiki.codeToTokensWithThemes(children, {
    lang,
    themes: { light: "github-light-default", dark: "github-dark-default" },
  });
  return (
    <pre className="code" tabIndex={0}>
      <code>
        {lines.flatMap((line, at) => [
          at > 0 && "\n",
          ...line.map(({ content, offset, variants }) => (
            <span
              key={offset}
              style={{ "--light": variants.light?.color, "--dark": variants.dark?.color } as CSSProperties}
            >
              {content}
            </span>
          )),
        ])}
      </code>
    </pre>
  );
}
