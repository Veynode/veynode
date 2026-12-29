import { STORE } from "../links";
import { useText } from "./text";

/** As the app itself says it: README.md and apps/web/src/shell/InstallSteps.tsx. */
export const NPM_LINE = "npm i -g @veynode/cli && vn";
export const SHELL_LINE = "curl -fsSL https://app.veynode.com/install.sh | sh";
export const POWERSHELL_LINE = "irm https://app.veynode.com/install.ps1 | iex";

export function Command({ text, className = "" }: { text: string; className?: string }) {
  const { copy } = useText();
  return (
    <div className={`cmd ${className}`}>
      <span>{text}</span>
      <button data-copy={text}>{copy}</button>
    </div>
  );
}

export function StoreButton({ className = "" }: { className?: string }) {
  const { store } = useText();
  return (
    <a className={`btn ${className}`} href={STORE}>
      {store}
    </a>
  );
}

/** How to get it on the computer the page is read on, the line or the Store: `data-os` of the document says which, see routes/__root.tsx. */
export const InstallCommand = () => (
  <>
    <Command text={SHELL_LINE} className="not-windows" />
    <StoreButton className="only-windows" />
  </>
);
