/**
 * What a title field has to say when it goes: only what the person changed in it. The title it began with may have been
 * changed since, by an agent or on another device, and saving it again would put the old one back.
 */
export function titleToKeep({ value, defaultValue }: { value: string; defaultValue: string }): string | undefined {
  const title = value.trim()
  return title && title !== defaultValue.trim() ? title : undefined
}
