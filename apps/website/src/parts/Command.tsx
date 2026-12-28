import { STORE } from "../links";

/** As the app itself says it: README.md and apps/web/src/shell/InstallSteps.tsx. */
export const NPM_LINE = "npm i -g @veynode/cli && vn";
export const SHELL_LINE = "curl -fsSL https://app.veynode.com/install.sh | sh";
export const POWERSHELL_LINE = "irm https://app.veynode.com/install.ps1 | iex";

export function Command({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`cmd ${className}`}>
      <span>{text}</span>
      <button data-copy={text}>Copy</button>
    </div>
  );
}

export const StoreButton = ({ className = "" }: { className?: string }) => (
  <a className={`btn ${className}`} href={STORE}>
    Get it from the Microsoft Store
  </a>
);

/** How to get it on the computer the page is read on, the line or the Store: `data-os` of the document says which, see routes/__root.tsx. */
export const InstallCommand = () => (
  <>
    <Command text={SHELL_LINE} className="not-windows" />
    <StoreButton className="only-windows" />
  </>
);
