/** The spec's CSS variables, filled from our tokens, so an app that uses them looks at home. */
const colors: Record<string, string> = {
  "background-primary": "--background",
  "background-secondary": "--muted",
  "background-tertiary": "--secondary",
  "background-inverse": "--primary",
  "background-info": "--info-tint",
  "background-danger": "--failed-tint",
  "background-success": "--done-tint",
  "background-warning": "--waiting-tint",
  "background-disabled": "--muted",
  "text-primary": "--foreground",
  "text-secondary": "--muted-foreground",
  "text-tertiary": "--muted-foreground",
  "text-inverse": "--primary-foreground",
  "text-info": "--primary",
  "text-danger": "--destructive",
  "text-success": "--done",
  "text-warning": "--waiting",
  "text-disabled": "--faint",
  "text-ghost": "--muted-foreground",
  "border-primary": "--border",
  "border-secondary": "--border",
  "border-tertiary": "--hairline",
  "border-inverse": "--primary",
  "border-info": "--info",
  "border-danger": "--failed",
  "border-success": "--done",
  "border-warning": "--waiting",
  "border-disabled": "--border",
  "ring-primary": "--ring",
  "ring-secondary": "--border",
  "ring-inverse": "--primary-foreground",
  "ring-info": "--info",
  "ring-danger": "--failed",
  "ring-success": "--done",
  "ring-warning": "--waiting",
}

/** Words and headings, by the spec's names: how large, and how high a line of them is, in px. */
const TEXTS = { xs: [12, 16], sm: [14, 20], md: [16, 24], lg: [17, 25] }
const HEADINGS = {
  xs: [12, 16],
  sm: [14, 20],
  md: [16, 24],
  lg: [17, 25],
  xl: [20, 28],
  "2xl": [24, 32],
  "3xl": [30, 36],
}
const sizes = (kind: string, all: Record<string, number[]>) =>
  Object.entries(all).flatMap(([name, [size, line]]) => [
    [`--font-${kind}-${name}-size`, `${size}px`],
    [`--font-${kind}-${name}-line-height`, `${line}px`],
  ])

const fixed: Record<string, string> = {
  "--color-background-ghost": "transparent",
  "--color-border-ghost": "transparent",
  "--font-sans": '-apple-system, BlinkMacSystemFont, "PingFang SC", system-ui, sans-serif',
  // The App has no font of ours: this is what its computer has.
  "--font-mono": 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace',
  "--font-weight-normal": "400",
  "--font-weight-medium": "500",
  "--font-weight-semibold": "600",
  "--font-weight-bold": "700",
  ...Object.fromEntries([...sizes("text", TEXTS), ...sizes("heading", HEADINGS)]),
  "--border-radius-xs": "4px",
  "--border-radius-sm": "8px",
  "--border-radius-md": "10px",
  "--border-radius-lg": "16px",
  "--border-radius-xl": "20px",
  "--border-radius-full": "9999px",
  "--border-width-regular": "1px",
  "--shadow-sm": "0 1px 2px rgb(0 0 0 / 0.06)",
  "--shadow-md": "0 2px 8px rgb(0 0 0 / 0.1)",
  "--shadow-lg": "0 8px 24px rgb(0 0 0 / 0.14)",
}

/** As @veynode/ui has it. */
export function lookNow() {
  const root = document.documentElement
  const style = getComputedStyle(root)
  const token = (name: string) => style.getPropertyValue(name).trim()
  return {
    theme: root.classList.contains("dark") ? "dark" : "light",
    styles: {
      variables: {
        ...fixed,
        "--shadow-hairline": `0 0 0 1px ${token("--hairline")}`,
        ...Object.fromEntries(Object.entries(colors).map(([name, from]) => [`--color-${name}`, token(from)])),
      },
    },
  }
}

/** What the person has in front of them. `inWindow`: the window of `vn desktop`. */
export const deviceNow = (inWindow: boolean) => ({
  platform: matchMedia("(pointer: coarse)").matches ? "mobile" : inWindow ? "desktop" : "web",
  deviceCapabilities: { touch: navigator.maxTouchPoints > 0, hover: matchMedia("(any-hover: hover)").matches },
  userAgent: "veynode",
})
