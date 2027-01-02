import type { FilesDemoText } from "../../parts/FilesDemo";
import type { Faq } from "../../parts/FaqList";
import type { FoldedPicture } from "../../parts/Foldable";
import type { CoreSlug, LocalizedSlug } from "../../parts/locales";
import type { Row } from "../../parts/Ways";

export type LocalizedPageData = {
  title: string;
  description: string;
  headline: string;
  lead: string;
  /** For remote-desktop and agent-remote-desktop live interactive headers. */
  hero?: "desktop" | "across";
  facts?: readonly { title: string; text: string }[];
  tryLabel?: string;
  disclosure?: string;
  /** Optional gesture dl list (used on remote-desktop). */
  gestures?: { heading: string; intro: string; items: readonly [string, string][]; foot: string };
  /** Optional pain-point bullet list (used on agent-remote-desktop). */
  walls?: { heading: string; intro: string; items: readonly [bold: string, text: string][] };
  comparison?: { heading: string; label: string; names: string[]; rows: Row[]; note?: string };
  /** Without it, the buttons to open and to install are under the lead. */
  setup?: {
    heading: string;
    command?: string;
    steps: readonly string[];
    outro: string;
    picture?: { shows: string; says: string };
  };
  /** The app with the files of two computers, under the lead. */
  demo?: FilesDemoText;
  /** A phone that is folded halfway, under the lead. */
  folded?: FoldedPicture;
  /** Further lists, after the setup. */
  more?: readonly {
    heading: string;
    intro?: string;
    command?: string;
    items?: readonly [bold: string, text: string][];
    picture?: FoldedPicture;
  }[];
  /** The chat that uses another computer, after the lists. Its words are in parts/text.ts, in English and Chinese. */
  across?: true;
  limits: { heading: string; items: readonly string[] };
  moreLinks: readonly [href: string, label: string][];
  faqHeading: string;
  faqs: readonly Faq[];
  cta: { openApp: string; installGuide: string };
};

/** Each language has the core pages; `localesOf` says which has the others. */
export type LocalizedPages = Record<CoreSlug, LocalizedPageData> & Partial<Record<LocalizedSlug, LocalizedPageData>>;
