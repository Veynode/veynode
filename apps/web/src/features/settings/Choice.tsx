import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@veynode/ui"

/** One of these. The file may say another, which is then one of them. */
export function Choice<T extends string | number>(props: {
  label: string
  value: T
  options: readonly T[]
  onChoose: (value: T) => void
}) {
  const { label, value, options, onChoose } = props
  return (
    <Select value={value} onValueChange={(next) => next !== null && onChoose(next)}>
      <SelectTrigger aria-label={label} className="max-w-44">
        <SelectValue>{(value: T) => <span className="truncate">{value}</span>}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end" className="w-auto max-w-(--available-width) min-w-(--anchor-width)">
        {[...new Set([...options, value])].map((option) => (
          <SelectItem key={option} value={option}>
            <span className="truncate">{option}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
